// Posts, drafts, approvals, queues and the schedule.
//
// A post is one document. Next to it there are small index keys, so that a
// month, the drafts or whatever is due can be found without reading every post:
//   cal/<month>/<post>/<rev>       everything with a day
//   drafts/<post>/<rev>            drafts
//   ask/<post>/<rev>               waiting for approval
//   back/<post>/<rev>              not approved
//   stuck/<post>/<rev>             did not go out everywhere
//   queue/<account>/<post>/<rev>   in the queue of an account
//   due/<time>/<post>/<rev>        has to go out at that time
//   used/<file>/<post>/<rev>       holds that file
// New keys are written before the post changes and old ones are removed after,
// and each carries the version it belongs to. So a crash in between can leave a
// key too many, which readers ignore, but never a scheduled post without one.

import { can } from '../public/js/shared/board.js';
import { NETWORKS, checkPost, netName } from '../public/js/shared/networks.js';
import { QUEUE, hasTimes, slots } from '../public/js/shared/queue.js';
import { Problem } from './problem.mjs';
import { newId } from './crypto.mjs';
import { create, docs, keys, pool, read, remove, swap } from './store.mjs';
import { all } from './accounts.mjs';
import { board, onlyTags } from './board.mjs';
import { ready, view as mediaView } from './media.mjs';

export const keyOf = (id) => `posts/${id}`;
const ID = /^[0-9a-f]{24}$/;
const OPEN = ['draft', 'pending', 'rejected', 'scheduled'];
const GOOD = ['published', 'handed'];
const MINUTE = 60_000;

/* ---------- reading ---------- */

export function statusOf(p) {
  if (['draft', 'pending', 'rejected'].includes(p.state)) return p.state;
  if (p.state === 'scheduled') return p.due && p.due <= Date.now() ? 'publishing' : p.queue ? 'queued' : 'scheduled';
  if (p.state === 'running') return 'publishing'; // also in the moment after the last network, until the worker has closed it
  const all = Object.values(p.results).map((r) => r.status);
  if (all.includes('unknown')) return 'unknown';
  const good = all.filter((s) => GOOD.includes(s)).length;
  return good === all.length ? 'published' : good ? 'partial' : 'failed';
}

export const view = (p) => ({
  id: p.id, version: p.rev, status: statusOf(p), at: p.at, accounts: p.accounts, text: p.text, texts: p.texts, media: p.media, options: p.options,
  comment: p.comment || '', tags: p.tags || [], by: p.by || null, want: p.want || null, log: p.log || [],
  results: Object.fromEntries(Object.entries(p.results).map(([a, { status, url, remoteId, error, note }]) => [a, { status, url, remoteId, error, note }])),
});

export async function find(id) {
  const cur = ID.test(id) ? await read(keyOf(id)) : null;
  if (!cur || cur.data.state === 'gone') throw new Problem('Η ανάρτηση δεν υπάρχει πια.', 404);
  return cur;
}
const postOf = (key) => key.split('/').at(-2);
const under = async (...prefixes) => [...new Set((await Promise.all(prefixes.map((p) => keys(p)))).flat().map(postOf))];
const many = async (...prefixes) => (await pool(await under(...prefixes), (id) => read(keyOf(id)))).filter(Boolean);

