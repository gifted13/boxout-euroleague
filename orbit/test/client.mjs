// A small browser for the tests: it keeps the cookies, sends what Orbit's own
// page sends, and walks through the sign-in windows of the mock platforms.

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setPace } from '../lib/http.mjs';
import { serve } from '../scripts/dev.mjs';
import { issuer, key, p8 } from './mock/apple.mjs';

export const KEYS = {
  meta: { id: '1000000000001234', secret: 'secret-meta' }, x: { id: 'x-client-5678', secret: 'secret-x' }, tiktok: { id: 'tt-client-9012', secret: 'secret-tt' },
  linkedin: { id: 'li-client-3456', secret: 'secret-li' }, linkedinorg: { id: 'lo-client-7890', secret: 'secret-lo' }, google: { id: 'go-client-2345.apps.googleusercontent.com', secret: 'secret-go' }, appstore: { issuer, key, p8 },
};
const APP = { facebook: 'meta', instagram: 'meta', x: 'x', tiktok: 'tiktok', linkedin: 'linkedin', linkedinorg: 'linkedinorg', gbp: 'google', ga4: 'google', play: 'google', appstore: 'appstore' };

/** The password of everybody that `bring` adds. */
export const MEMBER = 'a long enough password';

export class Client {
  constructor(origin) { this.origin = origin; this.jar = {}; }

  async raw(method, path, { body, headers, page = true, redirect = 'manual' } = {}) {
    const file = body instanceof Uint8Array || body instanceof ArrayBuffer;
    const r = await fetch(`${this.origin}${path}`, { method, redirect, body: body === undefined ? undefined : file ? body : JSON.stringify(body),
      headers: { ...(page && { 'x-orbit': '1' }), ...(body !== undefined && { 'content-type': file ? 'application/octet-stream' : 'application/json' }), cookie: Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join('; '), ...headers } });
    for (const c of r.headers.getSetCookie()) { const [, name, value] = c.match(/^([^=]+)=([^;]*)/); if (/Max-Age=0/.test(c)) delete this.jar[name]; else this.jar[name] = value; }
    return r;
  }
  /** The answer's data. A failure is thrown, unless the test expects its status. */
  async call(method, path, body, expected = 200) {
    const r = await this.raw(method, `/api${path}`, { body });
    const data = await r.json();
    if (r.status !== expected) throw new Error(`${method} ${path}: ${r.status} ${JSON.stringify(data)}`);
    return data;
  }
  login(password = process.env.APP_PASSWORD) { return this.raw('POST', '/api/login', { body: { password } }); }
  /** Somebody new in the team, who has already come in through their link. */
  async bring(name, role, email = `${role}${name.length}@petalia.example`) {
    const { member, link } = await this.call('POST', '/team', { name, email, role });
    const c = Object.assign(new Client(this.origin), { id: member.id, email });
    const r = await c.raw('POST', '/api/login', { body: { invite: link.split('#join-')[1], password: MEMBER } });
    if (r.status !== 200) throw new Error(`${name} could not come in: ${r.status}`);
    return c;
  }

  /** Through the platform's window and back. Returns what the person can pick from. */
  async window(network, button = 'allow') {
    const out = await this.raw('GET', `/api/connect/${network}/start`, { page: false });
    const to = out.headers.get('location');
    if (!to?.startsWith('/demo/window')) return { back: to };
    const html = await (await this.raw('GET', to, { page: false })).text();
    const href = html.match(new RegExp(`id="${button}" href="([^"]+)"`))[1].replaceAll('&amp;', '&');
    const back = await this.raw('GET', href.replace(this.origin, ''), { page: false });
    return { back: back.headers.get('location'), href };
  }
  async connect(network, { pick } = {}) {
    if (!this.apps?.[APP[network]]) { await this.call('PUT', `/apps/${APP[network]}`, KEYS[APP[network]]); (this.apps ||= {})[APP[network]] = true; }
    const id = network === 'appstore' ? (await this.call('POST', '/connect/appstore', {})).pending : (await this.window(network)).back.replace('/#pick-', '');
    const found = await this.call('GET', `/pending/${id}`);
    const body = found.ask === 'package' ? { package: 'com.example.petalia' } : { ids: found.candidates.filter((c) => !c.off && (!pick || pick(c))).map((c) => c.id) };
    await this.call('POST', `/pending/${id}`, body);
    return found;
  }
  async connectAll() { for (const n of ['facebook', 'x', 'tiktok', 'linkedin', 'linkedinorg', 'gbp', 'ga4', 'play', 'appstore']) await this.connect(n); return this.accounts(); }
  async accounts() { return (await this.call('GET', '/state')).accounts; }

  async upload(file, type = 'image/jpeg', { duration = 12, w = 1080, h = 1080, poster } = {}) {
    const PART = 4 * 1048576;
    const { id } = await this.call('POST', '/media', { type: type.split('/')[0], mime: type, name: 'file', size: file.length, w, h, ...(type !== 'image/jpeg' && { duration }) });
    for (let n = 0; n * PART < file.length; n += 1) await this.call('PUT', `/media/${id}/parts/${n}`, file.subarray(n * PART, (n + 1) * PART));
    if (poster) await this.call('PUT', `/media/${id}/poster`, poster);
    return this.call('POST', `/media/${id}/done`, {});
  }
  /** Waits for the worker to finish with a post. */
  async settled(id, limit = 20_000) {
    for (const end = Date.now() + limit; ;) {
      const p = await this.call('GET', `/posts/${id}`);
      if (p.status !== 'publishing') return p;
      if (Date.now() > end) throw new Error(`still publishing: ${JSON.stringify(p.results)}`);
      await new Promise((ok) => { setTimeout(ok, 25); });
    }
  }
}

/** Bytes that begin like the real thing. */
export const photo = (size = 60_000, mark = 1) => { const b = new Uint8Array(size).fill(mark); b.set([0xff, 0xd8, 0xff, 0xe0]); return b; };
export const film = (size = 9 * 1048576, mark = 2) => { const b = new Uint8Array(size).fill(mark); b.set([0, 0, 0, 32, 0x66, 0x74, 0x79, 0x70]); return b; };

/** A whole Orbit for one test file, with its own empty store. */
export async function orbit({ pace = 0.001 } = {}) {
  setPace(pace);
  const data = await mkdtemp(join(tmpdir(), 'orbit-test-'));
  const app = await serve({ port: 0, data, demo: true, clock: false, quiet: true });
  const me = new Client(app.origin);
  await me.login();
  return { ...app, me, data, world: app.mock.world, stop: async () => { await app.stop(); await rm(data, { recursive: true, force: true }); } };
}
