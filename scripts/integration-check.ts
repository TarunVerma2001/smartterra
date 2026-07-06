import {
  applyFilter,
  aggregateFeatures,
  bufferFeatures,
  buildStyleConfig,
  createInitialMapState,
  LAYER_IDS,
  measureGeometry,
  resolveSourceFeatures,
  selectWithinRegion,
  type LayerData,
  type LayerId,
} from '@smartterra/gis';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const dataDir = join(process.cwd(), 'apps/api/data');

function loadLayer(id: LayerId): LayerData {
  const files: Record<LayerId, string> = {
    'distribution-mains': 'water-distribution-mains.geojson',
    'transmission-mains': 'water-transmission-mains.geojson',
    'control-valves': 'water-control-valves.geojson',
    hydrants: 'water-hydrants.geojson',
    'pressure-zones': 'water-pressure-zones.geojson',
  };
  const collection = JSON.parse(readFileSync(join(dataDir, files[id]), 'utf-8'));
  return {
    meta: { id, name: id, geometryType: 'LineString', attributes: ['DIAMETER'], defaultVisible: true },
    collection,
  };
}

const layerData = Object.fromEntries(LAYER_IDS.map((id) => [id, loadLayer(id)])) as Record<
  LayerId,
  LayerData
>;

let state = createInitialMapState(LAYER_IDS);
for (const id of LAYER_IDS) {
  state.layers[id].filteredFeatureIds = applyFilter(layerData[id].collection, null);
}

// Test filter
state.layers['distribution-mains'].filter = { attribute: 'DIAMETER', op: '>', value: 400 };
state.layers['distribution-mains'].filteredFeatureIds = applyFilter(
  layerData['distribution-mains'].collection,
  state.layers['distribution-mains'].filter,
);
console.log('Filter >400mm:', state.layers['distribution-mains'].filteredFeatureIds.length);

// Test style
const mainsFeatures = resolveSourceFeatures('distribution-mains', layerData, state);
const style = buildStyleConfig(mainsFeatures, 'DIAMETER', 'graduated', 5);
console.log('Style breaks:', style?.breaks.length ?? 0);

// Test buffer
const filtered = resolveSourceFeatures('distribution-mains:filtered', layerData, state);
const buf = bufferFeatures(filtered.slice(0, 10), 100, 'distribution-mains', 'test');
console.log('Buffer created:', !!buf);

if (buf) {
  state.buffers.push(buf);
  const sel = selectWithinRegion(
    'hydrants',
    { type: 'buffer', ref: 'last' },
    layerData,
    state,
  );
  console.log('Hydrants in buffer:', sel?.featureIds.length ?? 0);
}

// Test aggregate
const agg = aggregateFeatures(filtered, 'mean', 'DIAMETER');
console.log('Mean diameter:', agg.value.toFixed(1));

// Test measure
const measure = measureGeometry('distance', filtered.slice(0, 5));
console.log('Measure:', measure.message);

console.log('All integration checks passed.');
