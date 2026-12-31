// What happens around a post before it goes out: the queue, the approval, the
// tags, the first comment. And what people set up for the whole of Orbit.

import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Client, orbit, photo } from './client.mjs';
import { docs, get, keys, put } from '../lib/store.mjs';
import { arrange, dueNow } from '../lib/posts.mjs';
import { run } from '../lib/publish.mjs';
import { slots, moment, wall } from '../public/js/shared/queue.js';
import { meta } from './mock/meta.mjs';
import { linkedin } from './mock/linkedin.mjs';
import { x } from './mock/x.mjs';

const FB = 'facebook_104400110022', IG = 'instagram_17841400000000001', X = 'x_1500000001', LI = 'linkedin_Dn4-aB', LO = 'linkedin_5555';
const ZONE = 'Europe/Athens';
const DAILY = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [d, [600, 1080]]));
let o, me;
const soon = (minutes) => new Date(Math.ceil(Date.now() / 6e4) * 6e4 + minutes * 6e4).toISOString();
const post = (p) => ({ action: 'now', text: 'Νέα διαδρομή στην παραλία', texts: {}, accounts: [X], options: {}, media: [], ...p });
const make = (p, by = me) => by.call('POST', '/posts', post(p));
const list = async (status) => (await me.call('GET', `/posts?status=${status}`)).items;
const raw = (id) => get(`posts/${id}`);
const change = async (id, patch) => put(`posts/${id}`, { ...await raw(id), ...patch });
const board = async () => (await me.call('GET', '/state')).board;
const hours = (count, after = Date.now() + 6e4) => slots({ zone: ZONE, times: DAILY }, after, count).map((t) => new Date(t).toISOString());
const sent = (path) => o.world.calls.filter((c) => c.method === 'POST' && c.path.endsWith(path)).length;

/** Somebody of the team, with their own way in. */
async function join(role, name = 'Νίκος') {
  const { link } = await me.call('POST', '/team', { name, email: `${name.length}${role}@petalia.example`, role });
  const c = new Client(o.origin);
  assert.equal((await c.raw('POST', '/api/login', { body: { invite: link.split('#join-')[1], password: 'a long enough password' } })).status, 200);
  return c;
}

before(async () => { o = await orbit(); me = o.me; await me.connectAll(); });
after(() => o.stop());
beforeEach(async () => {
  const mine = ['accounts', 'apps', 'tokens/'];
  for (const k of await keys('')) if (!mine.some((p) => k.startsWith(p))) await docs().delete(k);
  o.world.fail = null; o.world.calls.length = 0;
});

/* ---------- the queue ---------- */

test('hours of a queue follow the clock on the wall, in summer and in winter', () => {
  const q = { zone: ZONE, times: { 7: [180, 210], 1: [540] } };
  const at = (from, n) => slots(q, Date.parse(from), n).map((t) => new Date(t).toISOString());
  assert.deepEqual(at('2027-02-01T08:00:00Z', 3), ['2027-02-07T01:00:00.000Z', '2027-02-07T01:30:00.000Z', '2027-02-08T07:00:00.000Z']);
  assert.deepEqual(at('2027-03-27T20:00:00Z', 3), ['2027-03-28T01:00:00.000Z', '2027-03-28T01:30:00.000Z', '2027-03-29T06:00:00.000Z'], 'three in the morning does not exist that day');
  assert.deepEqual(at('2027-10-30T20:00:00Z', 3), ['2027-10-31T01:00:00.000Z', '2027-10-31T01:30:00.000Z', '2027-11-01T07:00:00.000Z']);
  assert.equal(new Date(wall('America/New_York', moment('America/New_York', Date.UTC(2027, 5, 1, 9)))).getUTCHours(), 9);
  assert.deepEqual(slots({ zone: ZONE, times: {} }, 0, 5), []);
});

