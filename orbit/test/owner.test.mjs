// The owner's way in when Netlify holds nothing but the fingerprint of a link,
// and the secret that Orbit then makes for itself.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { Client, KEYS, orbit } from './client.mjs';
import { signInternal, unseal, useSecret } from '../lib/crypto.mjs';
import { newLink } from '../lib/owner.mjs';
import { ready } from '../lib/ready.mjs';
import { docs, get, keys, vault } from '../lib/store.mjs';

const FIRST = 'ποδήλατο στην παραλία', SECOND = 'μια βόλτα ως το Μέγαρο';
let o, link, me;
before(async () => { o = await orbit(); delete process.env.APP_PASSWORD; delete process.env.APP_SECRET; });
after(() => o?.stop());

/** Somebody at the door, in a browser of their own. */
const knock = async (body) => { const c = new Client(o.origin), r = await c.raw('POST', '/api/login', { body }); return Object.assign(c, { status: r.status, said: await r.json() }); };
const restart = () => useSecret(''); // a function that has just been started

test('with nothing set, Orbit says what is missing', async () => {
  const r = await new Client(o.origin).raw('GET', '/api/state');
  assert.deepEqual([r.status, (await r.json()).first], [503, true]);
  assert.equal((await knock({ password: FIRST })).status, 503);
  const stranger = newLink().token;
  assert.deepEqual((await knock({ invite: stranger, look: true })).said, { open: false });
  assert.equal((await knock({ invite: stranger, password: FIRST })).status, 403);
  assert.equal((await knock({ invite: 'owner.', password: FIRST })).status, 403);
});

test('first visits at the same moment agree on one secret', async () => {
  await vault().delete('secret');
  restart();
  await Promise.all(Array.from({ length: 8 }, ready));
  const mark = signInternal('x');
  restart(); await ready();
  assert.equal(signInternal('x'), mark);
});

test('the link leads to a password, once', async () => {
  link = newLink();
  process.env.APP_OWNER_LINK = link.print;
  assert.deepEqual((await knock({ invite: link.token, look: true })).said, { open: true });
  assert.deepEqual((await knock({ invite: `${link.token}x`, look: true })).said, { open: false });
  assert.equal((await knock({ invite: `${link.token}x`, password: FIRST })).status, 403);
  assert.equal((await knock({ invite: link.token, password: 'short' })).status, 422, 'and it still opens after that');
  const both = await Promise.all([0, 1].map(() => knock({ invite: link.token, password: FIRST })));
  assert.deepEqual(both.map((c) => c.status).sort(), [200, 403], 'two at once: only one comes in');
  me = both.find((c) => c.status === 200);
  assert.deepEqual((await me.call('GET', '/state')).me, { id: 'owner', name: '', role: 'owner' });
  assert.deepEqual((await knock({ invite: link.token, look: true })).said, { open: false });
  assert.equal((await knock({ invite: link.token, password: SECOND })).status, 403);

  assert.equal((await knock({ password: FIRST })).status, 200);
  assert.equal((await knock({ password: `${FIRST}!` })).status, 403);
  assert.equal((await knock({ password: '' })).status, 403);
  assert.equal((await new Client(o.origin).raw('GET', '/api/state')).status, 401);
});

test('what is locked opens after a restart, and the secret is not next to it', async () => {
  await me.connect('x');
  restart();
  assert.equal((await me.call('GET', '/state')).accounts.length, 1);
  assert.deepEqual(unseal((await get('apps')).x.sealed, 'apps/x'), KEYS.x);
  const { value } = await get('secret', vault());
  assert.ok(value.length >= 32);
  for (const k of await keys('')) assert.ok(!(await docs().get(k)).includes(value), k);
  const kept = JSON.stringify(await get('owner'));
  assert.ok(!kept.includes(FIRST) && !kept.includes(link.token.split('.')[1]));
  assert.ok(!JSON.stringify(await me.call('GET', '/state')).includes((await get('owner')).hash));
});

test('a new password signs out the owner’s other devices, and nobody else', async () => {
  const phone = await knock({ password: FIRST });
  const maria = await me.bring('Μαρία', 'full');
  await me.call('PUT', '/password', { old: 'nope', password: SECOND }, 422);
  await me.call('PUT', '/password', { old: FIRST, password: 'short' }, 422);
  await me.call('PUT', '/password', { old: FIRST, password: SECOND });
  await me.call('GET', '/state');
  await maria.call('GET', '/state');
  await phone.call('GET', '/state', undefined, 401);
  assert.equal((await knock({ password: FIRST })).status, 403);
  assert.deepEqual((await knock({ invite: link.token, look: true })).said, { open: false }, 'the link stays used');
});

test('a new link takes the place of a forgotten password', async () => {
  const next = newLink();
  process.env.APP_OWNER_LINK = next.print;
  await me.call('GET', '/state'); // until somebody uses it, nothing changes
  const back = await knock({ invite: next.token, password: FIRST });
  assert.equal(back.status, 200);
  assert.equal((await back.call('GET', '/state')).accounts.length, 1);
  await me.call('GET', '/state', undefined, 401);
  assert.equal((await knock({ password: SECOND })).status, 403);
  assert.equal((await knock({ invite: link.token, password: SECOND })).status, 403);
  me = back;
});

test('APP_PASSWORD, where there is one, is the one that counts', async () => {
  process.env.APP_PASSWORD = 'too short';
  assert.equal((await knock({ password: 'too short' })).status, 503);
  process.env.APP_PASSWORD = 'a password in Netlify';
  await me.call('GET', '/state', undefined, 401);
  assert.equal((await knock({ password: FIRST })).status, 403);
  const c = await knock({ password: 'a password in Netlify' });
  assert.equal((await c.call('GET', '/state')).me.fixed, true);
  await c.call('PUT', '/password', { old: 'a password in Netlify', password: SECOND }, 422);
  const other = newLink();
  process.env.APP_OWNER_LINK = other.print;
  assert.deepEqual((await knock({ invite: other.token, look: true })).said, { open: false });
  assert.equal((await knock({ invite: other.token, password: SECOND })).status, 403);

  delete process.env.APP_PASSWORD;
  await c.call('GET', '/state', undefined, 401);
  await me.call('GET', '/state');
});

test('the clock and the worker know the same secret', async () => {
  restart();
  const r = await fetch(`${o.origin}/.netlify/functions/worker-background`, { method: 'POST', headers: { 'x-orbit-at': String(Date.now()), 'x-orbit-sign': 'made up' }, body: '{}' });
  assert.ok([202, 404].includes(r.status));
  const { id } = await me.call('POST', '/posts', { action: 'now', text: 'Νέα διαδρομή', texts: {}, accounts: [(await me.accounts())[0].id], options: {}, media: [] });
  restart(); // the worker starts from nothing too
  assert.equal((await me.settled(id)).status, 'published');
});
