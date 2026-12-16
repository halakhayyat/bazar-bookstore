
# Bazar Bookstore - Distributed Systems Lab 1

## Project Overview

A distributed bookstore implemented using three independent Node.js microservices, Docker containers, and SQLite databases.

## Services

| Service | Port | Responsibility |
|---------|------|----------------|
| Frontend | 5000 | Handles client search, info, and purchase requests |
| Catalog | 5001 | Manages book information, prices, and inventory |
| Order | 5002 | Processes purchases and records orders |

## Architecture

Client -> Frontend -> Catalog (search/info)

Client -> Frontend -> Order -> Catalog (purchase)

## Technologies

- Node.js
- Express.js
- SQLite
- Axios
- Docker
- Docker Compose

## How to Run

Requirements: Docker Desktop with Linux containers enabled.

From the project root:

```bash
docker compose up -d --build
```

Check services:

```bash
docker compose ps
```

## API Endpoints

### Frontend

- GET /search/:topic
- GET /info/:id
- POST /purchase/:id

### Catalog

- GET /search/:topic
- GET /info/:id
- GET /query/:id
- PUT /update/:id

## Example Requests

Search:

```bash
curl "http://localhost:5000/search/distributed%20systems"
```

Book information:

```bash
curl "http://localhost:5000/info/1"
```

Purchase:

```bash
curl -X POST "http://localhost:5000/purchase/1"
```

## Persistence

Catalog and Order use SQLite databases stored in Docker named volumes.

## Testing

The following tests were completed successfully:

- Search books by topic
- Retrieve book information
- Purchase a book
- Verify inventory decrement
- Reject purchases of nonexistent books
- Reject updates causing negative inventory
- Verify catalog data persists after container restart

## Stop Services

```bash
docker compose down
```

Do not use `docker compose down -v` unless you intend to delete stored database volumes.

---

## Lab 2 - Caching and Replication

### Implemented Features

- Frontend in-memory LRU caching.
- Round Robin load balancing.
- Two Catalog replicas.
- Two Order replicas.
- Primary-secondary replication.
- Server-push cache invalidation.
- Concurrent purchase handling.
- Persistent SQLite databases.
- Docker deployment with five containers.

### Running the System

    docker compose -p bazar-lab2 up --build -d

### Service Ports

| Service | Host Port |
|---|---|
| Frontend | 5000 |
| Catalog Primary | 5001 |
| Catalog Secondary | 5003 |
| Order Primary | 5002 |
| Order Secondary | 5004 |

### Documentation

- [Lab 2 Design](docs/LAB2_DESIGN.md)
- [Order Service Design](docs/LAB2_ORDER_DESIGN.md)
- [Functional Test Output](docs/LAB2_OUTPUT.txt)
- [Performance Evaluation](docs/LAB2_PERFORMANCE.md)
- [Performance Results CSV](docs/LAB2_PERFORMANCE.csv)

### Performance Results

| Experiment | With Cache | Without Cache |
|---|---:|---:|
| Query Latency | 1.677 ms | 5.831 ms |
| Purchase Latency | 141.680 ms | 164.476 ms |

Average simulated invalidation overhead: 3.104 ms.

Average post-invalidation miss latency: 4.684 ms.

### Performance Graphs

![Query Latency](docs/graphs/query_latency.png)

![Purchase Latency](docs/graphs/purchase_latency.png)

![Invalidation Performance](docs/graphs/invalidation_latency.png)

### Regenerating Graphs

    python -m pip install matplotlib
    python docs/generate_graphs.py

### Limitations

Automatic failover and replica crash recovery were not evaluated.
Performance results represent a single measurement session.
Invalidation overhead was measured using simulated HTTP requests.
Purchase latency differences cannot be attributed solely to caching.