test('a queue without hours says so, and with hours gives them in turn', async () => {
  assert.match((await me.call('POST', '/posts', post({ action: 'queue' }), 422)).error, /δεν έχει ώρες/);
  await me.call('PUT', `/queues/${X}`, { times: DAILY, zone: ZONE });
  const [a, b, c] = [await make({ action: 'queue', text: 'α' }), await make({ action: 'queue', text: 'β' }), await make({ action: 'queue', text: 'γ' })];
  assert.deepEqual([a.status, a.at, b.at, c.at], ['queued', ...hours(3)]);
  // One that has to go first moves the others back.
  const d = await make({ action: 'queue', place: 'next', text: 'δ' });
  assert.deepEqual((await list('queued')).map((p) => [p.text, p.at]), ['δ', 'α', 'β', 'γ'].map((t, k) => [t, hours(4)[k]]));
  // By hand.
  await me.call('PUT', `/queues/${X}/order`, { ids: [c.id, a.id, b.id, d.id] });
  assert.deepEqual((await list('queued')).map((p) => [p.text, p.at]), ['γ', 'α', 'β', 'δ'].map((t, k) => [t, hours(4)[k]]));
  // Without one of them the rest move up.
  await me.call('DELETE', `/posts/${c.id}`);
  assert.deepEqual((await list('queued')).map((p) => [p.text, p.at]), ['α', 'β', 'δ'].map((t, k) => [t, hours(3)[k]]));
  // Changed in the queue, it stays where it was.
  const now = (await list('queued'))[1];
  const same = await me.call('PUT', `/posts/${b.id}`, { ...now, text: 'β2', action: 'queue' });
  assert.deepEqual([same.text, same.at], ['β2', hours(2)[1]]);
  // Given an hour of its own, it leaves the queue.
  const own = await me.call('PUT', `/posts/${b.id}`, { ...same, action: 'schedule', at: soon(30) });
  assert.equal(own.status, 'scheduled');
  assert.deepEqual((await list('queued')).map((p) => [p.text, p.at]), ['α', 'δ'].map((t, k) => [t, hours(2)[k]]));
  assert.deepEqual(await me.call('GET', '/counts'), { draft: 0, pending: 0, rejected: 0, failed: 0, queued: 2 });
});

test('several accounts: one post in each queue', async () => {
  await me.call('PUT', `/queues/${X}`, { times: DAILY, zone: ZONE });
  await me.call('PUT', `/queues/${FB}`, { times: { 1: [720] }, zone: ZONE });
  await make({ action: 'queue', accounts: [X, FB], texts: { x: 'για το X' } });
  const items = await list('queued');
  assert.deepEqual(items.map((p) => p.accounts).sort(), [[FB], [X]]);
  assert.equal(items.find((p) => p.accounts[0] === FB).at, new Date(slots({ zone: ZONE, times: { 1: [720] } }, Date.now(), 1)[0]).toISOString());
  assert.equal(new Set(items.map((p) => p.id)).size, 2);
});

test('a post of the queue goes out at its hour, and the rest keep theirs', async () => {
  await me.call('PUT', `/queues/${X}`, { times: DAILY, zone: ZONE });
  const [a, b] = [await make({ action: 'queue', text: 'α' }), await make({ action: 'queue', text: 'β' })];
  const real = Date.now, gap = Date.parse(a.at) - real() + 1000;
  Date.now = () => real() + gap;
  try {
    assert.deepEqual(await dueNow(), [a.id]);
    await run(a.id, o.origin);
    await arrange(X);
    assert.equal((await me.call('GET', `/posts/${a.id}`)).status, 'published');
    assert.deepEqual((await list('queued')).map((p) => [p.id, p.at]), [[b.id, b.at]]);
  } finally { Date.now = real; }
  assert.equal(x.db.tweets[0].text, 'α');
  assert.deepEqual((await keys('queue/')).map((k) => k.split('/')[2]), [b.id]);
});

test('a paused queue sends nothing, and goes on from the next hour', async () => {
  await me.call('PUT', `/queues/${X}`, { times: DAILY, zone: ZONE });
  const a = await make({ action: 'queue' });
  assert.equal((await me.call('PUT', '/queues', { paused: true }))[X].paused, true);
  assert.deepEqual(await keys('due/'), []);
  const real = Date.now;
  Date.now = () => real() + 3 * 864e5;
  try {
    assert.deepEqual(await dueNow(), []);
    assert.equal((await me.call('GET', `/posts/${a.id}`)).status, 'queued', 'its hour went by and it is still there');
    await me.call('PUT', `/queues/${X}`, { paused: false });
    assert.equal((await list('queued'))[0].at, hours(1)[0]);
    assert.equal((await keys('due/')).length, 1);
  } finally { Date.now = real; }
});

