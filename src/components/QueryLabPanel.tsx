import { useState } from 'react';
import { Send } from 'lucide-react';

interface ProbeCase {
  id: string;
  label: string;
  category: string;
  method: 'GET' | 'POST';
  url: string;
  expectedStatus: number;
  summary: string;
}

const PROBE_CASES: ProbeCase[] = [
  {
    id: 'valid-lookup',
    label: 'Indexed order code lookup',
    category: 'Happy path',
    method: 'GET',
    url: '/api/orders/ORD-000042',
    expectedStatus: 200,
    summary: 'Unique order_code index lookup returning OrderSummaryProjection DTO.',
  },
  {
    id: 'delayed-orders',
    label: 'Delayed active orders (JPQL)',
    category: 'Happy path',
    method: 'GET',
    url: '/api/orders/delayed?status=OUT_FOR_DELIVERY&minEtaMinutes=50&limit=10',
    expectedStatus: 200,
    summary: 'Executes custom findDelayedOrdersByStatus JPQL query sorted by ETA DESC.',
  },
  {
    id: 'blank-defaults',
    label: 'Null / blank query parameters',
    category: 'Input validation',
    method: 'GET',
    url: '/api/orders?q=%20%20%20&status=&zone=&page=0&size=5',
    expectedStatus: 200,
    summary: 'Trims blanks safely and applies configured defaults without crashing.',
  },
  {
    id: 'wrong-type-page',
    label: 'Wrong-type page=not-a-number',
    category: 'Type mismatch',
    method: 'GET',
    url: '/api/orders?page=not-a-number',
    expectedStatus: 400,
    summary: 'Mirrors MethodArgumentTypeMismatchException handler in @ControllerAdvice.',
  },
  {
    id: 'wrong-type-amount',
    label: 'Wrong-type minAmount=abc',
    category: 'Type mismatch',
    method: 'GET',
    url: '/api/orders?minAmount=abc',
    expectedStatus: 400,
    summary: 'Rejects malformed BigDecimal query parameter with clean fieldErrors map.',
  },
  {
    id: 'oversized-query',
    label: 'Oversized query (81 chars > 80 max)',
    category: 'Bounds',
    method: 'GET',
    url: `/api/orders?q=${'x'.repeat(81)}`,
    expectedStatus: 400,
    summary: 'Enforces app.tracker.max-query-length=80 before touching Hibernate.',
  },
  {
    id: 'page-out-of-bounds',
    label: 'Out-of-bounds size=101 (> 100 max)',
    category: 'Bounds',
    method: 'GET',
    url: '/api/orders?page=0&size=101',
    expectedStatus: 400,
    summary: 'Enforces app.tracker.max-page-size=100 to guard against memory exhaustion.',
  },
  {
    id: 'inverted-range',
    label: 'Inverted range minAmount=90 > maxAmount=20',
    category: 'Bounds',
    method: 'GET',
    url: '/api/orders?minAmount=90&maxAmount=20',
    expectedStatus: 400,
    summary: 'Catches logically impossible price filters upfront.',
  },
  {
    id: 'sort-sqli',
    label: 'ORDER BY injection via sortBy',
    category: 'Security',
    method: 'GET',
    url: '/api/orders?sortBy=id;%20DROP%20TABLE%20delivery_orders',
    expectedStatus: 400,
    summary: 'Blocked by strict OrderQueryValidator.ALLOWED_SORT_FIELDS allowlist.',
  },
  {
    id: 'like-sqli',
    label: "SQLi payload ' OR 1=1 -- in search",
    category: 'Security',
    method: 'GET',
    url: "/api/orders?q='%20OR%201=1%20--",
    expectedStatus: 200,
    summary: 'Treated strictly as a literal bound parameter (:query), returning 0 rows.',
  },
  {
    id: 'malformed-code',
    label: 'Malformed orderCode path value',
    category: 'Security',
    method: 'GET',
    url: '/api/orders/ORD!BAD$CODE',
    expectedStatus: 400,
    summary: 'Regex guard rejects invalid characters before issuing lookup query.',
  },
  {
    id: 'seed-bounds',
    label: 'Excessive seed count (500,000)',
    category: 'Bounds',
    method: 'POST',
    url: '/api/orders/seed?count=500000',
    expectedStatus: 400,
    summary: 'Prevents unbounded batch seeding outside the 1..100,000 envelope.',
  },
];

