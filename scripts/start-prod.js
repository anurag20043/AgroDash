import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const PUBLIC_PORT = process.env.PORT || '8080';
const GW_URL = `http://127.0.0.1:${PUBLIC_PORT}`;
const children = [];

function start(name, script, cwd, env = {}) {
  const child = spawn(process.execPath, [script], {
    cwd,
    env: { ...process.env, ...env },
    stdio: 'inherit',
  });
  child.on('exit', (code) => {
    console.error(`[${name}] exited with code ${code}`);
    if (name === 'cloud-gateway') process.exit(code || 1);
  });
  children.push(child);
  return child;
}

console.log(`[AgroDash Prod] Starting 3 Cloud API nodes + Cloud Gateway + Static Apps on port ${PUBLIC_PORT}`);

start('cloud-node-1', 'src/index.js', path.join(rootDir, 'server'), { PORT: '5001', WORKER_ID: 'cloud-node-1', AGRODASH_LB_URL: GW_URL });
start('cloud-node-2', 'src/index.js', path.join(rootDir, 'server'), { PORT: '5002', WORKER_ID: 'cloud-node-2', AGRODASH_LB_URL: GW_URL });
start('cloud-node-3', 'src/index.js', path.join(rootDir, 'server'), { PORT: '5003', WORKER_ID: 'cloud-node-3', AGRODASH_LB_URL: GW_URL });

setTimeout(() => {
  start('cloud-gateway', 'balancer.js', path.join(rootDir, 'cloud-gateway'), {
    HOST: '0.0.0.0',
    PORT: PUBLIC_PORT,
    SERVE_STATIC: 'true',
    BACKEND_PORTS: '5001,5002,5003',
  });
}, 1000);

function shutdown() {
  for (const c of children) { try { c.kill(); } catch { /* ignore */ } }
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