const LISTS = {
  draft: ['drafts/', (p) => p.state === 'draft'],
  pending: ['ask/', (p) => p.state === 'pending'],
  rejected: ['back/', (p) => p.state === 'rejected'],
  failed: ['stuck/', (p) => p.state === 'done' && statusOf(p) !== 'published'],
  queued: ['queue/', (p) => p.state === 'scheduled' && p.queue],
};
export async function list({ from, to, status }) {
  if (status) {
    if (!Object.hasOwn(LISTS, status)) throw new Problem('Άγνωστη λίστα.', 422);
    const [prefix, ok] = LISTS[status];
    const found = (await many(prefix)).map((c) => c.data).filter(ok);
    return found.sort(status === 'queued' ? (a, b) => a.queue.seq - b.queue.seq : (a, b) => b.saved - a.saved).map(view);
  }
  const a = new Date(from), b = new Date(to);
  if (!(b > a) || b - a > 100 * 864e5) throw new Problem('Άκυρο διάστημα.', 422);
  const months = [];
  for (let m = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 1)); m < b; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) months.push(`cal/${m.toISOString().slice(0, 7)}/`);
  const [start, end] = [a.toISOString(), b.toISOString()];
  return (await many(...months)).map((c) => c.data).filter((p) => p.state !== 'gone' && p.state !== 'rejected' && p.at >= start && p.at < end).sort((x, y) => x.at.localeCompare(y.at)).map(view);
}
/** How many there are of each, for the numbers in the menu. */
export const counts = async () => Object.fromEntries(await Promise.all(Object.entries(LISTS).map(async ([name, [prefix]]) => [name, (await under(prefix)).length])));

/* ---------- writing ---------- */

const PLACE = { draft: 'drafts', pending: 'ask', rejected: 'back' };
const indexOf = (p) => {
  if (!p || p.state === 'gone') return [];
  const end = `${p.id}/${p.rev}`;
  return [
    ...(PLACE[p.state] ? [`${PLACE[p.state]}/${end}`] : []),
    ...(p.state === 'done' && statusOf(p) !== 'published' ? [`stuck/${end}`] : []),
    ...(p.queue ? [`queue/${p.queue.account}/${end}`] : []),
    ...(p.at ? [`cal/${p.at.slice(0, 7)}/${end}`] : []),
    ...(p.due ? [`due/${String(p.due).padStart(14, '0')}/${end}`] : []),
    ...p.media.map((m) => `used/${m.id}/${end}`),
  ];
};

/** Writes a new version of a post, if nobody has changed it since it was read. */
export async function commit(cur, data) {
  const next = { ...data, rev: newId(8) };
  await Promise.all(indexOf(next).map((k) => docs().set(k, '1')));
  const ok = cur ? await swap(keyOf(next.id), next, cur.etag) : await create(keyOf(next.id), next);
  if (!ok) {
    await Promise.all(indexOf(next).map((k) => remove(k)));
    throw new Problem('Η ανάρτηση μόλις άλλαξε από αλλού. Άνοιξέ την ξανά.', 409);
  }
  await Promise.all(indexOf(cur?.data).map((k) => remove(k)));
  return next;
}

const text = (v, max = 70_000) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').slice(0, max) : '');
const pick = (o, rules) => Object.fromEntries(Object.entries(rules).filter(([k, ok]) => o?.[k] !== undefined && o[k] !== null && ok(o[k])).map(([k]) => [k, o[k]]));
const oneOf = (...v) => (x) => v.includes(x);
const flag = (x) => typeof x === 'boolean';
const OPTIONS = {
  facebook: { format: oneOf('post', 'reel') },
  instagram: { format: oneOf('post', 'story'), feed: flag },
  linkedin: { visibility: oneOf('PUBLIC', 'CONNECTIONS') },
  gbp: { button: oneOf('LEARN_MORE', 'BOOK', 'ORDER', 'SHOP', 'SIGN_UP', 'CALL'), link: (x) => typeof x === 'string' && x.length < 2000 },
  tiktok: { mode: oneOf('direct', 'draft'), privacy: oneOf('PUBLIC_TO_EVERYONE', 'FOLLOWER_OF_CREATOR', 'MUTUAL_FOLLOW_FRIENDS', 'SELF_ONLY'), comment: flag, duet: flag, stitch: flag, disclose: flag, ownBrand: flag, paid: flag, ai: flag, consent: flag },
};

