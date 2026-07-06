import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import {
  applyMapAction,
  resolveLayerAlias,
  resolveSource,
  type MapContext,
  type MapState,
  type RegionRef,
  type ZoomTarget,
} from '@smartterra/gis';
import { getLayerData } from './loadGeoData.js';

function run(ctx: MapContext, action: Parameters<typeof applyMapAction>[1]) {
  const result = applyMapAction(ctx, action);
  return JSON.stringify({ ...result, mapState: ctx.state });
}

export function buildAgentTools(ctx: MapContext): DynamicStructuredTool[] {
  const toolDefs = [
    {
      name: 'listLayers',
      description: 'Get layer names, feature counts, and attribute fields.',
      schema: z.object({}),
      func: async () => run(ctx, { type: 'listLayers' }),
    },
    {
      name: 'toggleLayer',
      description: 'Turn a layer on or off.',
      schema: z.object({
        layer: z.string().describe('Layer id or alias'),
        visible: z.boolean(),
      }),
      func: async ({ layer, visible }: { layer: string; visible: boolean }) =>
        run(ctx, { type: 'toggleLayer', layerId: resolveLayerAlias(layer), visible }),
    },
    {
      name: 'filterFeatures',
      description: 'Keep features matching an attribute rule (>, ==, contains, dates, etc.).',
      schema: z.object({
        layer: z.string(),
        attribute: z.string(),
        op: z.enum(['>', '<', '>=', '<=', '==', '!=', 'equals', 'contains', 'in', 'after', 'before', 'between']),
        value: z.union([z.string(), z.number(), z.array(z.string())]),
      }),
      func: async (args: { layer: string; attribute: string; op: string; value: unknown }) =>
        run(ctx, {
          type: 'filter',
          layerId: resolveLayerAlias(args.layer),
          filter: { attribute: args.attribute, op: args.op as never, value: args.value as never },
        }),
    },
    {
      name: 'styleBy',
      description: 'Colour a layer by attribute — categorised buckets or graduated ramp.',
      schema: z.object({
        layer: z.string(),
        attribute: z.string(),
        method: z.enum(['categorised', 'graduated']),
        bins: z.number().optional(),
      }),
      func: async (args: { layer: string; attribute: string; method: 'categorised' | 'graduated'; bins?: number }) =>
        run(ctx, {
          type: 'style',
          layerId: resolveLayerAlias(args.layer),
          attribute: args.attribute,
          method: args.method,
          bins: args.bins,
        }),
    },
    {
      name: 'zoomTo',
      description: 'Pan/zoom to a feature, filtered set, selection, zone, or bbox.',
      schema: z.object({
        targetType: z.enum(['feature', 'filtered', 'selection', 'drawnArea', 'pressureZone', 'bounds']),
        layer: z.string().optional(),
        featureId: z.string().optional(),
        zoneName: z.string().optional(),
        bounds: z.array(z.number()).length(4).optional(),
      }),
      func: async (args: {
        targetType: string;
        layer?: string;
        featureId?: string;
        zoneName?: string;
        bounds?: number[];
      }) => {
        let target: ZoomTarget;
        switch (args.targetType) {
          case 'feature':
            target = { type: 'feature', layerId: resolveLayerAlias(args.layer!), featureId: args.featureId! };
            break;
          case 'filtered':
            target = { type: 'filtered', layerId: resolveLayerAlias(args.layer!) };
            break;
          case 'selection':
            target = { type: 'selection' };
            break;
          case 'drawnArea':
            target = { type: 'drawnArea' };
            break;
          case 'pressureZone':
            target = { type: 'pressureZone', name: args.zoneName! };
            break;
          case 'bounds':
            target = { type: 'bounds', bounds: args.bounds as [number, number, number, number] };
            break;
          default:
            return JSON.stringify({ success: false, message: 'Invalid zoom target.', mapState: ctx.state });
        }
        return run(ctx, { type: 'zoom', target });
      },
    },
    {
      name: 'buffer',
      description: 'Draw a buffer polygon around a layer, filtered set, or selection.',
      schema: z.object({
        source: z.string().describe('Layer id, layer:filtered, or selection'),
        distanceMeters: z.number().positive(),
      }),
      func: async ({ source, distanceMeters }: { source: string; distanceMeters: number }) =>
        run(ctx, { type: 'buffer', source: resolveSource(source), distanceMeters }),
    },
    {
      name: 'selectWithin',
      description: 'Pick features inside a buffer, pressure zone, or drawn area.',
      schema: z.object({
        source: z.string().describe('Layer to select from'),
        regionType: z.enum(['buffer', 'pressureZone', 'drawn']),
        regionRef: z.string().optional().describe('buffer:last, buffer id, or zone name'),
      }),
      func: async (args: { source: string; regionType: string; regionRef?: string }) => {
        let region: RegionRef;
        if (args.regionType === 'buffer') {
          region = { type: 'buffer', ref: (args.regionRef ?? 'last') as 'last' };
        } else if (args.regionType === 'pressureZone') {
          region = { type: 'pressureZone', name: args.regionRef ?? '' };
        } else {
          region = { type: 'drawn' };
        }
        return run(ctx, { type: 'selectWithin', layerId: resolveLayerAlias(args.source), region });
      },
    },
    {
      name: 'measure',
      description: 'Get total distance or area for a layer or the current selection.',
      schema: z.object({
        kind: z.enum(['distance', 'area']),
        source: z.string().optional().describe('Layer or selection; defaults to selection'),
      }),
      func: async ({ kind, source }: { kind: 'distance' | 'area'; source?: string }) =>
        run(ctx, {
          type: 'measure',
          kind,
          source: source ? resolveSource(source) : undefined,
        }),
    },
    {
      name: 'aggregate',
      description: 'Run count/sum/min/max/mean/median on a layer (optionally filtered only).',
      schema: z.object({
        layer: z.string(),
        stat: z.enum(['count', 'sum', 'min', 'max', 'mean', 'median']),
        attribute: z.string().optional(),
        useFiltered: z.boolean().optional(),
      }),
      func: async (args: { layer: string; stat: 'count' | 'sum' | 'min' | 'max' | 'mean' | 'median'; attribute?: string; useFiltered?: boolean }) =>
        run(ctx, {
          type: 'aggregate',
          layerId: resolveLayerAlias(args.layer),
          stat: args.stat,
          attribute: args.attribute,
          useFiltered: args.useFiltered,
        }),
    },
  ];

  return toolDefs.map(
    (def) =>
      new DynamicStructuredTool({
        name: def.name,
        description: def.description,
        schema: def.schema,
        func: def.func,
      }),
  );
}

export function createMapContext(mapState: MapState): MapContext {
  return { state: structuredClone(mapState), layerData: getLayerData() };
}
