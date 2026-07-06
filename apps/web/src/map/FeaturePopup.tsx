import { useMapStore } from '../store/mapStore';

export function FeaturePopup() {
  const { selectedFeature, setSelectedFeature } = useMapStore();

  if (!selectedFeature) return null;

  return (
    <div className="absolute bottom-4 left-4 z-10 max-h-64 w-80 overflow-auto rounded-lg border border-slate-200 bg-white p-3 shadow-lg">
      <div className="mb-2 flex items-center justify-between">
        <h4 className="text-sm font-semibold text-slate-800">{selectedFeature.layerId}</h4>
        <button
          type="button"
          onClick={() => setSelectedFeature(null)}
          className="text-xs text-slate-500 hover:text-slate-800"
        >
          Close
        </button>
      </div>
      <dl className="space-y-1 text-xs">
        {Object.entries(selectedFeature.properties)
          .filter(([k]) => !k.startsWith('__'))
          .slice(0, 12)
          .map(([key, value]) => (
            <div key={key} className="grid grid-cols-2 gap-1">
              <dt className="font-medium text-slate-600">{key}</dt>
              <dd className="text-slate-800">{String(value ?? '')}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}