test('hours of a queue are checked, and new ones move what waits', async () => {
  const q = (body, status) => me.call('PUT', `/queues/${X}`, body, status);
  await q({ times: { 1: Array.from({ length: 11 }, (_, k) => k * 5) }, zone: ZONE }, 422);
  await q({ times: { 1: [600] }, zone: 'Mars/Olympus' }, 422);
  await me.call('PUT', '/queues/nobody', { times: {}, zone: ZONE }, 404);
  assert.deepEqual((await q({ times: { 1: [600, 600, 545, 7, -5, 'x', 1440], 9: [600] }, zone: ZONE }))[X].times, { 1: [545, 600] });
  await make({ action: 'queue' });
  await q({ times: { 3: [900] }, zone: ZONE });
  assert.equal((await list('queued'))[0].at, new Date(slots({ zone: ZONE, times: { 3: [900] } }, Date.now(), 1)[0]).toISOString());
  await q({ times: {}, zone: ZONE });
  assert.equal((await list('queued'))[0].at, null, 'no hours, no time');
  assert.deepEqual(await keys('due/'), []);
});

test('many at once find a place each', async () => {
  await me.call('PUT', `/queues/${X}`, { times: DAILY, zone: ZONE });
  await Promise.all(Array.from({ length: 6 }, (_, k) => make({ action: 'queue', text: `νούμερο ${k}` })));
  await arrange(X);
  const items = await list('queued');
  assert.deepEqual(items.map((p) => p.at), hours(6));
  assert.equal(new Set(items.map((p) => p.text)).size, 6);
});

test('an account that leaves gives its queue back as drafts', async () => {
  await me.call('PUT', `/queues/${X}`, { times: DAILY, zone: ZONE });
  const a = await make({ action: 'queue' });
  await me.call('DELETE', `/accounts/${X}`);
  assert.deepEqual((await list('draft')).map((p) => p.id), [a.id]);
  assert.deepEqual([await list('queued'), (await board()).queues, await keys('due/'), await keys('queue/')], [[], {}, [], []]);
  await me.connect('x');
});

/* ---------- approval ---------- */

test('somebody who needs approval writes, and somebody else lets it out', async () => {
  const niko = await join('needs');
  const at = soon(60);
  const p = await make({ action: 'schedule', at, note: 'Για το Σάββατο' }, niko);
  assert.deepEqual([p.status, p.at, p.want], ['pending', at, { action: 'schedule' }]);
  assert.deepEqual([p.by.name, p.log.map((e) => [e.kind, e.by.name, e.text])], ['Νίκος', [['submitted', 'Νίκος', 'Για το Σάββατο']]]);
  assert.deepEqual([await keys('due/'), (await me.call('GET', '/counts')).pending], [[], 1]);
  assert.ok((await me.call('GET', `/posts?from=${soon(-60)}&to=${soon(120)}`)).items.some((i) => i.id === p.id), 'on the calendar too');
  assert.match((await niko.call('POST', `/posts/${p.id}/decide`, { ok: true, version: p.version }, 403)).error, /δικαίωμα/);

  const said = await niko.call('POST', `/posts/${p.id}/remark`, { text: 'Να βάλω και φωτογραφία;' });
  await me.call('POST', `/posts/${p.id}/decide`, { ok: true, version: p.version }, 409); // it changed since
  const no = await me.call('POST', `/posts/${p.id}/decide`, { ok: false, note: 'Βάλε φωτογραφία', version: said.version });
  assert.equal(no.status, 'rejected');
  assert.deepEqual([(await list('rejected')).length, (await list('pending')).length], [1, 0]);

  const again = await niko.call('PUT', `/posts/${p.id}`, { ...no, action: 'schedule', text: 'Με φωτογραφία' });
  assert.equal(again.status, 'pending');
  const yes = await me.call('POST', `/posts/${p.id}/decide`, { ok: true, version: again.version });
  assert.deepEqual([yes.status, yes.at, yes.log.map((e) => e.kind)], ['scheduled', at, ['submitted', 'note', 'rejected', 'submitted', 'approved']]);
  assert.equal((await keys('due/')).length, 1);
  // From here on it is not theirs to change.
  await niko.call('PUT', `/posts/${p.id}`, { ...yes, action: 'draft' }, 403);
  await niko.call('DELETE', `/posts/${p.id}`, undefined, 403);
  await me.call('POST', `/posts/${p.id}/decide`, { ok: true, version: yes.version }, 409);
});

