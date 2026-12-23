const KEY = 'agrodash_org_session';

export function getOrgSession() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setOrgSession(session) {
  localStorage.setItem(KEY, JSON.stringify(session));
}

export function clearOrgSession() {
  localStorage.removeItem(KEY);
}

let lastNode = { node: null, strategy: null };
const listeners = new Set();

export function subscribeOrgNode(fn) {
  listeners.add(fn);
  fn(lastNode);
  return () => listeners.delete(fn);
}

export function connectOrgLiveStream(onUpdate, onStatus) {
  const session = getOrgSession();
  if (!session?.token) return () => {};
  const es = new EventSource(`/api/live/stream?token=${encodeURIComponent(session.token)}`);
  es.addEventListener('connected', (e) => {
    try {
      const p = JSON.parse(e.data);
      if (p.nodeId) {
        lastNode = { ...lastNode, node: p.nodeId };
        listeners.forEach((fn) => fn(lastNode));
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

export async function orgApi(path, { method = 'GET', body } = {}) {
  const session = getOrgSession();
  const headers = { 'Content-Type': 'application/json' };
  if (session?.token) headers.Authorization = `Bearer ${session.token}`;
  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const node = res.headers.get('X-AgroDash-Cloud-Node');
  const strategy = res.headers.get('X-AgroDash-GW-Strategy');
  if (node) {
    lastNode = { node, strategy };
    listeners.forEach((fn) => fn(lastNode));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) clearOrgSession();
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
