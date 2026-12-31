// Orbit keeps everything in Netlify Blobs. Reads are strongly consistent, and
// every change to an existing document is conditional on the version that was
// read, so two functions can never overwrite each other silently.

import { getStore } from '@netlify/blobs';
import { Problem, sleep } from './problem.mjs';
import { newId } from './crypto.mjs';

const open = (name) => getStore({ name, consistency: 'strong' });
export const docs = () => open('orbit');
export const files = () => open('orbit-files');
export const cache = () => open('orbit-cache');
export const vault = () => open('orbit-secret'); // only ready.mjs looks in here

/** { data, etag } or null */
export async function read(key, store = docs()) {
  const r = await store.getWithMetadata(key, { type: 'json' });
  return r && r.data !== null ? { data: r.data, etag: r.etag } : null;
}
export const get = async (key, store) => (await read(key, store))?.data ?? null;

// The random mark makes every version different, so an old etag never matches
// again, and it tells whether a write without an answer went through after all.
const stamped = (data) => ({ ...data, _v: newId(6) });

export const put = (key, data, store = docs()) => store.set(key, JSON.stringify(stamped(data)));
export const create = async (key, data, store = docs()) => (await store.set(key, JSON.stringify(stamped(data)), { onlyIfNew: true })).modified;

/** The new etag, or null when somebody else changed the document first. */
export async function swap(key, data, etag, store = docs()) {
  const next = stamped(data);
  for (let k = 0; ; k += 1) {
    try {
      const r = await store.set(key, JSON.stringify(next), { onlyIfMatch: etag });
      if (r.modified && r.etag) return r.etag;
      if (!r.modified && !k) return null;
    } catch (e) { if (k >= 3) throw e; await sleep(200 * 2 ** k); }
    const now = await read(key, store).catch(() => null);
    if (now?.data._v === next._v) return now.etag;
    if (now && now.etag !== etag) return null;
  }
}
export const remove = (key, store = docs()) => store.delete(key);

/** Read, change, write; again if somebody got there first. Return undefined to leave it as it is. */
export async function update(key, change, store = docs()) {
  for (let k = 0; k < 12; k += 1) {
    const cur = await read(key, store);
    const next = change(cur ? cur.data : null);
    if (next === undefined) return cur?.data ?? null;
    if (cur ? await swap(key, next, cur.etag, store) : await create(key, next, store)) return next;
    await sleep(20 + Math.random() * 40 * 2 ** Math.min(k, 5));
  }
  throw new Problem('Το Orbit είναι απασχολημένο. Δοκίμασε ξανά σε λίγο.', 503, { retry: true });
}

export async function keys(prefix, store = docs()) {
  const { blobs } = await store.list({ prefix });
  return blobs.map((b) => b.key);
}

/** Runs jobs a few at a time and keeps their order. */
export async function pool(items, job, width = 12) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => {
    while (next < items.length) { const k = next; next += 1; out[k] = await job(items[k], k); }
  }));
  return out;
}
