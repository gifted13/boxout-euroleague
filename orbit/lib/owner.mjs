// The owner of this Orbit. They sign in with a password alone: the one they
// picked through a link that opens once, or APP_PASSWORD when Netlify has one.
// Of the link, Netlify holds only a fingerprint, in APP_OWNER_LINK
// (scripts/owner-link.mjs makes both).

import { createHash, randomBytes } from 'node:crypto';
import { env, givenPassword } from './env.mjs';
import { Problem } from './problem.mjs';
import { same } from './crypto.mjs';
import { get, update } from './store.mjs';
import { matches, secured } from './password.mjs';

export const OWNER = 'owner';
const KEY = 'owner';
const sha = (s) => createHash('sha256').update(s).digest('hex');

/** { stamp, fixed } or { stamp, hash, link }. Null until somebody has come in for the first time. */
async function record() {
  const password = givenPassword();
  return password ? { stamp: sha(password), fixed: true } : get(KEY);
}

/** The owner as the rest of Orbit knows them, or null. */
export async function who() {
  const [o, s] = await Promise.all([record(), get('settings')]);
  return o && { id: OWNER, name: s?.owner || '', role: OWNER, stamp: o.stamp, fixed: Boolean(o.fixed) };
}
export const nobody = () => new Problem('Άνοιξε τον σύνδεσμο που σου δόθηκε και διάλεξε κωδικό. Αν δεν έχεις σύνδεσμο, βάλε στο Netlify μια μεταβλητή APP_PASSWORD με τουλάχιστον 12 χαρακτήρες και κάνε νέο deploy.', 503, { first: true });

/* ---------- the link ---------- */

export function newLink() { const secret = randomBytes(24).toString('base64url'); return { token: `${OWNER}.${secret}`, print: sha(secret) }; }

/** The fingerprint stays with the password it led to, so the same link does not open twice. */
function opens(token, kept) {
  const print = (env('APP_OWNER_LINK') || '').trim().toLowerCase();
  return Boolean(print && !givenPassword() && kept?.link !== print && same(sha(String(token).slice(OWNER.length + 1)), print)) && print;
}
export const invited = async (token) => Boolean(opens(token, await get(KEY)));

export async function join(token, password) {
  const old = () => new Problem('Ο σύνδεσμος έχει ήδη χρησιμοποιηθεί ή δεν ισχύει πια.', 403);
  if (!opens(token, await get(KEY))) throw old();
  const next = await secured(password);
  await update(KEY, (d) => { const link = opens(token, d); if (!link) throw old(); return { ...next, link }; });
  return who();
}

/* ---------- the password ---------- */

/** The owner, or null when the password is wrong. */
export async function enter(password) {
  const fixed = givenPassword(), kept = fixed ? null : await get(KEY);
  if (!fixed && !kept) throw nobody();
  return (fixed ? same(password, fixed) : await matches(password, kept.hash)) ? who() : null;
}
export async function setPassword(old, password) {
  if (givenPassword()) throw new Problem('Ο δικός σου κωδικός αλλάζει στο Netlify, στο APP_PASSWORD.', 422);
  if (!await enter(old)) throw new Problem('Ο τωρινός κωδικός δεν είναι σωστός.', 422);
  const next = await secured(password);
  await update(KEY, (d) => ({ ...d, ...next }));
  return who();
}
