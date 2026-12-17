
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const axios = require('axios');

const app = express();
app.disable('x-powered-by');
app.use(express.json());

const PORT = process.env.PORT || 5001;
const DB_PATH = process.env.DB_PATH || './catalog.db';

const FRONTEND_URL =
  process.env.FRONTEND_URL || 'http://localhost:5000';

const PRIMARY_URL = process.env.PRIMARY_URL || '';
const REPLICA_URL = process.env.REPLICA_URL || '';

const db = new sqlite3.Database(DB_PATH);
db.configure('busyTimeout', 5000);

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

// Initialize seven books
async function initializeDatabase() {
  await run(`
    CREATE TABLE IF NOT EXISTS books (
      id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      topic TEXT NOT NULL,
      price INTEGER NOT NULL CHECK(price >= 0),
      quantity INTEGER NOT NULL CHECK(quantity >= 0)
    )
  `);

  const books = [
    [1, 'How to get a good grade in DOS in 40 minutes a day.', 'distributed systems', 60, 5],
    [2, 'RPCs for Noobs.', 'distributed systems', 50, 5],
    [3, 'Xen and the Art of Surviving Undergraduate School.', 'undergraduate school', 30, 5],
    [4, 'Cooking for the Impatient Undergrad.', 'undergraduate school', 20, 5],
    [5, 'How to finish Project 3 on time', 'undergraduate school', 45, 5],
    [6, 'Why theory classes are so hard.', 'undergraduate school', 35, 5],
    [7, 'Spring in the Pioneer Valley', 'undergraduate school', 25, 5]
  ];

  for (const book of books) {
    await run(`
      INSERT OR IGNORE INTO books
      (id, title, topic, price, quantity)
      VALUES (?, ?, ?, ?, ?)
    `, book);
  }
}

function parseBookId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0
    ? id : null;
}

function handleError(err, res) {
  console.error(err.message);

  res.status(err.response?.status || err.status || 500)
    .json(err.response?.data || {
      error: err.message
    });
}

function createError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Search books
app.get('/search/:topic', async (req, res) => {
  try {
    const topic = req.params.topic.trim().toLowerCase();

    const rows = await all(
      'SELECT id, title FROM books WHERE topic = ? ORDER BY id',
      [topic]
    );

    console.log('SEARCH completed');
    res.json(rows);
  } catch (err) {
    handleError(err, res);
  }
});

// Lookup book information
app.get('/info/:id', async (req, res) => {
  try {
    const id = parseBookId(req.params.id);

    if (id === null) {
      throw createError(400, 'Invalid item id');
    }

    const book = await get(
      'SELECT title, quantity, price FROM books WHERE id = ?',
      [id]
    );

    if (!book) {
      throw createError(404, 'Book not found');
    }

    console.log(`INFO item=${id}`);
    res.json(book);
  } catch (err) {
    handleError(err, res);
  }
});

// Full book query
app.get('/query/:id', async (req, res) => {
  try {
    const id = parseBookId(req.params.id);

    if (id === null) {
      throw createError(400, 'Invalid item id');
    }

    const book = await get(
      'SELECT * FROM books WHERE id = ?',
      [id]
    );

    if (!book) {
      throw createError(404, 'Book not found');
    }

    res.json(book);
  } catch (err) {
    handleError(err, res);
  }
});

// Serialize writes at the primary replica
let writeQueue = Promise.resolve();
let replicationFailed = false;

function enqueueWrite(task) {
  const result = writeQueue.then(task);
  writeQueue = result.catch(() => {});
  return result;
}

