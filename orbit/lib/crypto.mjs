import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { secrets } from './env.mjs';

const derive = (use, salt = 'orbit') => Buffer.from(hkdfSync('sha256', secrets().secret, salt, use, 32));
const sha = (text) => createHash('sha256').update(text).digest();

export const newId = (bytes = 12) => randomBytes(bytes).toString('hex');
export const same = (a, b) => timingSafeEqual(sha(String(a)), sha(String(b)));

/** Encrypts a value for one place only: moved to another key, it does not open. */
export function seal(value, place) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', derive('seal'), iv);
  c.setAAD(Buffer.from(place));
  const body = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final(), c.getAuthTag()]);
  return `v1.${iv.toString('base64url')}.${body.toString('base64url')}`;
}

/** The value, or null when it was sealed with another APP_SECRET or tampered with. */
export function unseal(text, place) {
  const [v, iv, body] = String(text || '').split('.');
  if (v !== 'v1' || !iv || !body) return null;
  try {
    const raw = Buffer.from(body, 'base64url');
    const d = createDecipheriv('aes-256-gcm', derive('seal'), Buffer.from(iv, 'base64url'));
    d.setAAD(Buffer.from(place));
    d.setAuthTag(raw.subarray(-16));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(0, -16)), d.final()]).toString('utf8'));
  } catch { return null; }
}

/** Sessions depend on the password too, so changing it signs every device out. */
export const signSession = (text) => createHmac('sha256', derive('session', sha(secrets().password))).update(text).digest('base64url');
export const signInternal = (text) => createHmac('sha256', derive('internal')).update(text).digest('base64url');
