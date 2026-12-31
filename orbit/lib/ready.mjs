// The secret behind every signature and every encrypted value. It is APP_SECRET
// when Netlify has one. Otherwise Orbit makes one the first time it runs, and
// keeps it in a store of its own, away from what it protects.

import { randomBytes } from 'node:crypto';
import { hasSecret, useSecret } from './crypto.mjs';
import { create, get, vault } from './store.mjs';

const KEY = 'secret';

/** Has to run before anything is signed, checked or opened. */
export async function ready() {
  if (hasSecret()) return;
  const store = vault();
  let kept = await get(KEY, store);
  if (!kept) { // two first visits at once end up with the same one
    await create(KEY, { value: randomBytes(32).toString('base64url') }, store);
    kept = await get(KEY, store);
  }
  useSecret(kept.value);
}
