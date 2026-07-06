import { LAYER_IDS, LAYER_METAS } from '@smartterra/gis';
import { useMapStore } from '../store/mapStore';
import { mapController } from './controller';

export function LayerPanel() {
  const { mapState, layers } = useMapStore();

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-slate-800">Layers</h3>
      {LAYER_IDS.map((layerId) => {
        const meta = LAYER_METAS[layerId];
        const state = mapState.layers[layerId];
        const runtime = layers[layerId];
        const count = runtime?.collection.features.length ?? 0;
        const filtered = state?.filter ? state.filteredFeatureIds.length : count;

        return (
          <label key={layerId} className="flex items-start gap-2 rounded-md border border-slate-200 p-2 text-sm">
            <input
              type="checkbox"
              checked={state?.visible ?? false}
              onChange={(e) => mapController.toggleLayer(layerId, e.target.checked)}
              className="mt-0.5"
            />
            <div>
              <div className="font-medium text-slate-800">{meta.name}</div>
              <div className="text-xs text-slate-500">
                {state?.filter ? `${filtered} / ${count} shown` : `${count} features`}
              </div>
            </div>
          </label>
        );
      })}
    </div>
  );
}
