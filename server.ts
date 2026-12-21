import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const PROJECT_ROOT = path.resolve(process.cwd());

// Explicit allowlist of Java/Maven/Spring Boot project files exposed to the explorer & ZIP export.
// Prevents exposing .env, node_modules, or unrelated workspace internals.
const PROJECT_FILES: { path: string; category: string; language: string; description: string }[] = [
  { path: 'pom.xml', category: 'Build & CI', language: 'xml', description: 'Maven build configuration (Java 21, Spring Boot 3.4.3, JPA, H2, Validation)' },
  { path: 'run.sh', category: 'Build & CI', language: 'bash', description: 'One-command build, test, and run script' },
  { path: '.github/workflows/ci.yml', category: 'Build & CI', language: 'yaml', description: 'GitHub Actions pipeline triggered on every push' },
  { path: 'README.md', category: 'Documentation', language: 'markdown', description: 'Architecture notes, budgets, security check, and trade-offs report' },
  { path: 'src/main/resources/application.properties', category: 'Configuration', language: 'properties', description: 'H2 datasource, Hibernate JDBC batch size (500), limits, and budgets' },
  { path: 'src/main/resources/application-dev.properties', category: 'Configuration', language: 'properties', description: 'Local dev profile enabling startup seeding & Hibernate statistics' },
  { path: 'src/main/java/com/fooddelivery/tracker/FoodDeliveryTrackerApplication.java', category: 'Application', language: 'java', description: 'Spring Boot entry point with @EnableConfigurationProperties' },
  { path: 'src/main/java/com/fooddelivery/tracker/config/TrackerProperties.java', category: 'Configuration', language: 'java', description: '@Validated @ConfigurationProperties binding' },
  { path: 'src/main/java/com/fooddelivery/tracker/config/StartupDataSeeder.java', category: 'Configuration', language: 'java', description: 'Conditional ApplicationRunner for deterministic startup seeding' },
  { path: 'src/main/java/com/fooddelivery/tracker/domain/OrderStatus.java', category: 'Domain & JPA', language: 'java', description: 'Delivery order lifecycle enum' },
  { path: 'src/main/java/com/fooddelivery/tracker/domain/DeliveryOrderEntity.java', category: 'Domain & JPA', language: 'java', description: 'Hibernate entity with SEQUENCE(allocationSize=500) & indexes' },
  { path: 'src/main/java/com/fooddelivery/tracker/repository/OrderSummaryProjection.java', category: 'Repository & JPQL', language: 'java', description: 'Closed Spring Data JPA interface projection' },
  { path: 'src/main/java/com/fooddelivery/tracker/repository/StatusMetricProjection.java', category: 'Repository & JPQL', language: 'java', description: 'Projection for GROUP BY status aggregation' },
  { path: 'src/main/java/com/fooddelivery/tracker/repository/ZoneMetricProjection.java', category: 'Repository & JPQL', language: 'java', description: 'Projection for GROUP BY zone aggregation' },
  { path: 'src/main/java/com/fooddelivery/tracker/repository/DeliveryOrderRepository.java', category: 'Repository & JPQL', language: 'java', description: 'Parameterized custom @Query JPQL repository interface' },
  { path: 'src/main/java/com/fooddelivery/tracker/dto/ApiDtos.java', category: 'API & Validation', language: 'java', description: 'Java 21 record DTOs including TimingMetrics & ApiErrorResponse' },
  { path: 'src/main/java/com/fooddelivery/tracker/exception/InvalidRequestException.java', category: 'API & Validation', language: 'java', description: 'Structured 400 validation exception' },
  { path: 'src/main/java/com/fooddelivery/tracker/exception/ResourceNotFoundException.java', category: 'API & Validation', language: 'java', description: 'Structured 404 lookup exception' },
  { path: 'src/main/java/com/fooddelivery/tracker/exception/GlobalExceptionHandler.java', category: 'API & Validation', language: 'java', description: '@RestControllerAdvice non-crashing JSON error handler' },
  { path: 'src/main/java/com/fooddelivery/tracker/service/OrderQueryValidator.java', category: 'Service & Logic', language: 'java', description: 'Upfront input validation, bounds, and sortBy allowlist' },
  { path: 'src/main/java/com/fooddelivery/tracker/service/DeliveryOrderService.java', category: 'Service & Logic', language: 'java', description: 'Batch seeding (flush/clear every 500) & System.nanoTime() metrics' },
  { path: 'src/main/java/com/fooddelivery/tracker/web/DeliveryOrderController.java', category: 'API & Validation', language: 'java', description: 'REST endpoints for seed, query, filter, paginate, stats, and reset' },
  { path: 'src/test/java/com/fooddelivery/tracker/EmptyDatabaseBehaviorTest.java', category: 'JUnit 5 Tests', language: 'java', description: 'Empty database edge-case tests' },
  { path: 'src/test/java/com/fooddelivery/tracker/BatchPersistenceAndJpqlTest.java', category: 'JUnit 5 Tests', language: 'java', description: 'Batch flush, JPQL projection, and SQL injection tests' },
  { path: 'src/test/java/com/fooddelivery/tracker/DeliveryOrderBenchmarkTest.java', category: 'JUnit 5 Tests', language: 'java', description: '35,000-record System.nanoTime() performance budget test' },
  { path: 'src/test/java/com/fooddelivery/tracker/InputValidationAndErrorHandlingTest.java', category: 'JUnit 5 Tests', language: 'java', description: 'Null, wrong-type, oversized, out-of-bounds, and allowlist tests' },
  { path: 'src/test/java/com/fooddelivery/tracker/TrackerPropertiesValidationTest.java', category: 'JUnit 5 Tests', language: 'java', description: '@ConfigurationProperties binding and @Validated failure test' },
];

