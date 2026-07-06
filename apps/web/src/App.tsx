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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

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

        <aside className="flex w-96 min-h-0 flex-col border-l border-slate-200 bg-white">
          <Tabs
            value={tab}
            onValueChange={(value) => setTab(value as Tab)}
            className="flex min-h-0 flex-1 flex-col gap-0"
          >
            <TabsList variant="line" className="h-auto w-full shrink-0 justify-start rounded-none border-b bg-transparent px-1 py-0">
              {tabs.map((t) => (
                <TabsTrigger key={t.id} value={t.id} className="flex-1 px-2 py-2 text-xs">
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="layers" className="mt-0 flex-1 overflow-y-auto p-3">
              <div className="space-y-4">
                <LayerPanel />
                <Legend />
              </div>
            </TabsContent>
            <TabsContent value="filter" className="mt-0 flex-1 overflow-y-auto p-3">
              <FilterPanel />
            </TabsContent>
            <TabsContent value="style" className="mt-0 flex-1 overflow-y-auto p-3">
              <StylePanel />
            </TabsContent>
            <TabsContent value="measure" className="mt-0 flex-1 overflow-y-auto p-3">
              <MeasureTool />
            </TabsContent>
            <TabsContent value="aggregate" className="mt-0 flex-1 overflow-y-auto p-3">
              <AggregatePanel />
            </TabsContent>
            <TabsContent
              value="agent"
              className="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden p-0"
            >
              <AgentChatPanel />
            </TabsContent>
          </Tabs>
        </aside>
      </div>
    </div>
  );
}
