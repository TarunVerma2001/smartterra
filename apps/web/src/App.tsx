import { useEffect, useState } from 'react';
import { MapView } from './map/MapView';
import { LayerPanel } from './map/LayerPanel';
import { Legend } from './map/Legend';
import { FeaturePopup } from './map/FeaturePopup';
import { FilterPanel } from './ui/FilterPanel';
import { StylePanel } from './ui/StylePanel';
import { MeasureTool } from './ui/MeasureTool';
import { AggregatePanel } from './ui/AggregatePanel';
import { AgentChatPanel } from './components/AgentChatPanel';
import { useMapStore } from './store/mapStore';
import { checkHealth } from './api/client';

type Tab = 'layers' | 'filter' | 'style' | 'measure' | 'aggregate' | 'agent';

export default function App() {
  const { loadLayers, loading, error } = useMapStore();
  const [tab, setTab] = useState<Tab>('layers');
  const [apiOk, setApiOk] = useState<boolean | null>(null);

  useEffect(() => {
    loadLayers();
    checkHealth().then(setApiOk);
  }, [loadLayers]);

  const tabs: { id: Tab; label: string }[] = [
    { id: 'layers', label: 'Layers' },
    { id: 'filter', label: 'Filter' },
    { id: 'style', label: 'Style' },
    { id: 'measure', label: 'Measure' },
    { id: 'aggregate', label: 'Stats' },
    { id: 'agent', label: 'Agent' },
  ];

  return (
    <div className="flex h-screen flex-col bg-slate-100">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">SmartTerra</h1>
          <p className="text-xs text-slate-500">Vancouver water network explorer</p>
        </div>
        <div className="text-xs text-slate-500">
          API: {apiOk === null ? '…' : apiOk ? 'connected' : 'offline'}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <main className="relative min-w-0 flex-1">
          {loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/80">
              <p className="text-sm text-slate-600">Loading map data…</p>
            </div>
          )}
          {error && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/90 p-4">
              <div className="max-w-md text-center">
                <p className="text-sm text-red-600">{error}</p>
                <p className="mt-2 text-xs text-slate-500">
                  Run <code className="rounded bg-slate-100 px-1">npm run data:download</code> from the repo root.
                </p>
              </div>
            </div>
          )}
          <MapView />
          <FeaturePopup />
        </main>

        <aside className="flex w-96 flex-col border-l border-slate-200 bg-white">
          <nav className="flex border-b border-slate-200">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex-1 px-2 py-2 text-xs font-medium ${
                  tab === t.id
                    ? 'border-b-2 border-emerald-600 text-emerald-700'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
          <div className="flex-1 overflow-y-auto p-3">
            {tab === 'layers' && (
              <div className="space-y-4">
                <LayerPanel />
                <Legend />
              </div>
            )}
            {tab === 'filter' && <FilterPanel />}
            {tab === 'style' && <StylePanel />}
            {tab === 'measure' && <MeasureTool />}
            {tab === 'aggregate' && <AggregatePanel />}
            {tab === 'agent' && <AgentChatPanel />}
          </div>
        </aside>
      </div>
    </div>
  );
}
