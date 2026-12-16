# Bazar Bookstore - Lab 2 System Design Document

## 1. Introduction

Distributed Systems Lab 2 extends the original Bazar Bookstore application by introducing caching, replication, load balancing, and cache consistency mechanisms.

The main objectives are to improve query performance, distribute requests across service replicas, and maintain consistent catalog information after inventory and price updates.

The implementation continues to use Node.js, Express.js, Axios, SQLite, and REST APIs.

## 2. System Architecture

The Lab 2 architecture is designed to consist of five service instances:

| Service | Host Port | Responsibility |
|---|---|---|
| Frontend | 5000 | Client requests, caching, and load balancing |
| Catalog 1 | 5001 | Primary catalog replica |
| Catalog 2 | 5003 | Secondary catalog replica |
| Order 1 | 5002 | Order service instance |
| Order 2 | 5004 | Order service instance |

Each catalog replica maintains a separate SQLite database. The Frontend communicates with backend replicas using HTTP REST requests.

The Frontend and both Catalog replicas were implemented and tested locally. Order replication and full system integration are pending.

## 3. Catalog Extension

Three new books were added to the original catalog:

| ID | Title | Initial Quantity | Price |
|---|---|---|---|
| 5 | How to finish Project 3 on time | 5 | 45 |
| 6 | Why theory classes are so hard. | 5 | 35 |
| 7 | Spring in the Pioneer Valley | 5 | 25 |

The catalog now contains seven predefined books. Each catalog replica maintains its own persistent database.

## 4. Frontend Caching

The Frontend implements an in-memory cache using a JavaScript Map. The cache stores responses to book information requests through GET /info/:id.

When a request arrives, the Frontend checks whether the requested book exists in the cache.

- Cache Hit: The cached response is returned without contacting a Catalog replica.
- Cache Miss: The request is forwarded to a Catalog replica, and the returned information is stored in the cache.
- Cache Invalidation: Cached information is removed when the corresponding book is updated.

The cache has a maximum capacity of 10 entries and uses the Least Recently Used (LRU) replacement policy.

Caching can be enabled or disabled through the CACHE_ENABLED environment variable.

Search and purchase requests are not cached.

The Frontend maintains statistics for cache hits, misses, evictions, invalidations, cache size, and hit rate.

## 5. Load Balancing

The Frontend implements Round Robin load balancing to distribute backend requests across replicas.

Catalog requests that require backend communication are distributed between Catalog 1 and Catalog 2.

The Frontend also supports distributing purchase requests across configured Order replicas.

Cache hits do not require backend communication.

During local testing, four consecutive uncached information requests were distributed equally between the two Catalog replicas.

## 6. Catalog Replication

Catalog replication follows a Primary-Secondary architecture.

Catalog 1 acts as the Primary replica and coordinates write operations. Catalog 2 acts as the Secondary replica.

When an update request reaches the Secondary replica, it forwards the request to the Primary.

The Primary processes updates using a serialized write queue, preventing multiple catalog updates from interfering with each other.

After updating its local database, the Primary sends the updated quantity and price to the Secondary replica through an internal synchronization endpoint.

The update is acknowledged successfully after the required synchronization and cache invalidation steps complete.

## 7. Cache Consistency

The system uses a server-push invalidation mechanism to prevent the Frontend from serving outdated cached information.

The update protocol follows these steps:

1. The Primary receives an update request.
2. The Primary sends an invalidation request to the Frontend.
3. The Frontend removes the affected cache entry and marks the item as undergoing an update.
4. The Primary updates its local database.
5. The Primary synchronizes the updated information with the Secondary.
6. The Primary notifies the Frontend that the update is complete.
7. Subsequent Frontend information requests retrieve the updated value.

The Frontend tracks pending writes and cache versions to prevent stale responses from being inserted into the cache during an update.

This protocol is designed to maintain cache consistency during normal operation. Full consistency guarantees under server failures have not been established.

## 8. Concurrent Request Handling

The Primary Catalog replica serializes write requests to prevent lost inventory updates.

Two independent background update requests were submitted to different Catalog replicas during testing.

The initial quantity was 4. Both requests successfully decreased the quantity by one, resulting in a final quantity of 2 in both Catalog databases and the Frontend response.

No lost update was observed in this test.

## 9. Testing Results

The following tests were completed successfully using local Node.js processes and PowerShell:

| Test | Result |
|---|---|
| Cache Hit and Miss | Passed |
| Cache Invalidation | Passed |
| Catalog Replication | Passed |
| Round Robin Load Balancing | Passed |
| Concurrent Inventory Updates | Passed |

Detailed results are provided in LAB2_OUTPUT.txt.

## 10. Deployment

The Docker Compose configuration defines one Frontend instance, two Catalog replicas, and two Order instances.

Separate named volumes are configured for the databases of the backend instances.

Environment variables configure replica addresses, database paths, service ports, and caching behavior.

Local testing was performed without Docker. Docker deployment must be verified after the remaining Order service implementation is integrated.

## 11. Limitations and Remaining Work

- Order replication and full purchase integration require additional testing.
- Performance measurements with and without caching remain pending.
- Cache invalidation overhead and subsequent cache miss latency remain to be measured.
- Automatic replica recovery after failures is not implemented.
- LRU eviction behavior has not been experimentally verified.
- Docker deployment has not yet been tested for Lab 2.

## 12. Conclusion

The implemented Frontend and Catalog components demonstrate in-memory caching, Round Robin load balancing, Primary-Secondary replication, server-push cache invalidation, and serialized inventory updates.

Local functional tests confirmed successful cache hits and misses, consistent catalog updates, cache invalidation, balanced request distribution, and correct inventory results for the tested concurrent update scenario.