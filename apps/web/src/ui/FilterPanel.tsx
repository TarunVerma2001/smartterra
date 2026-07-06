import { useState } from 'react';
import { LAYER_IDS, LAYER_METAS, type FilterOp, type LayerId } from '@smartterra/gis';
import { useMapStore } from '../store/mapStore';

export function FilterPanel() {
  const filterLayer = useMapStore((s) => s.filterLayer);
  const [layerId, setLayerId] = useState<LayerId>('distribution-mains');
  const [attribute, setAttribute] = useState('diameter_mm');
  const [op, setOp] = useState<FilterOp>('>');
  const [value, setValue] = useState('300');

  const attrs = LAYER_METAS[layerId].attributes;

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-slate-800">Filter</h3>
      <select
        value={layerId}
        onChange={(e) => {
          const id = e.target.value as LayerId;
          setLayerId(id);
          setAttribute(LAYER_METAS[id].attributes[0] ?? '');
        }}
        className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
      >
        {LAYER_IDS.map((id) => (
          <option key={id} value={id}>{LAYER_METAS[id].name}</option>
        ))}
      </select>
      <select
        value={attribute}
        onChange={(e) => setAttribute(e.target.value)}
        className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
      >
        {attrs.map((a) => (
          <option key={a} value={a}>{a}</option>
        ))}
      </select>
      <div className="flex gap-2">
        <select
          value={op}
          onChange={(e) => setOp(e.target.value as FilterOp)}
          className="w-24 rounded border border-slate-300 px-2 py-1 text-sm"
        >
          {['>', '<', '>=', '<=', '==', '!=', 'equals', 'contains', 'after', 'before'].map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="flex-1 rounded border border-slate-300 px-2 py-1 text-sm"
        />
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() =>
            filterLayer(layerId, {
              attribute,
              op,
              value: Number.isNaN(Number(value)) ? value : Number(value),
            })
          }
          className="rounded bg-slate-800 px-3 py-1 text-xs text-white hover:bg-slate-700"
        >
          Apply
        </button>
        <button
          type="button"
          onClick={() => filterLayer(layerId, null)}
          className="rounded border border-slate-300 px-3 py-1 text-xs hover:bg-slate-50"
        >
          Clear
        </button>
      </div>
    </div>
  );
}
