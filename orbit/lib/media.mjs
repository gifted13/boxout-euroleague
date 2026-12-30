// Files on their way to the networks. The browser sends them in parts of
// 4 MiB, and they stay in parts, so that no function ever needs a whole video
// to receive or to show it.

import { LIMITS } from '../public/js/shared/networks.js';
import { Problem } from './problem.mjs';
import { newId } from './crypto.mjs';
import { create, files, get, keys, pool, remove, update } from './store.mjs';

const PART = LIMITS.part;
const KINDS = { 'image/jpeg': ['image', 'jpg'], 'video/mp4': ['video', 'mp4'], 'video/quicktime': ['video', 'mov'] };
const ID = /^[0-9a-f]{32}$/;
const partsOf = (m) => Math.ceil(m.size / PART);
const number = (v, max) => (Number.isFinite(v) && v > 0 && v <= max ? v : undefined);

/** The unguessable id is what keeps an address private until a post is out. */
const address = (m, name) => `/m/${m.id}/${name}`;
export const view = (m, alt = '') => ({
  id: m.id, type: m.type, mime: m.mime, size: m.size, w: m.w, h: m.h, alt,
  url: address(m, `file.${KINDS[m.mime][1]}`),
  ...(m.type === 'image' ? { thumb: address(m, 'file.jpg') } : { duration: m.duration, ...(m.poster && { poster: address(m, 'poster.jpg'), thumb: address(m, 'poster.jpg') }) }),
});

export async function begin(body) {
  const kind = KINDS[body?.mime];
  if (!kind || kind[0] !== body.type) throw new Problem('Δέχομαι εικόνες JPEG και βίντεο MP4 ή MOV.', 422);
  const max = LIMITS[kind[0]];
  if (!Number.isInteger(body.size) || body.size < 1 || body.size > max) throw new Problem(`Το αρχείο ξεπερνά τα ${Math.round(max / 1048576)} MB.`, 422);
  const id = newId(16);
  await create(`media/${id}`, { id, type: kind[0], mime: body.mime, name: String(body.name || '').slice(0, 200), size: body.size, w: number(body.w, 20000), h: number(body.h, 20000), duration: number(body.duration, 36000), at: Date.now(), ready: false });
  return { id };
}

async function find(id, ready) {
  const m = ID.test(id) ? await get(`media/${id}`) : null;
  if (!m) throw new Problem('Το αρχείο δεν υπάρχει πια. Ανέβασέ το ξανά.', 404);
  if (m.ready !== ready) throw new Problem(ready ? 'Το αρχείο δεν ανέβηκε ολόκληρο. Ανέβασέ το ξανά.' : 'Το αρχείο έχει ήδη ανέβει.', 409);
  return m;
}
export const ready = (id) => find(id, true);

export async function savePart(id, n, req) {
  const m = await find(id, false);
  const total = partsOf(m), size = n === total - 1 ? m.size - n * PART : PART;
  if (!Number.isInteger(n) || n < 0 || n >= total) throw new Problem('Άκυρο κομμάτι αρχείου.', 422);
  const body = await req.arrayBuffer();
  if (body.byteLength !== size) throw new Problem('Ένα κομμάτι του αρχείου έφτασε μισό.', 422);
  await files().set(`${id}/${n}`, body);
}
export async function savePoster(id, req) {
  const m = await find(id, false);
  const body = await req.arrayBuffer();
  if (m.type !== 'video' || body.byteLength > 2 * 1048576 || !jpeg(new Uint8Array(body))) throw new Problem('Η εικόνα του βίντεο δεν διαβάζεται.', 422);
  await files().set(`${id}/poster`, body);
}

