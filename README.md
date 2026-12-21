# Food Delivery Tracker — Level 19 JPA Hibernate SQL Connect

A production-ready **Java 21**, **Maven**, and **Spring Boot 3.4.3** relational persistence project using **Hibernate 6**, **Spring Data JPA**, and an **H2** database to batch-seed, search, filter, aggregate, and paginate **35,000** food delivery orders with `System.nanoTime()` telemetry, strict upfront validation, and non-crashing global exception handling.

---

## 1. Quick Start (`run.sh`)

```bash
chmod +x run.sh

# Clean build, run all JUnit 5 tests (incl. 35,000-record benchmark), and launch the API
./run.sh

# Run build + JUnit 5 verification suite only
./run.sh --test-only

# Build and run without executing tests
./run.sh --skip-tests
```

Once running on port `8080` (override with `PORT=9090 ./run.sh`), the `dev` profile automatically seeds 35,000 deterministic records in 70 JDBC batches of 500 rows.

---

## 2. Project Structure

```text
pom.xml
run.sh
.github/workflows/ci.yml
src/
  main/
    resources/
      application.properties          # H2 datasource, batch size (500), dataset (35,000), budgets
      application-dev.properties      # Enables startup seeding & Hibernate statistics
    java/com/fooddelivery/tracker/
      FoodDeliveryTrackerApplication.java
      config/
        TrackerProperties.java        # @ConfigurationProperties + @Validated
        StartupDataSeeder.java        # Conditional ApplicationRunner
      domain/
        DeliveryOrderEntity.java      # @Entity with SEQUENCE(allocationSize=500) & indexes
        OrderStatus.java              # Lifecycle enum
      repository/
        DeliveryOrderRepository.java  # Custom parameterized @Query JPQL + projections
        OrderSummaryProjection.java   # Closed interface projection
        StatusMetricProjection.java   # GROUP BY status projection
        ZoneMetricProjection.java     # GROUP BY zone projection
      dto/
        ApiDtos.java                  # Java 21 record DTOs + TimingMetrics
      exception/
        GlobalExceptionHandler.java   # @RestControllerAdvice safe JSON errors
        InvalidRequestException.java
        ResourceNotFoundException.java
      service/
        OrderQueryValidator.java      # Bounds, control-char, and sort allowlist validation
        DeliveryOrderService.java     # Batch seeding + System.nanoTime() measured operations
      web/
        DeliveryOrderController.java  # REST API
  test/java/com/fooddelivery/tracker/
    EmptyDatabaseBehaviorTest.java
    BatchPersistenceAndJpqlTest.java
    DeliveryOrderBenchmarkTest.java
    InputValidationAndErrorHandlingTest.java
    TrackerPropertiesValidationTest.java
```

---

## 3. Configuration (`application.properties` -> `TrackerProperties`)

All operational limits and budgets are bound and validated at startup via `@ConfigurationProperties(prefix = "app.tracker")` and `@Validated`:

| Property | Default | Validation | Purpose |
| --- | ---: | --- | --- |
| `spring.datasource.url` | `jdbc:h2:mem:fooddelivery;...;MODE=PostgreSQL` | Env override `DB_URL` | H2 relational DB in PostgreSQL compatibility mode |
| `spring.jpa.open-in-view` | `false` | — | Prevents lazy loading / open DB connections in view layer |
| `app.tracker.batch-size` | `500` | `1..5000` | Drives Hibernate `jdbc.batch_size` and flush/clear interval |
| `app.tracker.dataset-size` | `35000` | `1..200000` | Default deterministic record count seeded |
| `app.tracker.max-query-length` | `80` | `1..255` | Upper bound on `q` search term length |
| `app.tracker.max-page-size` | `100` | `1..500` | Upper bound on `size` pagination parameter |
| `app.tracker.default-page-size` | `25` | `1..100` | Default page size when omitted |
| `app.tracker.seed-on-startup` | `false` (`true` in `dev`) | Boolean | Keeps automated empty-DB tests deterministic |
| `app.tracker.performance-budgets.seed-max-ms` | `15000` | `100..120000` | Max allowed time for 35,000-row batch seed |
| `app.tracker.performance-budgets.search-max-ms` | `250` | `10..10000` | Max allowed time for parameterized `LIKE` search |
| `app.tracker.performance-budgets.filter-max-ms` | `200` | `10..10000` | Max allowed time for indexed filter + page |
| `app.tracker.performance-budgets.page-max-ms` | `150` | `10..10000` | Max allowed time for unfiltered pagination |
| `app.tracker.performance-budgets.aggregation-max-ms` | `200` | `10..10000` | Max allowed time for `GROUP BY` projections |
| `app.tracker.performance-budgets.lookup-max-ms` | `100` | `5..5000` | Max allowed time for unique `order_code` lookup |

