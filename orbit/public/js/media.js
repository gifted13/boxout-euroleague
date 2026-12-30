// Gets a file ready in the browser and sends it to Orbit in parts.

import { api, isDemo, post } from './api.js';
import { LIMITS } from './shared/networks.js';
import { size } from './format.js';

const toBlob = (canvas, q) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('Η εικόνα δεν διαβάστηκε.'))), 'image/jpeg', q));

function draw(source, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); // JPEG has no transparency
  g.imageSmoothingQuality = 'high';
  g.drawImage(source, 0, 0, w, h);
  return c;
}

/** Every network takes JPEG, so that is what Orbit keeps: at most 4096 px and 4 MB. */
async function readImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch { throw new Error(`Το «${file.name}» δεν ανοίγει σε αυτόν τον browser. Δοκίμασε JPG ή PNG.`); }
    let k = Math.min(1, 4096 / Math.max(img.naturalWidth, img.naturalHeight));
    const same = file.type === 'image/jpeg' && k === 1 && file.size <= LIMITS.image;
    let w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    // A camera JPEG is drawn again, so that its rotation and location data stay out.
    let blob = await toBlob(draw(img, w, h), same ? 0.95 : 0.93);
    for (const q of [0.88, 0.82, 0.76]) { if (blob.size <= LIMITS.image) break; blob = await toBlob(draw(img, w, h), q); }
    while (blob.size > LIMITS.image) { k *= 0.8; w = Math.round(img.naturalWidth * k); h = Math.round(img.naturalHeight * k); blob = await toBlob(draw(img, w, h), 0.86); }
    return { type: 'image', mime: 'image/jpeg', blob, w, h };
  } finally { URL.revokeObjectURL(url); }
}

function readVideo(file) {
  return new Promise((ok, no) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(file);
    const base = { type: 'video', mime: file.type === 'video/quicktime' ? 'video/quicktime' : 'video/mp4', blob: file };
    let settled = false;
    const end = (fn, x) => { if (settled) return; settled = true; URL.revokeObjectURL(url); fn(x); };
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.onerror = () => end(no, new Error(`Το «${file.name}» δεν ανοίγει. Χρειάζεται MP4 με H.264.`));
    v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 0) / 3); };
    v.onseeked = async () => {
      const k = Math.min(1, 1080 / Math.max(v.videoWidth, v.videoHeight));
      const poster = await toBlob(draw(v, Math.round(v.videoWidth * k), Math.round(v.videoHeight * k)), 0.85).catch(() => null);
      end(ok, { ...base, w: v.videoWidth, h: v.videoHeight, duration: Math.round(v.duration * 10) / 10, poster });
    };
    v.src = url;
    setTimeout(() => end(no, new Error(`Το «${file.name}» άργησε να ανοίξει. Δοκίμασε ξανά.`)), 30_000);
  });
}

/** Checks a file and returns what the composer can show at once. */
export async function prepare(file) {
  const video = file.type.startsWith('video/');
  if (!video && !file.type.startsWith('image/')) throw new Error(`Το «${file.name}» δεν είναι εικόνα ή βίντεο.`);
  if (video && file.size > LIMITS.video) throw new Error(`Το «${file.name}» είναι ${size(file.size)}. Το όριο είναι ${size(LIMITS.video)}.`);
  const m = await (video ? readVideo(file) : readImage(file));
  return { ...m, name: file.name, key: Math.random().toString(36).slice(2), alt: '', pending: true, progress: 0,
    url: URL.createObjectURL(m.blob), posterBlob: m.poster, poster: m.poster ? URL.createObjectURL(m.poster) : undefined };
}

export async function upload(m, onProgress) {
  if (isDemo()) { onProgress(1); return { id: `demo-${m.key}` }; }
  const { id } = await post('/media', { type: m.type, mime: m.mime, name: m.name, size: m.blob.size, w: m.w, h: m.h, duration: m.duration });
  const parts = Math.ceil(m.blob.size / LIMITS.part);
  let done = 0;
  const send = async (n) => {
    const piece = m.blob.slice(n * LIMITS.part, (n + 1) * LIMITS.part);
    for (let tries = 0; ; tries += 1) {
      try { await api('PUT', `/media/${id}/parts/${n}`, piece); break; } catch (e) {
        if (tries >= 3 || (e.status >= 400 && e.status < 500 && e.status !== 429)) throw e;
        await new Promise((r) => setTimeout(r, 800 * 2 ** tries));
      }
    }
    done += piece.size; onProgress(done / m.blob.size);
  };
  const queue = Array.from({ length: parts }, (_, n) => n);
  await Promise.all([0, 1, 2].map(async () => { while (queue.length) await send(queue.shift()); }));
  if (m.posterBlob) await api('PUT', `/media/${id}/poster`, m.posterBlob).catch(() => {});
  return post(`/media/${id}/done`);
}
