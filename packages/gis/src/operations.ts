import * as turf from '@turf/turf';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { COLOR_RAMPS } from './constants.js';
import type {
  AggregateResult,
  AggregateStat,
  BBox,
  BufferResult,
  FilterCondition,
  FilterOp,
  GeoFeature,
  LayerData,
  LayerId,
  MapState,
  RegionRef,
  SelectionState,
  SourceRef,
  StyleConfig,
  StyleFeatureResult,
  StyleMethod,
  ToolResult,
  ZoomTarget,
} from './types.js';
import { getFeatureId } from './types.js';

function normalizeAttr(name: string): string {
  return name.toUpperCase().replace(/\s+/g, '_');
}

function getProperty(feature: GeoFeature, attribute: string): unknown {
  if (!feature.properties) return undefined;
  const target = normalizeAttr(attribute);

  const aliases: Record<string, string[]> = {
    DIAMETER: ['DIAMETER_MM', 'DIAMETER', 'PIPE_DIAMETER'],
    MATERIAL: ['MATERIAL', 'LINING_MATERIAL'],
    INSTALL_DATE: ['INSTALLATION_DATE', 'INSTALL_DATE', 'INSTALLED'],
    PIPE_LENGTH: ['PIPE_LENGTH', 'LENGTH', 'SHAPE_LENGTH'],
    VALVE_TYPE: ['VALVE_TYPE', 'TYPE'],
    ZONE_NAME: ['ZONE_NAME', 'NAME', 'PRESSURE_ZONE'],
    FLOW_RATE: ['FLOW_RATE', 'FLOW'],
    STREETNAME: ['STREETNAME', 'STREET_NAME', 'STREET'],
  };

  const candidates = new Set<string>([target, ...(aliases[target] ?? [])]);

  for (const [key, value] of Object.entries(feature.properties)) {
    const normalizedKey = normalizeAttr(key);
    if (candidates.has(normalizedKey)) return value;
    if (target.includes('DIAMETER') && normalizedKey.includes('DIAMETER')) return value;
    if (target.includes('INSTALL') && normalizedKey.includes('INSTALL')) return value;
    if (target.includes('MATERIAL') && normalizedKey.includes('MATERIAL')) return value;
    if (target.includes('ZONE') && normalizedKey.includes('ZONE')) return value;
  }
  return undefined;
}

