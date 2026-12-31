// What the platforms say right now. Orbit passes it on as it came: no totals,
// rates or comparisons of its own. An answer is kept for a few minutes so that
// moving between screens does not ask the same thing again.

import { NETWORKS } from '../public/js/shared/networks.js';
import { Problem } from './problem.mjs';
import { cache, get, pool, put, update } from './store.mjs';
import { one, use } from './accounts.mjs';
import { onlyTags } from './board.mjs';
import { member } from './team.mjs';
import { can } from '../public/js/shared/board.js';

const MINUTES = { x: 60, linkedin: 30 }; // X charges for reading, LinkedIn counts the calls of a day
const CAN = { feed: 'feed', inbox: 'inbox', reviews: 'reviews', insights: 'insights' };

async function ask(kind, id, { fresh, days } = {}) {
  const account = await one(id);
  if (!account.can.includes(CAN[kind])) throw new Problem('Αυτός ο λογαριασμός δεν δίνει κάτι τέτοιο.', 422);
  const key = `${kind}/${id}${days ? `/${days}` : ''}`;
  const kept = fresh ? null : await get(key, cache()).catch(() => null);
  if (kept?.since === account.since && Date.now() - kept.at < (MINUTES[account.network] || 5) * 60_000) return { ...kept, account, key };
  const data = await use(id, (ctx, platform) => platform[kind](ctx, { days }));
  const answer = { at: Date.now(), since: account.since, data };
  await put(key, answer, cache()).catch((e) => console.warn('cache', e.message));
  return { ...answer, account, key };
}
const stamp = (r) => ({ fetchedAt: new Date(r.at).toISOString() });
const own = (account) => ({ account: account.id, network: account.network });

export async function feed(id, opts) {
  const r = await ask('feed', id, opts);
  return { items: r.data.map((p) => ({ id: `${id}~${p.remoteId}`, ...own(r.account), ...p })), ...stamp(r) };
}
export async function insights(id, { days, ...opts }) {
  const { network } = await one(id);
  const periods = NETWORKS[network].periods;
  const r = await ask('insights', id, { ...opts, days: periods.length ? (periods.includes(days) ? days : periods[0]) : 0 });
  return { ...r.data, ...stamp(r) };
}

/* ---------- what people did with a message or a review in Orbit ---------- */

const marksOf = (id) => `marks/${id}`;
const KEPT = 2000; // of each kind for an account, the newest: far more than a platform sends at once
const time = (t) => Date.parse(t) || 0;

/** Done: marked here, or answered by the account itself, with nothing newer from the other side. */
function isDone(id, { theirs, ours }, marks) {
  const done = Math.max(marks?.done?.[id] || 0, ours);
  return done > 0 && done >= theirs && !((marks?.open?.[id] || 0) > done);
}
const organised = (id, marks) => {
  const { to, by, note, at } = marks?.tasks?.[id] || {};
  return { tags: marks?.tags?.[id]?.ids || [], saved: Boolean(marks?.saved?.[id]), task: to ? { to, by, note, at: new Date(at).toISOString() } : null };
};

export async function inbox(id, opts) {
  const [r, marks] = await Promise.all([ask('inbox', id, opts), get(marksOf(id))]);
  const last = (m, mine) => Math.max(0, ...m.replies.filter((x) => Boolean(x.mine) === mine).map((x) => time(x.at)));
  return { items: r.data.map((m) => ({ ...m, ...own(r.account), done: isDone(m.id, { theirs: Math.max(time(m.at), last(m, false)), ours: last(m, true) }, marks), ...organised(m.id, marks) })), ...stamp(r) };
}
export async function reviews(id, opts) {
  const [r, marks] = await Promise.all([ask('reviews', id, opts), get(marksOf(id))]);
  // An answer to a review stays below it, also when the review changes after.
  return { ...r.data, items: r.data.items.map((x) => ({ ...x, ...own(r.account), done: isDone(x.id, x.reply ? { theirs: 0, ours: 1 } : { theirs: time(x.at), ours: 0 }, marks), ...organised(x.id, marks) })), ...stamp(r) };
}

/** Somebody of the team, who can do something about a message. */
async function given(task, me) {
  const to = String(task.to), who = to === 'owner' ? { role: 'owner' } : await member(to);
  if (!who || !can(who, 'needs')) throw new Problem('Διάλεξε κάποιον της ομάδας που απαντά ή οργανώνει μηνύματα.', 422);
  return { at: Date.now(), to, by: me?.id || 'owner', note: typeof task.note === 'string' ? task.note.replace(/\s+/g, ' ').trim().slice(0, 300) : '' };
}

