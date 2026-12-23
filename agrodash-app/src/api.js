const API_BASE = '/api';

export function getSession(portal) {
  try {
    const raw = localStorage.getItem(`agrodash_session_${portal}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSession(portal, session) {
  localStorage.setItem(`agrodash_session_${portal}`, JSON.stringify(session));
}

export function clearSession(portal) {
  localStorage.removeItem(`agrodash_session_${portal}`);
}

let lastNode = { node: null, strategy: null };
const nodeListeners = new Set();

export function subscribeNodeInfo(fn) {
  nodeListeners.add(fn);
  fn(lastNode);
  return () => nodeListeners.delete(fn);
}

export function connectLiveStream(portal, onUpdate, onStatus) {
  const session = getSession(portal);
  if (!session?.token) return () => {};
  const es = new EventSource(`${API_BASE}/live/stream?token=${encodeURIComponent(session.token)}`);
  es.addEventListener('connected', (e) => {
    try {
      const p = JSON.parse(e.data);
      if (p.nodeId) {
        lastNode = { ...lastNode, node: p.nodeId };
        nodeListeners.forEach((fn) => fn(lastNode));
      }
    } catch { /* ignore */ }
    onStatus?.('live');
  });
  es.addEventListener('update', () => {
    onStatus?.('live');
    onUpdate?.();
  });
  es.onerror = () => onStatus?.('reconnecting');
  return () => es.close();
}

export async function apiRequest(path, { method = 'GET', body, portal } = {}) {
  const session = portal ? getSession(portal) : null;
  const headers = { 'Content-Type': 'application/json' };
  if (session?.token) headers.Authorization = `Bearer ${session.token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const node = res.headers.get('X-AgroDash-Cloud-Node');
  const strategy = res.headers.get('X-AgroDash-GW-Strategy');
  if (node) {
    lastNode = { node, strategy };
    nodeListeners.forEach((fn) => fn(lastNode));
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && portal) clearSession(portal);
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
