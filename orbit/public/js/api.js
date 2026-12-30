// Talks to /api. The design preview swaps in sample data through setBackend().

import { useEffect, useRef, useState, useCallback } from '../vendor/preact-htm.js';

let backend = null;
export const setBackend = (fn) => { backend = fn; };
export const isDemo = () => Boolean(backend);

export class ApiError extends Error {
  constructor(message, status, data) { super(message); this.status = status; this.data = data || {}; }
}

let onSignedOut = () => {};
export const whenSignedOut = (fn) => { onSignedOut = fn; };

export async function api(method, path, body) {
  if (backend) return backend(method, path, body);
  const raw = body instanceof Blob;
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: { 'x-orbit': '1', ...(body !== undefined && { 'content-type': raw ? 'application/octet-stream' : 'application/json' }) },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Δεν υπάρχει σύνδεση με το Orbit. Έλεγξε το δίκτυο και δοκίμασε ξανά.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login') onSignedOut();
  if (!res.ok) throw new ApiError(data.error || `Κάτι πήγε στραβά (${res.status}).`, res.status, data);
  return data;
}

export const get = (path) => api('GET', path);
export const post = (path, body) => api('POST', path, body ?? {});
export const put = (path, body) => api('PUT', path, body ?? {});
export const del = (path) => api('DELETE', path);

/* A small shared cache, so moving between screens does not ask a platform
   again for something it answered a moment ago. */
const cache = new Map();
const listeners = new Set();
const KEEP = 60_000;

function load(path, fresh) {
  const hit = cache.get(path);
  if (hit?.promise) return hit.promise;
  const promise = get(fresh ? `${path}${path.includes('?') ? '&' : '?'}fresh=1` : path).then(
    (data) => { cache.set(path, { data, at: Date.now() }); return data; },
    (error) => { cache.set(path, { data: hit?.data, at: hit?.at || 0, error }); throw error; },
  );
  cache.set(path, { ...hit, promise });
  return promise;
}

/** Forget answers that start with a prefix and let the open screens ask again. */
export function invalidate(...prefixes) {
  for (const key of cache.keys()) if (prefixes.some((p) => key.startsWith(p))) cache.delete(key);
  for (const fn of listeners) fn(prefixes);
}
export const clearCache = () => cache.clear();

/** Several GETs at once: one answer or one error per path, never all or nothing. */
export function useMany(paths) {
  const key = paths.join('\n');
  const [, bump] = useState(0);
  const live = useRef(true);
  const run = useCallback((fresh) => {
    const jobs = key ? key.split('\n').map((p) => {
      const hit = cache.get(p);
      if (!fresh && hit && !hit.promise && !hit.error && Date.now() - hit.at < KEEP) return null;
      return load(p, fresh).catch(() => {}).then(() => live.current && bump((n) => n + 1));
    }) : [];
    bump((n) => n + 1);
    return Promise.all(jobs);
  }, [key]);
  useEffect(() => {
    live.current = true;
    run(false);
    const again = (prefixes) => { if (key.split('\n').some((p) => prefixes.some((x) => p.startsWith(x)))) run(false); };
    listeners.add(again);
    return () => { live.current = false; listeners.delete(again); };
  }, [run]);
  const rows = paths.map((p) => { const c = cache.get(p) || {}; return { path: p, data: c.data, error: c.error, loading: Boolean(c.promise) || (!c.data && !c.error) }; });
  return { rows, loading: rows.some((r) => r.loading), refresh: () => run(true) };
}

export function useApi(path) {
  const { rows, refresh } = useMany(path ? [path] : []);
  return { ...(rows[0] || { loading: false }), refresh };
}