const jpeg = (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const film = (b) => String.fromCharCode(...b.slice(4, 8)) === 'ftyp';

/** The whole file is here: check that it is what it said, and let it be used. */
export async function finish(id) {
  const m = await find(id, false);
  const got = new Set(await keys(`${id}/`, files()));
  for (let n = 0; n < partsOf(m); n += 1) if (!got.has(`${id}/${n}`)) throw new Problem('Το αρχείο δεν ανέβηκε ολόκληρο. Ανέβασέ το ξανά.', 409);
  const head = new Uint8Array(await files().get(`${id}/0`, { type: 'arrayBuffer' })).subarray(0, 16);
  if (!(m.type === 'image' ? jpeg(head) : film(head))) throw new Problem(m.type === 'image' ? 'Το αρχείο δεν είναι εικόνα JPEG.' : 'Το αρχείο δεν είναι βίντεο MP4 ή MOV.', 422);
  return view(await update(`media/${id}`, (d) => ({ ...d, ready: true, poster: got.has(`${id}/poster`) })));
}

/** The whole file for sending. It stays in parts in memory, so slices cost nothing. */
export async function load(id) {
  const m = await ready(id);
  const parts = await pool(Array.from({ length: partsOf(m) }, (_, n) => n), (n) => files().get(`${id}/${n}`, { type: 'arrayBuffer' }), 6);
  if (parts.some((p) => !p)) throw new Problem('Το αρχείο δεν υπάρχει πια. Ανέβασέ το ξανά.', 404);
  return new Blob(parts, { type: m.mime });
}

/* ---------- showing ---------- */

const plain = (text, status, headers) => new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8', ...headers } });

/** /m/<id>/<name>: read by the browser, and by the networks that fetch files themselves. */
export async function serve(req, id, name) {
  const m = ID.test(id) ? await get(`media/${id}`) : null;
  if (!m?.ready) return plain('Not found', 404);
  // The address holds a random id and its content never changes.
  const headers = { 'x-content-type-options': 'nosniff', 'cache-control': m.type === 'image' ? 'public, max-age=31536000, immutable' : 'private, max-age=86400' };
  if (name === 'poster.jpg' && m.poster) return new Response(req.method === 'HEAD' ? null : await files().get(`${id}/poster`, { type: 'arrayBuffer' }), { headers: { ...headers, 'content-type': 'image/jpeg' } });
  if (name !== `file.${KINDS[m.mime][1]}`) return plain('Not found', 404);
  Object.assign(headers, { 'content-type': m.mime, 'accept-ranges': 'bytes' });
  const range = (req.headers.get('range') || '').match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    const from = range[1] ? Number(range[1]) : Math.max(0, m.size - Number(range[2]));
    const asked = range[1] && range[2] ? Number(range[2]) : m.size - 1;
    if (from >= m.size || asked < from) return plain('', 416, { 'content-range': `bytes */${m.size}` });
    // One part at a time: a player simply asks for the next.
    const n = Math.floor(from / PART), to = Math.min(asked, m.size - 1, (n + 1) * PART - 1);
    const body = req.method === 'HEAD' ? null : (await files().get(`${id}/${n}`, { type: 'arrayBuffer' })).slice(from - n * PART, to - n * PART + 1);
    return new Response(body, { status: 206, headers: { ...headers, 'content-range': `bytes ${from}-${to}/${m.size}`, 'content-length': String(to - from + 1) } });
  }
  headers['content-length'] = String(m.size);
  if (req.method === 'HEAD') return new Response(null, { headers });
  if (partsOf(m) === 1) return new Response(await files().get(`${id}/0`, { type: 'arrayBuffer' }), { headers });
  let n = 0;
  return new Response(new ReadableStream({ async pull(c) { if (n >= partsOf(m)) { c.close(); return; } c.enqueue(new Uint8Array(await files().get(`${id}/${n}`, { type: 'arrayBuffer' }))); n += 1; } }), { headers });
}

/* ---------- tidying up ---------- */

export async function erase(id) {
  await remove(`media/${id}`);
  await Promise.all((await keys(`${id}/`, files())).map((k) => files().delete(k)));
}
/** Files that no post uses, two days after they came. */
export async function sweep() {
  const used = new Set((await keys('used/')).map((k) => k.split('/')[1]));
  const loose = (await keys('media/')).map((k) => k.split('/')[1]).filter((id) => !used.has(id));
  await pool(loose, async (id) => { const m = await get(`media/${id}`); if (m && Date.now() - m.at > 2 * 864e5) await erase(id); }, 6);
}