const ALLOWLIST_SET = new Set(PROJECT_FILES.map((f) => f.path));

// Mirror of TrackerProperties from src/main/resources/application.properties
const TRACKER_CONFIG = {
  batchSize: 500,
  datasetSize: 35000,
  maxQueryLength: 80,
  maxPageSize: 100,
  defaultPageSize: 25,
  seedOnStartup: false,
  seedMaxMs: 15000,
  searchMaxMs: 250,
  filterMaxMs: 200,
  pageMaxMs: 150,
  aggregationMaxMs: 200,
  lookupMaxMs: 100,
  allowedSortFields: [
    'placedAt',
    'totalAmount',
    'etaMinutes',
    'orderCode',
    'customerName',
    'restaurantName',
    'zone',
    'status',
    'distanceKm',
  ],
  allowedStatuses: ['PLACED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'],
  availableZones: [
    'Downtown',
    'Midtown',
    'Harborfront',
    'Westside',
    'University District',
    'Eastwood',
    'Northgate',
    'Riverside',
  ],
};

type OrderStatus = 'PLACED' | 'PREPARING' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED';

interface DeliveryOrderRecord {
  id: number;
  orderCode: string;
  customerName: string;
  restaurantName: string;
  courierName: string;
  zone: string;
  status: OrderStatus;
  itemCount: number;
  totalAmount: number;
  deliveryFee: number;
  distanceKm: number;
  etaMinutes: number;
  placedAt: string;
  placedAtMs: number;
  deliveredAt: string | null;
}

const RESTAURANTS = [
  'Saffron Hearth',
  'Copper Kettle Ramen',
  'Bayside Tacos',
  'Cedar Wood Pizza',
  'Noodle Republic',
  'Olive & Grain',
  'Harbor Poke Co',
  'Amber Dumpling House',
  'Oak Street Burgers',
  'Verde Bowl Bar',
  'Tamarind Kitchen',
  'Loom Bakery & Deli',
  'Bramble Pho',
  'Red Lantern Wok',
  'Mesa Grill',
];

const FIRST_NAMES = [
  'Maya', 'Liam', 'Priya', 'Noah', 'Sofia', 'Ethan', 'Chloe', 'Arjun',
  'Hannah', 'Mateo', 'Avery', 'Lucas', 'Zoe', 'Omar', 'Elena', 'Daniel',
  'Nadia', 'Julian', 'Keiko', 'Samir',
];

const LAST_NAMES = [
  'Patel', 'Rivera', 'Kim', 'Chen', 'Brooks', 'Nair', 'Gomez', 'Foster',
  'Bennett', 'Shah', 'Morgan', 'Alvarez', 'Takahashi', 'Reed', 'Haddad',
  'Walker', 'Diaz', 'Singh', 'Keller', 'Cho',
];

const BASE_MS = Date.parse('2025-03-19T12:00:00Z');
const MAX_AMOUNT = 10000;
const ORDER_CODE_PATTERN = /^[A-Za-z0-9-]{3,24}$/;

// Fast deterministic PRNG (Mulberry32) so explorer results are repeatable across reloads
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let ordersStore: DeliveryOrderRecord[] = [];
let orderCodeIndex = new Map<string, DeliveryOrderRecord>();
let lastSeedTelemetry: {
  seededCount: number;
  batchSize: number;
  batchCount: number;
  durationNanos: number;
  durationMs: number;
  rowsPerSecond: number;
  withinBudget: boolean;
  budgetMs: number;
  batchTimingsMs: { batch: number; rows: number; durationMs: number }[];
} | null = null;

function makeTiming(operation: string, startNs: bigint, budgetMs: number) {
  const durationNanos = Number(process.hrtime.bigint() - startNs);
  const durationMs = Math.round((durationNanos / 1_000_000) * 1000) / 1000;
  return {
    operation,
    durationNanos,
    durationMs,
    budgetMs,
    withinBudget: durationMs <= budgetMs,
  };
}

