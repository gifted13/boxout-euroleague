import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Client, KEYS, orbit } from './client.mjs';
import { docs, get, keys } from '../lib/store.mjs';
import { meta } from './mock/meta.mjs';
import { x } from './mock/x.mjs';
import { tiktok } from './mock/tiktok.mjs';
import { google } from './mock/google.mjs';
import { linkedin } from './mock/linkedin.mjs';

let o, me;
const empty = async () => { for (const k of await keys('')) await docs().delete(k); };
before(async () => { o = await orbit(); });
after(() => o.stop());
beforeEach(async () => { await empty(); o.mock.reset(); me = new Client(o.origin); await me.login(); });

test('nothing opens without the password', async () => {
  const guest = new Client(o.origin);
  assert.equal((await guest.raw('GET', '/api/state')).status, 401);
  const wrong = await guest.login('not-the-password');
  assert.equal(wrong.status, 403);
  assert.match((await wrong.json()).error, /κωδικός δεν είναι σωστός/);
  assert.equal((await guest.raw('GET', '/api/state')).status, 401);
  const right = await guest.login();
  assert.match(right.headers.get('set-cookie'), /^orbit_session=.+; Path=\/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax$/);
  assert.equal((await guest.raw('GET', '/api/state')).status, 200);
  await guest.call('POST', '/logout', {});
  assert.equal((await guest.raw('GET', '/api/state')).status, 401);
});

test('a made-up or stale session does not open', async () => {
  const guest = new Client(o.origin);
  const [time, id, sign] = me.jar.orbit_session.split('.');
  for (const bad of ['1', `${Number(time) + 99}.${id}.${sign}`, `${time}.${id}.${'A'.repeat(sign.length)}`, `${time}.${id}.`]) {
    guest.jar.orbit_session = bad;
    assert.equal((await guest.raw('GET', '/api/state')).status, 401, bad);
  }
});

