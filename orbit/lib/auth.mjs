import { can } from '../public/js/shared/board.js';
import { Problem, sleep } from './problem.mjs';
import { secrets } from './env.mjs';
import { newId, same, signInternal, signSession } from './crypto.mjs';
import { get } from './store.mjs';
import * as team from './team.mjs';

const NAME = 'orbit_session';
const DAYS = 30;
const OWNER = 'owner';

export const readCookie = (req, name) => (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) || null;
export const cookie = (name, value, seconds, path = '/') => `${name}=${value}; Path=${path}; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;

/* A session says until when, and for whom. A member's also depends on a mark
   that changes with their password, so it ends when that does. */
const sign = (body, stamp = '') => signSession(`${body}|${stamp}`);
export function issue({ id, stamp }) {
  const body = `${Math.floor(Date.now() / 1000) + DAYS * 86400}.${newId(9)}.${id}`;
  return cookie(NAME, `${body}.${sign(body, stamp)}`, DAYS * 86400);
}

async function owner() { return { id: OWNER, name: (await get('settings'))?.owner || '', role: OWNER }; }

/** Who is asking, or a Problem with 401. */
export async function requireSession(req) {
  secrets();
  const m = (readCookie(req, NAME) || '').match(/^((\d{1,12})\.[0-9a-f]+\.(owner|[0-9a-f]{12}))\.([\w-]+)$/);
  const left = m ? Number(m[2]) - Date.now() / 1000 : 0;
  if (left > 0) {
    const [, body, , id, signature] = m;
    if (id === OWNER) { if (same(sign(body), signature)) return { ...await owner(), left }; } else {
      const who = await team.member(id);
      if (who?.stamp && same(sign(body, who.stamp), signature)) return { id, name: who.name, role: who.role, stamp: who.stamp, left };
    }
  }
  throw new Problem('Χρειάζεται είσοδος.', 401);
}
export function requireRole(who, role) {
  if (!can(who, role)) throw new Problem(role === OWNER ? 'Αυτό το αλλάζει μόνο ο ιδιοκτήτης του Orbit.' : 'Δεν έχεις δικαίωμα για αυτό. Ζήτησέ το από τον ιδιοκτήτη του Orbit.', 403);
}

/** A fresh cookie once half of the old one's time has gone. */
export const renew = (who) => (who.left < (DAYS / 2) * 86400 ? issue(who) : null);

/** Only Orbit's own pages may call the API: another site cannot add this header. */
export function requireOwnPage(req) {
  const from = req.headers.get('origin');
  if (req.headers.get('x-orbit') !== '1' || (from && URL.parse(from)?.host !== new URL(req.url).host)) throw new Problem('Η κλήση δεν ήρθε από το Orbit.', 403);
}

/** The owner's password alone, a member's email and password, or a link with a new password. */
export async function login(req) {
  const { password } = secrets();
  requireOwnPage(req);
  const body = await req.json().catch(() => null) || {};
  if (body.invite) return issue(await team.join(body.invite, body.password));
  if (typeof body.password === 'string') {
    if (body.email) { const m = await team.enter(body.email, body.password); if (m) return issue(m); } else if (same(body.password, password)) return issue({ id: OWNER });
  }
  await sleep(400 + Math.random() * 300);
  throw new Problem(body.email ? 'Το email ή ο κωδικός δεν είναι σωστά.' : 'Ο κωδικός δεν είναι σωστός.', 403);
}

export const signedOut = () => cookie(NAME, '', 0);

/* Calls from one function to another carry a short-lived signature. */
export function internalHeaders(body) {
  const at = String(Date.now());
  return { 'content-type': 'application/json', 'x-orbit-at': at, 'x-orbit-sign': signInternal(`${at}.${body}`) };
}
export function fromInside(req, body) {
  const at = req.headers.get('x-orbit-at') || '';
  return Math.abs(Date.now() - Number(at)) < 5 * 60_000 && same(signInternal(`${at}.${body}`), req.headers.get('x-orbit-sign') || '');
}
