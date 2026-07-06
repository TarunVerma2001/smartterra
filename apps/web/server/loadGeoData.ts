import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FeatureCollection } from 'geojson';
import {
  DATASET_FILES,
  LAYER_IDS,
  LAYER_METAS,
  type LayerData,
  type LayerId,
} from '@smartterra/gis';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, '../public/data');

let layerData: Record<LayerId, LayerData> | null = null;

export function getLayerData(): Record<LayerId, LayerData> {
  if (layerData) return layerData;

  layerData = {} as Record<LayerId, LayerData>;
  for (const id of LAYER_IDS) {
    const file = join(dataDir, DATASET_FILES[id]);
    const collection = JSON.parse(readFileSync(file, 'utf-8')) as FeatureCollection;
    layerData[id] = { meta: LAYER_METAS[id], collection };
  }
  return layerData;
}
