import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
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
  type LayerId,
  type MapState,
  type RegionRef,
  type SourceRef,
  type ZoomTarget,
} from '@smartterra/gis';
import { GeoDataService } from '../../geo/geo-data.service';
import { SessionStore } from '../session.store';

const LAYER_ID_SCHEMA = z.enum([
  'distribution-mains',
  'transmission-mains',
  'control-valves',
  'hydrants',
  'pressure-zones',
]);

function resolveLayerAlias(layer: string): LayerId {
  const normalized = layer.toLowerCase().replace(/\s+/g, '-');
  if (normalized === 'mains' || normalized === 'water-mains') return 'distribution-mains';
  if (normalized === 'transmission') return 'transmission-mains';
  if (normalized === 'valves') return 'control-valves';
  if (LAYER_ID_SCHEMA.safeParse(normalized).success) return normalized as LayerId;
  throw new Error(`Unknown layer "${layer}". Use listLayers to see available layers.`);
}

function resolveSource(source: string): SourceRef {
  if (source === 'selection') return 'selection';
  if (source.includes(':filtered')) {
    const layerPart = source.replace(':filtered', '');
    return `${resolveLayerAlias(layerPart)}:filtered` as SourceRef;
  }
  return resolveLayerAlias(source);
}

function withSession(
  sessionStore: SessionStore,
  geoData: GeoDataService,
  sessionId: string,
  fn: (state: MapState) => { message: string; data?: unknown },
) {
  const state = sessionStore.getOrCreate(sessionId);
  const layerData = geoData.getLayerData();
  const result = fn(state);
  sessionStore.update(sessionId, state);
  return JSON.stringify({ success: true, ...result, mapState: state });
}