/** Takes from the browser only what a post is made of. */
async function contentOf(body, accounts) {
  const ids = [...new Set(Array.isArray(body.accounts) ? body.accounts : [])].filter((id) => accounts.some((a) => a.id === id && a.can.includes('publish')));
  const files = (Array.isArray(body.media) ? body.media : []).slice(0, 35);
  return {
    text: text(body.text), accounts: ids,
    texts: Object.fromEntries(Object.entries(body.texts || {}).filter(([n, t]) => NETWORKS[n]?.text && typeof t === 'string').map(([n, t]) => [n, text(t)])),
    options: Object.fromEntries(Object.entries(OPTIONS).filter(([n]) => body.options?.[n]).map(([n, rules]) => [n, pick(body.options[n], rules)])),
    media: await pool(files, async (m) => mediaView(await ready(String(m?.id)), text(m?.alt, 1000))),
    comment: text(body.comment, 8000).trim(), tags: await onlyTags(body.tags),
  };
}

const person = (who) => ({ id: who.id, name: who.name });
const entry = (kind, who, said) => ({ kind, at: new Date().toISOString(), by: person(who), text: text(said, 2000).trim() });
const lines = (p, ...more) => [...(p?.log || []), ...more].slice(-100);

const ACTIONS = ['draft', 'schedule', 'now', 'queue'];
const APPROVED = 'Έχει εγκριθεί και μπήκε στο πρόγραμμα. Ζήτησε από κάποιον με πλήρη δικαιώματα να την αλλάξει.';

/** Refuses what a network, or a queue, would not take. */
async function check(p, action, accounts) {
  const wrong = checkPost({ ...p, at: action === 'schedule' ? p.at : null }, accounts).find((i) => i.level === 'error');
  if (wrong) throw new Problem(`${wrong.network ? `${netName(wrong.network)}: ` : ''}${wrong.text}`, 422);
  if (action !== 'queue') return;
  const { queues } = await board();
  for (const id of p.accounts) {
    const { name, network } = accounts.find((a) => a.id === id);
    if (!hasTimes(queues[id])) throw new Problem(`Η ουρά για ${name} (${netName(network)}) δεν έχει ώρες. Όρισέ τες στις Ρυθμίσεις, Ουρά.`, 422);
  }
}

/**
 * Draft, schedule, put in the queue, or publish now. Whoever may not publish
 * asks for approval instead. Without an action a post stays what it was, as
 * when it is dragged to another day.
 */
export async function save(id, body = {}, who) {
  const cur = id ? await find(id) : null, was = cur?.data;
  if (was && !OPEN.includes(was.state)) throw new Problem('Η ανάρτηση έχει ήδη αρχίσει να ανεβαίνει και δεν αλλάζει.', 409);
  if (was && body.version !== was.rev) throw new Problem('Η ανάρτηση άλλαξε από άλλη καρτέλα ή συσκευή. Άνοιξέ την ξανά.', 409);
  if (was?.state === 'scheduled' && !can(who, 'full')) throw new Problem(APPROVED, 403);
  const action = body.action || (['scheduled', 'pending'].includes(was?.state) ? 'schedule' : 'draft');
  if (!ACTIONS.includes(action)) throw new Problem('Άγνωστη ενέργεια.', 422);
  const asks = action !== 'draft' && (!can(who, 'full') || (body.action ? body.approval === true : was?.state === 'pending'));

  const now = Date.now();
  const accounts = await all();
  const when = ['now', 'queue'].includes(action) || !body.at ? null : Math.floor(new Date(body.at).getTime() / MINUTE) * MINUTE;
  if (Number.isNaN(when) || (action === 'schedule' && !when)) throw new Problem('Διάλεξε ημέρα και ώρα.', 422);
  if (when > now + 370 * 864e5) throw new Problem('Ο προγραμματισμός φτάνει έως έναν χρόνο μπροστά.', 422);

  const p = { id: was?.id || newId(), by: was?.by || person(who), ...await contentOf(body, accounts), at: when ? new Date(when).toISOString() : null, due: null, queue: null, want: null, log: lines(was), results: {}, saved: now };
  if (action !== 'draft') await check(p, action, accounts);
  const place = body.place === 'next' ? 'next' : 'last';
  if (action === 'draft' || asks) {
    const next = await commit(cur, asks ? { ...p, state: 'pending', want: { action, ...(action === 'queue' && { place }) }, log: lines(was, entry('submitted', who, body.note)) } : { ...p, state: 'draft' });
    if (was?.queue) await arrange(was.queue.account);
    return next;
  }
  return go(cur, p, action, body.place ? place : null);
}

