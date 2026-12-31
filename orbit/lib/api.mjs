// Everything the browser asks for, under /api.

import { Problem } from './problem.mjs';
import { originOf } from './env.mjs';
import { internalHeaders, issue, login as signIn, renew, requireOwnPage, requireRole, requireSession, signedOut } from './auth.mjs';
import { ready } from './ready.mjs';
import * as accounts from './accounts.mjs';
import * as boards from './board.mjs';
import * as connect from './connect.mjs';
import * as live from './live.mjs';
import * as media from './media.mjs';
import * as owner from './owner.mjs';
import * as posts from './posts.mjs';
import * as team from './team.mjs';
import { can } from '../public/js/shared/board.js';
import { saveSettings, settings } from './pages.mjs';

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data ?? {}), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });

function failure(e) {
  if (e instanceof Problem) return json({ error: e.message, ...(e.reconnect && { reconnect: true }), ...(e.first && { first: true }) }, e.status);
  console.error(e);
  return json({ error: 'Κάτι πήγε στραβά στο Orbit. Δοκίμασε ξανά.' }, 500);
}

/** Starts the worker. If this call is lost, the clock starts it within five minutes. */
export async function wake(req, job) {
  await ready();
  const body = JSON.stringify(job);
  await fetch(`${originOf(req)}/.netlify/functions/worker-background`, { method: 'POST', headers: internalHeaders(body), body, signal: AbortSignal.timeout(8000) })
    .then((r) => { if (r.status !== 202 && !r.ok) console.warn('worker', r.status); }, (e) => console.warn('worker', e.name));
}
const started = async (req, p) => { if (p.due && p.due <= Date.now()) await wake(req, { post: p.id }); return posts.view(p); };

const state = async (req, me) => {
  const [list, apps, s, board, people] = await Promise.all([accounts.all(), accounts.appList(), settings(), boards.board(), team.members()]);
  const mine = can(me, 'owner');
  return {
    origin: originOf(req), me: { id: me.id, name: me.name, role: me.role, ...(me.fixed && { fixed: true }) }, settings: mine ? s : { owner: s.owner }, accounts: list.map(accounts.view), board,
    apps: mine ? apps : Object.fromEntries(Object.entries(apps).map(([a, { ready }]) => [a, { ready }])),
    team: people.map(team.view).map((m) => (mine ? m : { id: m.id, name: m.name, role: m.role })),
  };
};
const arranged = async (ids) => { for (const id of ids) await posts.arrange(id); return (await boards.board()).queues; };

