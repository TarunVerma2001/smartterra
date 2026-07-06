import {
  aggregateFeatures,
  applyFilter,
  bufferFeatures,
  buildStyleConfig,
  measureGeometry,
  resolveSourceFeatures,
  resolveZoomTarget,
  selectWithinRegion,
  type AggregateStat,
  type FilterCondition,
  type LayerId,
  type MapState,
  type RegionRef,
  type SourceRef,
  type StyleMethod,
  type ZoomTarget,
} from '@smartterra/gis';
import { useMapStore } from '../store/mapStore';

function getLayerDataFromStore() {
  const { layers } = useMapStore.getState();
  return Object.fromEntries(
    Object.entries(layers).map(([id, layer]) => [
      id,
      { meta: { id, name: layer.name, geometryType: 'LineString' as const, attributes: [], defaultVisible: true }, collection: layer.collection },
    ]),
  ) as Record<LayerId, { meta: { id: LayerId; name: string; geometryType: 'LineString'; attributes: string[]; defaultVisible: boolean }; collection: import('geojson').FeatureCollection }>;
}

function updateState(updater: (state: MapState) => void) {
  const store = useMapStore.getState();
  const next = structuredClone(store.mapState);
  updater(next);
  store.setMapState(next);
}

export const mapController = {
  toggleLayer(layerId: LayerId, visible: boolean) {
    updateState((s) => {
      s.layers[layerId].visible = visible;
    });
  },

  filterLayer(layerId: LayerId, filter: FilterCondition | null) {
    const collection = useMapStore.getState().layers[layerId]?.collection;
    if (!collection) return;
    updateState((s) => {
      s.layers[layerId].filter = filter;
      s.layers[layerId].filteredFeatureIds = applyFilter(collection, filter);
    });
  },

  styleLayer(layerId: LayerId, attribute: string, method: StyleMethod, bins = 5) {
    const { layers, mapState } = useMapStore.getState();
    const collection = layers[layerId]?.collection;
    if (!collection) return;
    const features = resolveSourceFeatures(layerId, getLayerDataFromStore(), mapState);
    const style = buildStyleConfig(features, attribute, method, bins);
    if (!style) return;
    updateState((s) => {
      s.layers[layerId].style = style;
    });
  },

  zoomTo(target: ZoomTarget) {
    const { layers, mapState } = useMapStore.getState();
    const layerData = Object.fromEntries(
      Object.entries(layers).map(([id, l]) => [id, { meta: { id, name: l.name, geometryType: 'LineString' as const, attributes: [], defaultVisible: true }, collection: l.collection }]),
    ) as Parameters<typeof resolveZoomTarget>[1];
    const bounds = resolveZoomTarget(target, layerData, mapState);
    if (!bounds) return null;
    updateState((s) => {
      s.viewport.bounds = bounds;
    });
    return bounds;
  },

  buffer(source: SourceRef, distanceMeters: number) {
    const { layers, mapState } = useMapStore.getState();
    const layerData = Object.fromEntries(
      Object.entries(layers).map(([id, l]) => [id, { meta: { id, name: l.name, geometryType: 'LineString' as const, attributes: [], defaultVisible: true }, collection: l.collection }]),
    ) as Parameters<typeof resolveSourceFeatures>[1];
    const features = resolveSourceFeatures(source, layerData, mapState);
    const layerId = source.includes(':') ? (source.split(':')[0] as LayerId) : (source as LayerId);
    const result = bufferFeatures(features, distanceMeters, layerId, source);
    if (!result) return null;
    updateState((s) => {
      s.buffers.push(result);
    });
    return result;
  },

  selectWithin(sourceLayerId: LayerId, region: RegionRef) {
    const { layers, mapState } = useMapStore.getState();
    const layerData = Object.fromEntries(
      Object.entries(layers).map(([id, l]) => [id, { meta: { id, name: l.name, geometryType: 'LineString' as const, attributes: [], defaultVisible: true }, collection: l.collection }]),
    ) as Parameters<typeof selectWithinRegion>[2];
    const selection = selectWithinRegion(sourceLayerId, region, layerData, mapState);
    if (!selection) return null;
    updateState((s) => {
      s.selection = selection;
    });
    return selection;
  },

  measure(kind: 'distance' | 'area', source: SourceRef = 'selection') {
    const { layers, mapState } = useMapStore.getState();
    const layerData = Object.fromEntries(
      Object.entries(layers).map(([id, l]) => [id, { meta: { id, name: l.name, geometryType: 'LineString' as const, attributes: [], defaultVisible: true }, collection: l.collection }]),
    ) as Parameters<typeof resolveSourceFeatures>[1];
    const features = resolveSourceFeatures(source, layerData, mapState);
    return measureGeometry(kind, features);
  },

  aggregate(layerId: LayerId, stat: AggregateStat, attribute?: string, useFiltered = false) {
    const { layers, mapState } = useMapStore.getState();
    const layerData = Object.fromEntries(
      Object.entries(layers).map(([id, l]) => [id, { meta: { id, name: l.name, geometryType: 'LineString' as const, attributes: [], defaultVisible: true }, collection: l.collection }]),
    ) as Parameters<typeof resolveSourceFeatures>[1];
    const source: SourceRef = useFiltered ? `${layerId}:filtered` : layerId;
    const features = resolveSourceFeatures(source, layerData, mapState);
    return aggregateFeatures(features, stat, attribute);
  },

  setDrawRegion(polygon: MapState['drawRegion']) {
    updateState((s) => {
      s.drawRegion = polygon;
    });
  },

  applyAgentMapState(mapState: MapState) {
    useMapStore.getState().setMapState(mapState);
  },
};
