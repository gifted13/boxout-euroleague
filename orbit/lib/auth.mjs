import { Problem, sleep } from './problem.mjs';
import { secrets } from './env.mjs';
import { newId, same, signInternal, signSession } from './crypto.mjs';

const NAME = 'orbit_session';
const DAYS = 30;

export const readCookie = (req, name) => (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) || null;
export const cookie = (name, value, seconds, path = '/') => `${name}=${value}; Path=${path}; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;

const issue = () => {
  const body = `${Math.floor(Date.now() / 1000) + DAYS * 86400}.${newId(9)}`;
  return cookie(NAME, `${body}.${signSession(body)}`, DAYS * 86400);
};

/** Seconds left in the session, or 0. */
function left(req) {
  const m = (readCookie(req, NAME) || '').match(/^(\d{1,12})\.([0-9a-f]+)\.([\w-]+)$/);
  if (!m || !same(signSession(`${m[1]}.${m[2]}`), m[3])) return 0;
  return Math.max(0, Number(m[1]) - Date.now() / 1000);
}

export function requireSession(req) {
  secrets();
  if (!left(req)) throw new Problem('Χρειάζεται είσοδος.', 401);
}

/** A fresh cookie once half of the old one's time has gone. */
export const renew = (req) => (left(req) < (DAYS / 2) * 86400 ? issue() : null);

/** Only Orbit's own pages may call the API: another site cannot add this header. */
export function requireOwnPage(req) {
  const from = req.headers.get('origin');
  if (req.headers.get('x-orbit') !== '1' || (from && URL.parse(from)?.host !== new URL(req.url).host)) throw new Problem('Η κλήση δεν ήρθε από το Orbit.', 403);
}

export async function login(req) {
  const { password } = secrets();
  requireOwnPage(req);
  const body = await req.json().catch(() => ({}));
  if (typeof body?.password !== 'string' || !same(body.password, password)) {
    await sleep(400 + Math.random() * 300);
    throw new Problem('Ο κωδικός δεν είναι σωστός.', 403);
  }
  return issue();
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
