
const express = require('express');
const axios = require('axios');
const sqlite3 = require('sqlite3').verbose();
const dayjs = require('dayjs');

const app = express();
app.disable('x-powered-by');
app.use(express.json());

const PORT = Number(process.env.PORT || 5002);

const CATALOG_URL =
  process.env.CATALOG_URL || 'http://localhost:5001';

const PRIMARY_URL = process.env.PRIMARY_URL || '';
const REPLICA_URL = process.env.REPLICA_URL || '';

const IS_SECONDARY = Boolean(PRIMARY_URL);

const orderDb = new sqlite3.Database(
  process.env.ORDER_DB_PATH || './orders.db'
);

let writeQueue = Promise.resolve();
let replicationFailed = false;

// Database helpers
function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    orderDb.run(sql, params, function (err) {
      if (err) return reject(err);

      resolve({
        lastID: this.lastID,
        changes: this.changes
      });
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    orderDb.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

// Serialize concurrent write requests
function enqueueWrite(task) {
  const result = writeQueue.then(task);

  writeQueue = result.catch(() => {});

  return result;
}

// Initialize database
async function initializeDatabase() {
  await run(`
    CREATE TABLE IF NOT EXISTS orders (
      order_id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      time TEXT NOT NULL
    )
  `);

  console.log('Connected to orders database.');
}

// Purchase a book
app.post('/purchase/:id', async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      error: 'Invalid item id'
    });
  }

  console.log(`PURCHASE REQUEST item=${id}`);

  // Secondary forwards writes to Primary
  if (IS_SECONDARY) {
    try {
      console.log(`FORWARD PURCHASE item=${id}`);

      const response = await axios.post(
        `${PRIMARY_URL}/purchase/${id}`
      );

      return res.status(response.status).json(
        response.data
      );
    } catch (err) {
      return res.status(err.response?.status || 502).json(
        err.response?.data || {
          error: 'Primary order service unavailable'
        }
      );
    }
  }

  // Primary handles all writes sequentially
  try {
    const result = await enqueueWrite(async () => {
      if (replicationFailed) {
        const err = new Error(
          'Order service requires recovery'
        );

        err.status = 503;
        throw err;
      }

      // Get book information
      const catalogResponse = await axios.get(
        `${CATALOG_URL}/info/${id}`
      );

      const book = catalogResponse.data;

      // Atomically decrement stock
      await axios.put(
        `${CATALOG_URL}/update/${id}`,
        { delta: -1 }
      );

      try {
        const time = dayjs().format(
          'MMM DD, YYYY, hh:mm:ss A'
        );

        // Save order in Primary database
        const inserted = await run(
          `INSERT INTO orders (item_id, title, time)
           VALUES (?, ?, ?)`,
          [id, book.title, time]
        );

        const order = {
          order_id: inserted.lastID,
          item_id: id,
          title: book.title,
          time
        };

        console.log(
          `ORDER SAVED order=${order.order_id}`
        );

        // Synchronous replication
        if (REPLICA_URL) {
          await axios.post(
            `${REPLICA_URL}/sync/order`,
            order
          );

          console.log(
            `REPLICATION SUCCESS order=${order.order_id}`
          );
        }

        console.log('Book purchased successfully');

        return {
          message: `Bought book: ${book.title}`,
          order_id: order.order_id,
          item_id: order.item_id,
          time: order.time
        };

      } catch (err) {
        replicationFailed = true;

        console.error(
          'Order recording or replication failed:',
          err.message
        );

        const failure = new Error(
          'Order processing failed after stock decrement; recovery required'
        );

        failure.status = 503;
        throw failure;
      }
    });

    return res.json(result);

  } catch (err) {
    console.error('Purchase error:', err.message);

    return res.status(
      err.status || err.response?.status || 502
    ).json(
      err.response?.data || {
        error: err.message
      }
    );
  }
});

// Replication endpoint for Secondary
app.post('/sync/order', async (req, res) => {
  if (!IS_SECONDARY) {
    return res.status(403).json({
      error: 'Only secondary accepts synchronization'
    });
  }

  const {
    order_id,
    item_id,
    title,
    time
  } = req.body || {};

  if (
    !Number.isSafeInteger(order_id) ||
    order_id <= 0 ||
    !Number.isSafeInteger(item_id) ||
    item_id <= 0 ||
    typeof title !== 'string' ||
    typeof time !== 'string'
  ) {
    return res.status(400).json({
      error: 'Invalid order data'
    });
  }

  try {
    await enqueueWrite(async () => {
      const existing = await all(
        'SELECT * FROM orders WHERE order_id = ?',
        [order_id]
      );

      if (existing.length > 0) {
        const saved = existing[0];

        if (
          saved.item_id !== item_id ||
          saved.title !== title ||
          saved.time !== time
        ) {
          const err = new Error(
            'Conflicting replicated order'
          );

          err.status = 409;
          throw err;
        }

        return;
      }

      await run(
        `INSERT INTO orders
         (order_id, item_id, title, time)
         VALUES (?, ?, ?, ?)`,
        [order_id, item_id, title, time]
      );
    });

    console.log(
      'REPLICA SYNCHRONIZED'
    );

    return res.json({
      message: 'Order synchronized',
      order_id
    });

  } catch (err) {
    console.error('Synchronization error:', err.message);

    return res.status(err.status || 500).json({
      error: err.message
    });
  }
});

// Retrieve orders for replication testing
app.get('/orders', async (req, res) => {
  try {
    const orders = await all(
      'SELECT * FROM orders ORDER BY order_id'
    );

    return res.json(orders);

  } catch (err) {
    return res.status(500).json({
      error: err.message
    });
  }
});

// Service health endpoint
app.get('/health', (req, res) => {
  res.status(replicationFailed ? 503 : 200).json({
    service: 'order',
    role: IS_SECONDARY ? 'secondary' : 'primary',
    port: PORT,
    replicationFailed
  });
});

// Start service after database initialization
initializeDatabase()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(
        `Order service running on port ${PORT}`
      );

      console.log(
        `Role: ${IS_SECONDARY ? 'SECONDARY' : 'PRIMARY'}`
      );
    });
  })
  .catch((err) => {
    console.error('Database initialization failed:', err);
    process.exit(1);
  });