/** Completes, saves, tags or hands over messages and reviews: one, or many at once. */
export async function mark({ items, account, id, ...set }, me) {
  const list = Array.isArray(items) ? items : [{ account, id }];
  if (!list.length || list.length > 500 || !list.every((x) => typeof x?.id === 'string' && /^[\w.:-]{1,300}$/.test(x.id))) throw new Problem('Άγνωστο μήνυμα.', 422);
  const [tag] = await onlyTags([set.tag]);
  if (set.tag && !tag) throw new Problem('Η ετικέτα δεν υπάρχει πια.', 422);
  const task = set.task ? await given(set.task, me) : null;
  const now = Date.now();
  const newest = (o) => Object.fromEntries(Object.entries(o || {}).sort(([, a], [, b]) => (b.at || b) - (a.at || a)).slice(0, KEPT));
  const groups = Map.groupBy(list, (x) => x.account);
  await Promise.all([...groups.keys()].map(one));
  await pool([...groups], ([to, group]) => update(marksOf(to), (d) => {
    const next = { done: newest(d?.done), open: newest(d?.open), saved: newest(d?.saved), tags: newest(d?.tags), tasks: newest(d?.tasks) };
    for (const { id: item } of group) {
      if (typeof set.done === 'boolean') { delete next.done[item]; delete next.open[item]; next[set.done ? 'done' : 'open'][item] = now; }
      if (typeof set.saved === 'boolean') { if (set.saved) next.saved[item] = now; else delete next.saved[item]; }
      if (task) next.tasks[item] = task; else if (set.task === null) delete next.tasks[item];
      const ids = next.tags[item]?.ids || [];
      if (tag && !ids.includes(tag)) next.tags[item] = { at: now, ids: [...ids, tag] };
      if (set.untag && ids.includes(set.untag)) { const left = ids.filter((x) => x !== set.untag); if (left.length) next.tags[item] = { at: now, ids: left }; else delete next.tags[item]; }
    }
    return next;
  }));
}

const words = (v, max) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) throw new Problem('Γράψε κάτι πρώτα.', 422);
  if (s.length > max) throw new Problem(`Η απάντηση ξεπερνά τους ${max} χαρακτήρες.`, 422);
  return s;
};
/** An answer sent twice is worse than one that needs a look. */
const once = (job) => job.catch((e) => { if (e.unsure) throw new Problem('Δεν ήρθε επιβεβαίωση από την πλατφόρμα. Κοίτα αν ανέβηκε η απάντηση πριν την ξαναστείλεις.', 502); throw e; });
/** Changes one item in the kept answer, or takes it out, so the screen is right without asking the platform again. */
const amend = (kind, id, item, edit) => update(`${kind}/${id}`, (d) => {
  const list = kind === 'inbox' ? d?.data : d?.data?.items;
  const k = list?.findIndex((x) => x.id === item) ?? -1;
  if (k < 0) return undefined;
  const now = edit(list[k]), next = now ? list.with(k, now) : list.toSpliced(k, 1);
  return { ...d, data: kind === 'inbox' ? next : { ...d.data, items: next } };
}, cache()).catch(() => {});

export async function reply({ account, id, target, text }) {
  const body = words(text, 8000);
  const r = await once(use(account, (ctx, platform) => { if (!platform.reply) throw new Problem('Αυτό το δίκτυο δεν δέχεται απαντήσεις από εφαρμογές.', 422); return platform.reply(ctx, { target: String(target), text: body }); }));
  const sent = { id: String(r?.id || `sent-${Date.now()}`), text: body, at: new Date().toISOString(), mine: true };
  await Promise.all([amend('inbox', account, id, (m) => ({ ...m, replies: [...m.replies, sent] })), mark({ account, id, done: true })]);
  return { reply: sent };
}

/** Likes, hides or deletes a comment of somebody else, as far as the network lets the account do it. */
export async function act({ account, id, act: what, on }) {
  const m = (await ask('inbox', account)).data.find((x) => x.id === id);
  if (!m) throw new Problem('Το μήνυμα δεν υπάρχει πια.', 404);
  if (!m.acts?.includes(what)) throw new Problem('Το δίκτυο δεν το επιτρέπει για αυτό το σχόλιο.', 422);
  const yes = on !== false;
  await use(account, (ctx, platform) => platform.act(ctx, { target: m.target, act: what, on: yes }));
  await amend('inbox', account, id, (x) => (what === 'delete' ? null : { ...x, [what === 'like' ? 'liked' : 'hidden']: yes }));
}

export async function answer({ account, id, target, reply: old, text }) {
  const { network } = await one(account);
  const body = words(text, { play: 350, appstore: 5970, gbp: 4000 }[network] || 8000);
  const r = await once(use(account, (ctx, platform) => platform.answer(ctx, { target: target ? String(target) : null, reply: old ? String(old) : null, text: body })));
  const sent = { id: r?.id, text: r?.text || body, at: r?.at || new Date().toISOString(), state: r?.state || 'published' };
  await amend('reviews', account, id, (x) => ({ ...x, reply: sent }));
  return { reply: sent };
}
export async function unanswer({ account, id, target, reply: old }) {
  await use(account, (ctx, platform) => { if (!platform.unanswer) throw new Problem('Αυτή η πλατφόρμα δεν αφήνει να σβηστεί απάντηση.', 422); return platform.unanswer(ctx, { target, reply: old }); });
  await amend('reviews', account, id, (x) => ({ ...x, reply: null }));
  return {};
}

/** TikTok wants this asked again every time somebody is about to post. */
export const creator = (id) => use(id, (ctx, platform) => { if (!platform.creator) throw new Problem('Άγνωστος λογαριασμός TikTok.', 422); return platform.creator(ctx); });

export async function forget(id) {
  const { blobs } = await cache().list();
  await Promise.all(blobs.filter((b) => b.key.split('/')[1] === id).map((b) => cache().delete(b.key)));
}
export async function sweep() {
  const { blobs } = await cache().list();
  await Promise.all(blobs.map(async ({ key }) => { const d = await get(key, cache()); if (!d || Date.now() - d.at > 864e5) await cache().delete(key); }));
}
