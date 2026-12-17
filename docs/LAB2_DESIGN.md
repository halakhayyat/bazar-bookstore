# Bazar Bookstore - Lab 2 System Design

## 1. Introduction

Lab 2 extends the original distributed bookstore by introducing in-memory caching, service replication, load balancing, and cache consistency mechanisms.

The system uses Node.js, Express.js, Axios, SQLite, REST APIs, and Docker Compose.

The main objectives are to improve query performance, distribute requests across replicas, and maintain consistent inventory and order information.

## 2. System Architecture

The system consists of five service instances:

| Service | Host Port | Responsibility |
|---|---|---|
| Frontend | 5000 | Client requests, caching, and load balancing |
| Catalog Primary | 5001 | Inventory and catalog write coordination |
| Catalog Secondary | 5003 | Catalog replication and read requests |
| Order Primary | 5002 | Purchase processing and order coordination |
| Order Secondary | 5004 | Order replication and purchase forwarding |

The Frontend communicates with backend services through REST APIs. Each backend replica maintains a separate persistent SQLite database.

The catalog contains seven books, including the three new books required by Lab 2:

| ID | Title | Initial Quantity | Price |
|---|---|---:|---:|
| 5 | How to finish Project 3 on time | 5 | 45 |
| 6 | Why theory classes are so hard. | 5 | 35 |
| 7 | Spring in the Pioneer Valley | 5 | 25 |

## 3. Frontend Caching and Load Balancing

The Frontend uses a JavaScript Map as an in-memory cache for GET /info/:id requests.

A cache hit returns the stored information without contacting a backend replica. A cache miss retrieves information from a Catalog replica and stores the response.

The cache capacity is ten entries and the replacement policy is Least Recently Used (LRU).

Search and purchase requests are not cached.

Round Robin load balancing distributes uncached Catalog requests and purchase requests across their configured replicas.

Caching can be enabled or disabled through CACHE_ENABLED. Cache statistics include hits, misses, evictions, invalidations, size, and hit rate.

## 4. Catalog Replication and Cache Consistency

Catalog uses synchronous primary-secondary replication. Updates received by the secondary are forwarded to the primary.

The primary serializes writes using a write queue to prevent lost inventory updates.

The update protocol is:

1. Receive and validate the update request.
2. Notify the Frontend to invalidate the affected cache entry.
3. Mark the item as undergoing an update.
4. Update the primary SQLite database.
5. Synchronize the updated quantity and price with the secondary.
6. Notify the Frontend that the update is complete.
7. Return a successful response.

Pending-write tracking prevents affected Frontend lookups from proceeding during detected updates. Cache version tracking prevents outdated responses from being inserted into the cache.

The protocol prioritizes consistency over availability during updates. Affected requests may receive HTTP 503 and can be retried.

## 5. Order Replication and Purchase Workflow

The Order Service also uses synchronous primary-secondary replication.

Purchase requests received by the secondary are forwarded to the primary. A serialized write queue coordinates purchases.

The purchase workflow is:

1. The client sends a purchase request to the Frontend.
2. The Frontend selects an Order replica.
3. The Order primary requests an atomic inventory decrement.
4. Catalog invalidates cached information and replicates inventory.
5. The Order primary records the successful purchase.
6. The order is synchronized with the secondary.
7. A successful response is returned to the client.

Both Order replicas maintain matching order IDs and order information under normal operation.

Purchases of nonexistent or unavailable books are rejected without recording successful orders.

## 6. Concurrency and Persistence

Serialized write queues coordinate Catalog updates and Order purchases.

Concurrent inventory updates and purchases were tested successfully, with matching final inventory and order records across replicas.

Each backend replica uses its own Docker named volume:

- catalog-data
- catalog2-data
- order-data
- order2-data

Database persistence was verified after container restarts.

## 7. Design Tradeoffs

Caching reduces repeated query latency and backend communication, but introduces invalidation and consistency requirements.

Round Robin is simple and distributes requests without maintaining complex server-load information. However, it does not adapt to differences in replica workload.

Synchronous replication ensures that successful writes wait for replica synchronization, but increases write latency.

Primary-secondary replication simplifies write coordination, but makes the primary a potential bottleneck and single point of failure.

Serialized writes reduce concurrency-related conflicts at the cost of write throughput.

## 8. Testing and Performance

The complete five-container system was tested using PowerShell REST requests.

Functional tests covered:

- All seven books and topic searches.
- Cache hits, misses, and invalidation.
- Round Robin load balancing.
- Catalog and Order replication.
- Concurrent inventory updates and purchases.
- Concurrent reads and writes.
- Out-of-stock and nonexistent book handling.
- Database persistence and Docker deployment.

Average cached query latency was 1.677 ms compared with 5.831 ms without caching, representing approximately 71.24% lower latency.

Purchase latency, simulated invalidation overhead, actual inventory update latency, and post-invalidation cache misses were also measured.

Detailed results and graphs are provided in LAB2_PERFORMANCE.md. Functional test results are provided in LAB2_OUTPUT.txt.

## 9. Limitations and Future Improvements

Automatic failover and replica crash recovery are not implemented or fully evaluated.

The consistency protocol was validated under tested normal operating conditions. Direct backend reads and failure scenarios are not covered by a complete strong-consistency guarantee.

Inventory updates and order logging do not form a distributed atomic transaction.

Cache eviction was experimentally verified using a temporary capacity of three. The original capacity of ten was restored after testing.

Future improvements include automatic replica recovery, durable write coordination, distributed transaction handling, adaptive load balancing, and larger-scale performance testing.

## 10. Running the System

Docker Desktop with Linux containers is required for the provided deployment.

From the project root:

    docker compose -p bazar-lab2 up --build -d

Check the running services:

    docker compose -p bazar-lab2 ps

Stop the system while preserving database volumes:

    docker compose -p bazar-lab2 down

Additional API examples and configuration instructions are provided in README.md.

## 11. Conclusion

Lab 2 extends Bazar Bookstore with caching, replication, load balancing, and server-push cache invalidation.

The functional and performance experiments demonstrate improved repeated query latency and matching replicated data under the tested normal operating conditions.
## 12. Security Hardening and Design Decisions
SonarCloud was used to identify and address security and code-quality issues. Iterative improvements reduced the number of open issues from 20 to 3, then to 1, and finally to 0. The final Quality Gate passed with 0.0% code duplication.
All five Docker containers now execute as non-root users. Dependency installation uses lockfiles, npm ci, disabled automatic lifecycle scripts and explicit SQLite rebuilding. Express identification headers were disabled, logging was hardened, and Docker layers were optimized.
The remaining SSRF finding concerned forwarded catalog updates. A hardcoded allowlist of book identifiers was rejected because it would require source-code changes whenever books were added. A fixed internal REST endpoint, /internal/update, was selected instead. Book identifiers and update values are transmitted in the JSON body, while the configured destination remains fixed and redirects are disabled.
This approach preserves scalability, the existing external REST interface, serialized writes, synchronous replication and cache invalidation.
Regression testing confirmed successful secondary updates, matching catalog values and successful purchases after the changes.
Static analysis is not a complete security audit. Inter-service authentication and automated code coverage were not implemented.
