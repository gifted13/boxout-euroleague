import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Client, orbit } from './client.mjs';
import { cache, docs, get, keys, put } from '../lib/store.mjs';
import { METRICS } from '../public/js/shared/metrics.js';
import { meta } from './mock/meta.mjs';
import { x } from './mock/x.mjs';
import { google } from './mock/google.mjs';
import { linkedin } from './mock/linkedin.mjs';
import { versions } from '../lib/platforms/linkedin.mjs';
import { apple } from './mock/apple.mjs';

const FB = 'facebook_104400110022', IG = 'instagram_17841400000000001', X = 'x_1500000001', TT = 'tiktok_-000petalia', LO = 'linkedin_5555', GB = 'gbp_4455667788', GA = 'ga4_321', AS = 'appstore_6400000001', GP = 'play_com.example.petalia';
let o, me;
const live = (kind, account, more = '') => me.call('GET', `/live/${kind}?account=${account}${more}`);
const asked = () => o.world.calls.length;

before(async () => { o = await orbit(); me = o.me; await me.connectAll(); });
after(() => o.stop());
beforeEach(async () => {
  for (const k of await keys('', cache())) await cache().delete(k);
  for (const p of ['marks/', 'accounts', 'tokens/']) for (const k of await keys(p)) await docs().delete(k);
  o.mock.reset(); await me.connectAll(); o.world.calls.length = 0;
});

test('every number on the screen is a number the platform sent', async () => {
  const wants = [...[FB, IG, X, TT, LO, GB].map((a) => ['feed', a]), ...[FB, IG, X, TT, LO, GB, GA].map((a) => ['insights', a, '&days=28']), ...[FB, GB, AS, GP].map((a) => ['reviews', a])];
  for (const [kind, account, more] of wants) {
    o.world.calls.length = 0;
    const data = await live(kind, account, more);
    // Numbers and numeric strings, as they came. A missing day of Google's is a zero, by its own rules.
    const said = new Set(['0', ...o.world.calls.flatMap((c) => c.said.match(/-?\d+(?:\.\d+)?/g) || [])]);
    const shown = [...(data.tiles || []).map((t) => [t.key, t.value]), ...(data.series || []).flatMap((s) => s.points.map((p) => [s.key, p[1]])), ...(data.tables || []).flatMap((t) => t.rows.flatMap((r) => r.slice(1).map((v) => [t.key, v]))),
      ...(kind === 'feed' ? data.items.flatMap((i) => i.metrics.map((m) => [m.key, m.value])) : []), ...(kind === 'reviews' ? [['average', data.summary.average], ['count', data.summary.count], ...data.items.map((i) => ['stars', i.stars])].filter(([, v]) => v !== null && v !== undefined) : [])];
    // Google's posts carry no numbers, and Facebook's recommendations no stars.
    assert.ok(shown.length || `${kind} ${account}` === `feed ${GB}` || `${kind} ${account}` === `reviews ${FB}`, `${kind} ${account} shows numbers`);
    for (const [name, v] of shown) assert.ok(said.has(String(v)), `${kind} ${account}: ${name} = ${v} did not come from the platform`);
    for (const [name] of shown) if (kind !== 'reviews' && !(data.tables || []).some((t) => t.key === name)) assert.ok(METRICS[name], `${name} has a name in Greek`);
  }
});

