import { create } from 'zustand';
import type { FeatureCollection } from 'geojson';
import {
  applyFilter,
  createInitialMapState,
  DATASET_FILES,
  LAYER_IDS,
  LAYER_METAS,
  styleFeatures,
  type LayerId,
  type MapState,
  type StyleFeatureResult,
} from '@smartterra/gis';

export interface LayerRuntime {
  id: LayerId;
  name: string;
  collection: FeatureCollection;
  styled: StyleFeatureResult[];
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
  refreshLayerStyles: (layerId: LayerId) => void;
  refreshAllStyles: () => void;
}

function buildStyledLayer(
  layerId: LayerId,
  collection: FeatureCollection,
  mapState: MapState,
): LayerRuntime {
  const layerState = mapState.layers[layerId];
  const filteredSet =
    layerState.filter && layerState.filteredFeatureIds.length > 0
      ? new Set(layerState.filteredFeatureIds)
      : layerState.filter
        ? new Set<string>()
        : null;
  const styled = styleFeatures(collection, layerState.style, filteredSet);
  return {
    id: layerId,
    name: LAYER_METAS[layerId].name,
    collection,
    styled,
  };
}

export const useMapStore = create<MapStore>((set, get) => ({
  sessionId: crypto.randomUUID(),
  mapState: createInitialMapState(LAYER_IDS),
  layers: {} as Record<LayerId, LayerRuntime>,
  selectedFeature: null,
  loading: true,
  error: null,

  setMapState: (mapState) => {
    set({ mapState });
    get().refreshAllStyles();
  },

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
          mapState.layers[layerId].filteredFeatureIds = applyFilter(collection, null);
          layers[layerId] = buildStyledLayer(layerId, collection, mapState);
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

  refreshLayerStyles: (layerId) => {
    const { layers, mapState } = get();
    const layer = layers[layerId];
    if (!layer) return;
    set({
      layers: {
        ...layers,
        [layerId]: buildStyledLayer(layerId, layer.collection, mapState),
      },
    });
  },

  refreshAllStyles: () => {
    const { layers, mapState } = get();
    const updated = { ...layers };
    for (const layerId of LAYER_IDS) {
      if (updated[layerId]) {
        updated[layerId] = buildStyledLayer(layerId, updated[layerId].collection, mapState);
      }
    }
    set({ layers: updated });
  },
}));
