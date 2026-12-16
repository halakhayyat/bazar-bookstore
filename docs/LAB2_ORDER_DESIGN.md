# Lab 2 - Order Service Design

## 1. Overview

The Order Service was extended to support two replicated service instances with separate persistent SQLite databases.

## 2. Architecture

- Order Primary: port 5002.
- Order Secondary: port 5004 on the host.
- Frontend distributes purchase requests using Round Robin.
- Each replica maintains its own SQLite database.

## 3. Replication Protocol

The system uses primary-secondary replication.

Purchase requests received by the secondary are forwarded to the primary.

The primary coordinates inventory updates, saves the order locally, and synchronizes the order with the secondary.

The same order ID and order information are maintained in both databases.

## 4. Purchase Workflow

1. The client sends a purchase request to Frontend.
2. Frontend selects an Order replica.
3. The secondary forwards the request to the primary when necessary.
4. Catalog performs an atomic inventory decrement.
5. Catalog coordinates cache invalidation and inventory replication.
6. The primary saves the order.
7. The order is replicated to the secondary.
8. A successful purchase response is returned.

## 5. Concurrent Requests

A serialized write queue coordinates purchase operations at the primary.

This prevents overlapping order writes from producing inconsistent order IDs during normal operation.

## 6. Database Persistence

Each Order replica uses a separate Docker volume.

- order-data
- order2-data

SQLite preserves order records after container restarts.

## 7. Docker Deployment

The complete system runs using five containers:

- Frontend
- Catalog Primary
- Catalog Secondary
- Order Primary
- Order Secondary

All five containers were successfully built and started.

## 8. Functional Testing

| Test | Result |
|---|---|
| Docker Deployment | Passed |
| Purchase Requests | Passed |
| Order Replication | Passed |
| Load Balancing | Passed |
| Concurrent Purchases | Passed |
| Catalog Replication | Passed |
| Cache Invalidation | Passed |
| Database Persistence | Passed |

After the concurrent purchase experiment, both Order replicas contained four matching orders.

After the persistence experiment, both replicas contained five matching orders, and both Catalog replicas reported zero remaining units for book ID 5.

## 9. Performance Evaluation

Performance experiments were conducted with caching enabled and disabled.

Detailed results are available in LAB2_PERFORMANCE.md and LAB2_PERFORMANCE.csv.

## 10. Limitations

- Automatic failover was not evaluated.
- Replica crash recovery was not evaluated.
- Inventory updates and order logging do not form a distributed atomic transaction.
- Parallel client requests do not guarantee identical arrival times.
- Successful replication tests do not establish consistency under all failure conditions.

## 11. Conclusion

The replicated Order Service successfully processed purchases, synchronized order records, and preserved database contents after container restarts under the tested conditions.
