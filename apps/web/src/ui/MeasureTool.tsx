import { useState } from 'react';
import { useMapStore } from '../store/mapStore';

export function MeasureTool() {
  const measure = useMapStore((s) => s.measure);
  const [result, setResult] = useState<string | null>(null);

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-slate-800">Measure</h3>
      <p className="text-xs text-slate-500">Uses current selection, or select features first.</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            const r = measure('distance', 'selection');
            setResult(r.message);
          }}
          className="rounded border border-slate-300 px-3 py-1 text-xs hover:bg-slate-50"
        >
          Distance
        </button>
        <button
          type="button"
          onClick={() => {
            const r = measure('area', 'selection');
            setResult(r.message);
          }}
          className="rounded border border-slate-300 px-3 py-1 text-xs hover:bg-slate-50"
        >
          Area
        </button>
      </div>
      {result && <p className="text-xs text-slate-700">{result}</p>}
    </div>
  );
}
