import { useState } from 'react';
import { LAYER_IDS, LAYER_METAS, type AggregateStat, type LayerId } from '@smartterra/gis';
import { useMapStore } from '../store/mapStore';

export function AggregatePanel() {
  const aggregate = useMapStore((s) => s.aggregate);
  const [layerId, setLayerId] = useState<LayerId>('distribution-mains');
  const [stat, setStat] = useState<AggregateStat>('count');
  const [attribute, setAttribute] = useState('diameter_mm');
  const [useFiltered, setUseFiltered] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-slate-800">Aggregate</h3>
      <select
        value={layerId}
        onChange={(e) => setLayerId(e.target.value as LayerId)}
        className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
      >
        {LAYER_IDS.map((id) => (
          <option key={id} value={id}>{LAYER_METAS[id].name}</option>
        ))}
      </select>
      <select
        value={stat}
        onChange={(e) => setStat(e.target.value as AggregateStat)}
        className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
      >
        {(['count', 'sum', 'min', 'max', 'mean', 'median'] as AggregateStat[]).map((s) => (
          <option key={s} value={s}>{s}</option>
        ))}
      </select>
      {stat !== 'count' && (
        <select
          value={attribute}
          onChange={(e) => setAttribute(e.target.value)}
          className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
        >
          {LAYER_METAS[layerId].attributes.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
      )}
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" checked={useFiltered} onChange={(e) => setUseFiltered(e.target.checked)} />
        Use filtered set only
      </label>
      <button
        type="button"
        onClick={() => {
          const r = aggregate(layerId, stat, stat === 'count' ? undefined : attribute, useFiltered);
          setResult(`${r.stat}: ${r.value} (${r.count} features)`);
        }}
        className="rounded bg-slate-800 px-3 py-1 text-xs text-white hover:bg-slate-700"
      >
        Compute
      </button>
      {result && <p className="text-xs text-slate-700">{result}</p>}
    </div>
  );
}