test('approved for now goes out at once, approved for the queue takes its hour', async () => {
  const niko = await join('needs');
  const now = await make({ text: 'Αμέσως' }, niko);
  assert.deepEqual([now.status, now.at], ['pending', null]);
  assert.equal(sent('/2/tweets'), 0);
  await me.call('POST', `/posts/${now.id}/decide`, { ok: true, version: now.version });
  assert.equal((await me.settled(now.id)).status, 'published');
  assert.equal(sent('/2/tweets'), 1);
  await me.call('PUT', `/queues/${X}`, { times: DAILY, zone: ZONE });
  const later = await make({ action: 'queue', text: 'Στην ουρά' }, niko);
  assert.deepEqual([later.status, later.want], ['pending', { action: 'queue', place: 'last' }]);
  const yes = await me.call('POST', `/posts/${later.id}/decide`, { ok: true, version: later.version });
  assert.deepEqual([yes.status, yes.at], ['queued', hours(1)[0]]);
});

test('its hour went by before anybody approved: it is not sent late by surprise', async () => {
  const niko = await join('needs');
  const p = await make({ action: 'schedule', at: soon(10) }, niko);
  const real = Date.now;
  Date.now = () => real() + 3 * 36e5;
  try {
    assert.match((await me.call('POST', `/posts/${p.id}/decide`, { ok: true, version: p.version }, 422)).error, /έχει περάσει/);
    assert.equal((await list('pending')).length, 1);
  } finally { Date.now = real; }
});

test('whoever may publish can ask for a second pair of eyes', async () => {
  const p = await make({ action: 'schedule', at: soon(30), approval: true });
  assert.equal(p.status, 'pending');
  const moved = await me.call('PUT', `/posts/${p.id}`, { ...p, at: soon(1500) }); // dragged to another day
  assert.equal(moved.status, 'pending');
  const draft = await me.call('PUT', `/posts/${p.id}`, { ...moved, action: 'draft' });
  assert.equal(draft.status, 'draft');
  assert.deepEqual([(await keys('ask/')).length, (await keys('drafts/')).length], [0, 1]);
});

test('a reader reads', async () => {
  const eva = await join('read', 'Εύα');
  const p = await make({ action: 'draft' });
  for (const path of ['/state', '/counts', '/posts?status=draft', `/posts/${p.id}`, `/live/feed?account=${FB}`]) await eva.call('GET', path);
  await eva.call('POST', '/posts', post(), 403);
  await eva.call('PUT', `/posts/${p.id}`, { ...p }, 403);
  await eva.call('DELETE', `/posts/${p.id}`, undefined, 403);
  await eva.call('PUT', '/marks', { account: FB, id: 'fb-901_1', done: true }, 403);
  await eva.call('POST', '/live/reply', { account: FB, id: 'fb-901_1', target: '901_1', text: 'γεια' }, 403);
  await eva.call('POST', '/board/tags', { name: 'x' }, 403);
});

/* ---------- the first comment ---------- */

test('the first comment follows the post, where the network allows one', async () => {
  const img = await me.upload(photo());
  const p = await me.settled((await make({ accounts: [FB, IG, LO, LI, X], media: [{ id: img.id }], comment: 'Ο χάρτης: https://petalia.example' })).id);
  assert.equal(p.status, 'published', JSON.stringify(p.results));
  assert.deepEqual([meta.db.posts[0].comments[0].message, meta.db.ig[0].comments[0].message], ['Ο χάρτης: https://petalia.example', 'Ο χάρτης: https://petalia.example']);
  assert.equal(linkedin.db.comments.at(-1).message.text, 'Ο χάρτης: https://petalia.example');
  assert.deepEqual([sent('/2/tweets'), linkedin.db.comments.length], [1, 2], 'nothing extra on X or on a personal profile');
  assert.ok(Object.values(p.results).every((r) => !r.note));
});

