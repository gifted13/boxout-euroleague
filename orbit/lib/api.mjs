// Everything the browser asks for, under /api.

import { Problem } from './problem.mjs';
import { originOf } from './env.mjs';
import { internalHeaders, login as signIn, renew, requireOwnPage, requireSession, signedOut } from './auth.mjs';
import * as accounts from './accounts.mjs';
import * as connect from './connect.mjs';
import * as live from './live.mjs';
import * as media from './media.mjs';
import * as posts from './posts.mjs';
import { saveSettings, settings } from './pages.mjs';

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data ?? {}), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });

function failure(e) {
  if (e instanceof Problem) return json({ error: e.message, ...(e.reconnect && { reconnect: true }) }, e.status);
  console.error(e);
  return json({ error: 'Κάτι πήγε στραβά στο Orbit. Δοκίμασε ξανά.' }, 500);
}

/** Starts the worker. If this call is lost, the clock starts it within five minutes. */
export async function wake(req, job) {
  const body = JSON.stringify(job);
  await fetch(`${originOf(req)}/.netlify/functions/worker-background`, { method: 'POST', headers: internalHeaders(body), body, signal: AbortSignal.timeout(8000) })
    .then((r) => { if (r.status !== 202 && !r.ok) console.warn('worker', r.status); }, (e) => console.warn('worker', e.name));
}
const started = async (req, p) => { if (p.due && p.due <= Date.now()) await wake(req, { post: p.id }); return posts.view(p); };

const state = async (req) => {
  const [list, apps, s] = await Promise.all([accounts.all(), accounts.appList(), settings()]);
  return { origin: originOf(req), settings: s, accounts: list.map(accounts.view), apps };
};

const ROUTES = {
  'GET state': ({ req }) => state(req),
  'PUT settings': ({ body }) => saveSettings(body),
  'PUT apps/:app': ({ app, body }) => accounts.saveApp(app, body),

  'POST connect/appstore': () => connect.appstore(),
  'GET pending/:id': ({ id }) => connect.show(id),
  'POST pending/:id': ({ id, body }) => connect.pick(id, body),
  'POST accounts/:id/check': ({ id }) => accounts.check(id).then(({ health, healthNote }) => ({ health, healthNote })),
  'DELETE accounts/:id': async ({ id }) => { await accounts.drop(id); await live.forget(id); },

  'GET posts': async ({ q }) => ({ items: await posts.list({ from: q.get('from'), to: q.get('to'), status: q.get('status') }) }),
  'GET posts/:id': async ({ id }) => posts.view((await posts.find(id)).data),
  'POST posts': async ({ req, body }) => started(req, await posts.save(null, body)),
  'PUT posts/:id': async ({ req, id, body }) => started(req, await posts.save(id, body)),
  'DELETE posts/:id': ({ id }) => posts.discard(id),
  'POST posts/:id/retry': async ({ req, id, body }) => started(req, await posts.settle(id, body.account, true)),
  'POST posts/:id/confirm': async ({ id, body }) => posts.view(await posts.settle(id, body.account, false)),

  'POST media': ({ body }) => media.begin(body),
  'PUT media/:id/parts/:n': ({ req, id, n }) => media.savePart(id, Number(n), req),
  'PUT media/:id/poster': ({ req, id }) => media.savePoster(id, req),
  'POST media/:id/done': ({ id }) => media.finish(id),

  'GET live/feed': ({ account, fresh }) => live.feed(account, { fresh }),
  'GET live/inbox': ({ account, fresh }) => live.inbox(account, { fresh }),
  'GET live/reviews': ({ account, fresh }) => live.reviews(account, { fresh }),
  'GET live/insights': ({ account, fresh, q }) => live.insights(account, { fresh, days: Number(q.get('days')) }),
  'GET live/creator': ({ account }) => live.creator(account),
  'POST live/reply': ({ body }) => live.reply(body),
  'PUT live/review': ({ body }) => live.answer(body),
  'DELETE live/review': ({ account, q }) => live.unanswer({ account, id: q.get('id'), target: q.get('target'), reply: q.get('reply') }),
  'PUT marks': ({ body }) => live.mark(body.account, body.id, Boolean(body.done)),
};
const TABLE = Object.entries(ROUTES).map(([route, run]) => { const [method, path] = route.split(' '); return { method, path: path.split('/'), run }; });

function match(method, path) {
  for (const r of TABLE) {
    if (r.method !== method || r.path.length !== path.length) continue;
    const found = {};
    if (r.path.every((p, k) => (p.startsWith(':') ? Boolean(found[p.slice(1)] = path[k]) : p === path[k]))) return { run: r.run, found };
  }
  throw new Problem('Δεν υπάρχει αυτή η διεύθυνση.', 404);
}

export async function api(req) {
  const url = new URL(req.url);
  try {
    const path = url.pathname.replace(/^\/api\/|\/+$/g, '').split('/').map((p) => { try { return decodeURIComponent(p); } catch { return ''; } });
    const { method } = req;

    // The platforms' windows: the browser itself goes there and back.
    if (method === 'GET' && path[0] === 'connect') {
      try { requireSession(req); } catch (e) { if (e.status !== 401) throw e; return new Response(null, { status: 302, headers: { location: '/#connect' } }); }
      if (path[1] === 'callback' && path.length === 3) return await connect.callback(req, path[2]);
      if (path[2] === 'start' && path.length === 3) return await connect.start(req, path[1]);
    }

    requireOwnPage(req);
    if (method === 'POST' && path.join('/') === 'logout') return json({}, 200, { 'set-cookie': signedOut() });
    requireSession(req);
    const { run, found } = match(method, path);
    const raw = path[0] === 'media' && method === 'PUT';
    const body = method === 'GET' || method === 'DELETE' || raw ? {} : await req.json().catch(() => null);
    if (!body || typeof body !== 'object') throw new Problem('Το αίτημα δεν διαβάζεται.', 400);
    const data = await run({ req, body, q: url.searchParams, account: url.searchParams.get('account') || '', fresh: url.searchParams.get('fresh') === '1', ...found });
    const again = renew(req);
    return json(data, 200, again ? { 'set-cookie': again } : {});
  } catch (e) { return failure(e); }
}

export async function login(req) {
  try {
    if (req.method !== 'POST') throw new Problem('Δεν υπάρχει αυτή η διεύθυνση.', 404);
    return json({}, 200, { 'set-cookie': await signIn(req) });
  } catch (e) { return failure(e); }
}