/** Lets a post out: now, at its hour, or into the queue. */
async function go(cur, p, action, place) {
  const had = cur?.data.queue;
  if (action === 'queue') return enqueue(cur, p, place);
  const at = action === 'now' ? new Date().toISOString() : p.at;
  const next = await commit(cur, { ...p, state: 'scheduled', want: null, at, due: Date.parse(at) });
  if (had) await arrange(had.account);
  return next;
}

export async function discard(id, who) {
  const cur = await find(id), p = cur.data;
  if (['scheduled', 'running', 'done'].includes(p.state) && !can(who, 'full')) throw new Problem('Μια ανάρτηση που εγκρίθηκε τη σβήνει μόνο κάποιος με πλήρη δικαιώματα.', 403);
  if (p.state === 'running') throw new Problem('Η ανάρτηση ανεβαίνει αυτή τη στιγμή. Περίμενε να τελειώσει.', 409);
  await commit(cur, { ...p, state: 'gone', due: null });
  await remove(keyOf(id));
  if (p.queue) await arrange(p.queue.account);
}

/** After a failure, or when a network never said whether it published. */
export async function settle(id, account, again) {
  const cur = await find(id);
  const p = structuredClone(cur.data), r = p.results[account];
  if (p.state !== 'done' || !['failed', 'unknown'].includes(r?.status) || (!again && r.status !== 'unknown')) throw new Problem('Αυτό έχει ήδη τακτοποιηθεί.', 409);
  if (again) {
    if (!(await all()).some((a) => a.id === account)) throw new Problem('Ο λογαριασμός δεν είναι πια συνδεδεμένος.', 422);
    p.results[account] = { status: 'waiting', tries: 0 };
    Object.assign(p, { state: 'running', lease: null, due: Date.now() });
  } else p.results[account] = { ...r, status: 'published', error: undefined };
  return commit(cur, p);
}

/** Tags belong to Orbit, not to the networks, so they can change after a post is out too. */
export async function retag(id, tags) {
  const cur = await find(id);
  if (cur.data.state === 'running') throw new Problem('Η ανάρτηση ανεβαίνει αυτή τη στιγμή. Περίμενε να τελειώσει.', 409);
  return commit(cur, { ...cur.data, tags: await onlyTags(tags) });
}

/* ---------- approval ---------- */

export async function decide(id, { ok, note, version }, who) {
  const cur = await find(id), p = cur.data;
  if (p.state !== 'pending') throw new Problem('Η ανάρτηση δεν περιμένει πια έγκριση.', 409);
  if (version !== p.rev) throw new Problem('Η ανάρτηση άλλαξε από τότε που την άνοιξες. Δες την ξανά πριν αποφασίσεις.', 409);
  if (!ok) return commit(cur, { ...p, state: 'rejected', log: lines(p, entry('rejected', who, note)) });
  await check(p, p.want.action, await all());
  return go(cur, { ...p, log: lines(p, entry('approved', who, note)) }, p.want.action, p.want.place);
}
/** A word between the people who work on a post. No network ever sees it. */
export async function remark(id, said, who) {
  const cur = await find(id);
  if (cur.data.state === 'running') throw new Problem('Η ανάρτηση ανεβαίνει αυτή τη στιγμή. Περίμενε να τελειώσει.', 409);
  const e = entry('note', who, said);
  if (!e.text) throw new Problem('Γράψε κάτι πρώτα.', 422);
  return commit(cur, { ...cur.data, log: lines(cur.data, e) });
}

