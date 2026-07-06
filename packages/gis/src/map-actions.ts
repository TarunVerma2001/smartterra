import {
  aggregateFeatures,
  applyFilter,
  bufferFeatures,
  buildStyleConfig,
  getLayerSummary,
  measureGeometry,
  resolveSourceFeatures,
  resolveZoomTarget,
  selectWithinRegion,
} from './operations.js';
import { LAYER_IDS } from './constants.js';
import type {
  AggregateResult,
  AggregateStat,
  FilterCondition,
  LayerData,
  LayerId,
  MapState,
  RegionRef,
  SourceRef,
  StyleMethod,
  ToolResult,
  ZoomTarget,
} from './types.js';

export interface MapContext {
  state: MapState;
  layerData: Record<LayerId, LayerData>;
}

export type MapAction =
  | { type: 'toggleLayer'; layerId: LayerId; visible: boolean }
  | { type: 'filter'; layerId: LayerId; filter: FilterCondition | null }
  | { type: 'style'; layerId: LayerId; attribute: string; method: StyleMethod; bins?: number }
  | { type: 'zoom'; target: ZoomTarget }
  | { type: 'buffer'; source: SourceRef; distanceMeters: number }
  | { type: 'selectWithin'; layerId: LayerId; region: RegionRef }
  | { type: 'measure'; kind: 'distance' | 'area'; source?: SourceRef }
  | { type: 'aggregate'; layerId: LayerId; stat: AggregateStat; attribute?: string; useFiltered?: boolean }
  | { type: 'listLayers' };

export interface ActionResult {
  success: boolean;
  message: string;
  data?: unknown;
}

const LAYER_ALIASES: Record<string, LayerId> = {
  mains: 'distribution-mains',
  'water-mains': 'distribution-mains',
  transmission: 'transmission-mains',
  valves: 'control-valves',
};

export function resolveLayerAlias(layer: string): LayerId {
  const normalized = layer.toLowerCase().replace(/\s+/g, '-');
  if (LAYER_ALIASES[normalized]) return LAYER_ALIASES[normalized];
  if ((LAYER_IDS as readonly string[]).includes(normalized)) return normalized as LayerId;
  throw new Error(`Unknown layer: ${layer}`);
}

export function resolveSource(source: string): SourceRef {
  if (source === 'selection') return 'selection';
  if (source.includes(':filtered')) {
    const layerPart = source.replace(':filtered', '');
    return `${resolveLayerAlias(layerPart)}:filtered` as SourceRef;
  }
  return resolveLayerAlias(source);
}

export function applyMapAction(ctx: MapContext, action: MapAction): ActionResult {
  const { state, layerData } = ctx;

  switch (action.type) {
    case 'listLayers':
      return {
        success: true,
        message: 'Listed layers',
        data: getLayerSummary(layerData, state),
      };

    case 'toggleLayer': {
      state.layers[action.layerId].visible = action.visible;
      return {
        success: true,
        message: `${action.layerId} is now ${action.visible ? 'visible' : 'hidden'}.`,
      };
    }

    case 'filter': {
      const { layerId, filter } = action;
      state.layers[layerId].filter = filter;
      const total = layerData[layerId].collection.features.length;
      const matched = filter ? applyFilter(layerData[layerId].collection, filter).length : total;
      return {
        success: true,
        message: filter
          ? `Filtered ${layerId}: ${matched} of ${total} features match.`
          : `Cleared filter on ${layerId}.`,
        data: { matched, total },
      };
    }

    case 'style': {
      const { layerId, attribute, method, bins = 5 } = action;
      const features = resolveSourceFeatures(layerId, layerData, state);
      const style = buildStyleConfig(features, attribute, method, bins);
      if (!style) {
        return { success: false, message: `No ${method} style for ${attribute} on ${layerId}` };
      }
      state.layers[layerId].style = style;
      return {
        success: true,
        message: `Applied ${method} styling on ${layerId} by ${attribute} (${style.breaks.length} classes).`,
        data: style,
      };
    }

    case 'zoom': {
      const bbox = resolveZoomTarget(action.target, layerData, state);
      if (!bbox) {
        return { success: false, message: 'No zoom target found' };
      }
      state.viewport.bounds = bbox;
      return {
        success: true,
        message: `Zooming to bounds [${bbox.map((n) => n.toFixed(4)).join(', ')}].`,
        data: { bounds: bbox },
      };
    }

    case 'buffer': {
      const features = resolveSourceFeatures(action.source, layerData, state);
      const layerId = action.source.includes(':')
        ? (action.source.split(':')[0] as LayerId)
        : (action.source as LayerId);
      const result = bufferFeatures(features, action.distanceMeters, layerId, action.source);
      if (!result) {
        return { success: false, message: 'Nothing to buffer in that source' };
      }
      state.buffers.push(result);
      return {
        success: true,
        message: `Created ${action.distanceMeters}m buffer around ${features.length} feature(s).`,
        data: { bufferId: result.id },
      };
    }

    case 'selectWithin': {
      const selection = selectWithinRegion(action.layerId, action.region, layerData, state);
      if (!selection) {
        return { success: false, message: 'Region not found or empty' };
      }
      state.selection = selection;
      return {
        success: true,
        message: `Selected ${selection.featureIds.length} feature(s) in ${action.layerId}.`,
        data: { count: selection.featureIds.length },
      };
    }

    case 'measure': {
      const source = action.source ?? 'selection';
      const features = resolveSourceFeatures(source, layerData, state);
      const result = measureGeometry(action.kind, features);
      return result;
    }

    case 'aggregate': {
      const source: SourceRef = action.useFiltered
        ? `${action.layerId}:filtered`
        : action.layerId;
      const features = resolveSourceFeatures(source, layerData, state);
      const result = aggregateFeatures(features, action.stat, action.attribute);
      return {
        success: true,
        message: `${action.stat}${action.attribute ? ` of ${action.attribute}` : ''}: ${result.value} (${result.count} features).`,
        data: result,
      };
    }

    default:
      return { success: false, message: 'Unknown action.' };
  }
}

export type { AggregateResult, ToolResult };
