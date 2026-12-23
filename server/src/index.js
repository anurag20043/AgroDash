import express from 'express';
import cors from 'cors';
import { bumpLiveVersion, getLiveVersion, initDatabase, tickLiveTelemetry } from './db.js';
import { verifyToken } from './security.js';
import authRoutes from './routes/auth.js';
import farmerRoutes from './routes/farmer.js';
import supervisorRoutes from './routes/supervisor.js';
import riderRoutes from './routes/rider.js';
import orgRoutes from './routes/org.js';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 5001;
const NODE_ID = process.env.WORKER_ID || `cloud-node-${PORT}`;
const startedAt = Date.now();
let handledRequests = 0;

app.use(cors({
  origin: true,
  credentials: true,
  exposedHeaders: ['X-AgroDash-Cloud-Node', 'X-AgroDash-GW-Strategy'],
}));
app.use(express.json());

app.use((req, res, next) => {
  if (req.path !== '/api/health' && req.path !== '/api/live/stream') {
    handledRequests += 1;
  }
  res.setHeader('X-AgroDash-Cloud-Node', NODE_ID);

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        bumpLiveVersion(`${req.method}:${req.path}`);
      }
    });
  }
  next();
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    nodeId: NODE_ID,
    port: PORT,
    pid: process.pid,
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    handledRequests,
    liveVersion: getLiveVersion(),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/live/stream', (req, res) => {
  const token = req.query.token || (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const user = verifyToken(String(token || ''));
  if (!user) return res.status(401).json({ error: 'Valid token required for live stream' });

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    'X-AgroDash-Cloud-Node': NODE_ID,
  });

  let lastVer = getLiveVersion();
  const push = (ev, data) => res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
  push('connected', { nodeId: NODE_ID, version: lastVer, role: user.role, at: new Date().toISOString() });

  const watch = setInterval(() => {
    const cur = getLiveVersion();
    if (cur !== lastVer) {
      lastVer = cur;
      push('update', { version: cur, nodeId: NODE_ID, at: new Date().toISOString() });
    }
  }, 900);

  const ping = setInterval(() => res.write(`: keepalive ${Date.now()}\n\n`), 15000);
  req.on('close', () => {
    clearInterval(watch);
    clearInterval(ping);
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/farmer', farmerRoutes);
app.use('/api/supervisor', supervisorRoutes);
app.use('/api/rider', riderRoutes);
app.use('/api/org', orgRoutes);

app.use((err, req, res, next) => {
  console.error(`[${NODE_ID}] Unhandled error:`, err);
  res.status(500).json({ error: 'Internal server error' });
});

if (NODE_ID === 'cloud-node-1' || PORT === 5001) {
  setInterval(() => tickLiveTelemetry(), 2500);
}

app.listen(PORT, '127.0.0.1', () => {
  console.log(`[AgroDash API] ${NODE_ID} listening on http://127.0.0.1:${PORT}`);
});
