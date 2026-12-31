// The people who work in Orbit. The owner is not in this list (owner.mjs).
// Everybody else gets a link, chooses a password of their own, and signs in
// with their email. Orbit sends no email: the owner passes the link on.

import { createHash, randomBytes } from 'node:crypto';
import { ROLES } from '../public/js/shared/board.js';
import { Problem } from './problem.mjs';
import { newId, same } from './crypto.mjs';
import { get, update } from './store.mjs';
import { matches, secured } from './password.mjs';

const KEY = 'team', MAX = 50;
const INVITE = 7 * 864e5;
const sha = (s) => createHash('sha256').update(s).digest('hex');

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

const half = (token) => { const [id, secret = ''] = String(token).split('.'); return { id, secret }; };
const opens = (m, secret) => Boolean(m?.invite && m.invite.until > Date.now() && same(sha(secret), m.invite.hash));
export const invited = async (token) => { const { id, secret } = half(token); return opens(await member(id), secret); };

export async function join(token, password) {
  const { id, secret } = half(token), old = () => new Problem('Ο σύνδεσμος έληξε ή έχει χρησιμοποιηθεί. Ζήτησε καινούργιο.', 403);
  if (!await invited(token)) throw old();
  const next = await secured(password);
  await change(id, (m) => { if (!opens(m, secret)) throw old(); return { ...m, ...next, invite: undefined }; });
  return member(id);
}
/** The member, or null. A wrong email takes as long as a wrong password. */
export async function enter(email, password) {
  const m = (await members()).find((x) => x.email === clean(email, 200).toLowerCase() && x.hash);
  return await matches(password, m?.hash) ? m : null;
}
export async function setPassword(id, old, password) {
  const m = await member(id);
  if (!m || !await enter(m.email, old)) throw new Problem('Ο τωρινός κωδικός δεν είναι σωστός.', 422);
  const next = await secured(password);
  await change(id, (x) => ({ ...x, ...next, invite: undefined }));
  return member(id);
}
