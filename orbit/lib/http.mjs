// One way to call a platform: with a time limit, and with every failure turned
// into a Problem that says who refused, why, and whether trying again is safe.

import { Problem } from './problem.mjs';

export const WHO = {
  facebook: 'Το Facebook', instagram: 'Το Instagram', x: 'Το X', tiktok: 'Το TikTok', linkedin: 'Το LinkedIn',
  gbp: 'Η Google', ga4: 'Η Google', play: 'Η Google', google: 'Η Google', meta: 'Το Facebook', appstore: 'Η Apple',
};

const clean = (text) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, 300);

/** What any platform's refusal means when it says nothing more specific. */
export function refusal(who, status, message, { unsafe = false, after } = {}) {
  const said = clean(message);
  if (status === 401) return new Problem(`${who} δεν δέχεται πια τη σύνδεση. Σύνδεσε ξανά τον λογαριασμό.`, 424, { reconnect: true, dead: true, said });
  if (status === 429) return new Problem(`${who} λέει ότι έγιναν πολλές κλήσεις. Δοκίμασε ξανά σε λίγο.`, 429, { retry: Boolean(after && after <= 60_000), after, said });
  if (status >= 500) return new Problem(`${who} έχει πρόβλημα αυτή τη στιγμή. Δοκίμασε ξανά σε λίγο.`, 502, { retry: true, unsure: unsafe, said });
  return new Problem(`${who} απάντησε: ${said || `σφάλμα ${status}`}`, 424, { said });
}

// With these the request never reached the platform, so nothing can have happened there.
const NEVER_LEFT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);

let pace = 1;
/** Tests do not sit through a platform's waiting times. */
export const setPace = (v) => { pace = v; };
export const pause = (ms) => new Promise((ok) => { setTimeout(ok, ms * pace); });

const parse = (text) => { try { return text ? JSON.parse(text) : {}; } catch { return { text }; } };

/**
 * @param {string} who one of WHO's values
 * @param {(status, data, headers) => Problem | null} explain reads the platform's own error format
 * @param {(data) => boolean} refused for platforms that say "no" with a 200
 */
export async function request(who, url, { method = 'GET', query, headers = {}, json, form, body, timeout = 25_000, explain, refused } = {}) {
  const u = new URL(url);
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null && v !== '') for (const one of Array.isArray(v) ? v : [v]) u.searchParams.append(k, one);
  const h = { accept: 'application/json', ...headers };
  let payload = body;
  if (json !== undefined) { h['content-type'] = 'application/json'; payload = JSON.stringify(json); }
  if (form) payload = new URLSearchParams(Object.entries(form).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)]));
  const unsafe = method !== 'GET';
  let res, text;
  try {
    res = await fetch(u, { method, headers: h, body: payload, signal: AbortSignal.timeout(timeout) });
    text = await res.text();
  } catch (e) {
    const why = e.cause?.code || e.name;
    throw new Problem(`${who} δεν απάντησε. Δοκίμασε ξανά σε λίγο.`, 504, { retry: true, unsure: unsafe && !NEVER_LEFT.has(why), said: clean(why) });
  }
  const data = parse(text);
  if (!res.ok || refused?.(data)) {
    const wait = Number(res.headers.get('retry-after'));
    throw explain?.(res.status, data, res.headers) || refusal(who, res.ok ? 400 : res.status, data.message || data.error_description || data.error?.message || data.text, { unsafe, after: wait > 0 ? wait * 1000 : undefined });
  }
  return { data, headers: res.headers, status: res.status };
}

export const iso = (t) => { const d = new Date(typeof t === 'number' && t < 1e11 ? t * 1000 : t); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };
/** Leaves out what the platform did not send. Zero is a number it did send. */
export const metrics = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null).map(([key, value]) => ({ key, value }));

/** Asks again and again until `done` returns something, or the time runs out (null). */
export async function poll(every, limit, done) {
  const end = Date.now() + limit * pace;
  for (let k = 0; ; k += 1) {
    const r = await done(k);
    if (r) return r;
    if (Date.now() >= end) return null;
    await pause(typeof every === 'function' ? every(k) : every);
  }
}