function seedOrdersInBatches(targetCount: number, replace = true) {
  const startNs = process.hrtime.bigint();
  if (replace) {
    ordersStore = [];
    orderCodeIndex = new Map<string, DeliveryOrderRecord>();
  }

  const rng = createRng(20250319);
  const batchSize = TRACKER_CONFIG.batchSize;
  const startId = ordersStore.length + 1;
  let batchStartNs = process.hrtime.bigint();
  let batchRows = 0;
  let batchCount = 0;
  const batchTimingsMs: { batch: number; rows: number; durationMs: number }[] = [];

  for (let i = 1; i <= targetCount; i++) {
    const seq = startId + i - 1;
    const orderCode = `ORD-${String(seq).padStart(6, '0')}`;
    const customerName = `${FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)]}`;
    const courierName = `${FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)]}`;
    const restaurantName = RESTAURANTS[Math.floor(rng() * RESTAURANTS.length)];
    const zone = TRACKER_CONFIG.availableZones[Math.floor(rng() * TRACKER_CONFIG.availableZones.length)];

    const roll = Math.floor(rng() * 100);
    let status: OrderStatus;
    if (roll < 62) status = 'DELIVERED';
    else if (roll < 78) status = 'OUT_FOR_DELIVERY';
    else if (roll < 89) status = 'PREPARING';
    else if (roll < 95) status = 'PLACED';
    else status = 'CANCELLED';

    const itemCount = 1 + Math.floor(rng() * 8);
    const subtotal = Math.round((8.5 + itemCount * (5.25 + rng() * 9.5)) * 100) / 100;
    const deliveryFee = Math.round((1.99 + rng() * 6.5) * 100) / 100;
    const totalAmount = Math.round((subtotal + deliveryFee) * 100) / 100;
    const distanceKm = Math.round((0.8 + rng() * 14.2) * 100) / 100;
    const etaMinutes = 14 + Math.round(distanceKm * 3.1) + Math.floor(rng() * 16);

    const minsAgo = Math.floor(rng() * 60 * 24 * 30);
    const placedAtMs = BASE_MS - minsAgo * 60_000;
    const placedAt = new Date(placedAtMs).toISOString();
    const deliveredAt =
      status === 'DELIVERED'
        ? new Date(placedAtMs + Math.max(12, etaMinutes - 4 + Math.floor(rng() * 12)) * 60_000).toISOString()
        : null;

    const row: DeliveryOrderRecord = {
      id: seq,
      orderCode,
      customerName,
      restaurantName,
      courierName,
      zone,
      status,
      itemCount,
      totalAmount,
      deliveryFee,
      distanceKm,
      etaMinutes,
      placedAt,
      placedAtMs,
      deliveredAt,
    };

    ordersStore.push(row);
    orderCodeIndex.set(orderCode, row);
    batchRows++;

    if (batchRows === batchSize || i === targetCount) {
      batchCount++;
      const bDurMs = Math.round((Number(process.hrtime.bigint() - batchStartNs) / 1_000_000) * 1000) / 1000;
      batchTimingsMs.push({ batch: batchCount, rows: batchRows, durationMs: bDurMs });
      batchRows = 0;
      batchStartNs = process.hrtime.bigint();
    }
  }

  const timing = makeTiming(`batch-seed(${targetCount})`, startNs, TRACKER_CONFIG.seedMaxMs);
  const seconds = Math.max(timing.durationNanos / 1_000_000_000, 0.000001);
  const rowsPerSecond = Math.round(targetCount / seconds);

  lastSeedTelemetry = {
    seededCount: targetCount,
    batchSize,
    batchCount,
    durationNanos: timing.durationNanos,
    durationMs: timing.durationMs,
    rowsPerSecond,
    withinBudget: timing.withinBudget,
    budgetMs: timing.budgetMs,
    batchTimingsMs,
  };

  return {
    seededCount: targetCount,
    totalRecords: ordersStore.length,
    batchSize,
    batchCount,
    rowsPerSecond,
    batchTimingsMs,
    timing,
  };
}

// Seed 35,000 rows once at server startup so the explorer feels immediate
seedOrdersInBatches(TRACKER_CONFIG.datasetSize, true);

function sendApiError(
  res: Response,
  status: number,
  error: string,
  message: string,
  fieldErrors: Record<string, string>,
  reqPath: string,
) {
  return res.status(status).json({
    timestamp: new Date().toISOString(),
    status,
    error,
    message,
    fieldErrors,
    path: reqPath,
    traceId: crypto.randomUUID().slice(0, 8),
  });
}