/* ---------- queues ---------- */

const line = async (account) => (await many(`queue/${account}/`)).filter(({ data: p }) => p.state === 'scheduled' && p.queue?.account === account).sort((a, b) => a.data.queue.seq - b.data.queue.seq);

/** One post for every account, because every queue has its own hours. */
async function enqueue(cur, p, place) {
  const had = cur?.data.queue;
  const [first, ...others] = had && p.accounts.includes(had.account) ? [had.account, ...p.accounts.filter((a) => a !== had.account)] : p.accounts;
  const lined = await pool([first, ...others], line);
  const seqs = [first, ...others].map((account, k) => {
    const now = lined[k].map((c) => c.data.queue.seq);
    if (had?.account === account && !place) return had.seq;
    if (now.length >= QUEUE.posts) throw new Problem(`Η ουρά χωράει έως ${QUEUE.posts} αναρτήσεις για κάθε λογαριασμό.`, 422);
    return place === 'next' ? (now[0] ?? 1) - 1 : (now.at(-1) ?? -1) + 1;
  });
  const inQueue = (id, k) => ({ ...p, id, accounts: [[first, ...others][k]], state: 'scheduled', want: null, at: null, due: null, queue: { account: [first, ...others][k], seq: seqs[k] } });
  const main = await commit(cur, inQueue(p.id, 0));
  await pool(others, (_, k) => commit(null, inQueue(newId(), k + 1)));
  for (const account of new Set([first, ...others, ...(had ? [had.account] : [])])) await arrange(account);
  return (await find(main.id)).data;
}

/** Gives every post of a queue its hour, in their order or in a new one. A post that is about to leave keeps its own. */
export async function arrange(account, order) {
  const q = (await board()).queues[account];
  for (let k = 0; k < 5; k += 1) {
    const soon = Date.now() + MINUTE;
    let waiting = (await line(account)).filter(({ data: p }) => !(p.due && p.due <= soon));
    if (order) { const place = (c) => { const n = order.indexOf(c.data.id); return n < 0 ? order.length : n; }; waiting = waiting.sort((a, b) => place(a) - place(b)); }
    const hours = slots(q, soon, waiting.length);
    const settled = await pool(waiting, async (cur, n) => {
      const p = cur.data, at = hours[n] ? new Date(hours[n]).toISOString() : null, due = at && !q.paused ? hours[n] : null;
      const seq = order ? n : p.queue.seq;
      if (p.at === at && p.due === due && p.queue.seq === seq) return true;
      return commit(cur, { ...p, at, due, queue: { account, seq } }).then(() => true, (e) => { if (e.status === 409) return false; throw e; });
    }, 6);
    if (settled.every(Boolean)) return;
  }
}
/** What was in the queue of an account that left goes back to the drafts. */
export async function release(account) {
  for (const cur of await line(account)) await commit(cur, { ...cur.data, state: 'draft', at: null, due: null, queue: null }).catch((e) => { if (e.status !== 409) throw e; });
}

/* ---------- the clock ---------- */

/** What the clock has to start now. */
export async function dueNow() {
  const now = Date.now();
  const found = [];
  await pool(await keys('due/'), async (key) => {
    const [, time, id, rev] = key.split('/');
    // The clock may strike a moment early.
    if (Number(time) > now + 30_000) return;
    const p = (await read(keyOf(id)))?.data;
    if (p?.rev === rev && p.due) { if (p.state === 'scheduled' || (p.state === 'running' && !(p.lease?.until > now))) found.push(id); return; }
    // Left behind by a change that stopped halfway. A young one may still be on its way in.
    if (now - Number(time) > 36e5) await remove(key);
  });
  return [...new Set(found)];
}