test('a first comment that fails does not send the post again', async () => {
  o.world.fail = (c, when) => (when === 'before' && c.method === 'POST' && c.path.endsWith('/comments') ? o.mock.json({ error: { message: 'Comments are off', code: 100 } }, 400) : null);
  const p = await me.settled((await make({ accounts: [FB], comment: 'Πρώτο' })).id);
  assert.equal(p.status, 'published');
  assert.match(p.results[FB].note, /το πρώτο σχόλιο δεν μπήκε.*Comments are off/);
  o.world.fail = (c, when) => (when === 'after' && c.method === 'POST' && c.path.endsWith('/comments') ? o.mock.lost() : null);
  const q = await me.settled((await make({ accounts: [FB], comment: 'Πρώτο' })).id);
  assert.match(q.results[FB].note, /δεν ήρθε επιβεβαίωση για το πρώτο σχόλιο/);
  assert.equal(sent('/feed'), 2);
});

test('a worker that dies at the first comment: the next one closes the post and says so', async () => {
  const { id } = await make({ action: 'schedule', at: soon(1), accounts: [FB], comment: 'Πρώτο' });
  await change(id, { due: Date.now() - 1000 });
  await new Promise((stopped) => { o.world.fail = (c, when) => (when === 'before' && c.path.endsWith('/comments') ? new Promise(() => { stopped(); }) : null); run(id, o.origin); });
  o.world.fail = null;
  await change(id, { lease: { ...(await raw(id)).lease, until: Date.now() - 1 } });
  assert.equal(await run(id, o.origin), true);
  const p = await me.call('GET', `/posts/${id}`);
  assert.equal(p.status, 'published');
  assert.match(p.results[FB].note, /δεν ήρθε επιβεβαίωση για το πρώτο σχόλιο/);
  assert.equal(sent('/feed'), 1);
});

/* ---------- what is set up once ---------- */

test('tags: named once, on posts and on messages, and gone everywhere when deleted', async () => {
  const a = await me.call('POST', '/board/tags', { name: '  Καλοκαίρι   2027 ', color: 'teal' });
  assert.deepEqual([a.name, a.color], ['Καλοκαίρι 2027', 'teal']);
  assert.match((await me.call('POST', '/board/tags', { name: 'καλοκαιρι 2027' }, 422)).error, /ήδη/);
  await me.call('POST', '/board/tags', { name: '  ' }, 422);
  const b = await me.call('POST', '/board/tags', { name: 'Παράπονο', color: '#ff0000' });
  assert.equal(b.color, 'violet', 'only colours that Orbit has');
  assert.equal((await me.call('PUT', `/board/tags/${b.id}`, { name: 'Παράπονα', color: 'red' })).name, 'Παράπονα');
  const p = await make({ action: 'draft', tags: [a.id, 'nothing', b.id] });
  assert.deepEqual(p.tags, [a.id, b.id]);
  assert.deepEqual((await me.call('PUT', `/posts/${p.id}/tags`, { tags: [b.id] })).tags, [b.id]);
  await me.call('PUT', '/marks', { items: [{ account: FB, id: 'fb-901_1' }, { account: LO, id: 'li-6001' }], tag: a.id });
  const inbox = async (account) => (await me.call('GET', `/live/inbox?account=${account}`)).items[0];
  assert.deepEqual([(await inbox(FB)).tags, (await inbox(LO)).tags], [[a.id], [a.id]]);
  await me.call('PUT', '/marks', { account: FB, id: 'fb-901_1', untag: a.id });
  assert.deepEqual((await inbox(FB)).tags, []);
  await me.call('PUT', '/marks', { account: FB, id: 'fb-901_1', tag: 'nothing' }, 422);
  await me.call('DELETE', `/board/tags/${a.id}`);
  assert.deepEqual((await board()).tags.map((t) => t.name), ['Παράπονα']);
  await me.call('PUT', `/board/tags/${a.id}`, { name: 'x' }, 404);
});

