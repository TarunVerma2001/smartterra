import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import type { MapState } from '@smartterra/gis';
import { chat } from './agent.js';
import { getLayerData } from './loadGeoData.js';

const app = express();
const port = Number(process.env.PORT ?? 3001);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/agent', async (req, res) => {
  try {
    const { sessionId, message, mapState } = req.body as {
      sessionId: string;
      message: string;
      mapState: MapState;
    };

    if (!sessionId || !message || !mapState) {
      res.status(400).json({ error: 'sessionId, message, and mapState are required' });
      return;
    }

    const result = await chat(sessionId, message, mapState);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Agent error';
    res.status(500).json({ error: msg });
  }
});

getLayerData();
app.listen(port, () => {
  console.log(`SmartTerra agent server listening on http://localhost:${port}`);
});