export function buildAgentTools(
  sessionStore: SessionStore,
  geoData: GeoDataService,
  sessionId: string,
): DynamicStructuredTool[] {
  const layerData = geoData.getLayerData();

  const listLayers = new DynamicStructuredTool({
    name: 'listLayers',
    description: 'List all available map layers with feature counts and attributes.',
    schema: z.object({}),
    func: async () => {
      const state = sessionStore.getOrCreate(sessionId);
      return JSON.stringify({
        success: true,
        message: 'Listed available layers.',
        data: getLayerSummary(layerData, state),
        mapState: state,
      });
    },
  });

  const toggleLayer = new DynamicStructuredTool({
    name: 'toggleLayer',
    description: 'Show or hide a map layer.',
    schema: z.object({
      layer: z.string().describe('Layer id or alias'),
      visible: z.boolean(),
    }),
    func: async ({ layer, visible }) =>
      withSession(sessionStore, geoData, sessionId, (state) => {
        const layerId = resolveLayerAlias(layer);
        state.layers[layerId].visible = visible;
        return {
          message: `${layerId} is now ${visible ? 'visible' : 'hidden'}.`,
        };
      }),
  });

  const filterFeatures = new DynamicStructuredTool({
    name: 'filterFeatures',
    description: 'Filter a layer by attribute condition (numeric, categorical, or date).',
    schema: z.object({
      layer: z.string(),
      attribute: z.string(),
      op: z.enum(['>', '<', '>=', '<=', '==', '!=', 'equals', 'contains', 'in', 'after', 'before', 'between']),
      value: z.union([z.string(), z.number(), z.array(z.string())]),
    }),
    func: async ({ layer, attribute, op, value }) =>
      withSession(sessionStore, geoData, sessionId, (state) => {
        const layerId = resolveLayerAlias(layer);
        const filter = { attribute, op, value };
        state.layers[layerId].filter = filter;
        const ids = applyFilter(layerData[layerId].collection, filter);
        state.layers[layerId].filteredFeatureIds = ids;
        return {
          message: `Filtered ${layerId}: ${ids.length} of ${layerData[layerId].collection.features.length} features match.`,
          data: { matched: ids.length, total: layerData[layerId].collection.features.length },
        };
      }),
  });

  const styleBy = new DynamicStructuredTool({
    name: 'styleBy',
    description: 'Colour features by attribute using categorised or graduated symbology.',
    schema: z.object({
      layer: z.string(),
      attribute: z.string(),
      method: z.enum(['categorised', 'graduated']),
      bins: z.number().optional(),
    }),
    func: async ({ layer, attribute, method, bins }) =>
      withSession(sessionStore, geoData, sessionId, (state) => {
        const layerId = resolveLayerAlias(layer);
        const features = resolveSourceFeatures(layerId, layerData, state);
        const style = buildStyleConfig(features, attribute, method, bins ?? 5);
        if (!style) {
          return { message: `Could not build ${method} style for ${attribute} on ${layerId}.` };
        }
        state.layers[layerId].style = style;
        return {
          message: `Applied ${method} styling on ${layerId} by ${attribute} (${style.breaks.length} classes).`,
          data: style,
        };
      }),
  });

  const zoomTo = new DynamicStructuredTool({
    name: 'zoomTo',
    description: 'Zoom map to a feature, filtered set, selection, drawn area, pressure zone, or bounds.',
    schema: z.object({
      targetType: z.enum(['feature', 'filtered', 'selection', 'drawnArea', 'pressureZone', 'bounds']),
      layer: z.string().optional(),
      featureId: z.string().optional(),
      zoneName: z.string().optional(),
      bounds: z.array(z.number()).length(4).optional(),
    }),
    func: async ({ targetType, layer, featureId, zoneName, bounds }) =>
      withSession(sessionStore, geoData, sessionId, (state) => {
        let target: ZoomTarget;
        switch (targetType) {
          case 'feature':
            target = { type: 'feature', layerId: resolveLayerAlias(layer!), featureId: featureId! };
            break;
          case 'filtered':
            target = { type: 'filtered', layerId: resolveLayerAlias(layer!) };
            break;
          case 'selection':
            target = { type: 'selection' };
            break;
          case 'drawnArea':
            target = { type: 'drawnArea' };
            break;
          case 'pressureZone':
            target = { type: 'pressureZone', name: zoneName! };
            break;
          case 'bounds':
            target = { type: 'bounds', bounds: bounds as [number, number, number, number] };
            break;
          default:
            return { message: 'Invalid zoom target.' };
        }
        const bbox = resolveZoomTarget(target, layerData, state);
        if (!bbox) {
          return { message: 'Could not resolve zoom target — no features or region found.' };
        }
        state.viewport.bounds = bbox;
        return { message: `Zooming to bounds [${bbox.map((n) => n.toFixed(4)).join(', ')}].`, data: { bounds: bbox } };
      }),
  });

  const buffer = new DynamicStructuredTool({
    name: 'buffer',
    description: 'Buffer features by distance in metres.',
    schema: z.object({
      source: z.string().describe('Layer id, layer:filtered, or selection'),
      distanceMeters: z.number().positive(),
    }),
    func: async ({ source, distanceMeters }) =>
      withSession(sessionStore, geoData, sessionId, (state) => {
        const sourceRef = resolveSource(source);
        const features = resolveSourceFeatures(sourceRef, layerData, state);
        const layerId = sourceRef.includes(':') ? (sourceRef.split(':')[0] as LayerId) : (sourceRef as LayerId);
        const result = bufferFeatures(features, distanceMeters, layerId, source);
        if (!result) {
          return { message: `Buffer failed — no features in source "${source}".` };
        }
        state.buffers.push(result);
        return {
          message: `Created ${distanceMeters}m buffer around ${features.length} feature(s).`,
          data: { bufferId: result.id },
        };
      }),
  });

  const selectWithin = new DynamicStructuredTool({
    name: 'selectWithin',
    description: 'Select features from a layer that fall inside a region (buffer:last, pressure zone, or drawn polygon).',
    schema: z.object({
      source: z.string().describe('Layer to select from'),
      regionType: z.enum(['buffer', 'pressureZone', 'drawn']),
      regionRef: z.string().optional().describe('buffer:last, buffer id, or zone name'),
    }),
    func: async ({ source, regionType, regionRef }) =>
      withSession(sessionStore, geoData, sessionId, (state) => {
        const layerId = resolveLayerAlias(source);
        let region: RegionRef;
        if (regionType === 'buffer') {
          region = { type: 'buffer', ref: (regionRef ?? 'last') as 'last' };
        } else if (regionType === 'pressureZone') {
          region = { type: 'pressureZone', name: regionRef ?? '' };
        } else {
          region = { type: 'drawn' };
        }
        const selection = selectWithinRegion(layerId, region, layerData, state);
        if (!selection) {
          return { message: 'Selection failed — region not found or empty.' };
        }
        state.selection = selection;
        return {
          message: `Selected ${selection.featureIds.length} feature(s) in ${layerId}.`,
          data: { count: selection.featureIds.length },
        };
      }),
  });

  const measure = new DynamicStructuredTool({
    name: 'measure',
    description: 'Measure distance or area of features or current selection.',
    schema: z.object({
      kind: z.enum(['distance', 'area']),
      source: z.string().optional().describe('Layer or selection; defaults to selection'),
    }),
    func: async ({ kind, source }) => {
      const state = sessionStore.getOrCreate(sessionId);
      const ref = source ? resolveSource(source) : ('selection' as SourceRef);
      const features = resolveSourceFeatures(ref, layerData, state);
      const result = measureGeometry(kind, features);
      return JSON.stringify({ ...result, mapState: state });
    },
  });

  const aggregate = new DynamicStructuredTool({
    name: 'aggregate',
    description: 'Compute count, sum, min, max, mean, or median over a layer or filtered set.',
    schema: z.object({
      layer: z.string(),
      stat: z.enum(['count', 'sum', 'min', 'max', 'mean', 'median']),
      attribute: z.string().optional(),
      useFiltered: z.boolean().optional(),
    }),
    func: async ({ layer, stat, attribute, useFiltered }) =>
      withSession(sessionStore, geoData, sessionId, (state) => {
        const layerId = resolveLayerAlias(layer);
        const source: SourceRef = useFiltered ? `${layerId}:filtered` : layerId;
        const features = resolveSourceFeatures(source, layerData, state);
        const result = aggregateFeatures(features, stat, attribute);
        return {
          message: `${stat}${attribute ? ` of ${attribute}` : ''}: ${result.value} (${result.count} features).`,
          data: result,
        };
      }),
  });

  return [listLayers, toggleLayer, filterFeatures, styleBy, zoomTo, buffer, selectWithin, measure, aggregate];
}
