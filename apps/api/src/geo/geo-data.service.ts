import { Global, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyFilter,
  createInitialMapState,
  DATASET_FILES,
  LAYER_IDS,
  LAYER_METAS,
  type LayerData,
  type LayerId,
  type MapState,
} from '@smartterra/gis';
import type { FeatureCollection } from 'geojson';

@Global()
@Injectable()
export class GeoDataService implements OnModuleInit {
  private readonly logger = new Logger(GeoDataService.name);
  private layerData: Record<LayerId, LayerData> = {} as Record<LayerId, LayerData>;

  onModuleInit() {
    const dataDir = join(process.cwd(), 'data');
    for (const layerId of LAYER_IDS) {
      const filePath = join(dataDir, DATASET_FILES[layerId]);
      if (!existsSync(filePath)) {
        this.logger.warn(`Missing data file: ${filePath}. Run npm run data:download`);
        this.layerData[layerId] = {
          meta: LAYER_METAS[layerId],
          collection: { type: 'FeatureCollection', features: [] },
        };
        continue;
      }
      const raw = readFileSync(filePath, 'utf-8');
      const collection = JSON.parse(raw) as FeatureCollection;
      this.layerData[layerId] = { meta: LAYER_METAS[layerId], collection };
      this.logger.log(`Loaded ${layerId}: ${collection.features.length} features`);
    }
  }

  getLayerData(): Record<LayerId, LayerData> {
    return this.layerData;
  }

  createSessionState(): MapState {
    const state = createInitialMapState(LAYER_IDS);
    for (const layerId of LAYER_IDS) {
      state.layers[layerId].filteredFeatureIds = applyFilter(
        this.layerData[layerId].collection,
        null,
      );
    }
    return state;
  }
}
