import { useEffect, useState, useCallback } from 'react';
import { Search, ChevronLeft, ChevronRight, X, ArrowUpDown } from 'lucide-react';
import {
  ApiErrorResponse,
  OrderSummary,
  PagedOrdersResponse,
  STATUS_LABELS,
  STATUS_TEXT_CLASS,
  TrackerConfig,
} from '../types';

interface ExplorerPanelProps {
  config: TrackerConfig | null;
  datasetVersion: number;
  onSeed: (count: number) => Promise<void>;
}

export function ExplorerPanel({ config, datasetVersion, onSeed }: ExplorerPanelProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [status, setStatus] = useState('');
  const [zone, setZone] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [sortBy, setSortBy] = useState('placedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);

  const [data, setData] = useState<PagedOrdersResponse | null>(null);
  const [error, setError] = useState<ApiErrorResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<OrderSummary | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(0);
    }, 180);
    return () => clearTimeout(t);
  }, [query]);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());
      if (status) params.set('status', status);
      if (zone) params.set('zone', zone);
      if (minAmount.trim()) params.set('minAmount', minAmount.trim());
      if (maxAmount.trim()) params.set('maxAmount', maxAmount.trim());
      params.set('page', String(page));
      params.set('size', String(size));
      params.set('sortBy', sortBy);
      params.set('sortDir', sortDir);

      const res = await fetch(`/api/orders?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json as ApiErrorResponse);
        setData(null);
      } else {
        setData(json as PagedOrdersResponse);
      }
    } catch {
      setError({
        timestamp: new Date().toISOString(),
        status: 500,
        error: 'Network Error',
        message: 'Unable to reach /api/orders.',
        fieldErrors: {},
        path: '/api/orders',
        traceId: 'client',
      });
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, status, zone, minAmount, maxAmount, page, size, sortBy, sortDir, datasetVersion]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
    setPage(0);
  };

  const resetFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    setStatus('');
    setZone('');
    setMinAmount('');
    setMaxAmount('');
    setSortBy('placedAt');
    setSortDir('desc');
    setPage(0);
  };

  return (
    <div className="space-y-4">
      {/* Filter bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order code, customer, restaurant..."
              aria-label="Search delivery orders"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
              aria-label="Filter by status"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            >
              <option value="">All statuses</option>
              {(config?.allowedStatuses ?? []).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={zone}
              onChange={(e) => {
                setZone(e.target.value);
                setPage(0);
              }}
              aria-label="Filter by zone"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            >
              <option value="">All zones</option>
              {(config?.availableZones ?? []).map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1">
            <input
              type="text"
              inputMode="decimal"
              value={minAmount}
              onChange={(e) => {
                setMinAmount(e.target.value);
                setPage(0);
              }}
              placeholder="Min $"
              aria-label="Minimum total amount"
              className="w-full px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>

          <div className="md:col-span-1">
            <input
              type="text"
              inputMode="decimal"
              value={maxAmount}
              onChange={(e) => {
                setMaxAmount(e.target.value);
                setPage(0);
              }}
              placeholder="Max $"
              aria-label="Maximum total amount"
              className="w-full px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-2">
            <select
              value={size}
              onChange={(e) => {
                setSize(Number(e.target.value));
                setPage(0);
              }}
              aria-label="Rows per page"
              className="flex-1 px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            >
              {[15, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} / pg
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={resetFilters}
              className="px-3 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1 border-t border-slate-100">
          <div className="font-mono tabular-nums">
            {data
              ? `${data.totalElements.toLocaleString()} matches · ${data.timing.operation} · ${data.timing.durationMs.toFixed(3)} ms (budget ${data.timing.budgetMs} ms)`
              : error
              ? `HTTP ${error.status} · ${error.message}`
              : 'Loading query...'}
          </div>
          <div className="font-mono">
            Sort: {sortBy} {sortDir} (tie-broken by id ASC)
          </div>
        </div>
      </div>

      {/* Validation error surface */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-900">
          <div className="font-semibold">
            HTTP {error.status} {error.error} — {error.message}
          </div>
          {Object.keys(error.fieldErrors).length > 0 && (
            <ul className="mt-2 space-y-1 text-xs font-mono text-red-800">
              {Object.entries(error.fieldErrors).map(([k, v]) => (
                <li key={k}>
                  {k}: {v}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Main data grid */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
              <tr>
                <SortHeader field="orderCode" label="Order" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <SortHeader field="restaurantName" label="Restaurant" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <SortHeader field="customerName" label="Customer" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <SortHeader field="zone" label="Zone" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <SortHeader field="status" label="Status" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <SortHeader field="distanceKm" label="Distance" align="right" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <SortHeader field="etaMinutes" label="ETA" align="right" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <SortHeader field="totalAmount" label="Total" align="right" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <SortHeader field="placedAt" label="Placed" align="right" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading && (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    {Array.from({ length: 9 }).map((__, c) => (
                      <td key={c} className="py-2.5 px-4">
                        <div className="h-4 bg-slate-100 rounded-sm" />
                      </td>
                    ))}
                  </tr>
                ))
              )}

              {!loading && data && data.items.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-12 px-6 text-center text-sm text-slate-500">
                    {(config?.totalRecords ?? 0) === 0 ? (
                      <div className="space-y-3">
                        <p>The delivery_orders table is currently empty (0 rows).</p>
                        <button
                          type="button"
                          onClick={() => onSeed(config?.datasetSize ?? 35000)}
                          className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer"
                        >
                          Seed 35,000 rows
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p>No delivery orders match the current filters.</p>
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="text-blue-700 font-medium hover:underline cursor-pointer"
                        >
                          Clear all filters
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              )}

              {!loading &&
                data?.items.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedOrder(row)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono text-xs font-medium text-blue-700 whitespace-nowrap">
                      {row.orderCode}
                    </td>
                    <td className="py-2.5 px-4 text-slate-900 whitespace-nowrap">{row.restaurantName}</td>
                    <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">{row.customerName}</td>
                    <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">{row.zone}</td>
                    <td className="py-2.5 px-4 text-xs font-medium whitespace-nowrap">
                      <span className={STATUS_TEXT_CLASS[row.status]}>{STATUS_LABELS[row.status]}</span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {row.distanceKm.toFixed(1)} km
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {row.etaMinutes}m
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      ${row.totalAmount.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {new Date(row.placedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {/* Pagination footer */}
        {data && data.totalPages > 0 && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-4 py-3 border-t border-slate-200 bg-slate-50 text-xs text-slate-600">
            <div className="font-mono tabular-nums">
              Page {data.page + 1} of {data.totalPages.toLocaleString()} · Showing{' '}
              {(data.page * data.size + 1).toLocaleString()}–
              {Math.min((data.page + 1) * data.size, data.totalElements).toLocaleString()} of{' '}
              {data.totalElements.toLocaleString()}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage(0)}
                disabled={!data.hasPrevious}
                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-md disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
              >
                First
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={!data.hasPrevious}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={!data.hasNext}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPage(Math.max(0, data.totalPages - 1))}
                disabled={!data.hasNext}
                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-md disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
              >
                Last
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Row detail drawer */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/25"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="w-full max-w-lg h-full bg-white border-l border-slate-200 p-6 overflow-y-auto space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="text-xs font-mono text-slate-500">OrderSummaryProjection</div>
                <h3 className="mt-1 text-lg font-semibold font-mono text-slate-900">
                  {selectedOrder.orderCode}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close detail panel"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Status</dt>
                <dd className={`font-medium ${STATUS_TEXT_CLASS[selectedOrder.status]}`}>
                  {STATUS_LABELS[selectedOrder.status]}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Zone</dt>
                <dd className="text-slate-900">{selectedOrder.zone}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Restaurant</dt>
                <dd className="text-slate-900">{selectedOrder.restaurantName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Customer</dt>
                <dd className="text-slate-900">{selectedOrder.customerName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Courier</dt>
                <dd className="text-slate-900">{selectedOrder.courierName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Items</dt>
                <dd className="font-mono tabular-nums text-slate-900">{selectedOrder.itemCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Total amount</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">
                  ${selectedOrder.totalAmount.toFixed(2)} (fee ${selectedOrder.deliveryFee.toFixed(2)})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Distance / ETA</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {selectedOrder.distanceKm.toFixed(2)} km · {selectedOrder.etaMinutes} min
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-slate-500">Placed at</dt>
                <dd className="font-mono text-xs text-slate-800">{selectedOrder.placedAt}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-slate-500">Delivered at</dt>
                <dd className="font-mono text-xs text-slate-800">{selectedOrder.deliveredAt ?? 'null'}</dd>
              </div>
            </dl>

            <div className="pt-4 border-t border-slate-200">
              <div className="text-xs font-medium text-slate-700 mb-2">
                Parameterized JPQL query
              </div>
              <pre className="p-3 bg-slate-900 text-slate-100 rounded-md text-xs font-mono overflow-x-auto leading-relaxed">
{`SELECT o.id AS id, o.orderCode AS orderCode,
       o.customerName AS customerName, ...
FROM DeliveryOrderEntity o
WHERE o.orderCode = :orderCode
-- bound :orderCode = '${selectedOrder.orderCode}'`}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SortHeader({
  field,
  label,
  align = 'left',
  sortBy,
  sortDir,
  onSort,
}: {
  field: string;
  label: string;
  align?: 'left' | 'right';
  sortBy: string;
  sortDir: 'asc' | 'desc';
  onSort: (field: string) => void;
}) {
  const active = sortBy === field;
  return (
    <th className={`py-2.5 px-4 whitespace-nowrap ${align === 'right' ? 'text-right' : 'text-left'}`}>
      <button
        type="button"
        onClick={() => onSort(field)}
        className={`inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer ${
          active ? 'text-blue-700 font-semibold' : ''
        }`}
      >
        {label}
        <ArrowUpDown className={`w-3 h-3 ${active ? 'text-blue-700' : 'text-slate-400'}`} />
        {active && <span className="sr-only">sorted {sortDir}</span>}
      </button>
    </th>
  );
}
