// A password is kept only as a fingerprint that is slow to guess.

import { randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { Problem } from './problem.mjs';
import { newId, same } from './crypto.mjs';

const stretch = promisify(scrypt);
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const print = async (password, salt) => `${salt}.${(await stretch(password.normalize('NFC'), salt, 32, COST)).toString('base64url')}`;

/** What to keep for a new password. The new mark ends every session that began with the old one. */
export async function secured(password) {
  if (typeof password !== 'string' || password.length < 12) throw new Problem('Ο κωδικός θέλει τουλάχιστον 12 χαρακτήρες.', 422);
  if (password.length > 200) throw new Problem('Ο κωδικός είναι πολύ μεγάλος.', 422);
  return { hash: await print(password, randomBytes(16).toString('base64url')), stamp: newId(6) };
}

/** With nothing kept it takes as long and says no. */
export async function matches(password, kept) {
  const hash = kept || 'none.none';
  return same(await print(String(password).slice(0, 200), hash.split('.')[0]), hash);
}
