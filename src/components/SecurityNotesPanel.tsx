import { TrackerConfig } from '../types';

export function SecurityNotesPanel({ config }: { config: TrackerConfig | null }) {
  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-semibold text-slate-900">Security Check, Design Notes &amp; Trade-Offs</h1>
        <p className="mt-1 text-sm text-slate-600">
          Architectural rationale and security controls implemented in the Java 21 / Spring Boot 3.4.3 Food Delivery Tracker.
        </p>
      </div>

      {/* Security checklist */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Security check (SQL injection &amp; hardening)</h2>
        </div>
        <div className="divide-y divide-slate-200 text-sm">
          {[
            {
              title: 'Parameterized JPQL queries',
              detail:
                'All custom @Query methods in DeliveryOrderRepository bind user inputs strictly with @Param named placeholders (:query, :status, :zone, :minAmount, :maxAmount, :orderCode). Zero string concatenation is used.',
            },
            {
              title: 'Dynamic ORDER BY allowlist',
              detail:
                'Because SQL/JPQL cannot parameterize column names, OrderQueryValidator restricts sortBy to 9 explicit fields and sortDir to asc/desc. Injection payloads fail fast with HTTP 400.',
            },
            {
              title: 'Upfront input validation',
              detail:
                'Control characters, null bytes, oversized search terms (> 80 chars), negative or excessive pagination (size > 100), inverted price bounds, invalid orderCode syntax, and excessive seed counts are rejected before Hibernate runs.',
            },
            {
              title: 'Sanitized global exception handling',
              detail:
                'GlobalExceptionHandler (@RestControllerAdvice) returns structured ApiErrorResponse JSON with a correlation traceId. server.error.include-stacktrace=never ensures SQL, schema names, and stack traces never leak.',
            },
            {
              title: 'Safe datasource & console defaults',
              detail:
                'Datasource URL, username, and password support environment variable overrides with no hardcoded secrets, and spring.h2.console.enabled=false disables the H2 browser console by default.',
            },
          ].map((item) => (
            <div key={item.title} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-6">
              <div className="sm:w-64 shrink-0 font-medium text-slate-900">{item.title}</div>
              <div className="text-slate-600 text-xs leading-relaxed">{item.detail}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Hibernate batching note */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900">Why SEQUENCE beats IDENTITY for batching</h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Hibernate 6 silently disables JDBC insert batching when an entity uses{' '}
            <span className="font-mono text-xs text-slate-900">GenerationType.IDENTITY</span>, because the database
            must execute each row individually to return the generated key.{' '}
            <span className="font-mono text-xs text-slate-900">DeliveryOrderEntity</span> instead uses{' '}
            <span className="font-mono text-xs text-slate-900">GenerationType.SEQUENCE</span> with{' '}
            <span className="font-mono text-xs text-slate-900">allocationSize = 500</span> matching{' '}
            <span className="font-mono text-xs text-slate-900">hibernate.jdbc.batch_size=500</span>, plus explicit{' '}
            <span className="font-mono text-xs text-slate-900">flush()</span> and{' '}
            <span className="font-mono text-xs text-slate-900">clear()</span> every 500 rows to bound heap usage.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900">Local build, test &amp; run command</h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Download the ZIP archive, extract it on a machine with Java 21 and Maven 3.9+, and run:
          </p>
          <pre className="mt-3 p-3 bg-slate-950 text-slate-100 rounded-md text-xs font-mono overflow-x-auto leading-relaxed">
{`chmod +x run.sh
./run.sh              # build, run JUnit 5 suite, launch API on :8080
./run.sh --test-only  # build + JUnit 5 35,000-row benchmark only`}
          </pre>
        </div>
      </section>

      {/* Trade-offs matrix */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Trade-offs report</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
              <tr>
                <th className="py-2.5 px-5">Decision</th>
                <th className="py-2.5 px-4">Benefit</th>
                <th className="py-2.5 px-5">Trade-off / mitigation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {[
                {
                  decision: 'H2 in-memory (MODE=PostgreSQL)',
                  benefit: 'Zero external setup; deterministic fast CI runs.',
                  tradeoff: 'Ephemeral on restart and simpler query planner. Override DB_URL for PostgreSQL in production.',
                },
                {
                  decision: 'SEQUENCE (allocationSize=500)',
                  benefit: 'Preserves true JDBC insert batching across 70 batches.',
                  tradeoff: 'Small ID gaps may occur after rollbacks or restarts (harmless for surrogate keys).',
                },
                {
                  decision: 'Offset pagination (Page<T>)',
                  benefit: 'Direct page jumping and exact totalElements counts.',
                  tradeoff: 'Linear scan cost at deep offsets. Switch to keyset pagination on (placed_at, id) for millions of rows.',
                },
                {
                  decision: "LIKE '%term%' multi-column search",
                  benefit: 'Simple substring matching without external infrastructure.',
                  tradeoff: 'Leading wildcard bypasses B-tree indexes. Add PostgreSQL pg_trgm GIN indexes at larger scale.',
                },
                {
                  decision: 'Closed interface projections',
                  benefit: 'Lower heap allocation and minimal column transfer.',
                  tradeoff: 'Read-only views; write workflows explicitly load managed entities.',
                },
                {
                  decision: 'open-in-view=false',
                  benefit: 'Tight transaction scopes and healthier Hikari pool.',
                  tradeoff: 'No lazy loading during JSON rendering; all fields projected inside @Transactional services.',
                },
              ].map((row) => (
                <tr key={row.decision} className="hover:bg-slate-50/70">
                  <td className="py-3 px-5 font-medium text-slate-900 whitespace-nowrap">{row.decision}</td>
                  <td className="py-3 px-4 text-slate-700">{row.benefit}</td>
                  <td className="py-3 px-5 text-slate-600">{row.tradeoff}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Validated properties snapshot */}
      {config && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Active @ConfigurationProperties snapshot (application.properties)
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-xs">
            {[
              ['batch-size', config.batchSize],
              ['dataset-size', config.datasetSize.toLocaleString()],
              ['max-query-length', config.maxQueryLength],
              ['max-page-size', config.maxPageSize],
              ['seed-max-ms', `${config.seedMaxMs} ms`],
              ['search-max-ms', `${config.searchMaxMs} ms`],
            ].map(([k, v]) => (
              <div key={String(k)} className="p-4">
                <div className="font-mono text-slate-500">{k}</div>
                <div className="mt-1 font-mono font-semibold tabular-nums text-slate-900">{v}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
