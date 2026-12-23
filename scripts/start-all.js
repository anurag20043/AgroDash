import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const children = [];

function startProcess(name, cmd, args, cwd, extraEnv = {}) {
  const child = spawn(cmd, args, {
    cwd,
    env: { ...process.env, ...extraEnv },
    stdio: 'pipe',
    shell: process.platform === 'win32' && cmd.endsWith('.cmd'),
  });
  child.stdout.on('data', (d) => process.stdout.write(`[${name}] ${d}`));
  child.stderr.on('data', (d) => process.stderr.write(`[${name}] ${d}`));
  children.push(child);
  return child;
}

console.log('==============================================================');
console.log('  AgroDash Platform Launcher');
console.log('  - Cloud API Nodes:     http://127.0.0.1:5001, 5002, 5003');
console.log('  - Cloud Gateway / LB:  http://127.0.0.1:5000');
console.log('  - AgroDash User App:   http://localhost:5185');
console.log('  - Organisation Portal: http://localhost:5184');
console.log('==============================================================');

startProcess('cloud-node-1', process.execPath, ['src/index.js'], path.join(rootDir, 'server'), { PORT: '5001', WORKER_ID: 'cloud-node-1' });
startProcess('cloud-node-2', process.execPath, ['src/index.js'], path.join(rootDir, 'server'), { PORT: '5002', WORKER_ID: 'cloud-node-2' });
startProcess('cloud-node-3', process.execPath, ['src/index.js'], path.join(rootDir, 'server'), { PORT: '5003', WORKER_ID: 'cloud-node-3' });

setTimeout(() => {
  startProcess('cloud-gateway', process.execPath, ['balancer.js'], path.join(rootDir, 'cloud-gateway'), {
    GW_PORT: '5000',
    BACKEND_PORTS: '5001,5002,5003',
  });
  startProcess('agrodash-app', npmBin, ['run', 'dev'], path.join(rootDir, 'agrodash-app'));
  startProcess('org-portal', npmBin, ['run', 'dev'], path.join(rootDir, 'org-portal'));
}, 900);

function shutdown() {
  for (const c of children) { try { c.kill(); } catch { /* ignore */ } }
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