// Update stock or price
async function updateBook(req, res) {
  try {
    const id = parseBookId(req.params.id);

    if (id === null) {
      throw createError(400, 'Invalid item id');
    }

    // Secondary forwards writes to primary
    if (PRIMARY_URL) {
      const result = await axios.put(
        '/internal/update',
        { id, quantity: req.body?.quantity, price: req.body?.price, delta: req.body?.delta, decrement: req.body?.decrement },
        { baseURL: PRIMARY_URL, allowAbsoluteUrls: false, maxRedirects: 0 }
      );

      return res.json(result.data);
    }

    const { quantity, price, decrement } = req.body || {};
    let { delta } = req.body || {};

    // Compatibility with Lab 1 order service
    if (decrement !== undefined) {
      if (
        delta !== undefined ||
        quantity !== undefined ||
        !Number.isSafeInteger(decrement) ||
        decrement <= 0
      ) {
        throw createError(400, 'Invalid decrement');
      }

      delta = -decrement;
    }

    if (
      quantity === undefined &&
      price === undefined &&
      delta === undefined
    ) {
      throw createError(400, 'Provide quantity, price or delta');
    }

    if (quantity !== undefined && delta !== undefined) {
      throw createError(400, 'Use quantity or delta, not both');
    }

    if (
      (quantity !== undefined &&
        (!Number.isSafeInteger(quantity) || quantity < 0)) ||
      (price !== undefined &&
        (!Number.isSafeInteger(price) || price < 0)) ||
      (delta !== undefined &&
        !Number.isSafeInteger(delta))
    ) {
      throw createError(400, 'Invalid update values');
    }

    const result = await enqueueWrite(async () => {
      if (replicationFailed) {
        throw createError(503, 'Replication requires recovery');
      }

      const oldBook = await get(
        'SELECT * FROM books WHERE id = ?',
        [id]
      );

      if (!oldBook) {
        throw createError(404, 'Book not found');
      }

      const newQuantity =
        quantity ?? (oldBook.quantity + (delta ?? 0));

      const newPrice = price ?? oldBook.price;

      if (
        !Number.isSafeInteger(newQuantity) ||
        newQuantity < 0
      ) {
        throw createError(409, 'Insufficient stock or invalid quantity');
      }

      // Invalidate frontend BEFORE writing
      await axios.post(
        `${FRONTEND_URL}/invalidate/${id}`
      );

      console.log(`CACHE INVALIDATION item=${id}`);

      try {
        // Update primary database
        await run(
          'UPDATE books SET quantity = ?, price = ? WHERE id = ?',
          [newQuantity, newPrice, id]
        );

        // Synchronous replication
        if (REPLICA_URL) {
          await axios.put(
            `${REPLICA_URL}/sync/update/${id}`,
            {
              quantity: newQuantity,
              price: newPrice
            }
          );

          console.log(`REPLICATION SUCCESS item=${id}`);
        }

        // Release frontend after both writes finish
        await axios.post(
          `${FRONTEND_URL}/invalidate/${id}/complete`
        );

        const book = await get(
          'SELECT id, title, price, quantity FROM books WHERE id = ?',
          [id]
        );

        return {
          message: 'Book updated successfully',
          book
        };
      } catch (err) {
        // Do not report success or unblock stale cache
        replicationFailed = true;
        console.error('Update requires recovery:', err.message);

        throw createError(
          503,
          'Update failed; replica recovery required'
        );
      }
    });

    res.json(result);
  } catch (err) {
    handleError(err, res);
  }
}
app.put('/update/:id', updateBook);
// Fixed internal endpoint for forwarded catalog updates.
app.put('/internal/update', (req, res) => {
  if (PRIMARY_URL) {
    return res.status(403).json({
      error: 'Only primary accepts forwarded updates'
    });
  }
  req.params.id = req.body?.id;
  return updateBook(req, res);
});
// Internal replication endpoint
app.put('/sync/update/:id', async (req, res) => {
  try {
    if (!PRIMARY_URL) {
      throw createError(403, 'Sync endpoint is secondary only');
    }

    const id = parseBookId(req.params.id);
    const { quantity, price } = req.body || {};

    if (
      id === null ||
      !Number.isSafeInteger(quantity) ||
      quantity < 0 ||
      !Number.isSafeInteger(price) ||
      price < 0
    ) {
      throw createError(400, 'Invalid replication data');
    }

    const result = await run(
      'UPDATE books SET quantity = ?, price = ? WHERE id = ?',
      [quantity, price, id]
    );

    if (result.changes === 0) {
      throw createError(404, 'Book not found');
    }

    console.log(`REPLICA SYNCHRONIZED item=${id}`);

    res.json({
      message: 'Replica synchronized successfully'
    });
  } catch (err) {
    handleError(err, res);
  }
});

// Start after database initialization
initializeDatabase()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Catalog running on port ${PORT}`);
      console.log(`Database: ${DB_PATH}`);
      console.log(`Role: ${PRIMARY_URL ? 'Secondary' : 'Primary'}`);
    });
  })
  .catch(err => {
    console.error('Database initialization failed:', err);
    process.exit(1);
  });