/* Who may ask for it, then what. The roles are in shared/board.js. */
const ROUTES = {
  'read GET state': ({ req, me }) => state(req, me),
  'read GET counts': () => posts.counts(),
  'owner PUT settings': ({ body }) => saveSettings(body),
  'owner PUT apps/:app': ({ app, body }) => accounts.saveApp(app, body),
  'read PUT password': async ({ me, body }) => json({}, 200, { 'set-cookie': issue(await (me.role === 'owner' ? owner.setPassword(body.old, body.password) : team.setPassword(me.id, body.old, body.password))) }),

  'owner POST team': async ({ req, body }) => { const { member, token } = await team.add(body); return { member, link: `${originOf(req)}/#join-${token}` }; },
  'owner POST team/:id/invite': async ({ req, id }) => ({ link: `${originOf(req)}/#join-${(await team.invite(id)).token}` }),
  'owner PUT team/:id': async ({ id, body }) => { await team.setRole(id, body.role); },
  'owner DELETE team/:id': async ({ id }) => { await team.drop(id); },

  'needs POST board/:kind': ({ me, kind, body }) => { requireRole(me, shared(kind)); return boards.keep(kind, null, body); },
  'needs PUT board/:kind/:id': ({ me, kind, id, body }) => { requireRole(me, shared(kind)); return boards.keep(kind, id, body); },
  'needs DELETE board/:kind/:id': async ({ me, kind, id }) => { requireRole(me, shared(kind)); await boards.drop(kind, id); },
  'full PUT queues': async ({ body }) => { const ids = Object.keys((await boards.board()).queues); for (const id of ids) await boards.saveQueue(id, { paused: body.paused }); return arranged(ids); },
  'full PUT queues/:account': async ({ account, body }) => { await accounts.one(account); await boards.saveQueue(account, body); return arranged([account]); },
  'full PUT queues/:account/order': async ({ account, body }) => { await accounts.one(account); await posts.arrange(account, Array.isArray(body.ids) ? body.ids : []); },

  'owner POST connect/appstore': () => connect.appstore(),
  'owner GET pending/:id': ({ id }) => connect.show(id),
  'owner POST pending/:id': ({ id, body }) => connect.pick(id, body),
  'full POST accounts/:id/check': ({ id }) => accounts.check(id).then(({ health, healthNote }) => ({ health, healthNote })),
  'owner DELETE accounts/:id': async ({ id }) => { await accounts.drop(id); await posts.release(id); await Promise.all([boards.dropQueue(id), live.forget(id)]); },

  'read GET posts': async ({ q }) => ({ items: await posts.list({ from: q.get('from'), to: q.get('to'), status: q.get('status') }) }),
  'read GET posts/:id': async ({ id }) => posts.view((await posts.find(id)).data),
  'needs POST posts': async ({ req, me, body }) => started(req, await posts.save(null, body, me)),
  'needs PUT posts/:id': async ({ req, me, id, body }) => started(req, await posts.save(id, body, me)),
  'needs DELETE posts/:id': ({ me, id }) => posts.discard(id, me),
  'full POST posts/:id/retry': async ({ req, id, body }) => started(req, await posts.settle(id, body.account, true)),
  'full POST posts/:id/confirm': async ({ id, body }) => posts.view(await posts.settle(id, body.account, false)),
  'full POST posts/:id/decide': async ({ req, me, id, body }) => started(req, await posts.decide(id, body, me)),
  'needs POST posts/:id/remark': async ({ me, id, body }) => posts.view(await posts.remark(id, body.text, me)),
  'needs PUT posts/:id/tags': async ({ id, body }) => posts.view(await posts.retag(id, body.tags)),

  'needs POST media': ({ body }) => media.begin(body),
  'needs PUT media/:id/parts/:n': ({ req, id, n }) => media.savePart(id, Number(n), req),
  'needs PUT media/:id/poster': ({ req, id }) => media.savePoster(id, req),
  'needs POST media/:id/done': ({ id }) => media.finish(id),

  'read GET live/feed': ({ account, fresh }) => live.feed(account, { fresh }),
  'read GET live/inbox': ({ account, fresh }) => live.inbox(account, { fresh }),
  'read GET live/reviews': ({ account, fresh }) => live.reviews(account, { fresh }),
  'read GET live/insights': ({ account, fresh, q }) => live.insights(account, { fresh, days: Number(q.get('days')) }),
  'read GET live/creator': ({ account }) => live.creator(account),
  'full POST live/reply': ({ body }) => live.reply(body),
  'full POST live/act': ({ body }) => live.act(body),
  'full PUT live/review': ({ body }) => live.answer(body),
  'full DELETE live/review': ({ account, q }) => live.unanswer({ account, id: q.get('id'), target: q.get('target'), reply: q.get('reply') }),
  'needs PUT marks': ({ me, body }) => live.mark(body, me),
};
/** Notes and views are for everybody who works here. Tags and saved replies are the voice of the team. */
const shared = (kind) => (['notes', 'views'].includes(kind) ? 'needs' : 'full');
const TABLE = Object.entries(ROUTES).map(([route, run]) => { const [role, method, path] = route.split(' '); return { role, method, path: path.split('/'), run }; });

function match(method, path) {
  for (const r of TABLE) {
    if (r.method !== method || r.path.length !== path.length) continue;
    const found = {};
    if (r.path.every((p, k) => (p.startsWith(':') ? Boolean(found[p.slice(1)] = path[k]) : p === path[k]))) return { ...r, found };
  }
  throw new Problem('Δεν υπάρχει αυτή η διεύθυνση.', 404);
}

export async function api(req) {
  const url = new URL(req.url);
  try {
    await ready();
    const path = url.pathname.replace(/^\/api\/|\/+$/g, '').split('/').map((p) => { try { return decodeURIComponent(p); } catch { return ''; } });
    const { method } = req;

    // The platforms' windows: the browser itself goes there and back.
    if (method === 'GET' && path[0] === 'connect') {
      try { requireRole(await requireSession(req), 'owner'); } catch (e) { if (![401, 403].includes(e.status)) throw e; return new Response(null, { status: 302, headers: { location: '/#connect' } }); }
      if (path[1] === 'callback' && path.length === 3) return await connect.callback(req, path[2]);
      if (path[2] === 'start' && path.length === 3) return await connect.start(req, path[1]);
    }

    requireOwnPage(req);
    if (method === 'POST' && path.join('/') === 'logout') return json({}, 200, { 'set-cookie': signedOut() });
    const me = await requireSession(req);
    const { role, run, found } = match(method, path);
    requireRole(me, role);
    const raw = path[0] === 'media' && method === 'PUT';
    const body = method === 'GET' || method === 'DELETE' || raw ? {} : await req.json().catch(() => null);
    if (!body || typeof body !== 'object') throw new Problem('Το αίτημα δεν διαβάζεται.', 400);
    const data = await run({ req, me, body, q: url.searchParams, account: url.searchParams.get('account') || '', fresh: url.searchParams.get('fresh') === '1', ...found });
    if (data instanceof Response) return data;
    const again = renew(me);
    return json(data, 200, again ? { 'set-cookie': again } : {});
  } catch (e) { return failure(e); }
}

export async function login(req) {
  try {
    if (req.method !== 'POST') throw new Problem('Δεν υπάρχει αυτή η διεύθυνση.', 404);
    await ready();
    const { cookie, ...data } = await signIn(req);
    return json(data, 200, cookie ? { 'set-cookie': cookie } : {});
  } catch (e) { return failure(e); }
}
