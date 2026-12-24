import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const GW_HOST = process.env.HOST || (process.env.SERVE_STATIC === 'true' ? '0.0.0.0' : '127.0.0.1');
const GW_PORT = Number(process.env.PORT) || Number(process.env.GW_PORT) || 5000;
const SERVE_STATIC = process.env.SERVE_STATIC === 'true';
const GW_ADMIN_KEY = process.env.AGRODASH_LB_ADMIN_KEY || 'agrodash-cloud-gw-key-2026';
const BACKEND_PORTS = (process.env.BACKEND_PORTS || '5001,5002,5003')
  .split(',')
  .map((p) => Number(p.trim()))
  .filter(Boolean);

const APP_DIST = path.join(rootDir, 'agrodash-app', 'dist');
const ORG_DIST = path.join(rootDir, 'org-portal', 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

let strategy = 'round-robin';
let cursor = 0;
let totalProxiedRequests = 0;
let totalFailovers = 0;
const startedAt = Date.now();

const nodes = BACKEND_PORTS.map((port, idx) => ({
  id: `cloud-node-${idx + 1}`,
  host: '127.0.0.1',
  port,
  healthy: false,
  simulatedDown: false,
  activeConnections: 0,
  proxiedRequests: 0,
  totalLatencyMs: 0,
  avgLatencyMs: 0,
  failures: 0,
  pid: null,
  uptimeSec: 0,
  lastChecked: null,
}));

function checkNode(node) {
  return new Promise((resolve) => {
    const req = http.request({ hostname: node.host, port: node.port, path: '/api/health', method: 'GET', timeout: 2000 }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        node.lastChecked = new Date().toISOString();
        if (res.statusCode === 200) {
          node.healthy = true;
          try {
            const info = JSON.parse(body);
            node.pid = info.pid;
            node.uptimeSec = info.uptimeSec;
          } catch { /* ignore */ }
        } else {
          node.healthy = false;
        }
        resolve();
      });
    });
    req.on('timeout', () => { req.destroy(); node.healthy = false; resolve(); });
    req.on('error', () => { node.healthy = false; resolve(); });
    req.end();
  });
}

function availableNodes(exclude = new Set()) {
  return nodes.filter((n) => n.healthy && !n.simulatedDown && !exclude.has(n.id));
}

function pickNode(exclude = new Set()) {
  const cands = availableNodes(exclude);
  if (!cands.length) return null;
  if (strategy === 'least-connections') {
    return cands.reduce((b, cur) => (cur.activeConnections < b.activeConnections ? cur : b), cands[0]);
  }
  const chosen = cands[cursor % cands.length];
  cursor = (cursor + 1) % 1000000;
  return chosen;
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(payload));
}

function serveStaticSpa(req, res, distDir, urlPrefix = '') {
  const rawPath = (req.url || '/').split('?')[0];
  let relPath = urlPrefix && rawPath.startsWith(urlPrefix) ? rawPath.slice(urlPrefix.length) : rawPath;
  if (!relPath || relPath === '/') relPath = '/index.html';

  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(distDir, safePath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(distDir, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('Build artifact not found');
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
  });
  fs.createReadStream(filePath).pipe(res);
}

function proxy(req, res, bodyBuf, tried = new Set()) {
  const target = pickNode(tried);
  if (!target) return sendJson(res, 503, { error: 'All AgroDash Cloud API nodes are unavailable.' });

  const isStream = (req.url || '').startsWith('/api/live/stream') || (req.headers.accept || '').includes('text/event-stream');
  tried.add(target.id);
  target.activeConnections += 1;
  const start = Date.now();
  let released = false;
  const release = () => {
    if (!released) {
      released = true;
      target.activeConnections = Math.max(0, target.activeConnections - 1);
    }
  };

  const pReq = http.request(
    {
      hostname: target.host,
      port: target.port,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: `${target.host}:${target.port}` },
      timeout: isStream ? 0 : 15000,
    },
    (pRes) => {
      const elapsed = Date.now() - start;
      if (!isStream) release();
      target.proxiedRequests += 1;
      target.totalLatencyMs += elapsed;
      target.avgLatencyMs = Math.round((target.totalLatencyMs / target.proxiedRequests) * 10) / 10;
      totalProxiedRequests += 1;

      res.writeHead(pRes.statusCode || 502, {
        ...pRes.headers,
        'x-agrodash-cloud-node': target.id,
        'x-agrodash-gw-strategy': strategy,
      });
      if (isStream && typeof res.flushHeaders === 'function') res.flushHeaders();
      pRes.on('end', release);
      pRes.on('close', release);
      pRes.pipe(res);
    }
  );

  req.on('close', () => {
    if (isStream) {
      release();
      pReq.destroy();
    }
  });
  pReq.on('error', () => {
    release();
    target.failures += 1;
    target.healthy = false;
    totalFailovers += 1;
    if (!res.headersSent) proxy(req, res, bodyBuf, tried);
  });
  pReq.on('timeout', () => pReq.destroy());
  if (bodyBuf.length) pReq.write(bodyBuf);
  pReq.end();
}

const server = http.createServer((req, res) => {
  const url = req.url || '/';

  if (url === '/gw/health') {
    return sendJson(res, 200, { status: 'ok', strategy, healthyNodes: availableNodes().length, totalNodes: nodes.length });
  }
  if (url.startsWith('/gw/')) {
    if (req.headers['x-gw-admin-key'] !== GW_ADMIN_KEY) return sendJson(res, 403, { error: 'Forbidden' });
    if (url === '/gw/stats') {
      return sendJson(res, 200, {
        strategy, port: GW_PORT, uptimeSec: Math.round((Date.now() - startedAt) / 1000),
        totalProxiedRequests, totalFailovers, healthyCount: availableNodes().length,
        nodes: nodes.map((n) => ({
          id: n.id, port: n.port, healthy: n.healthy && !n.simulatedDown, simulatedDown: n.simulatedDown,
          activeConnections: n.activeConnections, proxiedRequests: n.proxiedRequests, avgLatencyMs: n.avgLatencyMs, pid: n.pid, uptimeSec: n.uptimeSec,
        })),
      });
    }
    if (url === '/gw/config' && req.method === 'POST') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        if (['round-robin', 'least-connections'].includes(body.strategy)) strategy = body.strategy;
        if (body.toggleNodeId) {
          const n = nodes.find((x) => x.id === body.toggleNodeId);
          if (n) n.simulatedDown = Boolean(body.simulateDown);
        }
        return sendJson(res, 200, { updated: true, strategy });
      });
      return;
    }
  }

  if (SERVE_STATIC && !url.startsWith('/api/')) {
    if (url === '/org' || url.startsWith('/org/')) {
      return serveStaticSpa(req, res, ORG_DIST, '/org');
    }
    return serveStaticSpa(req, res, APP_DIST, '');
  }

  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => proxy(req, res, Buffer.concat(chunks)));
});

Promise.all(nodes.map(checkNode));
setInterval(() => Promise.all(nodes.map(checkNode)), 4000);

server.listen(GW_PORT, GW_HOST, () => {
  console.log(`[AgroDash Cloud Gateway] Listening on http://${GW_HOST}:${GW_PORT} (static=${SERVE_STATIC}, strategy=${strategy}) -> ${BACKEND_PORTS.join(', ')}`);
});