test('another site cannot use the session', async () => {
  assert.equal((await me.raw('GET', '/api/state', { page: false })).status, 403, 'without the header of the page');
  assert.equal((await me.raw('POST', '/api/logout', { body: {}, headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await me.raw('GET', '/api/state', { headers: { origin: 'null' } })).status, 403);
  assert.equal((await me.raw('GET', '/api/state', { headers: { origin: o.origin } })).status, 200);
});

test('without a session, a sign-in window does not even start', async () => {
  const r = await new Client(o.origin).raw('GET', '/api/connect/facebook/start', { page: false });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/#connect');
  assert.equal((await keys('pending/')).length, 0);
});

test('every network connects from its own window', async () => {
  const list = await me.connectAll();
  const by = Object.fromEntries(list.map((a) => [a.id, a]));
  assert.deepEqual(Object.keys(by).sort(), ['appstore_6400000001', 'facebook_104400110022', 'ga4_321', 'ga4_322', 'gbp_4455667788', 'instagram_17841400000000001', 'linkedin_5555', 'linkedin_Dn4-aB', 'play_com.example.petalia', 'tiktok_-000petalia', 'x_1500000001']);
  for (const a of list) assert.equal(a.health, 'ok', a.id);
  assert.equal(by.x_1500000001.handle, '@petalia_bikes');
  assert.equal(by.gbp_4455667788.detail, 'Λεωφ. Νίκης 200, Θεσσαλονίκη');
  assert.equal(by['tiktok_-000petalia'].limits.seconds, 600);
  assert.equal(by.linkedin_5555.app, 'linkedinorg', 'a page reconnects with the second app');
});

test('the sign-in asks for the right permissions, with a state and a proof', async () => {
  await me.call('PUT', '/apps/google', KEYS.google);
  const r = await me.raw('GET', '/api/connect/ga4/start', { page: false });
  const to = new URL(new URL(r.headers.get('location'), o.origin).searchParams.get('to'));
  assert.equal(to.origin + to.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(to.searchParams.get('redirect_uri'), `${o.origin}/api/connect/callback/google`);
  assert.equal(to.searchParams.get('scope'), 'https://www.googleapis.com/auth/analytics.readonly');
  assert.equal(to.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(to.searchParams.get('access_type'), 'offline');
  assert.ok(to.searchParams.get('state').length >= 36);
});

test('a Meta app with a login configuration of its own sends its number', async () => {
  const to = async () => new URL(new URL((await me.raw('GET', '/api/connect/facebook/start', { page: false })).headers.get('location'), o.origin).searchParams.get('to')).searchParams;
  await me.call('PUT', '/apps/meta', KEYS.meta);
  assert.match((await to()).get('scope'), /pages_show_list.*instagram_content_publish/);
  assert.equal((await to()).get('config_id'), null);
  assert.match((await me.call('PUT', '/apps/meta', { ...KEYS.meta, config: 'abc 1' }, 422)).error, /Configuration ID/);
  await me.call('PUT', '/apps/meta', { ...KEYS.meta, config: ' 987654321012345 ' });
  const q = await to();
  assert.deepEqual([q.get('config_id'), q.get('scope'), q.get('response_type')], ['987654321012345', null, 'code']);
  me.apps = { meta: true };
  assert.equal((await me.connect('facebook')).candidates.length, 2);
});

test('an unverified place is shown but cannot be picked', async () => {
  const found = await me.connect('gbp');
  assert.deepEqual(found.candidates.map((c) => [c.name, Boolean(c.off)]), [['Πεταλιά, Παραλία', false], ['Πεταλιά, Αποθήκη', true]]);
  await me.call('PUT', '/apps/google', KEYS.google);
  const { back } = await me.window('gbp');
  await me.call('POST', back.replace('/#pick-', '/pending/'), { ids: ['gbp_9'] }, 422);
});

test('a code that came to another window is not accepted', async () => {
  await me.call('PUT', '/apps/meta', KEYS.meta);
  const other = new Client(o.origin);
  await other.login();
  // Somebody starts a connection and sends the way back to a signed-in person.
  const out = await other.raw('GET', '/api/connect/facebook/start', { page: false });
  const html = await (await other.raw('GET', out.headers.get('location'), { page: false })).text();
  const href = html.match(/id="allow" href="([^"]+)"/)[1].replaceAll('&amp;', '&').replace(o.origin, '');
  const r = await me.raw('GET', href, { page: false });
  const said = await me.call('GET', r.headers.get('location').replace('/#pick-', '/pending/'), undefined, 422);
  assert.match(said.error, /από άλλο παράθυρο/);
  assert.equal(o.world.calls.filter((c) => c.path.includes('access_token')).length, 0, 'the code was not even used');
  // And the same way back works once only.
  const first = await other.raw('GET', href, { page: false });
  await other.call('GET', first.headers.get('location').replace('/#pick-', '/pending/'));
  const second = await other.raw('GET', href, { page: false });
  await other.call('GET', second.headers.get('location').replace('/#pick-', '/pending/'), undefined, 422);
});

test('every way a connection can fail is explained in Greek', async () => {
  const say = async (back) => (await me.call('GET', back.replace('/#pick-', '/pending/'), undefined, 422)).error;
  assert.match(await say((await me.window('facebook')).back), /Λείπουν τα κλειδιά Meta/);
  for (const [a, k] of Object.entries(KEYS)) if (a !== 'appstore') await me.call('PUT', `/apps/${a}`, k);
  assert.match(await say((await me.window('facebook', 'deny')).back), /ακυρώθηκε/);
  o.world.unticked = true;
  assert.match(await say((await me.window('gbp')).back), /χωρίς τικ/);
  o.world.unticked = false;
  google.db.approved = false;
  assert.match(await say((await me.window('gbp')).back), /μέχρι να εγκριθεί η αίτησή σου/);
  for (const [app, network] of [['meta', 'facebook'], ['x', 'x'], ['tiktok', 'tiktok'], ['linkedin', 'linkedin'], ['google', 'ga4']]) {
    await me.call('PUT', `/apps/${app}`, { ...KEYS[app], secret: 'wrong-secret' });
    const text = await say((await me.window(network)).back);
    assert.match(text, /Έλεγξε τα κλειδιά στον οδηγό/, `${network}: ${text}`);
  }
});

test('Google Play asks for the package name and checks it', async () => {
  await me.call('PUT', '/apps/google', KEYS.google);
  const { back } = await me.window('play');
  const at = back.replace('/#pick-', '/pending/');
  assert.equal((await me.call('GET', at)).ask, 'package');
  assert.match((await me.call('POST', at, { package: 'petalia' }, 422)).error, /com\.example\.app/);
  assert.match((await me.call('POST', at, { package: 'com.other.app' }, 422)).error, /δεν βρήκε εφαρμογή/);
  assert.equal((await me.call('POST', at, { package: ' com.example.petalia ' })).added, 1);
  await me.call('POST', at, { package: 'com.example.petalia' }, 404);
});

test('the App Store key is checked before it is saved', async () => {
  assert.match((await me.call('PUT', '/apps/appstore', { ...KEYS.appstore, p8: 'not a key' }, 422)).error, /\.p8 δεν διαβάζεται/);
  await me.call('PUT', '/apps/appstore', { ...KEYS.appstore, key: 'WRONGKEY00' });
  assert.match((await me.call('POST', '/connect/appstore', {}, 424)).error, /Key ID ταιριάζει/);
  await me.call('PUT', '/apps/appstore', KEYS.appstore);
  const { pending } = await me.call('POST', '/connect/appstore', {});
  assert.equal((await me.call('GET', `/pending/${pending}`)).candidates[0].name, 'Πεταλιά: ποδήλατα');
});

test('keys and tokens are stored encrypted and never sent to the browser', async () => {
  await me.connectAll();
  const secrets = [...Object.values(KEYS).flatMap((k) => [k.secret, k.p8]).filter(Boolean), 'page-104400110022', 'user-long',
    // Every token of the mocks begins like this. Two letters alone would sooner or later turn up in the cipher text by chance.
    ...['xa', 'xr', 'ta', 'tr', 'la', 'ga', 'gr'].map((p) => `${p}-7000000`)];
  for (const k of await keys('')) {
    const raw = await docs().get(k);
    for (const s of secrets) assert.ok(!raw.includes(s), `${k} holds ${s.slice(0, 12)}`);
  }
  const shown = JSON.stringify(await me.call('GET', '/state'));
  for (const s of secrets) assert.ok(!shown.includes(s), `the browser gets ${s.slice(0, 12)}`);
  assert.ok(!shown.includes('"remote"'));
  assert.match(shown, /"meta":\{"ready":true,"hint":"••••1234"\}/);
});

test('sealed values open only where they belong', async () => {
  await me.connect('x');
  await me.connect('facebook');
  const a = await get('tokens/x_1500000001');
  await docs().set('tokens/facebook_104400110022', JSON.stringify(a));
  assert.match((await me.call('GET', '/live/feed?account=facebook_104400110022', undefined, 424)).error, /Σύνδεσε ξανά/);
});

test('a refresh token that works once is used once, however many ask', async () => {
  x.db.life = 1; // seconds, so every token is already old
  await me.connect('x');
  x.db.life = 7200;
  o.world.calls.length = 0;
  const all = await Promise.all(Array.from({ length: 6 }, (_, k) => me.call('GET', `/live/${k % 2 ? 'feed' : 'insights'}?account=x_1500000001&fresh=1`)));
  assert.equal(all.length, 6);
  assert.equal(o.world.calls.filter((c) => c.path === '/2/oauth2/token').length, 1);
  assert.equal((await me.accounts())[0].health, 'ok');
});

test('a connection that died is shown, and connecting again repairs it', async () => {
  await me.connect('facebook');
  meta.db.dead = true;
  const r = await me.call('GET', '/live/feed?account=facebook_104400110022', undefined, 424);
  assert.equal(r.reconnect, true);
  const [fb] = (await me.accounts()).filter((a) => a.network === 'facebook');
  assert.equal(fb.health, 'broken');
  assert.match(fb.healthNote, /Σύνδεσε ξανά/);
  meta.db.dead = false;
  await me.connect('facebook');
  assert.ok((await me.accounts()).every((a) => a.health === 'ok'));
});

test('a temporary failure does not mark the account as broken', async () => {
  await me.connect('facebook');
  o.world.fail = (c, when) => (when === 'before' && c.path.includes('published_posts') ? o.mock.json({ error: { message: 'Service temporarily unavailable', code: 2, is_transient: true } }, 503) : null);
  assert.match((await me.call('GET', '/live/feed?account=facebook_104400110022', undefined, 502)).error, /πρόβλημα αυτή τη στιγμή/);
  assert.ok((await me.accounts()).every((a) => a.health === 'ok'));
});

test('a connection that ends soon says so', async () => {
  meta.db.days = 5;
  linkedin.db.life = 3 * 86400 + 60;
  await me.connect('facebook');
  await me.connect('linkedin');
  const by = Object.fromEntries((await me.accounts()).map((a) => [a.network, a]));
  assert.equal(by.facebook.health, 'expiring');
  assert.match(by.linkedin.healthNote, /λήγει σε 3 ημέρες/);
});

test('checking an account brings its new limits', async () => {
  await me.connect('tiktok');
  assert.deepEqual(await me.call('POST', '/accounts/tiktok_-000petalia/check', {}), { health: 'ok' });
  google.db.revoked = false;
  await me.connect('ga4');
  google.db.access = {}; google.db.revoked = true;
  const c = await me.call('POST', '/accounts/ga4_321/check', {});
  assert.equal(c.health, 'broken');
});

test('disconnecting deletes the tokens', async () => {
  await me.connect('tiktok');
  assert.ok(await get('tokens/tiktok_-000petalia'));
  await me.call('GET', '/live/feed?account=tiktok_-000petalia');
  await me.call('DELETE', '/accounts/tiktok_-000petalia');
  assert.equal(await get('tokens/tiktok_-000petalia'), null);
  assert.deepEqual(await me.accounts(), []);
  await me.call('GET', '/live/feed?account=tiktok_-000petalia', undefined, 404);
  assert.ok(tiktok.db);
});

test('settings are checked, and the public pages use them safely', async () => {
  for (const p of ['/privacy', '/terms']) {
    const [english, greek] = (await (await me.raw('GET', p, { page: false })).text()).split('<section lang="el">');
    assert.ok(!/[α-ωά-ώ]/i.test(english) && /[α-ω]/.test(greek) && !/undefined|null/.test(english + greek), `${p} before there is a name`);
  }
  await me.call('PUT', '/settings', { name: 'Πεταλιά <b>ΙΚΕ</b>', contact: 'hello@petalia.example' });
  await me.call('PUT', '/settings', { contact: 'not an email' }, 422);
  await me.call('PUT', '/settings', { verifyFile: { name: '../../x.html', text: 'a' } }, 422);
  await me.call('PUT', '/settings', { verifyFile: { name: 'tiktokAbC123.txt', text: 'tiktok-developers-site-verification=AbC123' } });
  assert.deepEqual((await me.call('GET', '/state')).settings, { name: 'Πεταλιά <b>ΙΚΕ</b>', contact: 'hello@petalia.example', owner: '', verifyFile: 'tiktokAbC123.txt' });
  const guest = new Client(o.origin);
  for (const p of ['/privacy', '/terms']) {
    const r = await guest.raw('GET', p, { page: false });
    const html = await r.text();
    assert.equal(r.status, 200);
    assert.ok(html.includes('hello@petalia.example') && !html.includes('<b>ΙΚΕ</b>') && !html.includes('undefined'), p);
  }
  const file = await guest.raw('GET', '/tiktokAbC123.txt', { page: false });
  assert.equal(await file.text(), 'tiktok-developers-site-verification=AbC123');
  assert.match(file.headers.get('content-type'), /^text\/plain/);
  assert.equal((await guest.raw('GET', '/other.txt', { page: false })).status, 404);
});
