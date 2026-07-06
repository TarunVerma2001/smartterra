import { LAYER_IDS } from '@smartterra/gis';
import { useMapStore } from '../store/mapStore';

export function Legend() {
  const { mapState } = useMapStore();
  const styledLayers = LAYER_IDS.filter((id) => mapState.layers[id]?.style);

  if (styledLayers.length === 0) {
    return (
      <div className="text-xs text-slate-500">
        Apply style-by to see a legend.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-slate-800">Legend</h3>
      {styledLayers.map((layerId) => {
        const style = mapState.layers[layerId].style!;
        return (
          <div key={layerId}>
            <div className="mb-1 text-xs font-medium text-slate-600">
              {layerId} — {style.attribute} ({style.method})
            </div>
            <div className="space-y-1">
              {style.breaks.map((b) => (
                <div key={b.label} className="flex items-center gap-2 text-xs">
                  <span
                    className="inline-block h-3 w-3 rounded-sm border border-slate-300"
                    style={{ backgroundColor: b.color }}
                  />
                  <span>{b.label}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