---

## 4. Key JPA & Hibernate Design Notes

1. **Why `SEQUENCE` instead of `IDENTITY`**: Hibernate 6 silently disables JDBC insert batching when primary keys use `GenerationType.IDENTITY` because the database must execute each `INSERT` immediately to return generated keys. `DeliveryOrderEntity` uses `GenerationType.SEQUENCE` with `allocationSize = 500`, matching `hibernate.jdbc.batch_size=500`. Hibernate fetches 500 IDs in one round-trip and flushes 500-row JDBC batches.
2. **Persistence context memory control**: During the 35,000-row seed, `DeliveryOrderService.seedDataset` calls `entityManager.flush()` and `entityManager.clear()` every 500 entities. Without clearing the first-level cache, Hibernate dirty-checking grows quadratically and risks `OutOfMemoryError`.
3. **Closed interface projections (`OrderSummaryProjection`)**: Read paths select explicit scalar columns into closed Spring Data projections rather than hydrating managed `@Entity` instances with snapshot copies, lowering heap churn and JDBC transfer overhead.
4. **Avoiding H2/Hibernate 6 null-parameter ambiguity**: In `DeliveryOrderRepository.findProjectedSummariesByFilters`, boolean flags (`:hasQuery`, `:hasZone`) guard `CONCAT('%', :query, '%')` so `null` strings are never passed into `LOWER(CONCAT(...))`, preventing type-inference errors on H2 and PostgreSQL.
5. **Deterministic tie-broken pagination**: `OrderQueryValidator` appends `.and(Sort.by(ASC, "id"))` to every user sort so rows with identical timestamps or prices never duplicate or vanish across page boundaries.
6. **Strategic indexes**: Declared on `delivery_orders` for `order_code` (unique), `status`, `zone`, `placed_at`, `(status, zone)`, and `total_amount`.
7. **`spring.jpa.open-in-view=false`**: Forces explicit transactional boundaries in `DeliveryOrderService` and prevents connection pool starvation during JSON serialization.

---

## 5. Performance Budgets & Measured Timings

> **Note on benchmark environment**: Java 21 and Maven were not installed in the browser preview sandbox where this project was generated, so JVM/H2 timings are **not** fabricated below. Run `./run.sh --test-only` locally (or push to GitHub Actions) to execute `DeliveryOrderBenchmarkTest` and record your exact hardware numbers from Surefire logs.

| Operation (35,000 rows in H2) | Enforced Budget (`application.properties`) | Your Measured JVM Timing (`System.nanoTime()`) |
| --- | ---: | --- |
| Batch seed (`35,000` rows, `70` batches × `500`) | `<= 15,000 ms` | Run `./run.sh --test-only` to measure |
| Deep pagination (`page=100, size=25`) | `<= 150 ms` | Run `./run.sh --test-only` to measure |
| Multi-filter query (`status` + `zone` + price range) | `<= 200 ms` | Run `./run.sh --test-only` to measure |
| Parameterized `LIKE` search (`q=Saffron`) | `<= 250 ms` | Run `./run.sh --test-only` to measure |
| Unique point lookup (`ORD-034999`) | `<= 100 ms` | Run `./run.sh --test-only` to measure |
| `GROUP BY status` aggregation | `<= 200 ms` | Run `./run.sh --test-only` to measure |
| `GROUP BY zone` aggregation | `<= 200 ms` | Run `./run.sh --test-only` to measure |

The companion interactive web workbench on port `3000` includes an in-memory 35,000-row Node.js replica whose live `hrtime.bigint()` timings are explicitly labeled as sandbox explorer measurements.

---

## 6. Security Check (SQL Injection & Hardening)

