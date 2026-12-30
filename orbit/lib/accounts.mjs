// Connected accounts, their tokens, and the keys of the platform apps.

import { Problem, sleep } from './problem.mjs';
import { seal, unseal } from './crypto.mjs';
import { get, pool, put, read, remove, swap, update } from './store.mjs';
import { PLATFORMS } from './platforms/index.mjs';

const DAY = 864e5;

/* ---------- app keys ---------- */

const NAMES = { meta: 'Meta', x: 'X', tiktok: 'TikTok', linkedin: 'LinkedIn', linkedinorg: 'LinkedIn για εταιρικές σελίδες', google: 'Google', appstore: 'App Store Connect' };

export async function appKeys(app) {
  const saved = (await get('apps'))?.[app];
  const keys = saved && unseal(saved.sealed, `apps/${app}`);
  if (saved && !keys) throw new Problem(`Το APP_SECRET άλλαξε και τα κλειδιά ${NAMES[app]} δεν ανοίγουν. Βάλ' τα ξανά από τον οδηγό.`, 424, { reconnect: true });
  if (!keys) throw new Problem(`Λείπουν τα κλειδιά ${NAMES[app]}. Βάλ' τα από τον οδηγό σύνδεσης.`, 424, { reconnect: true });
  return keys;
}
export async function appList() {
  const saved = (await get('apps')) || {};
  return Object.fromEntries(Object.keys(NAMES).map((a) => [a, { ready: Boolean(saved[a]), hint: saved[a]?.hint || '' }]));
}
export async function saveApp(app, body) {
  if (!NAMES[app]) throw new Problem('Άγνωστη εφαρμογή.', 404);
  const fields = app === 'appstore' ? ['issuer', 'key', 'p8'] : ['id', 'secret'];
  const keys = {};
  for (const f of fields) {
    keys[f] = typeof body?.[f] === 'string' ? body[f].trim() : '';
    if (!keys[f] || keys[f].length > 4000 || (f !== 'p8' && /\s/.test(keys[f]))) throw new Problem('Κάποιο πεδίο λείπει ή έχει κενά. Αντίγραψέ το ξανά.', 422);
  }
  if (app === 'meta' && body.config) {
    keys.config = String(body.config).trim();
    if (!/^\d{5,30}$/.test(keys.config)) throw new Problem('Το Configuration ID έχει μόνο αριθμούς. Αντίγραψέ το ξανά, ή άφησέ το κενό.', 422);
  }
  PLATFORMS[app]?.access?.(keys); // the key file must at least be readable
  const shown = keys.issuer || keys.id;
  await update('apps', (d) => ({ ...d, [app]: { sealed: seal(keys, `apps/${app}`), hint: `••••${shown.slice(-4)}` } }));
}

/* ---------- accounts ---------- */

export const all = async () => (await get('accounts'))?.items || [];
export async function one(id) {
  const a = (await all()).find((x) => x.id === id);
  if (!a) throw new Problem('Ο λογαριασμός δεν είναι πια συνδεδεμένος.', 404);
  return a;
}

/** What the browser gets to know about an account. */
export function view({ remote, app, broken, expiresAt, since, ...a }) {
  const left = expiresAt ? Math.floor((expiresAt - Date.now()) / DAY) : Infinity;
  const [health, healthNote] = broken ? ['broken', broken]
    : expiresAt && expiresAt < Date.now() ? ['broken', 'Η σύνδεση έληξε.']
      : left < 10 ? ['expiring', left < 1 ? 'Η σύνδεση λήγει σήμερα.' : left === 1 ? 'Η σύνδεση λήγει αύριο.' : `Η σύνδεση λήγει σε ${left} ημέρες.`] : ['ok'];
  return { ...a, ...(app === 'linkedinorg' && { app }), health, ...(healthNote && { healthNote }) };
}

const change = (id, since, patch) => update('accounts', (d) => {
  const items = d?.items || [];
  const k = items.findIndex((a) => a.id === id && (!since || a.since === since));
  if (k < 0) return undefined;
  const next = { ...items[k], ...patch };
  return JSON.stringify(next) === JSON.stringify(items[k]) ? undefined : { ...d, items: items.with(k, next) };
});

