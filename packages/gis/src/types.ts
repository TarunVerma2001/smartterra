import type { Feature, FeatureCollection, Geometry, Polygon } from 'geojson';

export type LayerId =
  | 'distribution-mains'
  | 'transmission-mains'
  | 'control-valves'
  | 'hydrants'
  | 'pressure-zones';

export type FilterOp =
  | '>'
  | '<'
  | '>='
  | '<='
  | '=='
  | '!='
  | 'equals'
  | 'contains'
  | 'in'
  | 'after'
  | 'before'
  | 'between';

export type StyleMethod = 'categorised' | 'graduated';

export type AggregateStat = 'count' | 'sum' | 'min' | 'max' | 'mean' | 'median';

export interface FilterCondition {
  attribute: string;
  op: FilterOp;
  value: string | number | boolean | string[] | [string, string];
}

export interface StyleBreak {
  label: string;
  min?: number;
  max?: number;
  value?: string | number;
  color: string;
  width?: number;
  radius?: number;
}

export interface StyleConfig {
  attribute: string;
  method: StyleMethod;
  breaks: StyleBreak[];
}

export interface LayerState {
  visible: boolean;
  filter: FilterCondition | null;
  style: StyleConfig | null;
  filteredFeatureIds: string[];
}

export interface BufferResult {
  id: string;
  sourceLayer: LayerId;
  sourceRef: string;
  distanceMeters: number;
  geometry: Polygon;
  featureIds: string[];
}

export interface SelectionState {
  layerId: LayerId;
  featureIds: string[];
  source: 'manual' | 'selectWithin' | 'filter';
}

export type BBox = [number, number, number, number];

export interface ViewportState {
  center: [number, number];
  zoom: number;
  bounds?: BBox;
}

export interface MapState {
  layers: Record<LayerId, LayerState>;
  selection: SelectionState | null;
  buffers: BufferResult[];
  drawRegion: Polygon | null;
  viewport: ViewportState;
}

export interface LayerMeta {
  id: LayerId;
  name: string;
  geometryType: 'LineString' | 'MultiLineString' | 'Point' | 'MultiPoint' | 'Polygon' | 'MultiPolygon';
  attributes: string[];
  defaultVisible: boolean;
}

export interface LayerData {
  meta: LayerMeta;
  collection: FeatureCollection;
}

export type SourceRef =
  | LayerId
  | `${LayerId}:filtered`
  | 'selection'
  | 'buffer:last';

export type ZoomTarget =
  | { type: 'feature'; layerId: LayerId; featureId: string }
  | { type: 'filtered'; layerId: LayerId }
  | { type: 'selection' }
  | { type: 'drawnArea' }
  | { type: 'pressureZone'; name: string }
  | { type: 'bounds'; bounds: BBox };

export type RegionRef =
  | { type: 'drawn' }
  | { type: 'pressureZone'; name: string }
  | { type: 'buffer'; ref: 'last' | string }
  | { type: 'polygon'; geometry: Polygon };

export interface ToolResult<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
}

export interface StyleFeatureResult {
  featureId: string;
  color: string;
  width?: number;
  radius?: number;
  visible: boolean;
}

export interface AggregateResult {
  stat: AggregateStat;
  attribute?: string;
  value: number;
  count: number;
}

export function getFeatureId(feature: Feature, index: number): string {
  const id = feature.id ?? feature.properties?.OBJECTID ?? feature.properties?.objectid;
  if (id != null) return String(id);
  return `feature-${index}`;
}

export function createInitialMapState(layerIds: LayerId[]): MapState {
  const layers = {} as Record<LayerId, LayerState>;
  for (const id of layerIds) {
    layers[id] = {
      visible: id !== 'transmission-mains',
      filter: null,
      style: null,
      filteredFeatureIds: [],
    };
  }
  return {
    layers,
    selection: null,
    buffers: [],
    drawRegion: null,
    viewport: {
      center: [-123.13, 49.285],
      zoom: 14,
    },
  };
}

export type GeoFeature = Feature<Geometry>;