function parseStrictInteger(raw: string, field: string, fieldErrors: Record<string, string>): number | null {
  if (!/^-?\d+$/.test(raw.trim())) {
    fieldErrors[field] = 'Expected Integer';
    return null;
  }
  const n = Number(raw.trim());
  if (!Number.isSafeInteger(n)) {
    fieldErrors[field] = 'Integer out of range';
    return null;
  }
  return n;
}

function parseStrictDecimal(raw: string, field: string, fieldErrors: Record<string, string>): number | null {
  if (!/^-?\d+(\.\d{1,2})?$/.test(raw.trim())) {
    fieldErrors[field] = 'Expected BigDecimal';
    return null;
  }
  const n = Number(raw.trim());
  if (!Number.isFinite(n)) {
    fieldErrors[field] = 'Number out of range';
    return null;
  }
  return n;
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

function resolveAllowlistedFile(relativePath: string): string | null {
  if (!ALLOWLIST_SET.has(relativePath)) return null;
  const resolved = path.resolve(PROJECT_ROOT, relativePath);
  if (!resolved.startsWith(PROJECT_ROOT + path.sep)) return null;
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) return null;
  return resolved;
}

function toSummaryDto(r: DeliveryOrderRecord) {
  return {
    id: r.id,
    orderCode: r.orderCode,
    customerName: r.customerName,
    restaurantName: r.restaurantName,
    courierName: r.courierName,
    zone: r.zone,
    status: r.status,
    itemCount: r.itemCount,
    totalAmount: r.totalAmount,
    deliveryFee: r.deliveryFee,
    distanceKm: r.distanceKm,
    etaMinutes: r.etaMinutes,
    placedAt: r.placedAt,
    deliveredAt: r.deliveredAt,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // 1. Config & health
  app.get('/api/orders/config', (_req, res) => {
    res.json({
      ...TRACKER_CONFIG,
      totalRecords: ordersStore.length,
      lastSeedTelemetry,
      runtimeMode: 'Node.js In-Memory Replica (Java 21/Maven unavailable in browser sandbox)',
    });
  });

  // 2. Run a full sandbox benchmark suite mirroring DeliveryOrderBenchmarkTest
  app.post('/api/benchmark', (_req, res) => {
    if (ordersStore.length === 0) {
      seedOrdersInBatches(TRACKER_CONFIG.datasetSize, true);
    }

    const results = [];

    // Seed metric from last run (or re-run if requested? fast in Node: measure real query suite!)
    if (lastSeedTelemetry) {
      results.push({
        operation: `batch-seed(${lastSeedTelemetry.seededCount})`,
        jpql: 'EntityManager.persist(entity) + flush()/clear() every 500 rows',
        durationNanos: lastSeedTelemetry.durationNanos,
        durationMs: lastSeedTelemetry.durationMs,
        budgetMs: lastSeedTelemetry.budgetMs,
        withinBudget: lastSeedTelemetry.withinBudget,
        detail: `${lastSeedTelemetry.batchCount} batches × ${lastSeedTelemetry.batchSize} rows · ${lastSeedTelemetry.rowsPerSecond.toLocaleString()} rows/sec`,
      });
    }

    // Deep pagination
    const pStart = process.hrtime.bigint();
    const sorted = [...ordersStore].sort((a, b) => b.placedAtMs - a.placedAtMs || a.id - b.id);
    const deepSlice = sorted.slice(100 * 25, 100 * 25 + 25);
    const pTiming = makeTiming('deep-page(100, size=25)', pStart, TRACKER_CONFIG.pageMaxMs);
    results.push({
      ...pTiming,
      jpql: 'SELECT o.id, ... FROM DeliveryOrderEntity o ORDER BY o.placedAt DESC, o.id ASC',
      detail: `${deepSlice.length} rows returned from ${ordersStore.length.toLocaleString()} total`,
    });

    // Filtered query
    const fStart = process.hrtime.bigint();
    const filtered = ordersStore.filter(
      (r) => r.status === 'DELIVERED' && r.zone === 'Downtown' && r.totalAmount >= 25 && r.totalAmount <= 95,
    );
    const fTiming = makeTiming('filter(DELIVERED, Downtown, $25-$95)', fStart, TRACKER_CONFIG.filterMaxMs);
    results.push({
      ...fTiming,
      jpql: 'WHERE o.status = :status AND LOWER(o.zone) = LOWER(:zone) AND o.totalAmount BETWEEN :min AND :max',
      detail: `${filtered.length.toLocaleString()} matching rows`,
    });

    // LIKE search
    const sStart = process.hrtime.bigint();
    const needle = 'saffron';
    const searched = ordersStore.filter(
      (r) =>
        r.orderCode.toLowerCase().includes(needle) ||
        r.customerName.toLowerCase().includes(needle) ||
        r.restaurantName.toLowerCase().includes(needle) ||
        r.courierName.toLowerCase().includes(needle),
    );
    const sTiming = makeTiming("search('Saffron')", sStart, TRACKER_CONFIG.searchMaxMs);
    results.push({
      ...sTiming,
      jpql: 'WHERE LOWER(o.restaurantName) LIKE LOWER(CONCAT(\'%\', :query, \'%\')) ...',
      detail: `${searched.length.toLocaleString()} matching rows`,
    });

    // Unique indexed lookup
    const lStart = process.hrtime.bigint();
    const found = orderCodeIndex.get('ORD-034999') ?? ordersStore[ordersStore.length - 1];
    const lTiming = makeTiming("lookup('ORD-034999')", lStart, TRACKER_CONFIG.lookupMaxMs);
    results.push({
      ...lTiming,
      jpql: 'SELECT ... FROM DeliveryOrderEntity o WHERE o.orderCode = :orderCode',
      detail: found ? `Matched ${found.orderCode} (${found.zone})` : '0 rows',
    });

    // GROUP BY status
    const stStart = process.hrtime.bigint();
    const statusMap = new Map<string, number>();
    for (const r of ordersStore) {
      statusMap.set(r.status, (statusMap.get(r.status) || 0) + 1);
    }
    const stTiming = makeTiming('aggregate-by-status', stStart, TRACKER_CONFIG.aggregationMaxMs);
    results.push({
      ...stTiming,
      jpql: 'SELECT o.status, COUNT(o.id), COALESCE(SUM(o.totalAmount), 0) ... GROUP BY o.status',
      detail: `${statusMap.size} status buckets`,
    });

    // GROUP BY zone
    const zStart = process.hrtime.bigint();
    const zoneMap = new Map<string, number>();
    for (const r of ordersStore) {
      zoneMap.set(r.zone, (zoneMap.get(r.zone) || 0) + 1);
    }
    const zTiming = makeTiming('aggregate-by-zone', zStart, TRACKER_CONFIG.aggregationMaxMs);
    results.push({
      ...zTiming,
      jpql: 'SELECT o.zone, COUNT(o.id), COALESCE(AVG(o.distanceKm), 0) ... GROUP BY o.zone',
      detail: `${zoneMap.size} delivery zones`,
    });

    res.json({
      measuredOn: 'Node.js In-Memory 35,000-Row Replica (process.hrtime.bigint)',
      datasetSize: ordersStore.length,
      allWithinBudget: results.every((r) => r.withinBudget),
      results,
    });
  });

  // 3. Seed dataset
  app.post('/api/orders/seed', (req, res) => {
    const fieldErrors: Record<string, string> = {};
    const rawCount = typeof req.query.count === 'string' ? req.query.count : undefined;
    let count = TRACKER_CONFIG.datasetSize;
    if (rawCount !== undefined && rawCount.trim() !== '') {
      const parsed = parseStrictInteger(rawCount, 'count', fieldErrors);
      if (parsed !== null) count = parsed;
    }
    if (count < 1 || count > 100000) {
      fieldErrors.count = 'Out of bounds (1..100000)';
    }
    if (Object.keys(fieldErrors).length > 0) {
      return sendApiError(res, 400, 'Bad Request', 'Invalid seed parameters.', fieldErrors, req.path);
    }
    const replace = req.query.replace !== 'false';
    const result = seedOrdersInBatches(count, replace);
    res.status(201).json(result);
  });

  // 4. Clear dataset (for empty-DB testing)
  app.delete('/api/orders', (_req, res) => {
    const startNs = process.hrtime.bigint();
    const deletedCount = ordersStore.length;
    ordersStore = [];
    orderCodeIndex = new Map<string, DeliveryOrderRecord>();
    const timing = makeTiming('clear-orders', startNs, TRACKER_CONFIG.pageMaxMs);
    res.json({ deletedCount, remainingRecords: 0, timing });
  });

  // 5. Status & Zone aggregations (registered before /:orderCode)
  app.get('/api/orders/stats/status', (_req, res) => {
    const startNs = process.hrtime.bigint();
    const buckets = new Map<OrderStatus, { count: number; revenue: number; etaSum: number }>();
    for (const r of ordersStore) {
      const cur = buckets.get(r.status) || { count: 0, revenue: 0, etaSum: 0 };
      cur.count++;
      cur.revenue += r.totalAmount;
      cur.etaSum += r.etaMinutes;
      buckets.set(r.status, cur);
    }
    const items = Array.from(buckets.entries())
      .map(([status, v]) => ({
        status,
        orderCount: v.count,
        totalRevenue: Math.round(v.revenue * 100) / 100,
        averageEtaMinutes: Math.round((v.etaSum / v.count) * 100) / 100,
      }))
      .sort((a, b) => b.orderCount - a.orderCount);
    const timing = makeTiming('aggregate-by-status', startNs, TRACKER_CONFIG.aggregationMaxMs);
    res.json({ items, totalOrdersInDb: ordersStore.length, timing });
  });

  app.get('/api/orders/stats/zones', (_req, res) => {
    const startNs = process.hrtime.bigint();
    const buckets = new Map<string, { count: number; revenue: number; distSum: number; etaSum: number }>();
    for (const r of ordersStore) {
      const cur = buckets.get(r.zone) || { count: 0, revenue: 0, distSum: 0, etaSum: 0 };
      cur.count++;
      cur.revenue += r.totalAmount;
      cur.distSum += r.distanceKm;
      cur.etaSum += r.etaMinutes;
      buckets.set(r.zone, cur);
    }
    const items = Array.from(buckets.entries())
      .map(([zone, v]) => ({
        zone,
        orderCount: v.count,
        totalRevenue: Math.round(v.revenue * 100) / 100,
        averageDistanceKm: Math.round((v.distSum / v.count) * 100) / 100,
        averageEtaMinutes: Math.round((v.etaSum / v.count) * 100) / 100,
      }))
      .sort((a, b) => a.zone.localeCompare(b.zone));
    const timing = makeTiming('aggregate-by-zone', startNs, TRACKER_CONFIG.aggregationMaxMs);
    res.json({ items, totalOrdersInDb: ordersStore.length, timing });
  });

  app.get('/api/orders/delayed', (req, res) => {
    const fieldErrors: Record<string, string> = {};
    let status: OrderStatus = 'OUT_FOR_DELIVERY';
    if (typeof req.query.status === 'string' && req.query.status.trim() !== '') {
      const candidate = req.query.status.trim().toUpperCase();
      if (!TRACKER_CONFIG.allowedStatuses.includes(candidate)) {
        fieldErrors.status = `Must be one of [${TRACKER_CONFIG.allowedStatuses.join(', ')}]`;
      } else {
        status = candidate as OrderStatus;
      }
    }
    let minEta = 45;
    if (typeof req.query.minEtaMinutes === 'string' && req.query.minEtaMinutes.trim() !== '') {
      const parsed = parseStrictInteger(req.query.minEtaMinutes, 'minEtaMinutes', fieldErrors);
      if (parsed !== null) minEta = parsed;
    }
    if (minEta < 1 || minEta > 300) fieldErrors.minEtaMinutes = 'Out of bounds (1..300)';

    let limit = 25;
    if (typeof req.query.limit === 'string' && req.query.limit.trim() !== '') {
      const parsed = parseStrictInteger(req.query.limit, 'limit', fieldErrors);
      if (parsed !== null) limit = parsed;
    }
    if (limit < 1 || limit > TRACKER_CONFIG.maxPageSize) {
      fieldErrors.limit = `Out of bounds (1..${TRACKER_CONFIG.maxPageSize})`;
    }

    if (Object.keys(fieldErrors).length > 0) {
      return sendApiError(res, 400, 'Bad Request', 'Invalid delayed-orders parameters.', fieldErrors, req.path);
    }

    const startNs = process.hrtime.bigint();
    const items = ordersStore
      .filter((r) => r.status === status && r.etaMinutes >= minEta)
      .sort((a, b) => b.etaMinutes - a.etaMinutes || a.placedAtMs - b.placedAtMs)
      .slice(0, limit)
      .map(toSummaryDto);
    const timing = makeTiming('delayed-orders-query', startNs, TRACKER_CONFIG.filterMaxMs);
    res.json({ items, totalOrdersInDb: ordersStore.length, timing });
  });

  // 6. Search, filter, sort, paginate
  app.get('/api/orders', (req, res) => {
    const fieldErrors: Record<string, string> = {};

    const rawQ = typeof req.query.q === 'string' ? req.query.q : '';
    let query = '';
    if (hasControlChars(rawQ)) {
      fieldErrors.q = 'Must not contain control characters';
    } else if (rawQ.trim().length > TRACKER_CONFIG.maxQueryLength) {
      fieldErrors.q = `Length must not exceed ${TRACKER_CONFIG.maxQueryLength} characters`;
    } else {
      query = rawQ.trim();
    }

    const rawZone = typeof req.query.zone === 'string' ? req.query.zone : '';
    let zone = '';
    if (hasControlChars(rawZone)) {
      fieldErrors.zone = 'Must not contain control characters';
    } else if (rawZone.trim().length > 48) {
      fieldErrors.zone = 'Length must not exceed 48 characters';
    } else {
      zone = rawZone.trim();
    }

    let status: OrderStatus | null = null;
    if (typeof req.query.status === 'string' && req.query.status.trim() !== '') {
      const candidate = req.query.status.trim().toUpperCase();
      if (!TRACKER_CONFIG.allowedStatuses.includes(candidate)) {
        fieldErrors.status = `Must be one of [${TRACKER_CONFIG.allowedStatuses.join(', ')}]`;
      } else {
        status = candidate as OrderStatus;
      }
    }

    let minAmount: number | null = null;
    if (typeof req.query.minAmount === 'string' && req.query.minAmount.trim() !== '') {
      minAmount = parseStrictDecimal(req.query.minAmount, 'minAmount', fieldErrors);
      if (minAmount !== null && (minAmount < 0 || minAmount > MAX_AMOUNT)) {
        fieldErrors.minAmount = `Must be between 0.00 and ${MAX_AMOUNT}.00`;
      }
    }

    let maxAmount: number | null = null;
    if (typeof req.query.maxAmount === 'string' && req.query.maxAmount.trim() !== '') {
      maxAmount = parseStrictDecimal(req.query.maxAmount, 'maxAmount', fieldErrors);
      if (maxAmount !== null && (maxAmount < 0 || maxAmount > MAX_AMOUNT)) {
        fieldErrors.maxAmount = `Must be between 0.00 and ${MAX_AMOUNT}.00`;
      }
    }

    if (minAmount !== null && maxAmount !== null && minAmount > maxAmount) {
      fieldErrors.amountRange = 'minAmount cannot exceed maxAmount';
    }

    let page = 0;
    if (typeof req.query.page === 'string' && req.query.page.trim() !== '') {
      const parsed = parseStrictInteger(req.query.page, 'page', fieldErrors);
      if (parsed !== null) page = parsed;
    }
    if (!fieldErrors.page && (page < 0 || page > 100000)) {
      fieldErrors.page = 'Must be between 0 and 100000';
    }

    let size = TRACKER_CONFIG.defaultPageSize;
    if (typeof req.query.size === 'string' && req.query.size.trim() !== '') {
      const parsed = parseStrictInteger(req.query.size, 'size', fieldErrors);
      if (parsed !== null) size = parsed;
    }
    if (!fieldErrors.size && (size < 1 || size > TRACKER_CONFIG.maxPageSize)) {
      fieldErrors.size = `Must be between 1 and ${TRACKER_CONFIG.maxPageSize}`;
    }

    const rawSortBy = typeof req.query.sortBy === 'string' && req.query.sortBy.trim() !== ''
      ? req.query.sortBy.trim()
      : 'placedAt';
    if (!TRACKER_CONFIG.allowedSortFields.includes(rawSortBy)) {
      fieldErrors.sortBy = `Unsupported sort field. Allowed: [${TRACKER_CONFIG.allowedSortFields.join(', ')}]`;
    }

    const rawSortDir = typeof req.query.sortDir === 'string' && req.query.sortDir.trim() !== ''
      ? req.query.sortDir.trim().toLowerCase()
      : 'desc';
    if (rawSortDir !== 'asc' && rawSortDir !== 'desc') {
      fieldErrors.sortDir = "Must be 'asc' or 'desc'";
    }

    if (Object.keys(fieldErrors).length > 0) {
      return sendApiError(res, 400, 'Bad Request', 'Invalid query parameters.', fieldErrors, req.path);
    }

    const hasQuery = query.length > 0;
    const hasZone = zone.length > 0;
    const queryLower = query.toLowerCase();
    const zoneLower = zone.toLowerCase();
    const hasFilters = status !== null || hasZone || minAmount !== null || maxAmount !== null;
    const budgetMs = hasQuery
      ? TRACKER_CONFIG.searchMaxMs
      : hasFilters
      ? TRACKER_CONFIG.filterMaxMs
      : TRACKER_CONFIG.pageMaxMs;
    const opName = hasQuery ? 'search-and-paginate' : hasFilters ? 'filter-and-paginate' : 'paginate-orders';

    const startNs = process.hrtime.bigint();
    const matches = ordersStore.filter((r) => {
      if (hasQuery) {
        const hit =
          r.orderCode.toLowerCase().includes(queryLower) ||
          r.customerName.toLowerCase().includes(queryLower) ||
          r.restaurantName.toLowerCase().includes(queryLower) ||
          r.courierName.toLowerCase().includes(queryLower);
        if (!hit) return false;
      }
      if (status !== null && r.status !== status) return false;
      if (hasZone && r.zone.toLowerCase() !== zoneLower) return false;
      if (minAmount !== null && r.totalAmount < minAmount) return false;
      if (maxAmount !== null && r.totalAmount > maxAmount) return false;
      return true;
    });

    const dir = rawSortDir === 'asc' ? 1 : -1;
    matches.sort((a, b) => {
      let cmp = 0;
      switch (rawSortBy) {
        case 'placedAt':
          cmp = a.placedAtMs - b.placedAtMs;
          break;
        case 'totalAmount':
          cmp = a.totalAmount - b.totalAmount;
          break;
        case 'etaMinutes':
          cmp = a.etaMinutes - b.etaMinutes;
          break;
        case 'distanceKm':
          cmp = a.distanceKm - b.distanceKm;
          break;
        case 'orderCode':
          cmp = a.orderCode.localeCompare(b.orderCode);
          break;
        case 'customerName':
          cmp = a.customerName.localeCompare(b.customerName);
          break;
        case 'restaurantName':
          cmp = a.restaurantName.localeCompare(b.restaurantName);
          break;
        case 'zone':
          cmp = a.zone.localeCompare(b.zone);
          break;
        case 'status':
          cmp = a.status.localeCompare(b.status);
          break;
      }
      if (cmp !== 0) return cmp * dir;
      return a.id - b.id;
    });

    const totalElements = matches.length;
    const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size);
    const offset = page * size;
    const items = matches.slice(offset, offset + size).map(toSummaryDto);
    const timing = makeTiming(opName, startNs, budgetMs);

    res.json({
      items,
      page,
      size,
      totalElements,
      totalPages,
      hasNext: page + 1 < totalPages,
      hasPrevious: page > 0 && totalPages > 0,
      sortBy: rawSortBy,
      sortDir: rawSortDir,
      timing,
    });
  });

  // 7. Single order code lookup
  app.get('/api/orders/:orderCode', (req, res) => {
    const rawCode = req.params.orderCode || '';
    const trimmed = rawCode.trim().toUpperCase();
    if (!ORDER_CODE_PATTERN.test(trimmed)) {
      return sendApiError(
        res,
        400,
        'Bad Request',
        'Order code format is invalid (expected 3-24 alphanumeric or hyphen characters).',
        { orderCode: 'Invalid format' },
        req.path,
      );
    }
    const startNs = process.hrtime.bigint();
    const record = orderCodeIndex.get(trimmed);
    const timing = makeTiming('lookup-by-order-code', startNs, TRACKER_CONFIG.lookupMaxMs);
    if (!record) {
      return sendApiError(
        res,
        404,
        'Not Found',
        `Delivery order '${trimmed}' was not found.`,
        {},
        req.path,
      );
    }
    res.json({ data: toSummaryDto(record), timing });
  });

  // 8. Project file browser (strictly allowlisted)
  app.get('/api/project/files', (_req, res) => {
    const files = PROJECT_FILES.map((entry) => {
      const resolved = resolveAllowlistedFile(entry.path);
      const sizeBytes = resolved ? fs.statSync(resolved).size : 0;
      const lineCount = resolved ? fs.readFileSync(resolved, 'utf8').split('\n').length : 0;
      return { ...entry, exists: Boolean(resolved), sizeBytes, lineCount };
    });
    res.json({ files });
  });

  app.get('/api/project/file', (req, res) => {
    const requestedPath = typeof req.query.path === 'string' ? req.query.path : '';
    const resolved = resolveAllowlistedFile(requestedPath);
    if (!resolved) {
      return sendApiError(res, 404, 'Not Found', 'Requested project file was not found.', {}, req.path);
    }
    const meta = PROJECT_FILES.find((f) => f.path === requestedPath)!;
    const content = fs.readFileSync(resolved, 'utf8');
    res.json({ ...meta, content, lineCount: content.split('\n').length, sizeBytes: Buffer.byteLength(content, 'utf8') });
  });

  // 9. One-click ZIP download of the complete Java 21 / Maven project
  app.get('/api/project/download', async (_req, res) => {
    try {
      const zip = new JSZip();
      for (const entry of PROJECT_FILES) {
        const resolved = resolveAllowlistedFile(entry.path);
        if (resolved) {
          const content = fs.readFileSync(resolved);
          zip.file(entry.path, content, {
            unixPermissions: entry.path === 'run.sh' ? 0o755 : 0o644,
          });
        }
      }
      const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="food-delivery-tracker-java21.zip"');
      res.send(buffer);
    } catch {
      sendApiError(res, 500, 'Internal Server Error', 'Failed to generate project archive.', {}, '/api/project/download');
    }
  });

  // Unknown API route safeguard
  app.use('/api', (req, res) => {
    sendApiError(res, 404, 'Not Found', 'API endpoint not found.', {}, req.originalUrl);
  });

  // Global Express error handler
  app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    const traceId = crypto.randomUUID();
    console.error(`[server-error] traceId=${traceId} path=${req.path}`, err.message);
    if (res.headersSent) return;
    res.status(500).json({
      timestamp: new Date().toISOString(),
      status: 500,
      error: 'Internal Server Error',
      message: 'An unexpected error occurred.',
      fieldErrors: {},
      path: req.path,
      traceId,
    });
  });

  // Mount Vite middleware in development or serve built dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(PROJECT_ROOT, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Food Delivery Tracker workbench listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