test('posts keep text, picture, link and time', async () => {
  for (const a of [FB, IG, X, TT, LO]) {
    const { items, fetchedAt } = await live('feed', a);
    assert.ok(Date.parse(fetchedAt) > Date.now() - 5000);
    for (const i of items) {
      assert.equal(i.account, a);
      assert.match(i.id, /^[\w.:~-]+$/);
      assert.ok(i.text && Date.parse(i.at) && /^https:\/\//.test(i.url), JSON.stringify(i));
      assert.ok(i.metrics.length, `${a} has metrics`);
    }
  }
  assert.equal((await live('feed', X)).items[0].text, 'Σε όποιον βρήκε ένα κίτρινο κράνος στην Τσιμισκή: σε περιμένει καφές στο κατάστημα. https://petalia.example/', 'the real link, not t.co');
  const li = (await live('feed', LO)).items[0];
  assert.equal(li.text, 'Νέες βάσεις ποδηλάτων σε έξι σχολεία. Μαζί με τον δήμο #Θεσσαλονίκη');
  assert.match(li.media[0].url, /basket\.svg$/);
});

test('one refused number does not hide the rest', async () => {
  // Facebook retires a metric.
  o.world.fail = (c, when) => (when === 'before' && (c.q.fields || '').includes('insights.metric') || (when === 'before' && c.q.metric === 'page_views_total') ? o.mock.json({ error: { message: '(#100) The value must be a valid insights metric', code: 100 } }, 400) : null);
  const f = await live('feed', FB);
  assert.equal(f.items.length, 2);
  assert.ok(f.items[0].metrics.some((m) => m.key === 'reactions'));
  const r = await live('insights', FB, '&days=28');
  assert.ok(!r.tiles.some((t) => t.key === 'page_views_total') && r.tiles.length > 3);
});

test('an answer is kept for a few minutes, and refreshed when asked', async () => {
  await live('feed', FB);
  const n = asked();
  await live('feed', FB);
  assert.equal(asked(), n, 'the second time nobody was asked');
  await live('feed', FB, '&fresh=1');
  assert.ok(asked() > n);
  for (const [account, minutes] of [[FB, 5], [LO, 30], [X, 60]]) {
    await live('feed', account);
    const doc = await get(`feed/${account}`, cache());
    const again = async (age) => { await put(`feed/${account}`, { ...doc, at: Date.now() - age * 6e4 }, cache()); const before = asked(); await live('feed', account); return asked() > before; };
    assert.equal(await again(minutes - 1), false, `${account} within ${minutes}`);
    assert.equal(await again(minutes + 1), true, `${account} after ${minutes}`);
  }
});

test('a new connection does not show what the old one saw', async () => {
  await live('feed', FB);
  await me.connect('facebook');
  const n = asked();
  await live('feed', FB);
  assert.ok(asked() > n);
});

test('comments of every network, without the ones the account wrote itself', async () => {
  const fb = (await live('inbox', FB)).items;
  assert.deepEqual(fb.map((m) => [m.id, m.author.name, m.done, m.canReply]), [['fb-901_1', 'Στέλιος Μάνος', false, true]]);
  assert.equal(fb[0].parent.text, 'Το συνεργείο μένει ανοιχτό και το Σάββατο, 10:00 με 15:00.');
  assert.deepEqual((await live('inbox', IG)).items.map((m) => m.author.name), ['elena.kom']);
  const m = (await live('inbox', X)).items[0];
  assert.equal(m.author.name, 'Ορέστης');
  assert.match(m.parent.text, /κίτρινο κράνος/);
  assert.equal((await live('inbox', LO)).items[0].text, 'Πότε θα έρθετε και στα δυτικά;');
});

test('a reply reaches the platform and the message is done', async () => {
  for (const [a, seen] of [[FB, () => meta.db.posts[0].comments[0].replies[0]?.message], [IG, () => meta.db.ig[0].comments[0].replies[0]?.text], [X, () => x.db.replies[0]?.text], [LO, () => linkedin.db.comments[0].answers?.[0]]]) {
    const m = (await live('inbox', a)).items[0];
    const n = asked();
    const { reply } = await me.call('POST', '/live/reply', { account: a, id: m.id, target: m.target, text: '  Ναι, αύριο το πρωί!  ' });
    assert.equal(seen(), 'Ναι, αύριο το πρωί!', a);
    assert.equal(reply.mine, true);
    assert.equal(asked(), n + 1, 'one call and no refetch');
    const now = (await live('inbox', a)).items[0];
    assert.equal(asked(), n + 1);
    assert.equal(now.done, true);
    assert.deepEqual(now.replies.map((r) => r.text), ['Ναι, αύριο το πρωί!']);
  }
  await me.call('POST', '/live/reply', { account: FB, id: 'fb-901_1', target: '901_1', text: '   ' }, 422);
  await me.call('POST', '/live/reply', { account: TT, id: 'a', target: 'a', text: 'γεια' }, 422);
});

test('done and open again, and a new answer from the other side opens it by itself', async () => {
  const id = 'fb-901_1', first = async (fresh = '') => (await live('inbox', FB, fresh)).items[0];
  await me.call('PUT', '/marks', { account: FB, id, done: true });
  assert.equal((await first()).done, true);
  await me.call('PUT', '/marks', { account: FB, id, done: false });
  assert.equal((await first()).done, false);
  const m = await first();
  await me.call('POST', '/live/reply', { account: FB, id, target: m.target, text: 'Ναι' });
  assert.equal((await first('&fresh=1')).done, true, 'answered');
  await me.call('PUT', '/marks', { account: FB, id, done: false });
  assert.equal((await first('&fresh=1')).done, false, 'opened again on purpose');
  await me.call('PUT', '/marks', { account: FB, id, done: true });
  meta.db.posts[0].comments[0].replies.push({ id: 'r9', message: 'Και το απόγευμα;', created_time: new Date(Date.now() + 1000).toISOString(), from: { id: 'u1', name: 'Στέλιος Μάνος' } });
  assert.equal((await first('&fresh=1')).done, false, 'they wrote again');
  await me.call('PUT', '/marks', { account: FB, id: 'x'.repeat(400), done: true }, 422);
  await me.call('PUT', '/marks', { account: 'nobody', id, done: true }, 404);
});

test('a mark lasts as long as the connection, up to the two thousand newest', async () => {
  const long = Date.now() - 400 * 864e5;
  await put(`marks/${FB}`, { done: { 'fb-901_1': Date.now() - 36e5, ...Object.fromEntries(Array.from({ length: 2100 }, (_, k) => [`old-${k}`, long - k])) }, open: {} });
  await me.call('PUT', '/marks', { account: FB, id: 'fb-900_1', done: true });
  const { done } = await get(`marks/${FB}`);
  assert.ok(done['fb-900_1'] && done['fb-901_1'] && done['old-0'], 'a quiet page keeps what it finished long ago');
  assert.ok(!done['old-2099'] && Object.keys(done).length === 2001);
  await me.call('DELETE', `/accounts/${FB}`);
  assert.equal(await get(`marks/${FB}`), null);
});

test('a message is handed to somebody of the team, and taken back', async () => {
  const first = async () => (await live('inbox', FB)).items[0], id = 'fb-901_1';
  const maria = await me.bring('Μαρία', 'needs'), guest = await me.bring('Πέτρος', 'read');
  assert.equal((await first()).task, null);
  await me.call('PUT', '/marks', { account: FB, id, task: { to: maria.id, note: '  Πόσα ποδήλατα\n πάνε τη Δευτέρα;  ' } });
  const { task } = await first();
  assert.deepEqual([task.to, task.by, task.note], [maria.id, 'owner', 'Πόσα ποδήλατα πάνε τη Δευτέρα;']);
  assert.ok(Date.parse(task.at) > Date.now() - 5000);
  await maria.call('PUT', '/marks', { items: [{ account: FB, id }, { account: GB, id: 'gb-1' }], task: { to: 'owner' } });
  assert.deepEqual([(await first()).task.to, (await first()).task.by, (await get(`marks/${GB}`)).tasks['gb-1'].to], ['owner', maria.id, 'owner']);
  await me.call('PUT', '/marks', { account: FB, id, done: true });
  assert.equal((await first()).task.to, 'owner', 'finishing it does not forget who did it');
  await me.call('PUT', '/marks', { account: FB, id, task: null });
  assert.equal((await first()).task, null);
  for (const to of ['nobody', guest.id, undefined]) await me.call('PUT', '/marks', { account: FB, id, task: { to } }, 422);
  await guest.call('PUT', '/marks', { account: FB, id, task: { to: 'owner' } }, 403);
});

test('a comment is liked, hidden and deleted where the network allows it', async () => {
  const ask = (account, id, act, on, status) => me.call('POST', '/live/act', { account, id, act, on }, status), first = async (a) => (await live('inbox', a)).items[0];
  const said = () => meta.db.posts[0].comments[0], pic = () => meta.db.ig[0].comments[0];
  assert.deepEqual([(await first(FB)).acts, (await first(IG)).acts, (await first(X)).acts], [['like', 'hide', 'delete'], ['hide', 'delete'], undefined]);
  for (const on of [true, false]) {
    await ask(FB, 'fb-901_1', 'like', on);
    await ask(FB, 'fb-901_1', 'hide', on);
    await ask(IG, 'ig-1801_1', 'hide', on);
    assert.deepEqual([said().user_likes, said().is_hidden, pic().hidden], [on, on, on]);
    const m = await first(FB);
    assert.deepEqual([m.liked, m.hidden, (await first(IG)).hidden], [on, on, on]);
  }
  const n = asked();
  await ask(IG, 'ig-1801_1', 'like', true, 422);
  await ask(FB, 'fb-901_1', 'burn', true, 422);
  await ask(FB, 'fb-104400110022_901', 'delete', true, 404); // a post is not a comment of the inbox
  assert.equal(asked(), n, 'nobody was bothered');
  await ask(X, (await first(X)).id, 'delete', true, 422);
  await (await me.bring('Νικόλας', 'needs')).call('POST', '/live/act', { account: FB, id: 'fb-901_1', act: 'delete' }, 403);
  for (const [a, id] of [[FB, 'fb-901_1'], [IG, 'ig-1801_1']]) { await ask(a, id, 'delete'); assert.deepEqual((await live('inbox', a)).items, []); }
  assert.deepEqual([meta.db.posts[0].comments.map((c) => c.id), meta.db.ig[0].comments], [['901_2'], []], 'only the account\'s own one is left');
});

test('no answer to a reply: the person is told to look first', async () => {
  o.world.fail = (c, when) => (when === 'after' && c.path.endsWith('/comments') && c.method === 'POST' ? o.mock.lost() : null);
  const e = await me.call('POST', '/live/reply', { account: FB, id: 'fb-901_1', target: '901_1', text: 'Ναι' }, 502);
  assert.match(e.error, /Κοίτα αν ανέβηκε/);
  assert.equal((await live('inbox', FB)).items[0].replies.length, 1, 'it had');
});

test('Google Business reviews: read, answer, change, delete', async () => {
  const r = await live('reviews', GB);
  assert.deepEqual([r.summary.average, r.summary.count], [4.6, 318]);
  assert.deepEqual(r.items.map((i) => [i.stars, i.reply?.text ?? null]), [[5, null], [4, 'Ευχαριστούμε πολύ, Κώστα!']]);
  const [i] = r.items;
  const { reply } = await me.call('PUT', '/live/review', { account: GB, id: i.id, target: i.target, text: 'Σας περιμένουμε ξανά!' });
  assert.equal(reply.state, 'pending', 'Google reads it first');
  assert.equal(google.db.reviews[0].reply.comment, 'Σας περιμένουμε ξανά!');
  assert.equal((await live('reviews', GB)).items[0].reply.text, 'Σας περιμένουμε ξανά!');
  await me.call('DELETE', `/live/review?account=${GB}&id=${i.id}&target=${encodeURIComponent(i.target)}&reply=`);
  assert.equal(google.db.reviews[0].reply, undefined);
  assert.equal((await live('reviews', GB)).items[0].reply, null);
  await me.call('PUT', '/live/review', { account: GB, id: i.id, target: i.target, text: 'α'.repeat(4001) }, 422);
});

test('a project without the new reviews API still works through the old one', async () => {
  google.db.newReviews = false;
  const r = await live('reviews', GB);
  assert.deepEqual([r.summary.average, r.summary.count, r.items[0].stars], [4.6, 318, 5]);
  const [i] = r.items;
  await me.call('PUT', '/live/review', { account: GB, id: i.id, target: i.target, text: 'Ευχαριστούμε!' });
  assert.equal(google.db.reviews[0].reply.comment, 'Ευχαριστούμε!');
});

test('App Store and Google Play reviews', async () => {
  const r = await live('reviews', AS);
  assert.deepEqual([r.summary.average, r.summary.count, r.summary.note], [4.4, 902, 'Στο App Store Ελλάδας']);
  const [i] = r.items;
  assert.deepEqual([i.title, i.stars, i.territory, i.author], ['Με βγάζει συνέχεια', 2, 'Ελλάδα', 'mariosk_']);
  const { reply } = await me.call('PUT', '/live/review', { account: AS, id: i.id, target: i.target, text: 'Διορθώθηκε στην 4.2.1.' });
  assert.equal(reply.state, 'pending');
  await me.call('DELETE', `/live/review?account=${AS}&id=${i.id}&target=${i.target}&reply=${reply.id}`);
  assert.deepEqual(apple.db.replies, {});

  const p = await live('reviews', GP);
  assert.equal(p.summary.average, null, 'Orbit does not make up an average');
  assert.deepEqual([p.items[0].title, p.items[0].text, p.items[0].version], ['Αργεί ο χάρτης', 'Καλή εφαρμογή, αλλά ο χάρτης αργεί να φορτώσει με δεδομένα κινητού.', '4.2.0']);
  await me.call('PUT', '/live/review', { account: GP, id: p.items[0].id, target: p.items[0].target, text: 'α'.repeat(351) }, 422);
  await me.call('PUT', '/live/review', { account: GP, id: p.items[0].id, target: p.items[0].target, text: 'Το φτιάχνουμε.' });
  assert.equal(google.db.play[0].reply, 'Το φτιάχνουμε.');
  await me.call('DELETE', `/live/review?account=${GP}&id=${p.items[0].id}&target=${encodeURIComponent(p.items[0].target)}&reply=`, undefined, 422);
});

test('Facebook recommendations: answer, change the answer, delete it', async () => {
  const one = async (fresh = '') => (await live('reviews', FB, fresh)).items[0];
  const i = await one();
  assert.deepEqual([i.recommends, i.stars, i.author], [true, undefined, 'Βάσω Τερζή']);
  const { reply } = await me.call('PUT', '/live/review', { account: FB, id: i.id, target: i.target, text: 'Ευχαριστούμε!' });
  assert.equal((await one('&fresh=1')).reply.text, 'Ευχαριστούμε!');
  await me.call('PUT', '/live/review', { account: FB, id: i.id, target: i.target, reply: reply.id, text: 'Ευχαριστούμε πολύ!' });
  const now = await one('&fresh=1');
  assert.equal(now.reply.text, 'Ευχαριστούμε πολύ!');
  await me.call('DELETE', `/live/review?account=${FB}&id=${i.id}&target=${i.target}&reply=${now.reply.id}`);
  assert.equal((await one('&fresh=1')).reply, null);
});

test('reports ask the platform for the period, and only for periods it has', async () => {
  const g = await live('insights', GA, '&days=7');
  assert.deepEqual(g.tables.map((t) => t.title), ['Κανάλια', 'Πηγές', 'Σελίδες και οθόνες', 'Χώρες']);
  assert.equal(o.world.calls.find((c) => c.path.endsWith(':batchRunReports')).body.requests[0].dateRanges[0].startDate, '7daysAgo');
  assert.equal(g.series[0].points.length, 7);
  await live('insights', GA, '&days=5000');
  assert.equal(o.world.calls.findLast((c) => c.path.endsWith(':batchRunReports')).body.requests[0].dateRanges[0].startDate, '7daysAgo');
  const b = await live('insights', GB, '&days=28');
  assert.deepEqual(b.tiles, [], 'Google gives days here, so Orbit adds nothing up');
  assert.equal(b.series[0].points.length, 25, 'the last days are not ready yet');
  assert.equal((await live('insights', IG, '&days=7')).series[0].points.length, 7);
});

test('what an account does not have is refused, not guessed', async () => {
  await me.call('GET', `/live/insights?account=${AS}`, undefined, 422);
  await me.call('GET', `/live/feed?account=${GA}`, undefined, 422);
  await me.call('GET', '/live/inbox?account=linkedin_Dn4-aB', undefined, 422);
  await me.call('GET', '/live/feed?account=../../x', undefined, 404);
  await me.call('GET', '/live/nothing?account=x', undefined, 404);
  const c = await live('creator', TT);
  assert.deepEqual(c.privacy, ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'SELF_ONLY']);
  await me.call('GET', `/live/creator?account=${X}`, undefined, 422);
});

test('an old version of LinkedIn’s API is replaced by one that works', async () => {
  const [now, ...others] = versions();
  assert.ok(others.length >= 2 && [now, ...others].every((v) => /^20\d\d(0[1-9]|1[0-2])$/.test(v)));
  for (const v of [...others, now]) {
    linkedin.db.version = v;
    assert.equal((await live('feed', LO, '&fresh=1')).items.length, 1, v);
  }
  // Long after the one Orbit was made with is gone, it tries what LinkedIn has brought out since.
  const real = Date.now;
  Date.now = () => real() + 900 * 864e5;
  try { assert.equal(versions().filter((v) => v > now).length, 3); } finally { Date.now = real; }
});

test('nobody outside gets data', async () => {
  const guest = new Client(o.origin);
  for (const p of [`/live/feed?account=${FB}`, '/state', '/posts?status=draft']) assert.equal((await guest.raw('GET', `/api${p}`)).status, 401);
});
