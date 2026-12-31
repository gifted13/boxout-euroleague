// The people who work in Orbit. The owner signs in with APP_PASSWORD and is not
// in this list. Everybody else gets a link, chooses a password of their own,
// and signs in with their email. Orbit sends no email: the owner passes the
// link on.

import { createHash, randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { ROLES } from '../public/js/shared/board.js';
import { Problem } from './problem.mjs';
import { newId, same } from './crypto.mjs';
import { get, update } from './store.mjs';

const KEY = 'team', MAX = 50;
const INVITE = 7 * 864e5;
const stretch = promisify(scrypt);
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const sha = (s) => createHash('sha256').update(s).digest('hex');
const hash = async (password, salt = randomBytes(16).toString('base64url')) => `${salt}.${(await stretch(password.normalize('NFC'), salt, 32, COST)).toString('base64url')}`;

export const members = async () => (await get(KEY))?.items || [];
export const member = async (id) => (await members()).find((m) => m.id === id) || null;
export const view = ({ id, name, email, role, hash: h, invite }) => ({ id, name, email, role, joined: Boolean(h), invited: invite?.until > Date.now() ? new Date(invite.until).toISOString() : null });

const clean = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const roleOf = (role) => { if (!Object.hasOwn(ROLES, role) || role === 'owner') throw new Problem('Διάλεξε δικαίωμα.', 422); return role; };
const change = (id, edit) => update(KEY, (d) => {
  const items = d?.items || [], k = items.findIndex((m) => m.id === id);
  if (k < 0) throw new Problem('Δεν είναι πια στην ομάδα.', 404);
  return { ...d, items: items.with(k, edit(items[k])) };
});

/** The secret half of a link is shown once and kept only as a fingerprint. */
const ticket = (id) => { const secret = randomBytes(24).toString('base64url'); return { token: `${id}.${secret}`, invite: { hash: sha(secret), until: Date.now() + INVITE } }; };

export async function add(body) {
  const id = newId(6), { token, invite } = ticket(id);
  const m = { id, name: clean(body.name, 60), email: clean(body.email, 200).toLowerCase(), role: roleOf(body.role), invite };
  if (!m.name) throw new Problem('Γράψε το όνομα.', 422);
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(m.email)) throw new Problem('Το email δεν είναι σωστό.', 422);
  await update(KEY, (d) => {
    const items = d?.items || [];
    if (items.length >= MAX) throw new Problem(`Η ομάδα χωράει έως ${MAX} άτομα.`, 422);
    if (items.some((x) => x.email === m.email)) throw new Problem('Υπάρχει ήδη στην ομάδα με αυτό το email.', 422);
    return { ...d, items: [...items, m] };
  });
  return { member: view(m), token };
}
/** A new link, for somebody who lost the first one or forgot the password. */
export async function invite(id) {
  const t = ticket(id);
  await change(id, (m) => ({ ...m, invite: t.invite }));
  return { token: t.token };
}
export const setRole = (id, role) => { roleOf(role); return change(id, (m) => ({ ...m, role })); };
export const drop = (id) => update(KEY, (d) => (d?.items?.some((m) => m.id === id) ? { ...d, items: d.items.filter((m) => m.id !== id) } : undefined));

const strong = (password) => {
  if (typeof password !== 'string' || password.length < 12) throw new Problem('Ο κωδικός θέλει τουλάχιστον 12 χαρακτήρες.', 422);
  if (password.length > 200) throw new Problem('Ο κωδικός είναι πολύ μεγάλος.', 422);
  return password;
};
/** A new mark in the member's record ends every session that began with the old password. */
const secured = async (password) => ({ hash: await hash(strong(password)), stamp: newId(6), invite: undefined });

export async function join(token, password) {
  const [id, secret] = String(token).split('.');
  const old = () => new Problem('Ο σύνδεσμος έληξε ή έχει χρησιμοποιηθεί. Ζήτησε καινούργιο.', 403);
  const valid = (m) => m?.invite && m.invite.until > Date.now() && same(sha(secret || ''), m.invite.hash);
  if (!valid(await member(id))) throw old();
  const next = await secured(password);
  await change(id, (m) => { if (!valid(m)) throw old(); return { ...m, ...next }; });
  return member(id);
}
/** The member, or null. A wrong email takes as long as a wrong password. */
export async function enter(email, password) {
  const m = (await members()).find((x) => x.email === clean(email, 200).toLowerCase() && x.hash);
  const kept = m?.hash || 'none.none';
  const given = await hash(String(password).slice(0, 200), kept.split('.')[0]);
  return m && same(given, kept) ? m : null;
}
export async function setPassword(id, old, password) {
  const m = await member(id);
  if (!m || !await enter(m.email, old)) throw new Problem('Ο τωρινός κωδικός δεν είναι σωστός.', 422);
  const next = await secured(password);
  await change(id, (x) => ({ ...x, ...next }));
  return member(id);
}