- **Parameterized JPQL everywhere**: Every `@Query` in `DeliveryOrderRepository` uses named bind parameters (`:query`, `:status`, `:zone`, `:minAmount`, `:maxAmount`, `:orderCode`, `:minEtaMinutes`). Zero string concatenation or dynamic query assembly is performed with caller input.
- **Dynamic `ORDER BY` allowlist**: Because SQL/JPQL cannot bind column names as parameters, `OrderQueryValidator.ALLOWED_SORT_FIELDS` strictly allowlists the 9 permitted fields (`placedAt`, `totalAmount`, `etaMinutes`, `orderCode`, `customerName`, `restaurantName`, `zone`, `status`, `distanceKm`) and restricts `sortDir` to `asc` or `desc`. Injection payloads like `id; DROP TABLE delivery_orders` fail fast with HTTP `400`.
- **Upfront input validation**: Control characters, null bytes, oversized queries (`> 80` chars), negative/excessive pagination (`page < 0`, `size > 100`), inverted amount ranges (`minAmount > maxAmount`), invalid `orderCode` patterns, and excessive seed counts are rejected before Hibernate executes a query.
- **Non-crashing sanitized error handling**: `GlobalExceptionHandler` (`@RestControllerAdvice`) maps all validation, type mismatch, 404, `DataAccessException`, and unexpected exceptions to structured `ApiErrorResponse` JSON with a correlation `traceId`. `server.error.include-stacktrace=never` prevents leaking SQL statements, entity names, or stack traces.
- **Minimal credential & attack surface**: Database URL/username/password accept environment overrides (`DB_URL`, `DB_USERNAME`, `DB_PASSWORD`), no credentials are hardcoded, and `spring.h2.console.enabled=false` keeps the H2 web console disabled by default.

---

## 7. Trade-Offs Report

| Decision | Benefit | Trade-Off / Mitigation |
| --- | --- | --- |
| **H2 in-memory (`MODE=PostgreSQL`)** | Zero external setup; fast repeatable CI runs | Ephemeral across restarts and slightly different query planner from PostgreSQL. Swap `DB_URL` and add PostgreSQL driver for production durability. |
| **`SEQUENCE (allocationSize=500)`** | Unlocks true JDBC insert batching in Hibernate 6 | Possible small ID gaps if transactions roll back or restart mid-allocation (normal and harmless for surrogate keys). |
| **Offset pagination (`Page<T>`)** | Supports random page jumps and `totalElements` counts | Degrades linearly at very high offsets (`OFFSET 30000`) and executes a `COUNT` query. For infinite feeds at millions of rows, migrate to keyset (cursor) pagination on `(placed_at, id)`. |
| **`LIKE '%term%'` search** | Simple, zero-extension multi-column substring search | Leading wildcard prevents B-tree index usage and triggers table scans. At >250k rows, introduce PostgreSQL `pg_trgm` GIN indexes or a dedicated search index. |
| **Closed interface projections** | Fast read paths and smaller heap footprint | Read-only proxies cannot be mutated and saved directly; mutations load the entity explicitly. |
| **`open-in-view=false`** | Predictable transaction lifetime and healthier Hikari pool | Lazy associations cannot be accessed in controllers; solved cleanly via projections and service-layer DTO mapping. |

---

## 8. REST API Examples

```bash
# Seed 35,000 rows in batches of 500
curl -X POST "http://localhost:8080/api/orders/seed?count=35000&replace=true"

# Search, filter, sort, and paginate
curl "http://localhost:8080/api/orders?q=Saffron&status=DELIVERED&zone=Downtown&page=0&size=25&sortBy=totalAmount&sortDir=desc"

# Unique order code lookup
curl "http://localhost:8080/api/orders/ORD-000042"

# Status and zone JPQL aggregations
curl "http://localhost:8080/api/orders/stats/status"
curl "http://localhost:8080/api/orders/stats/zones"

# Active delayed orders
curl "http://localhost:8080/api/orders/delayed?status=OUT_FOR_DELIVERY&minEtaMinutes=45&limit=20"

# Clear database (empty-DB verification)
curl -X DELETE "http://localhost:8080/api/orders"
```

---

## 9. Continuous Integration

`.github/workflows/ci.yml` runs on every `push` (`on: push`) using Temurin Java 21, caches Maven dependencies, runs `mvn -B --no-transfer-progress clean verify`, and archives `target/surefire-reports/`.
