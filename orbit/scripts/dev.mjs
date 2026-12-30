// A local Orbit: the static files, the functions and a Blobs store in a folder.
//   npm run dev              http://localhost:8888, with the real platforms
//   npm run dev -- 9000      on another port
// What you save stays in .netlify/dev. For made-up platforms see demo.mjs.

import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setEnvironmentContext } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';

const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg' };

/** Blobs in a folder, behind the same interface that Netlify gives to functions. */
export async function blobs(directory) {
  await mkdir(directory, { recursive: true });
  const token = 'local';
  const server = new BlobsServer({ directory, token, port: 0 });
  // Netlify compares and writes in one step. The local server does it in two,
  // so here the writes of a key have to wait for each other.
  const busy = new Map();
  for (const name of ['put', 'delete']) {
    const write = server[name].bind(server);
    server[name] = (req) => {
      const key = new URL(req.url, 'http://local').pathname;
      const job = (busy.get(key) || Promise.resolve()).then(() => write(req));
      const end = job.catch(() => {}).then(() => { if (busy.get(key) === end) busy.delete(key); });
      busy.set(key, end);
      return job;
    };
  }
  const { port } = await server.start();
  const edgeURL = `http://127.0.0.1:${port}`;
  setEnvironmentContext({ edgeURL, uncachedEdgeURL: edgeURL, siteID: 'orbit-local', token, deployID: 'local', primaryRegion: 'us-east-1' });
  return server;
}

export async function serve({ port = 8888, data = join(root, '.netlify/dev'), demo = false, clock = true, quiet = false } = {}) {
  process.env.APP_PASSWORD ||= 'orbit-local-password';
  process.env.APP_SECRET ||= 'only-for-this-computer-0123456789abcdef';
  const store = await blobs(data);
  const server = createServer();
  await new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', ok); });
  const origin = `http://localhost:${server.address().port}`;
  process.env.URL = origin;
  const mock = demo ? await import('../test/mock/index.mjs') : null;
  await mock?.install({ origin });

  const names = ['api', 'login', 'media', 'pages', 'tick', 'worker-background'];
  const fns = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await import(`../netlify/functions/${n}.mjs`)])));
  const headers = await security();

  async function answer(req) {
    const url = new URL(req.url), path = decodeURIComponent(url.pathname);
    if (mock && path === '/demo/window') return mock.consent(req);
    if (mock && path.startsWith('/demo/art/')) { const art = await readFile(join(root, normalize(path))).catch(() => null); return new Response(art, { status: art ? 200 : 404, headers: { 'content-type': TYPES['.svg'] } }); }
    if (path === '/.netlify/functions/worker-background') { const copy = new Request(req, { body: await req.text() }); setImmediate(() => fns['worker-background'].default(copy).catch((e) => console.error('worker', e))); return new Response(null, { status: 202 }); }
    if (path === '/api/login') return fns.login.default(req);
    if (path.startsWith('/api/')) {
      const r = await fns.api.default(req);
      if (mock?.isWindow(r.headers.get('location'))) r.headers.set('location', `/demo/window?to=${encodeURIComponent(r.headers.get('location'))}`);
      return r;
    }
    const m = path.match(/^\/m\/([^/]+)\/([^/]+)$/);
    if (m) return fns.media.default(req, { params: { id: m[1], name: m[2] } });
    const file = join(root, 'public', normalize(path === '/' ? '/index.html' : path));
    if (file.startsWith(join(root, 'public'))) { const body = await readFile(file).catch(() => null); if (body) return new Response(body, { headers: { ...headers, 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' } }); }
    return /^\/[^/]+$/.test(path) ? fns.pages.default(req) : new Response('Not found', { status: 404 });
  }

  server.on('request', async (q, s) => {
    try {
      const body = ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(await Array.fromAsync(q));
      if (body?.length > 6 * 1048576) { s.writeHead(413).end(); return; } // as on Netlify
      const r = await answer(new Request(new URL(q.url, origin), { method: q.method, headers: Object.entries(q.headers).flatMap(([k, v]) => [v].flat().map((x) => [k, x])), body }));
      const h = {};
      for (const [k, v] of r.headers) if (k !== 'set-cookie') h[k] = v;
      const cookies = r.headers.getSetCookie();
      s.writeHead(r.status, cookies.length ? { ...h, 'set-cookie': cookies } : h);
      if (r.body && q.method !== 'HEAD') for await (const chunk of r.body) s.write(chunk);
      s.end();
    } catch (e) { console.error(e); s.headersSent ? s.end() : s.writeHead(500).end('Error'); }
  });

  const tick = () => fns.tick.default(new Request(`${origin}/.netlify/functions/tick`, { method: 'POST' })).catch((e) => console.error('tick', e));
  const timer = clock ? setInterval(tick, 30_000) : null;
  if (!quiet) console.log(`Orbit: ${origin}\nΚωδικός: ${process.env.APP_PASSWORD}`);
  return { origin, tick, mock, stop: async () => { clearInterval(timer); server.closeAllConnections(); await new Promise((ok) => { server.close(ok); }); await store.stop(); } };
}

/** The headers of netlify.toml, so that a page the policy would break also breaks here. */
async function security() {
  const toml = await readFile(join(root, 'netlify.toml'), 'utf8');
  const block = toml.split('[[headers]]').find((b) => b.includes('for = "/*"')) || '';
  return Object.fromEntries([...block.matchAll(/^\s*([\w-]+) = "(.*)"$/gm)].filter(([, k]) => k !== 'for').map(([, k, v]) => [k.toLowerCase(), v]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await serve({ port: Number(process.argv[2]) || 8888 });
