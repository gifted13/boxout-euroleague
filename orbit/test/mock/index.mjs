// Stand-ins for the platforms, for tests and for `npm run demo`. They speak the
// same requests and answers as the real ones, and they refuse what the real
// ones would refuse: a missing proof, a used refresh token, a wrong chunk size.
// The brand and everything it says is made up.

import { meta } from './meta.mjs';
import { x } from './x.mjs';
import { tiktok } from './tiktok.mjs';
import { linkedin } from './linkedin.mjs';
import { google } from './google.mjs';
import { apple } from './apple.mjs';
import { json, lost, world } from './world.mjs';

export { json, lost, world };

const PLATFORMS = [meta, x, tiktok, linkedin, google, apple];
const HOSTS = Object.fromEntries(PLATFORMS.flatMap((p) => p.hosts.map((h) => [h, p])));

export function reset() {
  Object.assign(world, { calls: [], fail: null, local: null, challenges: {}, n: 0, unticked: false });
  for (const p of PLATFORMS) p.reset(world);
}

let real = null;
export async function install({ origin }) {
  world.origin = origin;
  reset();
  if (real) return;
  real = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const platform = HOSTS[url.host];
    if (!platform) {
      if (['localhost', '127.0.0.1'].includes(url.hostname)) return (await world.local?.(url, init)) || real(input, init);
      throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
    }
    const req = new Request(input, { ...init, signal: undefined, duplex: 'half' });
    const type = req.headers.get('content-type') || '';
    const raw = req.method === 'GET' ? null : /multipart|urlencoded/.test(type) ? Object.fromEntries(await req.formData()) : type.includes('json') ? await req.json().catch(() => ({})) : Buffer.from(await req.arrayBuffer());
    const call = { method: req.method, url, host: url.host, path: url.pathname, q: Object.fromEntries(url.searchParams), headers: req.headers, body: raw ?? {} };
    world.calls.push(call);
    const early = await world.fail?.(call, 'before');
    if (early) return early;
    const answer = await platform.answer(call, world);
    // "after": the platform did its part, and the answer got lost on the way.
    const said = (await world.fail?.(call, 'after')) || answer || json({ error: { message: `Mock: no ${call.method} ${call.host}${call.path}`, code: 100 } }, 404);
    call.said = await said.clone().text();
    return said;
  };
}

/* ---------- the sign-in windows ---------- */

const WINDOWS = { 'www.facebook.com': 'Facebook', 'x.com': 'X', 'www.tiktok.com': 'TikTok', 'www.linkedin.com': 'LinkedIn', 'accounts.google.com': 'Google' };
export const isWindow = (location) => Boolean(WINDOWS[URL.parse(location)?.host]);

/** A page in place of the platform's own, with the same way back. */
export function consent(req) {
  const to = new URL(new URL(req.url).searchParams.get('to'));
  const q = to.searchParams, back = new URL(q.get('redirect_uri')), state = q.get('state');
  world.challenges[state] = q.get('code_challenge');
  world.scope = q.get('scope');
  const link = (o) => { const u = new URL(back); for (const [k, v] of Object.entries({ ...o, state })) u.searchParams.set(k, v); return u.href.replaceAll('&', '&amp;'); };
  return new Response(`<!doctype html><meta charset="utf-8"><title>${WINDOWS[to.host]}</title><body style="font:18px system-ui;max-width:30em;margin:15vh auto;padding:0 20px"><h1>${WINDOWS[to.host]}: δοκιμαστικό παράθυρο</h1><p>Στη θέση του είναι το πραγματικό παράθυρο σύνδεσης. Εδώ δεν επικοινωνεί τίποτα με το ${WINDOWS[to.host]}.</p><p><a id="allow" href="${link({ code: `code.${state}` })}">Επιτρέπω</a> &nbsp; <a id="deny" href="${link({ error: 'access_denied', error_reason: 'user_denied' })}">Άκυρο</a></p>`, { headers: { 'content-type': 'text/html; charset=utf-8' } });
}