interface ProbeResult {
  url: string;
  method: string;
  httpStatus: number;
  expectedStatus: number | null;
  elapsedMs: number;
  body: string;
}

export function QueryLabPanel() {
  const [customUrl, setCustomUrl] = useState('/api/orders?status=DELIVERED&zone=Downtown&size=5');
  const [result, setResult] = useState<ProbeResult | null>(null);
  const [running, setRunning] = useState(false);

  const executeProbe = async (method: 'GET' | 'POST', url: string, expectedStatus: number | null) => {
    setRunning(true);
    setCustomUrl(url);
    const t0 = performance.now();
    try {
      const res = await fetch(url, { method });
      const text = await res.text();
      let pretty = text;
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // leave plain text
      }
      setResult({
        url,
        method,
        httpStatus: res.status,
        expectedStatus,
        elapsedMs: Math.round((performance.now() - t0) * 100) / 100,
        body: pretty,
      });
    } catch (err) {
      setResult({
        url,
        method,
        httpStatus: 0,
        expectedStatus,
        elapsedMs: Math.round((performance.now() - t0) * 100) / 100,
        body: String(err),
      });
    } finally {
      setRunning(false);
    }
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customUrl.startsWith('/api/')) return;
    executeProbe('GET', customUrl, null);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-semibold text-slate-900">Query &amp; Validation Lab</h1>
        <p className="mt-1 text-sm text-slate-600">
          Run real HTTP requests against the validation layer that mirrors{' '}
          <span className="font-mono text-xs">OrderQueryValidator</span> and{' '}
          <span className="font-mono text-xs">GlobalExceptionHandler</span>.
        </p>
      </div>

      {/* Custom request bar */}
      <form onSubmit={handleCustomSubmit} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={customUrl}
          onChange={(e) => setCustomUrl(e.target.value)}
          aria-label="API endpoint path"
          className="flex-1 px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
        />
        <button
          type="submit"
          disabled={running || !customUrl.startsWith('/api/')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Send className="w-4 h-4" />
          Send GET
        </button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Preset cases */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 overflow-hidden">
          {PROBE_CASES.map((tc) => (
            <button
              key={tc.id}
              type="button"
              onClick={() => executeProbe(tc.method, tc.url, tc.expectedStatus)}
              className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-900">{tc.label}</span>
                <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                  {tc.method} · HTTP {tc.expectedStatus}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed">{tc.summary}</p>
            </button>
          ))}
        </div>

        {/* Live response inspector */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-mono text-slate-700 truncate max-w-[420px]">
              {result ? `${result.method} ${result.url}` : 'Response inspector'}
            </div>
            {result && (
              <div className="text-xs font-mono tabular-nums flex items-center gap-2 whitespace-nowrap shrink-0">
                <span
                  className={
                    result.httpStatus >= 200 && result.httpStatus < 300
                      ? 'text-emerald-700 font-semibold'
                      : 'text-amber-700 font-semibold'
                  }
                >
                  HTTP {result.httpStatus}
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="text-slate-600">{result.elapsedMs.toFixed(2)} ms</span>
                {result.expectedStatus !== null && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span
                      className={
                        result.httpStatus === result.expectedStatus
                          ? 'text-emerald-700'
                          : 'text-red-700'
                      }
                    >
                      {result.httpStatus === result.expectedStatus
                        ? 'Matches expected'
                        : `Expected ${result.expectedStatus}`}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
          {result ? (
            <pre className="p-4 text-xs font-mono leading-relaxed bg-slate-900 text-slate-100 overflow-auto max-h-[580px]">
              {result.body}
            </pre>
          ) : (
            <div className="p-12 text-center text-sm text-slate-500">
              Select any validation or security case on the left to execute it live against the backend.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
