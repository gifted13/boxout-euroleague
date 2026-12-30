import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { Client, film, orbit, photo } from './client.mjs';
import { files, get, keys, put } from '../lib/store.mjs';
import { load, sweep } from '../lib/media.mjs';

const PART = 4 * 1048576;
let o, me, guest;
const fetchFile = (url, headers, method = 'GET') => guest.raw(method, url, { page: false, headers });
before(async () => { o = await orbit(); me = o.me; guest = new Client(o.origin); });
after(() => o.stop());

test('a video arrives in parts and is whole again', async () => {
  const bytes = film(9 * 1048576 + 5);
  bytes[PART] = 77; bytes[2 * PART + 9] = 88;
  const m = await me.upload(bytes, 'video/mp4', { duration: 31.4, poster: photo(9000) });
  assert.deepEqual([m.type, m.duration, m.w], ['video', 31.4, 1080]);
  assert.equal(m.thumb, `/m/${m.id}/poster.jpg`);
  const whole = Buffer.from(await (await load(m.id)).arrayBuffer());
  assert.ok(whole.equals(Buffer.from(bytes)));
  const r = await fetchFile(m.url);
  assert.equal(r.headers.get('content-type'), 'video/mp4');
  assert.ok(Buffer.from(await r.arrayBuffer()).equals(Buffer.from(bytes)));
  assert.equal((await (await fetchFile(m.poster)).arrayBuffer()).byteLength, 9000);

  const part = async (range) => { const p = await fetchFile(m.url, { range }); return [p.status, p.headers.get('content-range'), Buffer.from(await p.arrayBuffer())]; };
  const size = bytes.length;
  let [status, range, body] = await part('bytes=0-1');
  assert.deepEqual([status, range, body.length], [206, `bytes 0-1/${size}`, 2]);
  [status, range, body] = await part('bytes=0-');
  assert.deepEqual([status, range, body.length], [206, `bytes 0-${PART - 1}/${size}`, PART], 'one part at a time');
  [status, range, body] = await part(`bytes=${PART}-${PART + 3}`);
  assert.deepEqual([range, body[0]], [`bytes ${PART}-${PART + 3}/${size}`, 77]);
  [status, range, body] = await part('bytes=-5');
  assert.deepEqual([range, body.length], [`bytes ${size - 5}-${size - 1}/${size}`, 5]);
  assert.equal((await part(`bytes=${size}-`))[0], 416);
  const h = await fetchFile(m.url, {}, 'HEAD');
  assert.deepEqual([h.status, h.headers.get('content-length'), h.headers.get('accept-ranges')], [200, String(size), 'bytes']);
});

test('what is not a picture or a video is refused', async () => {
  const begin = (b, status = 422) => me.call('POST', '/media', { type: 'image', mime: 'image/jpeg', name: 'a', size: 100, ...b }, status);
  await begin({ mime: 'image/svg+xml' });
  await begin({ mime: 'text/html' });
  await begin({ type: 'video' });
  await begin({ size: 5 * 1048576 });
  await begin({ size: -1 });
  await begin({ size: 1.5 });
  const { id } = await begin({}, 200);
  await me.call('PUT', `/media/${id}/parts/0`, new Uint8Array(99), 422);
  await me.call('PUT', `/media/${id}/parts/1`, new Uint8Array(100), 422);
  await me.call('PUT', `/media/${id}/parts/x`, new Uint8Array(100), 422);
  await me.call('POST', `/media/${id}/done`, {}, 409);
  await me.call('PUT', `/media/${id}/parts/0`, new TextEncoder().encode('<script>'.padEnd(100)));
  await me.call('POST', `/media/${id}/done`, {}, 422);
  assert.equal((await fetchFile(`/m/${id}/file.jpg`)).status, 404, 'nothing is shown before it is checked');
});

test('a finished file cannot be replaced', async () => {
  const m = await me.upload(photo(500));
  await me.call('PUT', `/media/${m.id}/parts/0`, photo(500, 9), 409);
  await me.call('PUT', `/media/${m.id}/poster`, photo(500, 9), 409);
  for (const bad of [`/m/${m.id}/file.mp4`, `/m/${m.id}/poster.jpg`, '/m/abc/file.jpg', `/m/${'0'.repeat(32)}/file.jpg`]) assert.equal((await fetchFile(bad)).status, 404, bad);
});

test('files no post uses are cleared after two days', async () => {
  const [kept, loose, young] = [await me.upload(photo(500)), await me.upload(photo(500)), await me.upload(photo(500))];
  await me.call('POST', '/posts', { action: 'draft', text: '', accounts: [], media: [{ id: kept.id, alt: '' }] });
  for (const m of [kept, loose]) await put(`media/${m.id}`, { ...await get(`media/${m.id}`), at: Date.now() - 3 * 864e5 });
  await sweep();
  assert.ok(await get(`media/${kept.id}`));
  assert.ok(await get(`media/${young.id}`));
  assert.equal(await get(`media/${loose.id}`), null);
  assert.deepEqual(await keys(`${loose.id}/`, files()), []);
});
