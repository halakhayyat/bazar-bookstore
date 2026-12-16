# Lab 2 - Performance Evaluation

## 1. Experimental Environment

The application was deployed using Docker Compose on Windows with five containers: one Frontend, two Catalog replicas, and two Order replicas.

Each Catalog and Order replica uses a separate persistent SQLite database.

## 2. Methodology

Performance was measured using PowerShell Measure-Command and REST HTTP requests.

Each experiment consisted of 100 sequential iterations using book ID 5.

The cache was populated before measuring cached queries. Before each purchase experiment, stock was set to 500 units.

## 3. Performance Results

| Experiment | Iterations | Average Latency (ms) |
|---|---:|---:|
| Query With Cache | 100 | 1.677 |
| Query Without Cache | 100 | 5.831 |
| Purchase With Cache | 100 | 141.680 |
| Purchase Without Cache | 100 | 164.476 |
| Invalidation Overhead | 100 | 3.104 |
| Post-Invalidation Miss | 100 | 4.684 |

## 4. Query Performance

Caching reduced average query latency by 71.24%.

Cache statistics:
- Hits: 100
- Misses: 1
- Hit rate: 99.01%
- Evictions: 0

## 5. Purchase Performance

Average purchase latency was 141.680 ms with caching and 164.476 ms without caching.

The observed reduction was 13.86%.

Both Catalog replicas reported a final stock of 400 after each purchase experiment.

Purchases are not cached.

## 6. Invalidation Overhead

Average invalidation overhead was 3.104 ms.

The experiment measured two HTTP requests:
- POST /invalidate/5
- POST /invalidate/5/complete

No inventory modification was performed during this experiment.

## 7. Post-Invalidation Cache Miss

The average latency of the first query after invalidation was 4.684 ms.

The Frontend retrieves fresh information from Catalog and repopulates the cache.

## 8. Performance Graphs

### Query Performance

![Query Performance](graphs/query_latency.png)

### Purchase Performance

![Purchase Performance](graphs/purchase_latency.png)

### Invalidation Performance

![Invalidation Performance](graphs/invalidation_latency.png)

## 9. Limitations

Measurements include HTTP and PowerShell client overhead.

Each experiment was performed in a single measurement session.

Invalidation measurements simulate the HTTP protocol rather than its exact internal cost during an inventory update.

Invalidation remains active when caching is disabled.

The observed purchase latency difference cannot be attributed solely to caching.

Replica failure recovery was not evaluated.

## 10. Conclusion

Caching improves repeated query performance. Replication maintains matching inventory and order records under the tested normal operating conditions.
