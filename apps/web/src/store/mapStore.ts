import { create } from 'zustand';
import type { FeatureCollection } from 'geojson';
import {
  applyMapAction,
  createInitialMapState,
  DATASET_FILES,
  getFilteredIds,
  LAYER_IDS,
  LAYER_METAS,
  type AggregateResult,
  type AggregateStat,
  type FilterCondition,
  type LayerData,
  type LayerId,
  type MapState,
  type StyleMethod,
} from '@smartterra/gis';

export interface LayerRuntime {
  id: LayerId;
  name: string;
  collection: FeatureCollection;
}

interface MapStore {
  sessionId: string;
  mapState: MapState;
  layers: Record<LayerId, LayerRuntime>;
  selectedFeature: { layerId: LayerId; properties: Record<string, unknown> } | null;
  loading: boolean;
  error: string | null;
  setMapState: (state: MapState) => void;
  setSelectedFeature: (feature: MapStore['selectedFeature']) => void;
  loadLayers: () => Promise<void>;
  toggleLayer: (layerId: LayerId, visible: boolean) => void;
  filterLayer: (layerId: LayerId, filter: FilterCondition | null) => void;
  styleLayer: (layerId: LayerId, attribute: string, method: StyleMethod, bins?: number) => void;
  measure: (kind: 'distance' | 'area', source?: string) => { success: boolean; message: string };
  aggregate: (
    layerId: LayerId,
    stat: AggregateStat,
    attribute?: string,
    useFiltered?: boolean,
  ) => AggregateResult;
  getFilteredCount: (layerId: LayerId) => number;
}

function buildLayerData(layers: Record<LayerId, LayerRuntime>): Record<LayerId, LayerData> {
  return Object.fromEntries(
    LAYER_IDS.map((id) => [id, { meta: LAYER_METAS[id], collection: layers[id].collection }]),
  ) as Record<LayerId, LayerData>;
}

function runMutation(
  get: () => MapStore,
  set: (partial: Partial<MapStore>) => void,
  action: Parameters<typeof applyMapAction>[1],
) {
  const { mapState, layers } = get();
  const ctx = { state: structuredClone(mapState), layerData: buildLayerData(layers) };
  applyMapAction(ctx, action);
  set({ mapState: ctx.state });
}

export const useMapStore = create<MapStore>((set, get) => ({
  sessionId: crypto.randomUUID(),
  mapState: createInitialMapState(LAYER_IDS),
  layers: {} as Record<LayerId, LayerRuntime>,
  selectedFeature: null,
  loading: true,
  error: null,

  setMapState: (mapState) => set({ mapState }),

  setSelectedFeature: (selectedFeature) => set({ selectedFeature }),

  loadLayers: async () => {
    set({ loading: true, error: null });
    try {
      const mapState = createInitialMapState(LAYER_IDS);
      const layers = {} as Record<LayerId, LayerRuntime>;

      await Promise.all(
        LAYER_IDS.map(async (layerId) => {
          const res = await fetch(`/data/${DATASET_FILES[layerId]}`);
          if (!res.ok) throw new Error(`Failed to load ${layerId}`);
          const collection = (await res.json()) as FeatureCollection;
          layers[layerId] = {
            id: layerId,
            name: LAYER_METAS[layerId].name,
            collection,
          };
        }),
      );

      set({ layers, mapState, loading: false });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to load map data',
      });
    }
  },

  toggleLayer: (layerId, visible) => {
    runMutation(get, set, { type: 'toggleLayer', layerId, visible });
  },

  filterLayer: (layerId, filter) => {
    runMutation(get, set, { type: 'filter', layerId, filter });
  },

  styleLayer: (layerId, attribute, method, bins = 5) => {
    runMutation(get, set, { type: 'style', layerId, attribute, method, bins });
  },

  measure: (kind, source) => {
    const { mapState, layers } = get();
    const ctx = { state: mapState, layerData: buildLayerData(layers) };
    return applyMapAction(ctx, {
      type: 'measure',
      kind,
      source: source as never,
    });
  },

  aggregate: (layerId, stat, attribute, useFiltered = false) => {
    const { mapState, layers } = get();
    const ctx = { state: mapState, layerData: buildLayerData(layers) };
    const result = applyMapAction(ctx, { type: 'aggregate', layerId, stat, attribute, useFiltered });
    return result.data as AggregateResult;
  },

  getFilteredCount: (layerId) => {
    const { mapState, layers } = get();
    const layer = layers[layerId];
    const filter = mapState.layers[layerId]?.filter ?? null;
    if (!layer || !filter) return layer?.collection.features.length ?? 0;
    return getFilteredIds(layer.collection, filter)?.size ?? 0;
  },
}));
