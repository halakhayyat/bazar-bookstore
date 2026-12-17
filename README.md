# Bazar Bookstore - Distributed Systems Lab 2

## Project Overview

A distributed bookstore extending Lab 1 with caching, replication, load balancing, and cache consistency mechanisms.

## Implemented Features

- Seven predefined books.
- Frontend in-memory LRU cache.
- Round Robin load balancing.
- Two Catalog replicas.
- Two Order replicas.
- Synchronous primary-secondary replication.
- Server-push cache invalidation before inventory updates.
- Concurrent purchase and inventory update handling.
- Persistent SQLite databases.
- REST APIs and Docker Compose deployment.

## Technologies

- Node.js
- Express.js
- Axios
- SQLite
- Docker
- Docker Compose

## Service Ports

| Service | Host Port |
|---|---|
| Frontend | 5000 |
| Catalog Primary | 5001 |
| Catalog Secondary | 5003 |
| Order Primary | 5002 |
| Order Secondary | 5004 |

## Architecture

    Client
      |
    Frontend (Cache + Round Robin)
      |
      +-- Catalog Primary <--> Catalog Secondary
      |
      +-- Order Primary <--> Order Secondary

Catalog coordinates inventory updates and sends cache invalidation notifications to the Frontend.

Each backend replica maintains a separate SQLite database.

## Running the System

Requirements: Docker Desktop with Linux containers enabled.

From the project root:

    docker compose -p bazar-lab2 up --build -d

Check the services:

    docker compose -p bazar-lab2 ps

View service logs:

    docker compose -p bazar-lab2 logs

Stop the services:

    docker compose -p bazar-lab2 down

Do not use the -v option unless you intend to delete the stored database volumes.

## API Endpoints

### Frontend

| Method | Endpoint | Description |
|---|---|---|
| GET | /search/:topic | Search books |
| GET | /info/:id | Retrieve book information |
| POST | /purchase/:id | Purchase a book |
| GET | /stats | Retrieve cache statistics |
| GET | /cache | Inspect cached entries |
| DELETE | /cache | Clear cached entries |

### Catalog

| Method | Endpoint | Description |
|---|---|---|
| GET | /search/:topic | Search books |
| GET | /info/:id | Retrieve book information |
| GET | /query/:id | Retrieve full book record |
| PUT | /update/:id | Update inventory or price |

### Order

| Method | Endpoint | Description |
|---|---|---|
| GET | /orders | Retrieve order records |

## Example Requests

PowerShell examples:

    Invoke-RestMethod "http://localhost:5000/search/distributed%20systems"

    Invoke-RestMethod http://localhost:5000/info/5

    Invoke-RestMethod -Method Post http://localhost:5000/purchase/5

    Invoke-RestMethod http://localhost:5000/stats

## Cache Configuration

The CACHE_ENABLED environment variable in docker-compose.yml controls caching.

Set CACHE_ENABLED to "true" or "false", then recreate the Frontend:

    docker compose -p bazar-lab2 up -d --force-recreate frontend

Cache invalidation remains active when caching is disabled.

## Performance Results

Each measurement category contains 100 samples.

| Experiment | Average Latency (ms) |
|---|---:|
| Query With Cache | 1.677 |
| Query Without Cache | 5.831 |
| Purchase With Cache | 141.680 |
| Purchase Without Cache | 164.476 |
| Simulated Invalidation Overhead | 3.104 |
| Simulated Post-Invalidation Miss | 4.684 |
| Update With Cached Item | 83.313 |
| Update With Empty Cache | 84.716 |
| Actual Post-Invalidation Miss | 5.907 |

Caching reduced average repeated query latency by approximately 71.24%.

Purchase latency differences cannot be attributed solely to caching.

## Performance Graphs

![Query Latency](docs/graphs/query_latency.png)

![Purchase Latency](docs/graphs/purchase_latency.png)

![Simulated Invalidation Performance](docs/graphs/invalidation_latency.png)

![Actual Inventory Update Latency](docs/graphs/update_latency.png)

![Post-Invalidation Miss Latency](docs/graphs/post_invalidation_latency.png)

## Regenerating Graphs

    python -m pip install matplotlib
    python docs/generate_graphs.py

## Documentation

### Lab 2

- [System Design](docs/LAB2_DESIGN.md)
- [Detailed Order Design](docs/LAB2_ORDER_DESIGN.md)
- [Functional Test Output](docs/LAB2_OUTPUT.txt)
- [Performance Evaluation](docs/LAB2_PERFORMANCE.md)
- [Performance Results CSV](docs/LAB2_PERFORMANCE.csv)

### Lab 1

- [Original Design](docs/DESIGN.md)
- [Original Output](docs/OUTPUT.txt)
- [Service Logs](docs/SERVICE_LOGS.txt)

## Limitations

- Automatic failover and replica crash recovery were not evaluated.
- Cache eviction was tested successfully using a temporary capacity of three, then the original capacity of ten was restored.
- Inventory updates and order logging do not form a distributed atomic transaction.
- Performance measurements include HTTP and client overhead.
- Consistency was validated under tested normal operating conditions, not all possible failures.

## Additional Enhancements (Potential Bonus Features)

Beyond the core Lab 2 requirements, the project includes:

- Bounded in-memory cache with a capacity of ten entries.
- Least Recently Used (LRU) cache replacement policy.
- Experimental cache eviction validation using a temporary capacity of three.
- Cache monitoring API with hits, misses, evictions, invalidations, and hit rate.
- Configurable caching through CACHE_ENABLED.
- Pending-write tracking and cache version tracking to prevent stale cached responses.
- Docker Compose deployment with five service instances and separate persistent database volumes.
- Extended concurrency, persistence, and error-handling tests.
- Additional performance measurements and five generated performance graphs.
- Successful deployment and functional testing from a clean GitHub clone.

These enhancements are documented in the system design,
performance evaluation, and functional test results.
## Security and Code Quality Improvements
The project underwent iterative static analysis using SonarCloud.
| Analysis stage | Open issues | Quality Gate |
|---|---:|---|
| Initial analysis | 20 | Failed |
| First improvement | 3 | Failed |
| Second improvement | 1 | Failed |
| Final analysis | 0 | Passed |
Final results on December 17, 2026:
- Zero open security issues.
- Zero open issues overall.
- Zero code duplication (0.0%).
- All Quality Gate conditions passed.
- All five containers run as non-root users.
### Security Engineering Decisions
- Reproducible dependency installation using npm ci and lockfiles.
- Disabled automatic npm lifecycle scripts during installation.
- Explicit rebuilding of the required SQLite dependency.
- Non-root Docker execution following least privilege.
- Disabled Express X-Powered-By headers.
- Reduced exposure to log injection.
- Optimized Docker build layers.
- Fixed internal request destination with redirects disabled.
- Dynamic book identifiers transmitted through JSON rather than URLs for forwarded catalog updates.
A hardcoded list of book identifiers was considered but rejected because it would restrict scalability. The fixed internal endpoint preserves support for new books without source-code changes.
The existing REST API, cache invalidation, write serialization and synchronous replication were preserved.
SonarCloud: https://sonarcloud.io/project/overview?id=halakhayyat_bazar-bookstore
The successful static analysis does not guarantee complete security. Inter-service authentication and automated code coverage remain outside the implemented scope.
