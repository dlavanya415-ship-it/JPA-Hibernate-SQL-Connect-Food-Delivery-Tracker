export type OrderStatus =
  | 'PLACED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface TimingMetrics {
  operation: string;
  durationNanos: number;
  durationMs: number;
  budgetMs: number;
  withinBudget: boolean;
}

export interface OrderSummary {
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
  deliveredAt: string | null;
}

export interface PagedOrdersResponse {
  items: OrderSummary[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
  sortBy: string;
  sortDir: 'asc' | 'desc';
  timing: TimingMetrics;
}

export interface StatusMetric {
  status: OrderStatus;
  orderCount: number;
  totalRevenue: number;
  averageEtaMinutes: number;
}

export interface ZoneMetric {
  zone: string;
  orderCount: number;
  totalRevenue: number;
  averageDistanceKm: number;
  averageEtaMinutes: number;
}

export interface TimedListResponse<T> {
  items: T[];
  totalOrdersInDb: number;
  timing: TimingMetrics;
}

export interface SeedTelemetry {
  seededCount: number;
  batchSize: number;
  batchCount: number;
  durationNanos: number;
  durationMs: number;
  rowsPerSecond: number;
  withinBudget: boolean;
  budgetMs: number;
  batchTimingsMs: { batch: number; rows: number; durationMs: number }[];
}

export interface TrackerConfig {
  batchSize: number;
  datasetSize: number;
  maxQueryLength: number;
  maxPageSize: number;
  defaultPageSize: number;
  seedOnStartup: boolean;
  seedMaxMs: number;
  searchMaxMs: number;
  filterMaxMs: number;
  pageMaxMs: number;
  aggregationMaxMs: number;
  lookupMaxMs: number;
  allowedSortFields: string[];
  allowedStatuses: OrderStatus[];
  availableZones: string[];
  totalRecords: number;
  lastSeedTelemetry: SeedTelemetry | null;
  runtimeMode: string;
}

export interface BenchmarkRow {
  operation: string;
  jpql: string;
  durationNanos: number;
  durationMs: number;
  budgetMs: number;
  withinBudget: boolean;
  detail: string;
}

export interface BenchmarkResponse {
  measuredOn: string;
  datasetSize: number;
  allWithinBudget: boolean;
  results: BenchmarkRow[];
}

export interface ApiErrorResponse {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  fieldErrors: Record<string, string>;
  path: string;
  traceId: string;
}

export interface ProjectFileMeta {
  path: string;
  category: string;
  language: string;
  description: string;
  exists: boolean;
  sizeBytes: number;
  lineCount: number;
}

export interface ProjectFileContent extends ProjectFileMeta {
  content: string;
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  PLACED: 'Placed',
  PREPARING: 'Preparing',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export const STATUS_TEXT_CLASS: Record<OrderStatus, string> = {
  DELIVERED: 'text-emerald-700',
  OUT_FOR_DELIVERY: 'text-blue-700',
  PREPARING: 'text-amber-700',
  PLACED: 'text-slate-700',
  CANCELLED: 'text-red-700',
};
