import { useState } from 'react';
import { LAYER_IDS, LAYER_METAS, type LayerId, type StyleMethod } from '@smartterra/gis';
import { useMapStore } from '../store/mapStore';

export function StylePanel() {
  const styleLayer = useMapStore((s) => s.styleLayer);
  const [layerId, setLayerId] = useState<LayerId>('distribution-mains');
  const [attribute, setAttribute] = useState('material');
  const [method, setMethod] = useState<StyleMethod>('categorised');

  const attrs = LAYER_METAS[layerId].attributes;

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-slate-800">Style / Colour-by</h3>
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
      <select
        value={method}
        onChange={(e) => setMethod(e.target.value as StyleMethod)}
        className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
      >
        <option value="categorised">Categorised</option>
        <option value="graduated">Graduated</option>
      </select>
      <button
        type="button"
        onClick={() => styleLayer(layerId, attribute, method)}
        className="rounded bg-slate-800 px-3 py-1 text-xs text-white hover:bg-slate-700"
      >
        Apply style
      </button>
    </div>
  );
}
