import { useState } from 'react';
import { Play, Trash2, ArrowRight } from 'lucide-react';
import {
  BenchmarkResponse,
  STATUS_LABELS,
  StatusMetric,
  TrackerConfig,
  ZoneMetric,
} from '../types';

interface OverviewPanelProps {
  config: TrackerConfig | null;
  statusMetrics: StatusMetric[];
  zoneMetrics: ZoneMetric[];
  busy: boolean;
  onSeed: (count: number) => Promise<void>;
  onClear: () => Promise<void>;
  onNavigate: (tab: 'explorer' | 'lab' | 'files' | 'security') => void;
}

export function OverviewPanel({
  config,
  statusMetrics,
  zoneMetrics,
  busy,
  onSeed,
  onClear,
  onNavigate,
}: OverviewPanelProps) {
  const [benchmark, setBenchmark] = useState<BenchmarkResponse | null>(null);
  const [runningBenchmark, setRunningBenchmark] = useState(false);

  const runBenchmark = async () => {
    setRunningBenchmark(true);
    try {
      const res = await fetch('/api/benchmark', { method: 'POST' });
      if (res.ok) {
        const data = (await res.json()) as BenchmarkResponse;
        setBenchmark(data);
      }
    } finally {
      setRunningBenchmark(false);
    }
  };

  const totalRevenue = statusMetrics.reduce((sum, s) => sum + s.totalRevenue, 0);
  const totalRecords = config?.totalRecords ?? 0;
  const maxStatusCount = Math.max(...statusMetrics.map((s) => s.orderCount), 1);
  const maxZoneCount = Math.max(...zoneMetrics.map((z) => z.orderCount), 1);
  const batches = config?.lastSeedTelemetry?.batchTimingsMs ?? [];
  const maxBatchMs = Math.max(...batches.map((b) => b.durationMs), 0.1);

  return (
    <div className="space-y-6">
      {/* Intro summary */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-slate-200 pb-6">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Level 19 JPA Hibernate SQL Connect
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Production-ready Java 21, Maven, and Spring Boot 3.4.3 backend targeting H2 with
            sequence-backed JDBC batching (500 rows/batch), parameterized JPQL interface projections,
            upfront input validation, and JUnit 5 tests wired to GitHub Actions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={runBenchmark}
            disabled={runningBenchmark || busy}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            {runningBenchmark ? 'Running suite...' : 'Run benchmark'}
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={busy || totalRecords === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Empty DB
          </button>
        </div>
      </div>

      {/* Key metrics strip — flat hairline grid, no nested card sandwiches */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Loaded records</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {totalRecords.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Target {config ? config.datasetSize.toLocaleString() : '35,000'} · {totalRecords === 0 ? 'Empty state' : 'Deterministic seed'}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Hibernate batch size</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {config?.batchSize ?? 500}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {totalRecords > 0 ? `${Math.ceil(totalRecords / (config?.batchSize ?? 500))} flush/clear cycles` : 'SEQUENCE allocationSize=500'}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Gross order value</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            ${totalRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Across {statusMetrics.length || 0} statuses · {zoneMetrics.length || 0} zones
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Validation bounds</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {config?.maxQueryLength ?? 80} / {config?.maxPageSize ?? 100}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Max query chars · Max page size
          </div>
        </div>
      </div>

      {/* Benchmark comparison table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Performance budgets &amp; live replica timings
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Budgets enforced by <span className="font-mono">DeliveryOrderBenchmarkTest</span> via{' '}
              <span className="font-mono">System.nanoTime()</span>. Run{' '}
              <span className="font-mono">./run.sh --test-only</span> locally for JVM/H2 timings.
            </p>
          </div>
          <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
            {benchmark
              ? `Measured on Node.js 35k replica · ${benchmark.allWithinBudget ? 'All within budget' : 'Over budget'}`
              : 'Click Run benchmark to measure sandbox replica'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
              <tr>
                <th className="py-2.5 px-5">Operation</th>
                <th className="py-2.5 px-4 text-right">Budget (ms)</th>
                <th className="py-2.5 px-4 text-right">Sandbox (ms)</th>
                <th className="py-2.5 px-4 text-right">Nanos</th>
                <th className="py-2.5 px-4">Result</th>
                <th className="py-2.5 px-5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {benchmark ? (
                benchmark.results.map((row) => (
                  <tr key={row.operation} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-5 font-mono text-xs text-slate-900 whitespace-nowrap">
                      {row.operation}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600">
                      {row.budgetMs.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums font-medium text-slate-900">
                      {row.durationMs.toFixed(3)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-500">
                      {row.durationNanos.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium whitespace-nowrap">
                      <span className={row.withinBudget ? 'text-emerald-700' : 'text-red-700'}>
                        {row.withinBudget ? 'Within budget' : 'Exceeded'}
                      </span>
                    </td>
                    <td className="py-2.5 px-5 text-xs text-slate-500">{row.detail}</td>
                  </tr>
                ))
              ) : (
                [
                  { op: 'batch-seed(35000)', budget: config?.seedMaxMs ?? 15000, note: '70 JDBC batches × 500 rows with flush/clear' },
                  { op: 'deep-page(100, size=25)', budget: config?.pageMaxMs ?? 150, note: 'OFFSET 2500 sorted by placedAt DESC, id ASC' },
                  { op: 'filter(DELIVERED, Downtown, $25-$95)', budget: config?.filterMaxMs ?? 200, note: 'Composite index (status, zone) + total_amount' },
                  { op: "search('Saffron')", budget: config?.searchMaxMs ?? 250, note: 'Parameterized LOWER(CONCAT(%query%)) scan' },
                  { op: "lookup('ORD-034999')", budget: config?.lookupMaxMs ?? 100, note: 'Unique constraint index on order_code' },
                  { op: 'aggregate-by-status / zone', budget: config?.aggregationMaxMs ?? 200, note: 'JPQL GROUP BY projection queries' },
                ].map((r) => (
                  <tr key={r.op} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-5 font-mono text-xs text-slate-900 whitespace-nowrap">{r.op}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600">{r.budget.toLocaleString()}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-400">—</td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-400">—</td>
                    <td className="py-2.5 px-4 text-xs text-slate-500">Not yet run</td>
                    <td className="py-2.5 px-5 text-xs text-slate-500">{r.note}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Distributions row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Orders by status</h2>
            <span className="text-xs text-slate-500 font-mono">GROUP BY o.status</span>
          </div>
          {statusMetrics.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Database is empty.{' '}
              <button
                type="button"
                onClick={() => onSeed(config?.datasetSize ?? 35000)}
                className="text-blue-700 font-medium hover:underline cursor-pointer"
              >
                Seed 35,000 rows
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-3.5">
              {statusMetrics.map((m) => {
                const pct = Math.round((m.orderCount / Math.max(totalRecords, 1)) * 1000) / 10;
                const width = Math.max(2, (m.orderCount / maxStatusCount) * 100);
                const barColor =
                  m.status === 'DELIVERED'
                    ? 'bg-emerald-600'
                    : m.status === 'OUT_FOR_DELIVERY'
                    ? 'bg-blue-700'
                    : m.status === 'PREPARING'
                    ? 'bg-amber-600'
                    : m.status === 'CANCELLED'
                    ? 'bg-red-600'
                    : 'bg-slate-500';
                return (
                  <div key={m.status}>
                    <div className="flex items-baseline justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800">{STATUS_LABELS[m.status]}</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {m.orderCount.toLocaleString()} ({pct}%) · avg ETA {m.averageEtaMinutes}m
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-sm overflow-hidden">
                      <div className={`h-full ${barColor} rounded-sm`} style={{ width: `${width}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Orders by zone</h2>
            <span className="text-xs text-slate-500 font-mono">GROUP BY o.zone</span>
          </div>
          {zoneMetrics.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No zone aggregations available while the table is empty.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {zoneMetrics.map((z) => {
                const width = Math.max(4, (z.orderCount / maxZoneCount) * 100);
                return (
                  <div key={z.zone}>
                    <div className="flex items-baseline justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800">{z.zone}</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {z.orderCount.toLocaleString()} · {z.averageDistanceKm.toFixed(1)} km · {z.averageEtaMinutes.toFixed(0)}m
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-sm overflow-hidden">
                      <div className="h-full bg-blue-700/80 rounded-sm" style={{ width: `${width}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Batch flush visualizer */}
      {batches.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Batch flush cadence ({batches.length} batches × {config?.batchSize ?? 500} rows)
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              Total seed {config?.lastSeedTelemetry?.durationMs.toFixed(2)} ms ·{' '}
              {config?.lastSeedTelemetry?.rowsPerSecond.toLocaleString()} rows/sec
            </span>
          </div>
          <div className="mt-4 flex items-end gap-[2px] h-20 w-full" role="img" aria-label="Per-batch insert duration bar chart">
            {batches.map((b) => {
              const hPct = Math.max(8, (b.durationMs / maxBatchMs) * 100);
              return (
                <div
                  key={b.batch}
                  title={`Batch ${b.batch}: ${b.rows} rows in ${b.durationMs.toFixed(3)} ms`}
                  className="flex-1 bg-blue-700/75 hover:bg-blue-800 transition-colors rounded-t-[1px]"
                  style={{ height: `${hPct}%` }}
                />
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
            <span>Batch 1 (rows 1–500)</span>
            <span>entityManager.flush() + clear() after each bar</span>
            <span>Batch {batches.length}</span>
          </div>
        </section>
      )}

      {/* Next steps strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('explorer')}
          className="text-left p-5 bg-white border border-slate-200 rounded-lg hover:border-blue-300 transition-colors group cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">Delivery Explorer</span>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 transition-colors" />
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Search, filter, sort, and paginate all 35,000 orders with row-level projection details.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('lab')}
          className="text-left p-5 bg-white border border-slate-200 rounded-lg hover:border-blue-300 transition-colors group cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">Query &amp; Validation Lab</span>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 transition-colors" />
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Exercise null, wrong-type, oversized, out-of-bounds, and SQL injection payloads safely.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('files')}
          className="text-left p-5 bg-white border border-slate-200 rounded-lg hover:border-blue-300 transition-colors group cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">Java 21 Source Files</span>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 transition-colors" />
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Inspect every Spring Boot class, JUnit 5 test, GitHub Actions CI file, run.sh, and README.
          </p>
        </button>
      </div>
    </div>
  );
}
