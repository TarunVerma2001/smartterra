import { useCallback, useEffect, useMemo, useRef } from 'react';
import Map, { Layer, Source, NavigationControl, type MapRef } from 'react-map-gl/maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';
import { LAYER_IDS, getFilteredIds, styleFeatures, type LayerId } from '@smartterra/gis';
import { useMapStore } from '../store/mapStore';
import { enrichGeoJson, isLineLayer, isPointLayer, isPolygonLayer } from './styleUtils';

export function MapView() {
  const mapRef = useRef<MapRef>(null);
  const { layers, mapState, setSelectedFeature } = useMapStore();

  useEffect(() => {
    if (mapState.viewport.bounds && mapRef.current) {
      mapRef.current.fitBounds(
        [
          [mapState.viewport.bounds[0], mapState.viewport.bounds[1]],
          [mapState.viewport.bounds[2], mapState.viewport.bounds[3]],
        ],
        { padding: 40, duration: 800 },
      );
    }
  }, [mapState.viewport.bounds]);

  const onClick = useCallback(
    (e: { features?: GeoJSON.Feature[]; lngLat: { lng: number; lat: number } }) => {
      const mapFeature = e.features?.[0] as GeoJSON.Feature & { layer?: { id?: string } };
      if (!mapFeature?.properties) return;
      const layerId = mapFeature.layer?.id?.replace('-layer', '') as LayerId | undefined;
      if (!layerId) return;
      setSelectedFeature({ layerId, properties: mapFeature.properties as Record<string, unknown> });
    },
    [setSelectedFeature],
  );

  const layerElements = useMemo(() => {
    return LAYER_IDS.flatMap((layerId) => {
      const layer = layers[layerId];
      const layerState = mapState.layers[layerId];
      if (!layer || !layerState?.visible) return [];

      const filter = layerState.filter;
      const visibleIds = getFilteredIds(layer.collection, filter);
      const styled = styleFeatures(layer.collection, layerState.style, visibleIds);

      const geojson = enrichGeoJson(layer.collection, styled);
      const sourceId = `${layerId}-source`;
      const elements = [
        <Source key={sourceId} id={sourceId} type="geojson" data={geojson} />,
      ];

      if (isPolygonLayer(layerId)) {
        elements.push(
          <Layer
            key={`${layerId}-fill`}
            id={`${layerId}-fill`}
            type="fill"
            source={sourceId}
            paint={{
              'fill-color': ['get', '__color'],
              'fill-opacity': 0.25,
            }}
          />,
          <Layer
            key={`${layerId}-layer`}
            id={`${layerId}-layer`}
            type="line"
            source={sourceId}
            paint={{
              'line-color': ['get', '__color'],
              'line-width': 2,
            }}
          />,
        );
      } else if (isLineLayer(layerId)) {
        elements.push(
          <Layer
            key={`${layerId}-layer`}
            id={`${layerId}-layer`}
            type="line"
            source={sourceId}
            paint={{
              'line-color': ['get', '__color'],
              'line-width': ['get', '__width'],
            }}
          />,
        );
      } else if (isPointLayer(layerId)) {
        elements.push(
          <Layer
            key={`${layerId}-layer`}
            id={`${layerId}-layer`}
            type="circle"
            source={sourceId}
            paint={{
              'circle-color': ['get', '__color'],
              'circle-radius': ['get', '__radius'],
              'circle-stroke-color': '#fff',
              'circle-stroke-width': 1,
            }}
          />,
        );
      }

      return elements;
    });
  }, [layers, mapState.layers]);

  const bufferElements = useMemo(() => {
    return mapState.buffers.map((buf, i) => (
      <Source key={buf.id} id={`buffer-${i}`} type="geojson" data={{ type: 'Feature', properties: {}, geometry: buf.geometry }}>
        <Layer
          id={`buffer-fill-${i}`}
          type="fill"
          paint={{ 'fill-color': '#f59e0b', 'fill-opacity': 0.2 }}
        />
        <Layer
          id={`buffer-line-${i}`}
          type="line"
          paint={{ 'line-color': '#d97706', 'line-width': 2, 'line-dasharray': [2, 2] }}
        />
      </Source>
    ));
  }, [mapState.buffers]);

  const selectionLayer = useMemo(() => {
    if (!mapState.selection) return null;
    const layer = layers[mapState.selection.layerId];
    if (!layer) return null;
    const idSet = new Set(mapState.selection.featureIds);
    const selected = {
      type: 'FeatureCollection' as const,
      features: layer.collection.features.filter((f, i) => {
        const id = String(f.id ?? f.properties?.OBJECTID ?? f.properties?.objectid ?? `feature-${i}`);
        return idSet.has(id);
      }),
    };
    return (
      <Source id="selection-source" type="geojson" data={selected}>
        <Layer
          id="selection-highlight"
          type="circle"
          paint={{
            'circle-radius': 8,
            'circle-color': '#ef4444',
            'circle-stroke-color': '#fff',
            'circle-stroke-width': 2,
          }}
        />
      </Source>
    );
  }, [mapState.selection, layers]);

  return (
    <div className="h-full w-full">
      <Map
        ref={mapRef}
        initialViewState={{
          longitude: mapState.viewport.center[0],
          latitude: mapState.viewport.center[1],
          zoom: mapState.viewport.zoom,
        }}
        mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
        style={{ width: '100%', height: '100%' }}
        interactiveLayerIds={LAYER_IDS.map((id) => `${id}-layer`)}
        onClick={onClick}
      >
        <NavigationControl position="top-left" />
        {layerElements}
        {bufferElements}
        {selectionLayer}
      </Map>
    </div>
  );
}
