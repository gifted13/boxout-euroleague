// Posts, drafts and the schedule.
//
// A post is one document. Next to it there are small index keys, so that a
// month, the drafts or whatever is due can be found without reading every post:
//   cal/<month>/<post>/<rev>   drafts/<post>/<rev>   due/<time>/<post>/<rev>
//   used/<file>/<post>/<rev>
// New keys are written before the post changes and old ones are removed after,
// and each carries the version it belongs to. So a crash in between can leave a
// key too many, which readers ignore, but never a scheduled post without one.

import { NETWORKS, checkPost, netName } from '../public/js/shared/networks.js';
import { Problem } from './problem.mjs';
import { newId } from './crypto.mjs';
import { create, docs, keys, pool, read, remove, swap } from './store.mjs';
import { all } from './accounts.mjs';
import { ready, view as mediaView } from './media.mjs';

export const keyOf = (id) => `posts/${id}`;
const ID = /^[0-9a-f]{24}$/;
const OPEN = ['draft', 'scheduled'];
const GOOD = ['published', 'handed'];

/* ---------- reading ---------- */

export function statusOf(p) {
  if (p.state === 'draft') return 'draft';
  if (p.state === 'scheduled') return p.due <= Date.now() ? 'publishing' : 'scheduled';
  const all = Object.values(p.results).map((r) => r.status);
  if (all.some((s) => s === 'waiting' || s === 'publishing')) return 'publishing';
  if (all.includes('unknown')) return 'unknown';
  const good = all.filter((s) => GOOD.includes(s)).length;
  return good === all.length ? 'published' : good ? 'partial' : 'failed';
}

export const view = (p) => ({
  id: p.id, version: p.rev, status: statusOf(p), at: p.at, accounts: p.accounts, text: p.text, texts: p.texts, media: p.media, options: p.options,
  results: Object.fromEntries(Object.entries(p.results).map(([a, { status, url, remoteId, error, note }]) => [a, { status, url, remoteId, error, note }])),
});

export async function find(id) {
  const cur = ID.test(id) ? await read(keyOf(id)) : null;
  if (!cur || cur.data.state === 'gone') throw new Problem('Η ανάρτηση δεν υπάρχει πια.', 404);
  return cur;
}
const many = async (prefixes, at) => {
  const ids = new Set((await Promise.all(prefixes.map((p) => keys(p)))).flat().map((k) => k.split('/')[at]));
  return (await pool([...ids], (id) => read(keyOf(id)))).filter(Boolean).map((c) => c.data);
};

export async function list({ from, to, status }) {
  if (status === 'draft') return (await many(['drafts/'], 1)).filter((p) => p.state === 'draft').sort((a, b) => b.saved - a.saved).map(view);
  const a = new Date(from), b = new Date(to);
  if (!(b > a) || b - a > 100 * 864e5) throw new Problem('Άκυρο διάστημα.', 422);
  const months = [];
  for (let m = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 1)); m < b; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) months.push(`cal/${m.toISOString().slice(0, 7)}/`);
  const [start, end] = [a.toISOString(), b.toISOString()];
  return (await many(months, 2)).filter((p) => p.state !== 'draft' && p.state !== 'gone' && p.at >= start && p.at < end).sort((x, y) => x.at.localeCompare(y.at)).map(view);
}

/* ---------- writing ---------- */

const indexOf = (p) => (!p || p.state === 'gone' ? [] : [
  p.state === 'draft' ? `drafts/${p.id}/${p.rev}` : `cal/${p.at.slice(0, 7)}/${p.id}/${p.rev}`,
  ...(p.due ? [`due/${String(p.due).padStart(14, '0')}/${p.id}/${p.rev}`] : []),
  ...p.media.map((m) => `used/${m.id}/${p.id}/${p.rev}`),
]);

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

const text = (v) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').slice(0, 70_000) : '');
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
    media: await pool(files, async (m) => mediaView(await ready(String(m?.id)), text(m?.alt).slice(0, 1000))),
  };
}

/** Draft, schedule, or publish now. Without an action it stays what it was, as when it is dragged to another day. */
export async function save(id, body = {}) {
  const cur = id ? await find(id) : null;
  if (cur && !OPEN.includes(cur.data.state)) throw new Problem('Η ανάρτηση έχει ήδη αρχίσει να ανεβαίνει και δεν αλλάζει.', 409);
  if (cur && body.version !== cur.data.rev) throw new Problem('Η ανάρτηση άλλαξε από άλλη καρτέλα ή συσκευή. Άνοιξέ την ξανά.', 409);
  const action = body.action || (cur?.data.state === 'scheduled' ? 'schedule' : 'draft');
  if (!['draft', 'schedule', 'now'].includes(action)) throw new Problem('Άγνωστη ενέργεια.', 422);
  const accounts = await all();
  const now = Date.now();
  const content = await contentOf(body, accounts);
  const when = action === 'now' ? now : body.at ? Math.floor(new Date(body.at).getTime() / 60_000) * 60_000 : null;
  if (Number.isNaN(when) || (action === 'schedule' && !when)) throw new Problem('Διάλεξε ημέρα και ώρα.', 422);
  if (when > now + 370 * 864e5) throw new Problem('Ο προγραμματισμός φτάνει έως έναν χρόνο μπροστά.', 422);
  const at = when ? new Date(when).toISOString() : null;
  if (action !== 'draft') {
    const wrong = checkPost({ ...content, at }, accounts, { now }).find((i) => i.level === 'error');
    if (wrong) throw new Problem(`${wrong.network ? `${netName(wrong.network)}: ` : ''}${wrong.text}`, 422);
  }
  return commit(cur, { id: cur?.data.id || newId(), ...content, at, due: action === 'draft' ? null : when, state: action === 'draft' ? 'draft' : 'scheduled', results: {}, saved: now });
}

export async function discard(id) {
  const cur = await find(id);
  if (statusOf(cur.data) === 'publishing' && cur.data.state === 'running') throw new Problem('Η ανάρτηση ανεβαίνει αυτή τη στιγμή. Περίμενε να τελειώσει.', 409);
  await commit(cur, { ...cur.data, state: 'gone', due: null });
  await remove(keyOf(id));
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

