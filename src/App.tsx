/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard,
  Table2,
  FlaskConical,
  FolderCode,
  ShieldCheck,
  Download,
  RefreshCw,
  Menu,
  X,
} from 'lucide-react';
import {
  StatusMetric,
  TimedListResponse,
  TrackerConfig,
  ZoneMetric,
} from './types';
import { OverviewPanel } from './components/OverviewPanel';
import { ExplorerPanel } from './components/ExplorerPanel';
import { QueryLabPanel } from './components/QueryLabPanel';
import { ProjectFilesPanel } from './components/ProjectFilesPanel';
import { SecurityNotesPanel } from './components/SecurityNotesPanel';

type NavTab = 'overview' | 'explorer' | 'lab' | 'files' | 'security';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'explorer', label: 'Delivery Explorer', icon: Table2 },
  { id: 'lab', label: 'Query Lab', icon: FlaskConical },
  { id: 'files', label: 'Project Files', icon: FolderCode },
  { id: 'security', label: 'Security & Notes', icon: ShieldCheck },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [config, setConfig] = useState<TrackerConfig | null>(null);
  const [statusMetrics, setStatusMetrics] = useState<StatusMetric[]>([]);
  const [zoneMetrics, setZoneMetrics] = useState<ZoneMetric[]>([]);
  const [datasetVersion, setDatasetVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadSnapshot = useCallback(async () => {
    const [cfgRes, stRes, znRes] = await Promise.all([
      fetch('/api/orders/config'),
      fetch('/api/orders/stats/status'),
      fetch('/api/orders/stats/zones'),
    ]);
    if (cfgRes.ok) setConfig((await cfgRes.json()) as TrackerConfig);
    if (stRes.ok) setStatusMetrics(((await stRes.json()) as TimedListResponse<StatusMetric>).items);
    if (znRes.ok) setZoneMetrics(((await znRes.json()) as TimedListResponse<ZoneMetric>).items);
  }, []);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  const showNotice = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice(null), 3200);
  };

  const handleSeed = async (count: number) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/orders/seed?count=${count}&replace=true`, { method: 'POST' });
      if (res.ok) {
        const json = await res.json();
        showNotice(
          `Seeded ${json.seededCount.toLocaleString()} orders in ${json.batchCount} batches (${json.timing.durationMs.toFixed(2)} ms).`,
        );
        await loadSnapshot();
        setDatasetVersion((v) => v + 1);
      } else {
        showNotice('Unable to seed dataset.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/orders', { method: 'DELETE' });
      if (res.ok) {
        const json = await res.json();
        showNotice(`Cleared ${json.deletedCount.toLocaleString()} rows. Empty-DB state active.`);
        await loadSnapshot();
        setDatasetVersion((v) => v + 1);
      }
    } finally {
      setBusy(false);
    }
  };

  const activeLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';

  const selectTab = (tab: NavTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-14 px-5 flex items-center border-b border-slate-200">
          <button
            type="button"
            onClick={() => selectTab('overview')}
            className="font-semibold text-[15px] tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Food Delivery Tracker
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Workspace sections">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectTab(id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs space-y-2">
          <div className="text-slate-500">Java 21 · Spring Boot 3.4.3 · H2</div>
          <div className="font-mono tabular-nums text-slate-700">
            {(config?.totalRecords ?? 0).toLocaleString()} rows loaded
          </div>
          <div className="text-slate-500 leading-snug">
            Sandbox explorer runs an in-memory replica; download ZIP for Maven/H2.
          </div>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-900/30"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="w-64 h-full bg-white border-r border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="font-semibold text-sm text-slate-900 whitespace-nowrap">
                Food Delivery Tracker
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="p-3 space-y-1">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectTab(id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-md whitespace-nowrap ${
                    activeTab === id
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {label}
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar — breadcrumbs on left, 2 single-line primary actions on right */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                Food Delivery Tracker
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate whitespace-nowrap">
                {activeLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSeed(config?.datasetSize ?? 35000)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              Seed 35,000
            </button>
            <a
              href="/api/project/download"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download ZIP
            </a>
          </div>
        </header>

        {notice && (
          <div className="bg-blue-50 border-b border-blue-200 px-4 lg:px-8 py-2 text-xs text-blue-900 font-medium">
            {notice}
          </div>
        )}

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 lg:px-8 py-6">
          {activeTab === 'overview' && (
            <OverviewPanel
              config={config}
              statusMetrics={statusMetrics}
              zoneMetrics={zoneMetrics}
              busy={busy}
              onSeed={handleSeed}
              onClear={handleClear}
              onNavigate={selectTab}
            />
          )}
          {activeTab === 'explorer' && (
            <ExplorerPanel
              config={config}
              datasetVersion={datasetVersion}
              onSeed={handleSeed}
            />
          )}
          {activeTab === 'lab' && <QueryLabPanel />}
          {activeTab === 'files' && <ProjectFilesPanel />}
          {activeTab === 'security' && <SecurityNotesPanel config={config} />}
        </main>
      </div>
    </div>
  );
}
