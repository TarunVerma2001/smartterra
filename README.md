# SmartTerra

Map app for exploring Vancouver's water network. You get a MapLibre map with layers (mains, valves, hydrants, etc.) and a chat panel where you can ask the agent to filter, style, zoom, buffer, and run basic stats on the map.

Data is clipped to the West End area. GeoJSON comes from [City of Vancouver Open Data](https://opendata.vancouver.ca/).

## Setup

```bash
npm install
npm run data:download

cp apps/web/.env.example apps/web/.env
# add your OPENAI_API_KEY in apps/web/.env
```

## Run

```bash
npm run dev
```

- Web app: http://localhost:5173
- Agent server: http://localhost:3001 (Vite proxies `/agent` and `/health`)

Optional env vars in `apps/web/.env`:

| Variable | Default |
|----------|---------|
| `OPENAI_API_KEY` | required for chat |
| `OPENAI_MODEL` | `gpt-4o-mini` |
| `PORT` | `3001` |

## Data layers

After `npm run data:download`, GeoJSON files land in `apps/web/public/data/`:

- distribution-mains, transmission-mains, control-valves, hydrants, pressure-zones

Max pipe diameter in this clip is around 300 mm, so filters above that won't return much.

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for folder layout and how the UI + agent share the same map state.
# smartterra
