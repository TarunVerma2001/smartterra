import type { LayerId } from '@smartterra/gis';
import { LAYER_METAS } from '@smartterra/gis';

export function enrichGeoJson(
  collection: GeoJSON.FeatureCollection,
  styled: { featureId: string; color: string; width?: number; radius?: number; visible: boolean }[],
) {
  const styleMap = new Map(styled.map((s) => [s.featureId, s]));
  return {
    ...collection,
    features: collection.features.map((f, i) => {
      const id = String(f.id ?? f.properties?.OBJECTID ?? f.properties?.objectid ?? `feature-${i}`);
      const style = styleMap.get(id);
      return {
        ...f,
        properties: {
          ...f.properties,
          __id: id,
          __color: style?.visible ? style.color : 'rgba(0,0,0,0)',
          __width: style?.visible ? (style.width ?? 2) : 0,
          __radius: style?.visible ? (style.radius ?? 5) : 0,
        },
      };
    }),
  };
}

export function isLineLayer(layerId: LayerId) {
  const type = LAYER_METAS[layerId].geometryType;
  return type === 'LineString' || type === 'MultiLineString';
}

export function isPointLayer(layerId: LayerId) {
  const type = LAYER_METAS[layerId].geometryType;
  return type === 'Point' || type === 'MultiPoint';
}

export function isPolygonLayer(layerId: LayerId) {
  const type = LAYER_METAS[layerId].geometryType;
  return type === 'Polygon' || type === 'MultiPolygon';
}