test('messages: many done at once, one kept for later', async () => {
  await me.call('PUT', '/marks', { items: [{ account: FB, id: 'fb-901_1' }, { account: IG, id: 'ig-1801_1' }], done: true });
  const inbox = async (account) => (await me.call('GET', `/live/inbox?account=${account}`)).items[0];
  assert.deepEqual([(await inbox(FB)).done, (await inbox(IG)).done, (await inbox(X)).done], [true, true, false]);
  await me.call('PUT', '/marks', { account: X, id: (await inbox(X)).id, saved: true });
  assert.deepEqual([(await inbox(X)).saved, (await inbox(X)).done], [true, false]);
  await me.call('PUT', '/marks', { items: [{ account: FB, id: 'a b' }], done: true }, 422);
  await me.call('PUT', '/marks', { items: [], done: true }, 422);
  await me.call('PUT', '/marks', { items: [{ account: 'nobody', id: 'a' }], done: true }, 404);
});

test('reviews are done with an answer, or by hand', async () => {
  const GB = 'gbp_4455667788';
  const items = async () => (await me.call('GET', `/live/reviews?account=${GB}`)).items;
  assert.deepEqual((await items()).map((i) => i.done), [false, true], 'the second has an answer');
  const [i, j] = await items();
  await me.call('PUT', '/marks', { account: GB, id: i.id, done: true });
  await me.call('PUT', '/marks', { account: GB, id: j.id, done: false });
  assert.deepEqual((await items()).map((r) => r.done), [true, false]);
});

test('saved replies, views and notes: made, changed, deleted', async () => {
  const kinds = { replies: [{ name: 'Ωράριο', text: 'Ανοιχτά 10:00 με 18:00.' }, { name: 'Ωράριο', text: 'Κλειστά τη Δευτέρα.' }], views: [{ name: 'Παράπονα', kinds: ['comment', 'other'], accounts: [FB], tags: [], done: false }, { name: 'Παράπονα', kinds: [], accounts: [], tags: [], done: true }], notes: [{ day: '2027-02-14', text: 'Βόλτα για δύο', color: 'pink' }, { day: '2027-02-15', text: 'Βόλτα για δύο', color: 'nothing' }] };
  for (const [kind, [first, second]] of Object.entries(kinds)) {
    const made = await me.call('POST', `/board/${kind}`, first);
    assert.match(made.id, /^[0-9a-f]{12}$/);
    await me.call('PUT', `/board/${kind}/${made.id}`, second);
    const kept = (await board())[kind];
    assert.equal(kept.length, 1);
    await me.call('DELETE', `/board/${kind}/${made.id}`);
    assert.deepEqual((await board())[kind], []);
    await me.call('PUT', `/board/${kind}/${made.id}`, second, 404);
  }
  await me.call('POST', '/board/notes', { day: '14/2', text: 'x' }, 422);
  await me.call('POST', '/board/replies', { name: 'x', text: ' ' }, 422);
  await me.call('POST', '/board/queues', { name: 'x' }, 404);
  await me.call('POST', '/board/constructor', { name: 'x' }, 404);
});

/* ---------- the team ---------- */

