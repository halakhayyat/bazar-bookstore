
const express = require('express');
const axios = require('axios');

const app = express();
app.disable('x-powered-by');
app.use(express.json());

// Backend replicas
const CATALOG_REPLICAS = (
  process.env.CATALOG_REPLICAS ||
  process.env.CATALOG_URL ||
  'http://localhost:5001'
).split(',').map(url => url.trim());

const ORDER_REPLICAS = (
  process.env.ORDER_REPLICAS ||
  process.env.ORDER_URL ||
  'http://localhost:5002'
).split(',').map(url => url.trim());

let catalogIndex = 0;
let orderIndex = 0;

// Round Robin
function getNextCatalogReplica() {
  const replica = CATALOG_REPLICAS[catalogIndex];
  catalogIndex = (catalogIndex + 1) % CATALOG_REPLICAS.length;
  return replica;
}

function getNextOrderReplica() {
  const replica = ORDER_REPLICAS[orderIndex];
  orderIndex = (orderIndex + 1) % ORDER_REPLICAS.length;
  return replica;
}

// LRU Cache
const cache = new Map();
const CACHE_SIZE = 10;
const CACHE_ENABLED = process.env.CACHE_ENABLED !== 'false';

const stats = {
  hits: 0,
  misses: 0,
  evictions: 0,
  invalidations: 0
};

const pendingWrites = new Map();
let cacheVersion = 0;

function getCached(key) {
  if (!cache.has(key)) return undefined;

  const value = cache.get(key);
  cache.delete(key);
  cache.set(key, value);

  return value;
}

function setCached(key, value) {
  cache.delete(key);

  if (cache.size >= CACHE_SIZE) {
    cache.delete(cache.keys().next().value);
    stats.evictions++;
  }

  cache.set(key, value);
}

function handleError(err, res) {
  res.status(err.response?.status || 500).json(
    err.response?.data || { error: 'Service error' }
  );
}

// Search books
app.get('/search/:topic', async (req, res) => {
  try {
    const replica = getNextCatalogReplica();
    const topic = encodeURIComponent(req.params.topic);

    console.log(`Search forwarded to ${replica}`);

    const result = await axios.get(
      `${replica}/search/${topic}`
    );

    res.json(result.data);
  } catch (err) {
    handleError(err, res);
  }
});

// Lookup book information
app.get('/info/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        error: 'Invalid item id'
      });
    }

    if (pendingWrites.has(id)) {
      return res.status(503).json({
        error: 'Book update in progress. Retry lookup.'
      });
    }

    const key = `info:${id}`;
    const version = cacheVersion;

    if (CACHE_ENABLED) {
      const cached = getCached(key);

      if (cached !== undefined) {
        stats.hits++;
        console.log(`CACHE HIT: ${key}`);
        return res.json(cached);
      }

      stats.misses++;
      console.log(`CACHE MISS: ${key}`);
    }

    const replica = getNextCatalogReplica();

    console.log(`Lookup forwarded to ${replica}`);

    const result = await axios.get(
      `${replica}/info/${id}`
    );

    if (version !== cacheVersion || pendingWrites.has(id)) {
      return res.status(503).json({
        error: 'Concurrent update. Retry lookup.'
      });
    }

    if (CACHE_ENABLED) {
      setCached(key, result.data);
    }

    res.json(result.data);
  } catch (err) {
    handleError(err, res);
  }
});

// Purchase books - never cached
app.post('/purchase/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        error: 'Invalid item id'
      });
    }

    const replica = getNextOrderReplica();

    console.log(`Purchase forwarded to ${replica}`);

    const result = await axios.post(
      `${replica}/purchase/${id}`
    );

    res.json(result.data);
  } catch (err) {
    handleError(err, res);
  }
});

// Server-push invalidation before database update
app.post('/invalidate/:id', (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      error: 'Invalid item id'
    });
  }

  cacheVersion++;
  cache.delete(`info:${id}`);

  pendingWrites.set(
    id, (pendingWrites.get(id) || 0) + 1
  );

  stats.invalidations++;

  console.log(`CACHE INVALIDATED: info:${id}`);

  res.json({ message: 'Cache invalidated', id });
});

// Called after catalog replicas finish updating
app.post('/invalidate/:id/complete', (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      error: 'Invalid item id'
    });
  }

  cacheVersion++;
  cache.delete(`info:${id}`);

  const count = pendingWrites.get(id) || 0;

  if (count <= 1) {
    pendingWrites.delete(id);
  } else {
    pendingWrites.set(id, count - 1);
  }

  res.json({ message: 'Update completed', id });
});

// Cache statistics
app.get('/stats', (req, res) => {
  const total = stats.hits + stats.misses;

  res.json({
    ...stats,
    enabled: CACHE_ENABLED,
    size: cache.size,
    capacity: CACHE_SIZE,
    hitRate: total ? stats.hits / total : 0
  });
});

// View cache
app.get('/cache', (req, res) => {
  res.json(Object.fromEntries(cache));
});

// Clear cache
app.delete('/cache', (req, res) => {
  cacheVersion++;
  cache.clear();

  res.json({
    message: 'Cache cleared successfully'
  });
});

app.listen(5000, '0.0.0.0', () => {
  console.log('Frontend running on port 5000');
  console.log(`Cache enabled: ${CACHE_ENABLED}`);
});
