# Architecture

SmartTerra is an npm monorepo with a React map UI, a small Express agent server, and a shared GIS package.

## Folder layout

```
smartTerra/
├── apps/web/
│   ├── src/              React UI, Zustand store, MapLibre map
│   ├── server/           Express + LangChain agent
│   └── public/data/      GeoJSON (downloaded separately)
└── packages/gis/         turf.js helpers + applyMapAction
```

The agent server lives inside the Vite app instead of a separate backend. In dev, Vite runs on port 5173 and proxies agent requests to port 3001.

## Map state

GeoJSON files load once and stay read-only. What changes is `mapState` — layer visibility, filters, styling, selection, buffers, and viewport.

```typescript
{
  layers: {
    "distribution-mains": { visible, filter, style },
    // ...
  },
  selection: null | { layerId, featureIds },
  buffers: [],
  viewport: { center, zoom, bounds? }
}
```

Both the sidebar panels and the chat agent update this same state through `applyMapAction()` in `packages/gis/src/map-actions.ts`.

## UI flow

1. User applies a filter in the Filter panel.
2. `mapStore` calls `applyMapAction({ type: 'filter', ... })`.
3. Store updates `mapState`.
4. `MapView` re-renders with the new filter/style.

## Agent flow

1. User sends a message in the chat panel.
2. Browser POSTs `{ sessionId, message, mapState }` to `/agent`.
3. Server runs OpenAI with LangChain tools. Each tool calls the same `applyMapAction()` as the UI.
4. Server returns `{ reply, toolCalls, mapState }`.
5. Browser replaces `mapState` and the map redraws.

The browser sends its current map state on every request. The server doesn't keep a separate copy.

```mermaid
flowchart LR
  UI[Sidebar panels] --> Store[mapStore]
  Chat[Agent chat] --> API[server/agent.ts]
  API --> Actions[applyMapAction]
  Store --> Actions
  Actions --> GIS[@smartterra/gis]
  GIS --> Store
  MapView[MapView] --> Store
```

## Agent tools

- `listLayers` — layer names, counts, attributes
- `toggleLayer` — show/hide a layer
- `filterFeatures` — filter by attribute
- `styleBy` — colour by attribute (categorised or graduated)
- `zoomTo` — pan/zoom to features, selection, zone, or bounds
- `buffer` — buffer features by metres
- `selectWithin` — pick features inside a buffer or zone
- `measure` — distance or area
- `aggregate` — count, sum, min, max, mean, median

Tool definitions are in `apps/web/server/tools.ts`. GIS math is in `packages/gis/src/operations.ts`.

## Troubleshooting

If the agent doesn't respond, check that `OPENAI_API_KEY` is set in `apps/web/.env`. If the map has no layers, run `npm run data:download` first. For GIS logic bugs, `npm run test:gis` runs a quick integration check on the shared package.