/** Adds accounts, or gives the ones that exist a new connection. */
export async function add(list) {
  const since = Date.now();
  const made = list.map(({ account, tokens }) => ({ ...account, id: `${account.network}_${account.remote.id}`, since, tokens }));
  for (const { id, tokens } of made) if (tokens) await put(`tokens/${id}`, { sealed: seal(tokens, `tokens/${id}`) });
  await update('accounts', (d) => {
    const items = [...(d?.items || [])];
    for (const { tokens, ...a } of made) { const k = items.findIndex((x) => x.id === a.id); if (k < 0) items.push(a); else items[k] = a; }
    return { ...d, items };
  });
  return made.length;
}
export async function drop(id) {
  await update('accounts', (d) => (d?.items?.some((a) => a.id === id) ? { ...d, items: d.items.filter((a) => a.id !== id) } : undefined));
  await Promise.all([remove(`tokens/${id}`), remove(`marks/${id}`)]);
}

/* ---------- tokens ---------- */

const SOON = 5 * 60_000;
const lasts = (t) => !t.expiresAt || t.expiresAt - Date.now() > SOON;
const gone = () => new Problem('Η σύνδεση έληξε. Σύνδεσε ξανά τον λογαριασμό.', 424, { reconnect: true, dead: true });

/**
 * A token that still works. X and TikTok replace the refresh token every time,
 * so only one function at a time may ask for a new one: the rest wait for it.
 */
async function fresh(account, app, platform) {
  const key = `tokens/${account.id}`;
  const end = Date.now() + 50_000;
  while (Date.now() < end) {
    const cur = await read(key);
    const t = cur && unseal(cur.data.sealed, key);
    if (!t) throw gone();
    if (lasts(t)) return t;
    if (!platform.refresh || !t.refresh) { if (t.expiresAt > Date.now()) return t; throw gone(); }
    if (cur.data.lock > Date.now()) { await sleep(400); continue; }
    const etag = await swap(key, { ...cur.data, lock: Date.now() + 40_000 }, cur.etag);
    if (!etag) continue;
    let next;
    try { next = { ...t, ...await platform.refresh(app, t) }; } catch (e) { await swap(key, { ...cur.data, lock: 0 }, etag).catch(() => {}); throw e; }
    // The old refresh token no longer works, so this one must not be lost.
    for (let k = 0; ; k += 1) { try { await swap(key, { sealed: seal(next, key) }, etag); break; } catch (e) { if (k >= 4) throw e; await sleep(300 * 2 ** k); } }
    return next;
  }
  throw new Problem('Η ανανέωση της σύνδεσης αργεί. Δοκίμασε ξανά σε λίγο.', 503, { retry: true });
}

/** Everything a platform module needs for one account. */
export async function open(id) {
  const account = await one(id);
  const platform = PLATFORMS[account.network];
  const app = await appKeys(account.app);
  let held = null, asking = null;
  const token = async () => {
    if (held && lasts(held)) return held.access;
    asking ||= (async () => (platform.access ? { access: platform.access(app), expiresAt: Date.now() + 14 * 60_000 } : fresh(account, app, platform)))().finally(() => { asking = null; });
    held = await asking;
    return held.access;
  };
  return { account, app, platform, token };
}

/** Runs a job with an account and remembers whether its connection still works. */
export async function use(id, job) {
  const ctx = await open(id);
  try {
    const r = await job(ctx, ctx.platform);
    if (ctx.account.broken) await change(id, ctx.account.since, { broken: undefined });
    return r;
  } catch (e) {
    if (e.dead) await change(id, ctx.account.since, { broken: e.message }).catch(() => {});
    throw e;
  }
}

/** Asks the platform whether the connection works, and keeps name and picture up to date. */
export async function check(id) {
  const problem = await use(id, async (ctx, platform) => {
    const { limits, ...found } = await platform.check(ctx);
    const patch = Object.fromEntries(Object.entries(found).filter(([, v]) => v !== undefined));
    await change(id, ctx.account.since, { ...patch, ...(limits !== undefined && { limits: limits || undefined }) });
    return null;
  }).catch((e) => e);
  if (problem && !problem.dead) throw problem;
  return view(await one(id));
}

/** Once a day. X is left out, because it charges for every question. */
export const checkAll = async () => pool((await all()).filter((a) => a.network !== 'x'), (a) => check(a.id).catch((e) => console.warn('check', a.network, e.said || e.message)), 4);