function parseNumber(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function parseDate(value: unknown): Date | null {
  if (value == null || value === '') return null;
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function evaluateFilter(feature: GeoFeature, filter: FilterCondition): boolean {
  const raw = getProperty(feature, filter.attribute);
  const { op, value } = filter;

  if (raw == null) return false;

  const numericOps: FilterOp[] = ['>', '<', '>=', '<=', '==', '!='];
  if (numericOps.includes(op)) {
    const left = parseNumber(raw);
    const right = parseNumber(value);
    if (left == null || right == null) return false;
    switch (op) {
      case '>':
        return left > right;
      case '<':
        return left < right;
      case '>=':
        return left >= right;
      case '<=':
        return left <= right;
      case '==':
        return left === right;
      case '!=':
        return left !== right;
      default:
        return false;
    }
  }

  if (op === 'after' || op === 'before' || op === 'between') {
    const left = parseDate(raw);
    if (!left) return false;
    if (op === 'after') {
      const right = parseDate(value);
      return right ? left > right : false;
    }
    if (op === 'before') {
      const right = parseDate(value);
      return right ? left < right : false;
    }
    if (op === 'between' && Array.isArray(value) && value.length === 2) {
      const start = parseDate(value[0]);
      const end = parseDate(value[1]);
      return start && end ? left >= start && left <= end : false;
    }
    return false;
  }

  const str = String(raw).toLowerCase();
  if (op === 'equals' || op === '==') {
    return str === String(value).toLowerCase();
  }
  if (op === 'contains') {
    return str.includes(String(value).toLowerCase());
  }
  if (op === 'in' && Array.isArray(value)) {
    return value.map((v) => String(v).toLowerCase()).includes(str);
  }
  if (op === '!=') {
    return str !== String(value).toLowerCase();
  }
  return false;
}

export function applyFilter(
  collection: FeatureCollection,
  filter: FilterCondition | null,
): string[] {
  if (!filter) {
    return collection.features.map((f, i) => getFeatureId(f, i));
  }
  return collection.features
    .filter((f) => evaluateFilter(f as GeoFeature, filter))
    .map((f, i) => getFeatureId(f, i));
}

export function getFilteredIds(
  collection: FeatureCollection,
  filter: FilterCondition | null,
): Set<string> | null {
  if (!filter) return null;
  return new Set(applyFilter(collection, filter));
}

export function resolveSourceFeatures(
  source: SourceRef,
  layerData: Record<LayerId, LayerData>,
  state: MapState,
): GeoFeature[] {
  if (source === 'selection') {
    if (!state.selection) return [];
    const layer = layerData[state.selection.layerId];
    const idSet = new Set(state.selection.featureIds);
    return layer.collection.features.filter((f, i) => idSet.has(getFeatureId(f, i))) as GeoFeature[];
  }

  const [layerId, modifier] = source.includes(':')
    ? (source.split(':') as [LayerId, string])
    : [source as LayerId, null];

  const layer = layerData[layerId];
  if (!layer) return [];

  if (modifier === 'filtered') {
    const filter = state.layers[layerId]?.filter ?? null;
    const ids = getFilteredIds(layer.collection, filter);
    if (!ids) return layer.collection.features as GeoFeature[];
    return layer.collection.features.filter((f, i) => ids.has(getFeatureId(f, i))) as GeoFeature[];
  }

  return layer.collection.features as GeoFeature[];
}

function uniqueValues(features: GeoFeature[], attribute: string): (string | number)[] {
  const values = new Set<string | number>();
  for (const f of features) {
    const v = getProperty(f, attribute);
    if (v != null && v !== '') values.add(typeof v === 'number' ? v : String(v));
  }
  return [...values].sort((a, b) => String(a).localeCompare(String(b)));
}

function numericValues(features: GeoFeature[], attribute: string): number[] {
  return features
    .map((f) => parseNumber(getProperty(f, attribute)))
    .filter((n): n is number => n != null);
}

export function buildStyleConfig(
  features: GeoFeature[],
  attribute: string,
  method: StyleMethod,
  bins = 5,
): StyleConfig | null {
  if (features.length === 0) return null;

  if (method === 'categorised') {
    const values = uniqueValues(features, attribute);
    const breaks = values.map((value, i) => ({
      label: String(value),
      value,
      color: COLOR_RAMPS.categorised[i % COLOR_RAMPS.categorised.length],
    }));
    return { attribute, method, breaks };
  }

  const nums = numericValues(features, attribute);
  if (nums.length === 0) return null;
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const step = max === min ? 1 : (max - min) / bins;
  const breaks = Array.from({ length: bins }, (_, i) => {
    const bMin = min + step * i;
    const bMax = i === bins - 1 ? max : min + step * (i + 1);
    return {
      label: `${Math.round(bMin)}–${Math.round(bMax)}`,
      min: bMin,
      max: bMax,
      color: COLOR_RAMPS.graduated[i % COLOR_RAMPS.graduated.length],
      width: 2 + i,
    };
  });
  return { attribute, method, breaks };
}

export function styleFeatures(
  collection: FeatureCollection,
  style: StyleConfig | null,
  visibleIds: Set<string> | null,
): StyleFeatureResult[] {
  return collection.features.map((feature, index) => {
    const featureId = getFeatureId(feature, index);
    const visible = visibleIds ? visibleIds.has(featureId) : true;
    if (!style || !visible) {
      return { featureId, color: '#64748b', width: 2, radius: 5, visible };
    }

    const raw = getProperty(feature as GeoFeature, style.attribute);
    let color = '#64748b';
    let width = 2;
    let radius = 5;

    if (style.method === 'categorised') {
      const match = style.breaks.find((b) => String(b.value).toLowerCase() === String(raw).toLowerCase());
      if (match) {
        color = match.color;
        width = match.width ?? 2;
        radius = match.radius ?? 5;
      }
    } else {
      const num = parseNumber(raw);
      if (num != null) {
        const match = style.breaks.find((b) => num >= (b.min ?? -Infinity) && num <= (b.max ?? Infinity));
        if (match) {
          color = match.color;
          width = match.width ?? 2;
          radius = match.radius ?? 5;
        }
      }
    }

    return { featureId, color, width, radius, visible };
  });
}

export function computeBounds(features: GeoFeature[]): BBox | null {
  if (features.length === 0) return null;
  const fc = turf.featureCollection(features);
  return turf.bbox(fc) as BBox;
}

export function resolveZoomTarget(
  target: ZoomTarget,
  layerData: Record<LayerId, LayerData>,
  state: MapState,
): BBox | null {
  switch (target.type) {
    case 'feature': {
      const layer = layerData[target.layerId];
      const feature = layer.collection.features.find(
        (f, i) => getFeatureId(f, i) === target.featureId,
      );
      return feature ? (turf.bbox(feature) as BBox) : null;
    }
    case 'filtered': {
      const collection = layerData[target.layerId].collection;
      const filter = state.layers[target.layerId]?.filter ?? null;
      const ids = getFilteredIds(collection, filter);
      const features = (ids
        ? collection.features.filter((f, i) => ids.has(getFeatureId(f, i)))
        : collection.features) as GeoFeature[];
      return computeBounds(features);
    }
    case 'selection': {
      if (!state.selection) return null;
      const layer = layerData[state.selection.layerId];
      const idSet = new Set(state.selection.featureIds);
      const features = layer.collection.features.filter((f, i) =>
        idSet.has(getFeatureId(f, i)),
      ) as GeoFeature[];
      return computeBounds(features);
    }
    case 'drawnArea':
      return null;
    case 'pressureZone': {
      const layer = layerData['pressure-zones'];
      const feature = layer.collection.features.find((f) => {
        const name = getProperty(f as GeoFeature, 'ZONE_NAME') ?? getProperty(f as GeoFeature, 'name');
        return String(name).toLowerCase().includes(target.name.toLowerCase());
      });
      return feature ? (turf.bbox(feature) as BBox) : null;
    }
    case 'bounds':
      return target.bounds;
    default:
      return null;
  }
}

export function bufferFeatures(
  features: GeoFeature[],
  distanceMeters: number,
  sourceLayer: LayerId,
  sourceRef: string,
): BufferResult | null {
  if (features.length === 0) return null;
  const fc = turf.featureCollection(features);
  const buffered = turf.buffer(fc, distanceMeters, { units: 'meters' }) as GeoFeature | FeatureCollection;
  if (!buffered) return null;

  let geometry: Polygon | null = null;

  if ('features' in buffered) {
    const polys = buffered.features.filter(
      (f) => f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon',
    );
    if (polys.length === 1 && polys[0].geometry.type === 'Polygon') {
      geometry = polys[0].geometry;
    } else if (polys.length > 0) {
      const unioned = turf.union(turf.featureCollection(polys) as any);
      if (unioned?.geometry.type === 'Polygon') {
        geometry = unioned.geometry;
      } else if (unioned?.geometry.type === 'MultiPolygon') {
        geometry = { type: 'Polygon', coordinates: unioned.geometry.coordinates[0] };
      } else {
        const hull = turf.convex(turf.featureCollection(polys));
        if (hull?.geometry.type === 'Polygon') geometry = hull.geometry;
      }
    }
  } else if (buffered.geometry.type === 'Polygon') {
    geometry = buffered.geometry;
  } else if (buffered.geometry.type === 'MultiPolygon') {
    geometry = { type: 'Polygon', coordinates: buffered.geometry.coordinates[0] };
  }

  if (!geometry) return null;

  return {
    id: `buffer-${Date.now()}`,
    sourceLayer,
    sourceRef,
    distanceMeters,
    geometry,
    featureIds: features.map((f, i) => getFeatureId(f, i)),
  };
}

function resolveRegionPolygon(
  region: RegionRef,
  layerData: Record<LayerId, LayerData>,
  state: MapState,
): Polygon | null {
  switch (region.type) {
    case 'drawn':
      return null;
    case 'buffer': {
      if (region.ref === 'last') {
        return state.buffers[state.buffers.length - 1]?.geometry ?? null;
      }
      return state.buffers.find((b) => b.id === region.ref)?.geometry ?? null;
    }
    case 'pressureZone': {
      const layer = layerData['pressure-zones'];
      const feature = layer.collection.features.find((f) => {
        const name = getProperty(f as GeoFeature, 'ZONE_NAME') ?? getProperty(f as GeoFeature, 'name');
        return String(name).toLowerCase().includes(region.name.toLowerCase());
      });
      if (!feature) return null;
      if (feature.geometry.type === 'Polygon') return feature.geometry;
      if (feature.geometry.type === 'MultiPolygon') {
        return feature.geometry.coordinates.length > 0
          ? { type: 'Polygon', coordinates: feature.geometry.coordinates[0] }
          : null;
      }
      return null;
    }
    case 'polygon':
      return region.geometry;
    default:
      return null;
  }
}

export function selectWithinRegion(
  sourceLayerId: LayerId,
  region: RegionRef,
  layerData: Record<LayerId, LayerData>,
  state: MapState,
): SelectionState | null {
  const polygon = resolveRegionPolygon(region, layerData, state);
  if (!polygon) return null;

  const regionFeature = turf.feature(polygon);
  const layer = layerData[sourceLayerId];
  const selectedIds: string[] = [];

  for (let i = 0; i < layer.collection.features.length; i++) {
    const feature = layer.collection.features[i] as GeoFeature;
    const id = getFeatureId(feature, i);
    const filter = state.layers[sourceLayerId]?.filter ?? null;
    const filteredIds = getFilteredIds(layer.collection, filter);
    if (filteredIds && !filteredIds.has(id)) continue;

    let inside = false;
    if (feature.geometry.type === 'Point') {
      inside = turf.booleanPointInPolygon(feature.geometry.coordinates, regionFeature);
    } else {
      inside = turf.booleanWithin(feature, regionFeature);
    }
    if (inside) selectedIds.push(id);
  }

  return {
    layerId: sourceLayerId,
    featureIds: selectedIds,
    source: 'selectWithin',
  };
}

export function measureGeometry(
  kind: 'distance' | 'area',
  features: GeoFeature[],
): ToolResult<{ value: number; unit: string }> {
  if (features.length === 0) {
    return { success: false, message: 'No features to measure.' };
  }

  if (kind === 'distance') {
    const lineFeatures = features.filter(
      (f) => f.geometry.type === 'LineString' || f.geometry.type === 'MultiLineString',
    );
    if (lineFeatures.length === 0) {
      return { success: false, message: 'No line features to measure distance.' };
    }
    const totalKm = lineFeatures.reduce((sum, f) => sum + turf.length(f, { units: 'kilometers' }), 0);
    return {
      success: true,
      message: `Total distance: ${totalKm.toFixed(2)} km`,
      data: { value: totalKm, unit: 'km' },
    };
  }

  let totalArea = 0;
  for (const f of features) {
    if (f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon') {
      totalArea += turf.area(f);
    } else if (f.geometry.type === 'Point') {
      totalArea += 1;
    } else {
      const buffered = turf.buffer(f, 1, { units: 'meters' });
      if (buffered) totalArea += turf.area(buffered);
    }
  }

  return {
    success: true,
    message: `Total area: ${totalArea.toFixed(0)} m² (${(totalArea / 10000).toFixed(2)} ha)`,
    data: { value: totalArea, unit: 'm²' },
  };
}

export function aggregateFeatures(
  features: GeoFeature[],
  stat: AggregateStat,
  attribute?: string,
): AggregateResult {
  if (stat === 'count') {
    return { stat, value: features.length, count: features.length };
  }

  if (!attribute) {
    return { stat, value: 0, count: 0 };
  }

  const nums = features
    .map((f) => parseNumber(getProperty(f, attribute)))
    .filter((n): n is number => n != null);

  if (nums.length === 0) {
    return { stat, attribute, value: 0, count: 0 };
  }

  const sorted = [...nums].sort((a, b) => a - b);
  let value = 0;
  switch (stat) {
    case 'sum':
      value = nums.reduce((a, b) => a + b, 0);
      break;
    case 'min':
      value = sorted[0];
      break;
    case 'max':
      value = sorted[sorted.length - 1];
      break;
    case 'mean':
      value = nums.reduce((a, b) => a + b, 0) / nums.length;
      break;
    case 'median':
      value =
        sorted.length % 2 === 0
          ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
          : sorted[Math.floor(sorted.length / 2)];
      break;
    default:
      value = 0;
  }

  return { stat, attribute, value, count: nums.length };
}

export function getLayerSummary(layerData: Record<LayerId, LayerData>, state: MapState) {
  return (Object.keys(layerData) as LayerId[]).map((id) => {
    const meta = layerData[id].meta;
    const layerState = state.layers[id];
    return {
      id,
      name: meta.name,
      visible: layerState.visible,
      totalFeatures: layerData[id].collection.features.length,
      filteredCount: layerState.filter
        ? (getFilteredIds(layerData[id].collection, layerState.filter)?.size ?? 0)
        : layerData[id].collection.features.length,
      attributes: meta.attributes,
      geometryType: meta.geometryType,
    };
  });
}

export function clipCollectionToBbox(
  collection: FeatureCollection,
  bbox: BBox,
): FeatureCollection {
  const bboxPoly = turf.bboxPolygon(bbox);
  const clipped: Feature[] = [];
  for (const feature of collection.features) {
    try {
      if (turf.booleanIntersects(feature, bboxPoly)) {
        clipped.push(feature);
      }
    } catch {
      // skip invalid geometries
    }
  }
  return turf.featureCollection(clipped);
}

export function simplifyCollection(
  collection: FeatureCollection,
  tolerance = 0.00005,
): FeatureCollection {
  return turf.featureCollection(
    collection.features.map((f) => {
      try {
        return turf.simplify(f, { tolerance, highQuality: false });
      } catch {
        return f;
      }
    }),
  );
}
