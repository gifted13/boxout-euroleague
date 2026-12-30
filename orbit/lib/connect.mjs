// The way to a platform's sign-in window and back.

import { createHash, randomBytes } from 'node:crypto';
import { Problem } from './problem.mjs';
import { WHO } from './http.mjs';
import { newId, same, seal, unseal } from './crypto.mjs';
import { cookie, readCookie } from './auth.mjs';
import { originOf } from './env.mjs';
import { get, put, remove } from './store.mjs';
import { add, appKeys } from './accounts.mjs';
import { CONNECT, PLATFORMS } from './platforms/index.mjs';

const COOKIE = 'orbit_connect';
const PATH = '/api/connect';
const TEN = 10 * 60;
export const PENDING = 30 * 60_000;

const who = (network) => WHO[network] || WHO[CONNECT[network]?.app] || WHO.linkedin;
const redirectOf = (req, app) => `${originOf(req)}${PATH}/callback/${app}`;
const go = (location, ...cookies) => { const h = new Headers({ location, 'cache-control': 'no-store' }); for (const c of cookies) h.append('set-cookie', c); return new Response(null, { status: 302, headers: h }); };

/** What came back waits here, encrypted, until the person picks from it. */
async function keep(content) {
  const id = newId();
  await put(`pending/${id}`, { at: Date.now(), sealed: seal(content, `pending/${id}`) });
  return id;
}
const failed = async (network, message) => go(`/#pick-${await keep({ network, error: message })}`, cookie(COOKIE, '', 0, PATH));

export async function start(req, network) {
  const platform = CONNECT[network];
  if (!platform?.authorizeUrl) throw new Problem('Άγνωστο δίκτυο.', 404);
  try {
    const app = await appKeys(platform.app);
    const state = newId(18), verifier = randomBytes(48).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const url = platform.authorizeUrl({ app, redirect: redirectOf(req, platform.app), state, challenge, network });
    return go(url, cookie(COOKIE, seal({ state, verifier, network, at: Date.now() }, COOKIE), TEN, PATH));
  } catch (e) {
    if (!(e instanceof Problem)) throw e;
    return failed(network, e.message);
  }
}

export async function callback(req, app) {
  const q = new URL(req.url).searchParams;
  const saved = unseal(readCookie(req, COOKIE), COOKIE);
  const network = saved?.network;
  if (!saved || Date.now() - saved.at > TEN * 1000 || CONNECT[network].app !== app || !same(saved.state, q.get('state') || '')) return failed(network || app, 'Η σύνδεση άργησε ή ξεκίνησε από άλλο παράθυρο. Ξεκίνα την ξανά από τον οδηγό.');
  const code = q.get('code');
  if (!code) {
    const said = q.get('error_description') || q.get('error_message') || q.get('error') || '';
    return failed(network, /denied|cancel/i.test(`${q.get('error')} ${q.get('error_reason')}`) ? 'Η σύνδεση ακυρώθηκε στο παράθυρο της πλατφόρμας.' : `${who(network)} απάντησε: ${said.slice(0, 300) || 'χωρίς εξήγηση'}`);
  }
  const platform = CONNECT[network];
  let hint = '';
  try {
    const keys = await appKeys(app);
    // The first call with the app's own keys. When the platform turns it down, they are the usual reason.
    const tokens = await platform.exchange({ app: keys, code, redirect: redirectOf(req, app), verifier: saved.verifier, network }).catch((e) => { if (e.said && !e.retry) hint = ' Έλεγξε τα κλειδιά στον οδηγό.'; throw e; });
    const found = await platform.candidates({ app: keys, tokens, network });
    const id = await keep({ network, tokens: found.ask ? tokens : undefined, ...found });
    return go(`/#pick-${id}`, cookie(COOKIE, '', 0, PATH));
  } catch (e) {
    if (!(e instanceof Problem)) console.error('connect', network, e);
    // "Connect it again" makes no sense in the middle of connecting.
    const text = !(e instanceof Problem) ? 'Κάτι πήγε στραβά στη σύνδεση. Δοκίμασε ξανά.' : e.dead ? `${who(network)} δεν ολοκλήρωσε τη σύνδεση. ${e.said ? `Απάντησε: ${e.said}` : ''}` : e.message;
    return failed(network, `${text.trim()}${hint}`);
  }
}

/** The App Store has no sign-in window: the saved key shows the apps at once. */
export async function appstore() {
  const app = await appKeys('appstore');
  return { pending: await keep({ network: 'appstore', ...await PLATFORMS.appstore.candidates({ app }) }) };
}

async function pending(id) {
  const doc = /^[0-9a-f]{24}$/.test(id) ? await get(`pending/${id}`) : null;
  const p = doc && Date.now() - doc.at < PENDING && unseal(doc.sealed, `pending/${id}`);
  if (!p) throw new Problem('Αυτή η σύνδεση έληξε ή ολοκληρώθηκε ήδη. Ξεκίνα την ξανά από τις Συνδέσεις.', 404);
  if (p.error) throw new Problem(p.error, 422);
  return p;
}
const idOf = ({ account: a }) => `${a.network}_${a.remote.id}`;

export async function show(id) {
  const p = await pending(id);
  return { network: p.network, ask: p.ask, note: p.note, candidates: p.list.map((c) => { const { network, name, handle, avatar, detail } = c.account; return { id: idOf(c), network, name, handle, avatar, detail, off: c.off }; }) };
}

export async function pick(id, body) {
  const p = await pending(id);
  let list;
  if (p.ask === 'package') {
    list = [await PLATFORMS[p.network].byName({ app: await appKeys(PLATFORMS[p.network].app), tokens: p.tokens }, String(body?.package || '').trim())];
  } else {
    const ids = new Set(Array.isArray(body?.ids) ? body.ids : []);
    list = p.list.filter((c) => !c.off && ids.has(idOf(c)));
  }
  if (!list.length) throw new Problem('Διάλεξε τουλάχιστον έναν λογαριασμό.', 422);
  const added = await add(list);
  await remove(`pending/${id}`);
  return { added };
}