test('a link brings somebody in once, and their password is their own', async () => {
  const { member, link } = await me.call('POST', '/team', { name: 'Μαρία', email: ' Maria@Petalia.example ', role: 'full' });
  assert.deepEqual([member.email, member.joined, member.role], ['maria@petalia.example', false, 'full']);
  const token = link.split('#join-')[1];
  const enter = async (body) => { const c = new Client(o.origin); return { c, r: await c.raw('POST', '/api/login', { body }) }; };
  assert.equal((await enter({ email: 'maria@petalia.example', password: '' })).r.status, 403, 'not before the link');
  assert.equal((await enter({ invite: token, password: 'short' })).r.status, 422);
  assert.equal((await enter({ invite: `${token}x`, password: 'a long enough password' })).r.status, 403);
  const { c: maria, r } = await enter({ invite: token, password: 'a long enough password' });
  assert.equal(r.status, 200);
  assert.equal((await enter({ invite: token, password: 'another long password' })).r.status, 403, 'only once');
  assert.deepEqual((await maria.call('GET', '/state')).me, { id: member.id, name: 'Μαρία', role: 'full' });
  assert.equal((await enter({ email: 'MARIA@petalia.example', password: 'a long enough password' })).r.status, 200);
  assert.equal((await enter({ email: 'maria@petalia.example', password: 'wrong password!' })).r.status, 403);
  assert.equal((await enter({ email: 'nobody@petalia.example', password: 'a long enough password' })).r.status, 403);
  assert.equal((await enter({ email: 'maria@petalia.example', password: process.env.APP_PASSWORD })).r.status, 403, 'the owner’s password opens only for the owner');

  // What belongs to the owner.
  const seen = await maria.call('GET', '/state');
  assert.ok(!JSON.stringify(seen).includes('maria@') && !JSON.stringify(seen.apps).includes('hint') && !('contact' in seen.settings));
  for (const [method, path, body] of [['PUT', '/settings', { name: 'x' }], ['PUT', '/apps/x', {}], ['POST', '/team', {}], ['PUT', `/team/${member.id}`, { role: 'full' }], ['DELETE', `/accounts/${X}`], ['POST', '/connect/appstore', {}]]) await maria.call(method, path, body, 403);
  assert.equal((await maria.raw('GET', '/api/connect/x/start', { page: false })).headers.get('location'), '/#connect');

  // Another role holds from the next click.
  await me.call('PUT', `/team/${member.id}`, { role: 'read' });
  await maria.call('POST', '/posts', post({ action: 'draft' }), 403);
  await me.call('PUT', `/team/${member.id}`, { role: 'owner' }, 422);

  // A new password ends the other sessions, and the one that changed it goes on.
  const { c: phone } = await enter({ email: 'maria@petalia.example', password: 'a long enough password' });
  await maria.call('PUT', '/password', { old: 'nope', password: 'a different password' }, 422);
  await maria.call('PUT', '/password', { old: 'a long enough password', password: 'a different password' });
  await maria.call('GET', '/state');
  await phone.call('GET', '/state', undefined, 401);
  // So does leaving the team.
  await me.call('DELETE', `/team/${member.id}`);
  await maria.call('GET', '/state', undefined, 401);
  await me.call('PUT', '/password', { old: 'x', password: 'y' }, 422);
});

test('a link can be made again, and the old one stops', async () => {
  const { member, link } = await me.call('POST', '/team', { name: 'Μαρία', email: 'maria@petalia.example', role: 'read' });
  await me.call('POST', '/team', { name: 'Άλλη', email: 'maria@petalia.example', role: 'read' }, 422);
  await me.call('POST', '/team', { name: 'Άλλη', email: 'not an email', role: 'read' }, 422);
  await me.call('POST', '/team', { name: 'Άλλη', email: 'other@petalia.example', role: 'king' }, 422);
  const again = await me.call('POST', `/team/${member.id}/invite`, {});
  const enter = (l) => new Client(o.origin).raw('POST', '/api/login', { body: { invite: l.split('#join-')[1], password: 'a long enough password' } });
  assert.equal((await enter(link)).status, 403);
  const real = Date.now;
  Date.now = () => real() + 8 * 864e5;
  try { assert.equal((await enter(again.link)).status, 403, 'a week is enough'); } finally { Date.now = real; }
  assert.equal((await enter(again.link)).status, 200);
  assert.ok(!JSON.stringify(await get('team')).includes(again.link.split('.').at(-1)), 'the link is not kept');
});

test('a session cannot be given to somebody else', async () => {
  const niko = await join('read');
  const [until, nonce, id, signature] = niko.jar.orbit_session.split('.');
  for (const forged of [`${until}.${nonce}.owner.${signature}`, `${Number(until) + 999}.${nonce}.${id}.${signature}`, `${until}.${nonce}.${signature}`]) {
    const c = new Client(o.origin); c.jar = { orbit_session: forged };
    await c.call('GET', '/state', undefined, 401);
  }
});
