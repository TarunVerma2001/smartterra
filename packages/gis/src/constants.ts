import type { LayerId, LayerMeta } from './types.js';

export const LAYER_METAS: Record<LayerId, LayerMeta> = {
  'distribution-mains': {
    id: 'distribution-mains',
    name: 'Water Distribution Mains',
    geometryType: 'LineString',
    attributes: ['diameter_mm', 'material', 'installation_date', 'lining_material'],
    defaultVisible: true,
  },
  'transmission-mains': {
    id: 'transmission-mains',
    name: 'Water Transmission Mains',
    geometryType: 'LineString',
    attributes: ['diameter_mm', 'material', 'installation_date'],
    defaultVisible: false,
  },
  'control-valves': {
    id: 'control-valves',
    name: 'Water Control Valves',
    geometryType: 'Point',
    attributes: ['valve_type', 'diameter_mm', 'streetname'],
    defaultVisible: true,
  },
  hydrants: {
    id: 'hydrants',
    name: 'Water Hydrants',
    geometryType: 'Point',
    attributes: ['asset_id', 'flow_rate', 'colour', 'streetname', 'installation_date'],
    defaultVisible: true,
  },
  'pressure-zones': {
    id: 'pressure-zones',
    name: 'Water Pressure Zones',
    geometryType: 'Polygon',
    attributes: ['zone_name', 'zone_id', 'pressure'],
    defaultVisible: true,
  },
};

export const LAYER_IDS = Object.keys(LAYER_METAS) as LayerId[];

export const COLOR_RAMPS = {
  graduated: ['#eff3ff', '#bdd7e7', '#6baed6', '#3182bd', '#08519c'],
  categorised: ['#e41a1c', '#377eb8', '#4daf4a', '#984ea3', '#ff7f00', '#ffff33', '#a65628', '#f781bf'],
};

export const DEFAULT_BBOX: [number, number, number, number] = [-123.145, 49.275, -123.115, 49.295];

export const DATASET_FILES: Record<LayerId, string> = {
  'distribution-mains': 'water-distribution-mains.geojson',
  'transmission-mains': 'water-transmission-mains.geojson',
  'control-valves': 'water-control-valves.geojson',
  hydrants: 'water-hydrants.geojson',
  'pressure-zones': 'water-pressure-zones.geojson',
};

export const VANCOUVER_DATASET_URLS: Record<LayerId, string> = {
  'distribution-mains':
    'https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/water-distribution-mains/exports/geojson',
  'transmission-mains':
    'https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/water-transmission-mains/exports/geojson',
  'control-valves':
    'https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/water-control-valves/exports/geojson',
  hydrants:
    'https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/water-hydrants/exports/geojson',
  'pressure-zones':
    'https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/water-pressure-zones/exports/geojson',
};
