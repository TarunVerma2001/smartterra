import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  clipCollectionToBbox,
  DEFAULT_BBOX,
  DATASET_FILES,
  LAYER_IDS,
  LAYER_METAS,
  simplifyCollection,
  VANCOUVER_DATASET_URLS,
  type LayerId,
} from '@smartterra/gis';
import type { FeatureCollection } from 'geojson';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const OUTPUT_DIRS = [
  join(root, 'apps/web/public/data'),
  join(root, 'apps/api/data'),
];

async function fetchLayer(layerId: LayerId): Promise<FeatureCollection> {
  const url = VANCOUVER_DATASET_URLS[layerId];
  console.log(`Downloading ${LAYER_METAS[layerId].name}...`);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to download ${layerId}: ${res.status} ${res.statusText}`);
  }
  const data = (await res.json()) as FeatureCollection;
  const clipped = clipCollectionToBbox(data, DEFAULT_BBOX);
  const simplified = simplifyCollection(clipped);
  console.log(`  ${layerId}: ${data.features.length} → ${simplified.features.length} features (clipped)`);
  return simplified;
}

function writeOutputs(filename: string, data: FeatureCollection) {
  const json = JSON.stringify(data);
  for (const dir of OUTPUT_DIRS) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, filename), json);
  }
}

async function main() {
  console.log('SmartTerra data download — West End bbox', DEFAULT_BBOX);
  for (const layerId of LAYER_IDS) {
    try {
      const collection = await fetchLayer(layerId);
      writeOutputs(DATASET_FILES[layerId], collection);
    } catch (err) {
      console.error(`Error processing ${layerId}:`, err);
      process.exitCode = 1;
    }
  }
  console.log('Done. GeoJSON written to apps/web/public/data and apps/api/data');
}

main();
