// Talks to /api. The design preview swaps in sample data through setBackend().

import { useEffect, useReducer } from '../vendor/preact-htm.js';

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
   again for something it answered a moment ago. Whatever is on the screen hears
   when an answer changes. */
const cache = new Map();
const screens = new Set();
const KEEP = 60_000;
let era = 0; // what was asked before signing out is thrown away

const tell = (path) => { for (const s of screens) if (s.paths.includes(path)) s.draw(); };
const shown = (path) => [...screens].some((s) => s.asks && s.paths.includes(path));

function load(path, fresh) {
  const hit = cache.get(path);
  if (hit?.promise) return hit.promise;
  const mine = era;
  const keep = (entry) => {
    if (mine !== era) return;
    const { edits = [], old } = cache.get(path) || {};
    if (entry.data) for (const edit of edits) entry.data = edit(entry.data);
    cache.set(path, old ? { ...entry, at: 0 } : entry);
    if (old && shown(path)) load(path); else tell(path);
  };
  const promise = get(fresh ? `${path}${path.includes('?') ? '&' : '?'}fresh=1` : path).then(
    (data) => keep({ data, at: Date.now() }),
    (error) => keep({ data: hit?.data, at: hit?.at || 0, error }),
  );
  cache.set(path, { ...hit, promise });
  tell(path);
  return promise;
}

/** What starts with a prefix has changed: the open screens ask again, and show the old answer until then. */
export function invalidate(...prefixes) {
  const hit = (path) => prefixes.some((p) => path.startsWith(p));
  for (const [path, e] of cache) if (hit(path)) cache.set(path, { ...e, at: 0, old: Boolean(e.promise) });
  for (const path of new Set([...screens].filter((s) => s.asks).flatMap((s) => s.paths.filter(hit)))) load(path);
}
/** Asks again only if the answer has grown old. */
export const touch = (path) => { if (Date.now() - (cache.get(path)?.at || 0) > KEEP) load(path); };
/** After anything that changes a post. */
export const postsChanged = () => invalidate('/posts', '/counts');

/** Changes kept answers in place, so that every open screen shows it at once. */
export function amend(prefix, edit) {
  for (const [path, e] of cache) {
    if (!path.startsWith(prefix)) continue;
    cache.set(path, { ...e, data: e.data && edit(e.data), ...(e.promise && { edits: [...(e.edits || []), edit] }) });
    tell(path);
  }
}
export const clearCache = () => { era += 1; cache.clear(); };

/**
 * Several GETs at once: one answer or one error per path, never all or nothing.
 * With `asks: false` it only shows what is already here.
 */
export function useMany(paths, { asks = true } = {}) {
  const key = paths.join('\n');
  const [, draw] = useReducer((n) => n + 1, 0);
  const drawn = paths.map((p) => cache.get(p));
  useEffect(() => {
    const me = { paths: key ? key.split('\n') : [], draw, asks };
    screens.add(me);
    if (me.paths.some((p, k) => cache.get(p) !== drawn[k])) draw(); // an answer came before this screen could hear it
    if (asks) for (const p of me.paths) { const hit = cache.get(p); if (!hit || hit.error || Date.now() - hit.at > KEEP) load(p); }
    return () => screens.delete(me);
  }, [key, asks]);
  const rows = paths.map((path) => { const c = cache.get(path) || {}; return { path, data: c.data, error: c.error, loading: Boolean(c.promise) || (asks && !c.data && !c.error) }; });
  return { rows, loading: rows.some((r) => r.loading), refresh: () => Promise.all(paths.map((p) => load(p, true))) };
}

export function useApi(path) {
  const { rows, refresh } = useMany(path ? [path] : []);
  return { ...(rows[0] || { loading: false }), refresh };
}

const of = (kind) => (accounts) => accounts.map((a) => `/live/${kind}?account=${encodeURIComponent(a.id)}`);
/** What each of these accounts answers: `useMany(live.inbox(accounts))`. */
export const live = { feed: of('feed'), inbox: of('inbox'), reviews: of('reviews') };
