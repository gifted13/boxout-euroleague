// What the platforms say right now. Orbit passes it on as it came: no totals,
// rates or comparisons of its own. An answer is kept for a few minutes so that
// moving between screens does not ask the same thing again.

import { NETWORKS } from '../public/js/shared/networks.js';
import { Problem } from './problem.mjs';
import { cache, get, put, update } from './store.mjs';
import { one, use } from './accounts.mjs';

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
export async function reviews(id, opts) {
  const r = await ask('reviews', id, opts);
  return { ...r.data, items: r.data.items.map((x) => ({ ...x, ...own(r.account) })), ...stamp(r) };
}

/* ---------- inbox ---------- */

const marksOf = (id) => `marks/${id}`;
const time = (t) => Date.parse(t) || 0;

/** Done: marked here, or answered by the account itself, with nothing newer from the other side. */
function isDone(m, marks) {
  const last = (mine) => Math.max(0, ...m.replies.filter((r) => Boolean(r.mine) === mine).map((r) => time(r.at)));
  const done = Math.max(marks?.done?.[m.id] || 0, last(true));
  return done > 0 && done >= Math.max(time(m.at), last(false)) && !((marks?.open?.[m.id] || 0) > done);
}
export async function inbox(id, opts) {
  const [r, marks] = await Promise.all([ask('inbox', id, opts), get(marksOf(id))]);
  return { items: r.data.map((m) => ({ ...m, ...own(r.account), done: isDone(m, marks) })), ...stamp(r) };
}
export async function mark(id, item, done) {
  await one(id);
  if (typeof item !== 'string' || !/^[\w.:-]{1,300}$/.test(item)) throw new Problem('Άγνωστο μήνυμα.', 422);
  const now = Date.now(), old = now - 90 * 864e5;
  const recent = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k, t]) => k !== item && t > old));
  await update(marksOf(id), (d) => ({ done: { ...recent(d?.done), ...(done && { [item]: now }) }, open: { ...recent(d?.open), ...(!done && { [item]: now }) } }));
}

const words = (v, max) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) throw new Problem('Γράψε κάτι πρώτα.', 422);
  if (s.length > max) throw new Problem(`Η απάντηση ξεπερνά τους ${max} χαρακτήρες.`, 422);
  return s;
};
/** An answer sent twice is worse than one that needs a look. */
const once = (job) => job.catch((e) => { if (e.unsure) throw new Problem('Δεν ήρθε επιβεβαίωση από την πλατφόρμα. Κοίτα αν ανέβηκε η απάντηση πριν την ξαναστείλεις.', 502); throw e; });
/** Changes one item in the kept answer, so the screen is right without asking the platform again. */
const amend = (kind, id, item, edit) => update(`${kind}/${id}`, (d) => {
  const list = kind === 'inbox' ? d?.data : d?.data?.items;
  const k = list?.findIndex((x) => x.id === item) ?? -1;
  if (k < 0) return undefined;
  const next = list.with(k, edit(list[k]));
  return { ...d, data: kind === 'inbox' ? next : { ...d.data, items: next } };
}, cache()).catch(() => {});

export async function reply({ account, id, target, text }) {
  const body = words(text, 8000);
  const r = await once(use(account, (ctx, platform) => { if (!platform.reply) throw new Problem('Αυτό το δίκτυο δεν δέχεται απαντήσεις από εφαρμογές.', 422); return platform.reply(ctx, { target: String(target), text: body }); }));
  const sent = { id: String(r?.id || `sent-${Date.now()}`), text: body, at: new Date().toISOString(), mine: true };
  await Promise.all([amend('inbox', account, id, (m) => ({ ...m, replies: [...m.replies, sent] })), mark(account, id, true)]);
  return { reply: sent };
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
