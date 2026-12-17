# Lab 2 - Performance Evaluation

## 1. Experimental Environment

The Bazar Bookstore application was deployed using Docker Compose on Windows with five containers: one Frontend, two Catalog replicas, and two Order replicas.

Each backend replica maintains a separate persistent SQLite database.

## 2. Experimental Methodology

Response times were measured using PowerShell Measure-Command and REST HTTP requests. Each experiment consisted of 100 sequential measurements.

The initial query, purchase, and simulated invalidation experiments used book ID 5. The additional inventory update experiments used book ID 7.

The cache was populated before measuring cached queries. Before each purchase experiment, inventory was set to 500 units.

## 3. Performance Results

| Experiment | Iterations | Average Latency (ms) |
|---|---:|---:|
| Query With Cache | 100 | 1.677 |
| Query Without Cache | 100 | 5.831 |
| Purchase With Cache | 100 | 141.680 |
| Purchase Without Cache | 100 | 164.476 |
| Simulated Invalidation Overhead | 100 | 3.104 |
| Simulated Post-Invalidation Miss | 100 | 4.684 |
| Update With Cached Item | 100 | 83.313 |
| Update With Empty Cache | 100 | 84.716 |
| Actual Post-Invalidation Miss | 100 | 5.907 |

## 4. Query Performance

Caching reduced average query latency by approximately 71.24%.

The warmed-cache query experiment produced:

- Cache hits: 100
- Cache misses: 1
- Cache hit rate: 99.01%
- Evictions: 0

Repeated queries benefit from avoiding backend HTTP communication and database access.

## 5. Purchase Performance

Average purchase latency was 141.680 ms with caching enabled and 164.476 ms with caching disabled.

The observed latency reduction was approximately 13.86%.

Both Catalog replicas reported a final inventory of 400 units after each purchase experiment.

Purchase requests are never cached. Therefore, the observed difference cannot be attributed solely to caching.

## 6. Simulated Invalidation Overhead

The average simulated invalidation overhead was 3.104 ms.

The experiment measured the combined latency of two HTTP requests:

- POST /invalidate/5
- POST /invalidate/5/complete

No inventory modification was performed during this experiment.

The average latency of the subsequent cache miss was 4.684 ms.

## 7. Actual Inventory Update Experiments

An additional experiment measured actual inventory updates using book ID 7.

Each iteration performed the following operations:

1. Clear the Frontend cache.
2. Retrieve book 7 to populate the cache.
3. Update its quantity to 8 and measure the update latency.
4. Retrieve the updated book and measure the post-invalidation cache miss.
5. Clear the cache.
6. Restore the quantity to 5 and measure the update latency with an empty cache.

Each measurement category contained 100 samples.

The average update latency was 83.313 ms with a cached item and 84.716 ms with an empty cache.

The measured difference was approximately -1.402 ms, calculated using the unrounded averages. This small negative difference may reflect runtime variability and does not represent a negative invalidation cost.

Both update scenarios execute the invalidation and replication protocol. Consequently, their difference does not isolate the exact cost of cache consistency.

The average latency of the first lookup following an actual inventory update was 5.907 ms.

## 8. Cache Consistency Validation

Additional functional tests verified that:

- Cached inventory and price information was invalidated after an actual update.
- Both Catalog replicas returned the updated quantity and price.
- The next Frontend lookup produced a cache miss.
- Concurrent reads and writes completed with matching final inventory values.
- HTTP 503 responses prevented affected lookups from proceeding during detected updates.

These observations support the consistency protocol under the tested normal operating conditions. They do not establish strong consistency under every possible concurrent execution or failure scenario.

## 9. Performance Graphs

### Query Performance

![Query Performance](graphs/query_latency.png)

### Purchase Performance

![Purchase Performance](graphs/purchase_latency.png)

### Simulated Invalidation Performance

![Invalidation Performance](graphs/invalidation_latency.png)

### Actual Inventory Update Performance

![Inventory Update Performance](graphs/update_latency.png)

### Post-Invalidation Cache Miss

![Post-Invalidation Miss](graphs/post_invalidation_latency.png)

## 10. Limitations

- Measurements include HTTP and PowerShell client overhead.
- Each experiment was conducted in a single measurement session.
- Invalidation remains active when caching is disabled.
- Simulated invalidation measurements do not isolate the exact internal cost during actual inventory updates.
- The actual update experiments measure end-to-end update latency rather than isolated invalidation overhead.
- Purchase latency differences cannot be attributed solely to caching.
- Cache eviction was verified using a temporary capacity of three. One eviction was observed; the exact evicted item was not independently verified.
- Automatic failover and replica crash recovery were not evaluated.
- Inventory updates and order logging do not form a distributed atomic transaction.

## 11. Conclusion

In-memory caching substantially reduced repeated query latency. Primary-secondary replication maintained matching inventory and order records under the tested normal operating conditions.

Server-push invalidation successfully removed outdated cache entries following inventory and price updates. The subsequent lookup retrieved fresh information from a Catalog replica.

The experimental results demonstrate the benefits and tradeoffs of caching, replication, and consistency mechanisms in the Bazar Bookstore system.

## Additional LRU Eviction Validation

The LRU cache was tested using a temporary capacity of 3
and the request sequence 1, 2, 3, 1, 4.

| Metric | Observed result |
|---|---:|
| Cache hits | 1 |
| Cache misses | 4 |
| Evictions | 1 |
| Final cache size | 3 |
| Hit rate | 20% |

The eviction count and cache size matched expectations.
The exact evicted item was not independently verified.
The original capacity of 10 was restored after testing.
## Security Hardening and Benchmark Scope
The reported performance measurements were collected before the final security-hardening changes. They represent the original Lab 2 performance baseline.
Subsequent security improvements were validated through functional regression tests, including container startup, non-root execution, secondary catalog updates, replica consistency and successful purchases.
The complete performance benchmark was not repeated after security hardening. Therefore, no measured performance improvement is attributed to these security changes.
