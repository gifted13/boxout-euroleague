import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { film, orbit, photo } from './client.mjs';
import { docs, get, keys, put } from '../lib/store.mjs';
import { run } from '../lib/publish.mjs';
import { dueNow } from '../lib/posts.mjs';
import { pieces } from '../lib/platforms/tiktok.mjs';
import { littleText } from '../lib/platforms/linkedin.mjs';
import { meta } from './mock/meta.mjs';
import { x } from './mock/x.mjs';
import { tiktok } from './mock/tiktok.mjs';
import { google } from './mock/google.mjs';
import { linkedin } from './mock/linkedin.mjs';

const FB = 'facebook_104400110022', IG = 'instagram_17841400000000001', X = 'x_1500000001', TT = 'tiktok_-000petalia', LI = 'linkedin_Dn4-aB', LO = 'linkedin_5555', GB = 'gbp_4455667788';
const ALL = [FB, IG, X, TT, LI, LO, GB];
const TIKTOK = { mode: 'direct', privacy: 'PUBLIC_TO_EVERYONE', comment: true, consent: true };
let o, me;
const soon = (minutes) => new Date(Math.ceil(Date.now() / 6e4) * 6e4 + minutes * 6e4).toISOString();
const post = (p) => ({ action: 'now', text: 'Νέα διαδρομή στην παραλία', texts: {}, accounts: [X], options: { tiktok: TIKTOK }, media: [], ...p });
const send = async (p) => me.settled((await me.call('POST', '/posts', post(p))).id);
const raw = (id) => get(`posts/${id}`);
const change = async (id, patch) => put(`posts/${id}`, { ...await raw(id), ...patch });
const sent = (path, method = 'POST') => o.world.calls.filter((c) => c.method === method && c.path.endsWith(path)).length;

before(async () => { o = await orbit(); me = o.me; await me.connectAll(); });
after(() => o.stop());
beforeEach(async () => {
  for (const p of ['posts/', 'cal/', 'drafts/', 'due/', 'used/', 'accounts', 'tokens/']) for (const k of await keys(p)) await docs().delete(k);
  o.mock.reset(); await me.connectAll(); o.world.calls.length = 0;
});

test('one post goes to every network, once to each', async () => {
  const img = await me.upload(photo());
  const p = await send({ accounts: ALL, media: [{ id: img.id, alt: 'Ποδήλατα στη σειρά' }], options: { tiktok: TIKTOK, gbp: { button: 'LEARN_MORE', link: 'https://petalia.example' } } });
  assert.equal(p.status, 'published', JSON.stringify(p.results));
  for (const a of ALL) assert.match(p.results[a].url, /^https:\/\//, a);
  assert.equal(p.results[FB].url, `https://www.facebook.com/petalia/posts/${p.results[FB].remoteId.split('_')[1]}`);
  assert.deepEqual([sent('/feed'), sent('/media_publish'), sent('/2/tweets'), sent('/content/init/'), sent('/rest/posts'), sent('/localPosts')], [1, 1, 1, 1, 2, 1]);
  assert.equal(Object.values(meta.db.photos)[0].alt, 'Ποδήλατα στη σειρά');
  assert.equal(meta.db.ig[0].alt, 'Ποδήλατα στη σειρά');
  assert.equal(google.db.posts[0].callToAction.url, 'https://petalia.example');
  assert.equal(google.db.posts[0].media[0].sourceUrl, `${o.origin}/m/${img.id}/file.jpg`);
  // What Orbit remembers is what the network's own list shows, so the calendar can match them.
  for (const a of [FB, IG, X, TT, LO, GB]) { const { items } = await me.call('GET', `/live/feed?account=${a}`); assert.ok(items.some((i) => i.remoteId === p.results[a].remoteId), a); }
  assert.deepEqual(await keys('due/'), []);
});

test('each network gets its own text and options', async () => {
  const p = await send({ accounts: [FB, X, LI], text: 'Κοινό κείμενο (δες το) https://petalia.example', texts: { x: 'Για το X' }, options: { linkedin: { visibility: 'CONNECTIONS' }, facebook: { format: 'post', surprise: '<x>' } } });
  assert.equal(p.status, 'published');
  assert.equal(meta.db.posts[0].message, 'Κοινό κείμενο (δες το) https://petalia.example');
  assert.equal(meta.db.posts[0].link, 'https://petalia.example');
  assert.equal(x.db.tweets[0].text, 'Για το X');
  assert.equal(linkedin.db.posts[0].commentary, 'Κοινό κείμενο \\(δες το\\) https://petalia.example');
  assert.equal(linkedin.db.posts[0].visibility, 'CONNECTIONS');
  assert.deepEqual(p.options.facebook, { format: 'post' }, 'only known options are kept');
});

test('several pictures become an album, a carousel, a gallery', async () => {
  const media = [];
  for (let k = 0; k < 3; k += 1) media.push({ id: (await me.upload(photo(50_000 + k, k + 3))).id, alt: '' });
  const p = await send({ accounts: [FB, IG, X, TT, LO], media });
  assert.equal(p.status, 'published', JSON.stringify(p.results));
  assert.equal(meta.db.posts[0].photos.length, 3);
  assert.equal(meta.db.ig[0].children.split(',').length, 3);
  assert.equal(x.db.tweets[0].media.length, 3);
  assert.equal(linkedin.db.posts[0].content.multiImage.images.length, 3);
  assert.deepEqual(Object.values(tiktok.db.jobs)[0].photos, media.map((m) => `${o.origin}/m/${m.id}/file.jpg`));
});

test('a video goes whole to every network that takes one', async () => {
  const size = 9 * 1048576 + 123;
  const v = await me.upload(film(size), 'video/mp4', { duration: 20 });
  const p = await send({ accounts: [FB, IG, X, TT, LI, LO], media: [{ id: v.id }] });
  assert.equal(p.status, 'published', JSON.stringify(p.results));
  assert.equal(Object.values(meta.db.videos)[0].got, size);
  assert.equal(Object.values(meta.db.boxes)[0].size, size);
  assert.equal(meta.db.ig[0].kind, 'REELS');
  assert.equal(Object.values(x.db.media)[0].got, size);
  assert.equal(Object.values(tiktok.db.jobs)[0].got, size);
  assert.ok(Object.values(linkedin.db.files).every((f) => f.got === size && f.final));
  assert.equal(linkedin.db.posts.length, 3, 'once on the page and once on the profile');
});

test('LinkedIn does not tell a profile when its file is ready, so the post asks', async () => {
  const [img, v] = [await me.upload(photo()), await me.upload(film(1048576), 'video/mp4')];
  assert.equal((await send({ accounts: [LI], media: [{ id: img.id }] })).status, 'published');
  assert.equal(o.world.calls.filter((c) => c.method === 'GET' && c.path.startsWith('/rest/images')).length, 0);
  assert.equal(sent('/rest/posts'), 1);
  assert.equal((await send({ accounts: [LI], media: [{ id: v.id }] })).status, 'published');
  assert.equal(sent('/rest/posts'), 4, 'turned down twice while the video was not ready');
  assert.equal(linkedin.db.posts.length, 3);
  linkedin.db.slow = Infinity;
  const p = await send({ accounts: [LI], media: [{ id: v.id }] });
  assert.equal(p.results[LI].status, 'failed');
  assert.match(p.results[LI].error, /άργησε να επεξεργαστεί/);
  assert.equal(linkedin.db.posts.length, 3);
});

test('reels, stories and TikTok drafts', async () => {
  const v = await me.upload(film(5 * 1048576), 'video/mp4', { duration: 15 });
  const p = await send({ accounts: [FB, IG, TT], media: [{ id: v.id }], options: { facebook: { format: 'reel' }, instagram: { format: 'story' }, tiktok: { mode: 'draft' } } });
  assert.equal(p.status, 'published', JSON.stringify(p.results));
  assert.ok(meta.db.posts[0].reel);
  assert.equal(meta.db.ig[0].kind, 'STORIES');
  assert.equal(p.results[TT].status, 'handed', 'a draft waits in the app');
  assert.equal(sent('/inbox/video/init/'), 1);
});

test('TikTok pieces follow its rules at every size', () => {
  const MB = 1048576;
  for (const size of [1, 4 * MB, 5 * MB - 1, 5 * MB, 63 * MB, 64 * MB, 64 * MB + 1, 95 * MB, 96 * MB, 128 * MB + 7, 200 * MB]) {
    const { chunk, count } = pieces(size);
    const last = size - chunk * (count - 1);
    assert.ok(count >= 1 && last > 0 && last <= 128 * MB, String(size));
    if (count > 1) assert.ok(chunk >= 5 * MB && chunk <= 64 * MB && last >= chunk && count === Math.floor(size / chunk), String(size));
    else assert.equal(chunk, size);
  }
});

test('LinkedIn text keeps hashtags and escapes the rest', () => {
  assert.equal(littleText('Γεια (όλοι) #Θεσσαλονίκη 100% _εδώ_ # μόνο'), 'Γεια \\(όλοι\\) #Θεσσαλονίκη 100% \\_εδώ\\_ \\# μόνο');
});

test('a scheduled post waits for its time and goes out once', async () => {
  const p = await me.call('POST', '/posts', post({ action: 'schedule', at: soon(30) }));
  assert.equal(p.status, 'scheduled');
  await o.tick();
  assert.equal(sent('/2/tweets'), 0);
  assert.deepEqual(await dueNow(), []);
  // Its time comes.
  const real = Date.now;
  Date.now = () => real() + 31 * 6e4;
  try {
    await Promise.all([o.tick(), o.tick(), o.tick()]); // the clock may strike twice
    assert.equal((await me.settled(p.id)).status, 'published');
    await o.tick();
  } finally { Date.now = real; }
  assert.equal(sent('/2/tweets'), 1);
  assert.deepEqual(await keys('due/'), []);
});

test('ten workers on one post publish it once', async () => {
  const p = await me.call('POST', '/posts', post({ action: 'schedule', at: soon(1) }));
  await change(p.id, { due: Date.now() - 1000 });
  const took = await Promise.all(Array.from({ length: 10 }, () => run(p.id, o.origin)));
  assert.equal(took.filter(Boolean).length, 1);
  assert.equal(sent('/2/tweets'), 1);
});

test('no answer after sending: Orbit does not send again by itself', async () => {
  o.world.fail = (c, when) => (when === 'after' && c.path === '/2/tweets' && c.method === 'POST' ? o.mock.lost() : null);
  const p = await send({ accounts: [X, FB] });
  assert.equal(p.status, 'unknown');
  assert.equal(p.results[X].status, 'unknown');
  assert.equal(p.results[FB].status, 'published');
  for (let k = 0; k < 3; k += 1) await o.tick();
  assert.equal(sent('/2/tweets'), 1);
  // The person looks at X, sees it there, and says so.
  const done = await me.call('POST', `/posts/${p.id}/confirm`, { account: X });
  assert.equal(done.status, 'published');
  await me.call('POST', `/posts/${p.id}/confirm`, { account: X }, 409);
  await me.call('POST', `/posts/${p.id}/retry`, { account: X }, 409);
});

test('no answer, and a person asks to send again', async () => {
  o.world.fail = (c, when) => (when === 'before' && c.path === '/2/tweets' && c.method === 'POST' ? o.mock.lost() : null);
  const p = await send({ accounts: [X, FB] });
  assert.equal(p.results[X].status, 'unknown');
  o.world.fail = null;
  await me.call('POST', `/posts/${p.id}/retry`, { account: X });
  const again = await me.settled(p.id);
  assert.equal(again.status, 'published');
  assert.equal(x.db.tweets.filter((t) => t.raw).length, 1);
  assert.equal(sent('/feed'), 1, 'Facebook was not touched again');
});

test('a server error on the last step also leaves it to the person', async () => {
  o.world.fail = (c, when) => (when === 'before' && c.path.endsWith('/feed') ? o.mock.json({ error: { message: 'An unknown error occurred', code: 1 } }, 500) : null);
  const p = await send({ accounts: [FB] });
  assert.equal(p.results[FB].status, 'unknown');
  assert.equal(sent('/feed'), 1);
});

test('a failure while preparing is tried again, and still goes out once', async () => {
  const img = await me.upload(photo());
  let left = 2;
  o.world.fail = (c, when) => { if (when === 'before' && c.path === '/2/media/upload' && left > 0) { left -= 1; return o.mock.json({ title: 'Service Unavailable' }, 503); } return null; };
  const p = await send({ media: [{ id: img.id }] });
  assert.equal(p.status, 'published', JSON.stringify(p.results));
  assert.equal(sent('/2/media/upload'), 3);
  assert.equal(sent('/2/tweets'), 1);
});

test('after three failures it stops and says why', async () => {
  const img = await me.upload(photo());
  o.world.fail = (c, when) => (when === 'before' && c.path === '/2/media/upload' ? o.mock.json({ title: 'Service Unavailable' }, 503) : null);
  const p = await send({ media: [{ id: img.id }], accounts: [X, FB] });
  assert.equal(p.status, 'partial');
  assert.match(p.results[X].error, /Το X έχει πρόβλημα/);
  assert.equal(sent('/2/media/upload'), 3);
  o.world.fail = null;
  await me.call('POST', `/posts/${p.id}/retry`, { account: X });
  assert.equal((await me.settled(p.id)).status, 'published');
  assert.equal(sent('/feed'), 1);
});

test('a clear refusal is shown in words and never repeated', async () => {
  x.db.credits = false;
  const p = await send({ accounts: [X] });
  assert.equal(p.status, 'failed');
  assert.match(p.results[X].error, /Τελείωσαν οι μονάδες/);
  assert.equal(sent('/2/tweets'), 1);
  tiktok.db.audited = false;
  const v = await me.upload(film(1048576), 'video/mp4');
  const t = await send({ accounts: [TT], media: [{ id: v.id }] });
  assert.match(t.results[TT].error, /δεν έχει ελέγξει ακόμη την εφαρμογή/);
  tiktok.db.audited = true; tiktok.db.reject = 'frame_rate_check_failed';
  const r = await send({ accounts: [TT], media: [{ id: v.id }] });
  assert.equal(r.results[TT].status, 'failed');
  assert.match(r.results[TT].error, /23 έως 60 καρέ/);
  meta.db.badVideo = true;
  const i = await send({ accounts: [IG], media: [{ id: v.id }] });
  assert.match(i.results[IG].error, /δεν δέχτηκε το αρχείο/);
  assert.equal(sent('/media_publish'), 0);
});

test('Instagram without an answer: the container says whether it went up', async () => {
  const img = await me.upload(photo());
  o.world.fail = (c, when) => (when === 'after' && c.path.endsWith('/media_publish') ? o.mock.lost() : null);
  const p = await send({ accounts: [IG], media: [{ id: img.id }] });
  assert.equal(p.status, 'published');
  assert.equal(p.results[IG].remoteId, meta.db.ig[0].id);
  o.world.fail = (c, when) => (when === 'before' && c.path.endsWith('/media_publish') ? o.mock.lost() : null);
  const q = await send({ accounts: [IG], media: [{ id: img.id }] });
  assert.equal(q.results[IG].status, 'unknown');
});

/** A worker that stops dead at a call: the call never answers and nothing after it runs. */
async function dies(at, p) {
  const { id } = await me.call('POST', '/posts', post({ action: 'schedule', at: soon(1), ...p }));
  await change(id, { due: Date.now() - 1000 });
  await new Promise((stopped) => {
    o.world.fail = (c, when) => (at(c, when) ? new Promise(() => { stopped(); }) : null);
    run(id, o.origin);
  });
  o.world.fail = null;
  return id;
}

test('a worker that dies while preparing: the next one goes on, once', async () => {
  const img = await me.upload(photo());
  const id = await dies((c, when) => when === 'before' && c.path === '/2/media/upload', { media: [{ id: img.id }] });
  assert.equal(await run(id, o.origin), false, 'the lease still holds');
  await change(id, { lease: { ...(await raw(id)).lease, until: Date.now() - 1 } });
  assert.equal(await run(id, o.origin), true);
  assert.equal((await me.call('GET', `/posts/${id}`)).status, 'published');
  assert.equal(sent('/2/tweets'), 1);
});

test('a worker that dies while sending: nobody sends again', async () => {
  const id = await dies((c, when) => when === 'after' && c.path === '/2/tweets', { accounts: [X, FB] });
  while ((await raw(id)).results[FB].status !== 'published') await new Promise((ok) => { setTimeout(ok, 20); });
  await change(id, { lease: { ...(await raw(id)).lease, until: Date.now() - 1 } });
  await run(id, o.origin);
  const p = await me.call('GET', `/posts/${id}`);
  assert.equal(p.results[X].status, 'unknown');
  assert.equal(p.results[FB].status, 'published');
  assert.equal(sent('/2/tweets'), 1);
  assert.equal(sent('/feed'), 1);
});

test('a worker that dies every time does not go on for ever', async () => {
  const img = await me.upload(photo());
  const id = await dies((c, when) => when === 'before' && c.path === '/2/media/upload', { media: [{ id: img.id }] });
  for (let k = 0; k < 5; k += 1) {
    const d = await raw(id);
    if (d.state === 'done') break;
    await change(id, { lease: { ...d.lease, until: Date.now() - 1 } });
    o.world.fail = (c, when) => (when === 'before' && c.path === '/2/media/upload' ? new Promise(() => {}) : null);
    await Promise.race([run(id, o.origin), new Promise((ok) => { setTimeout(ok, 120); })]);
  }
  const p = await me.call('GET', `/posts/${id}`);
  assert.equal(p.status, 'failed');
  assert.match(p.results[X].error, /σταμάτησε στη μέση/);
  assert.equal(sent('/2/tweets'), 0);
});

test('a slow worker that lost its lease does not send', async () => {
  const img = await me.upload(photo());
  let go;
  const { id } = await me.call('POST', '/posts', post({ action: 'schedule', at: soon(1), media: [{ id: img.id }] }));
  await change(id, { due: Date.now() - 1000 });
  let first = true;
  const held = new Promise((ok) => { o.world.fail = (c, when) => { if (first && when === 'before' && c.path === '/2/media/upload') { first = false; ok(); return new Promise((r) => { go = () => r(null); }); } return null; }; });
  const slow = run(id, o.origin);
  await held;
  await change(id, { lease: { ...(await raw(id)).lease, until: Date.now() - 1 } });
  assert.equal(await run(id, o.origin), true);
  assert.equal(sent('/2/tweets'), 1);
  go(); // the first one wakes up and goes on from where it was
  await slow;
  assert.equal(sent('/2/tweets'), 1);
  assert.equal((await me.call('GET', `/posts/${id}`)).status, 'published');
});

test('if Orbit cannot write "sending now", it does not send', async () => {
  const { id } = await me.call('POST', '/posts', post({ action: 'schedule', at: soon(1) }));
  await change(id, { due: Date.now() - 1000 });
  o.world.local = async (url, init) => (init?.method?.toLowerCase() === 'put' && url.pathname.includes(id) && String(init.body).includes('"committing"') ? new Response(null, { status: 412 }) : null);
  const w = run(id, o.origin);
  setTimeout(async () => { await change(id, { lease: { id: 'someone-else', until: Date.now() + 1e6 } }); o.world.local = null; }, 100);
  await w;
  assert.equal(sent('/2/tweets'), 0);
});

test('while a post is on its way it cannot change', async () => {
  let go;
  const held = new Promise((ok) => { o.world.fail = (c, when) => (when === 'before' && c.path === '/2/tweets' ? new Promise((r) => { ok(); go = () => r(null); }) : null); });
  const p = await me.call('POST', '/posts', post());
  await held;
  const seen = await me.call('GET', `/posts/${p.id}`);
  assert.equal(seen.status, 'publishing');
  assert.match((await me.call('PUT', `/posts/${p.id}`, { ...post({ action: 'schedule', at: soon(60) }), version: seen.version }, 409)).error, /έχει ήδη αρχίσει/);
  await me.call('DELETE', `/posts/${p.id}`, undefined, 409);
  go();
  assert.equal((await me.settled(p.id)).status, 'published');
});

test('two tabs: the second one is told that the post changed', async () => {
  const p = await me.call('POST', '/posts', post({ action: 'schedule', at: soon(60) }));
  const q = await me.call('PUT', `/posts/${p.id}`, { ...p, text: 'Από την πρώτη καρτέλα', version: p.version });
  assert.equal(q.status, 'scheduled', 'without an action it stays scheduled');
  assert.match((await me.call('PUT', `/posts/${p.id}`, { ...p, text: 'Από τη δεύτερη', version: p.version }, 409)).error, /άλλη καρτέλα/);
  const both = await Promise.allSettled(['α', 'β'].map((text) => me.call('PUT', `/posts/${p.id}`, { ...q, text, version: q.version })));
  assert.equal(both.filter((r) => r.status === 'fulfilled').length, 1);
});

test('the calendar finds posts by day, drafts apart, and nothing twice', async () => {
  const a = await me.call('POST', '/posts', post({ action: 'schedule', at: soon(60) }));
  const d = await me.call('POST', '/posts', post({ action: 'draft', text: '', accounts: [] }));
  const list = async () => (await me.call('GET', `/posts?from=${new Date(Date.now() - 864e5).toISOString()}&to=${new Date(Date.now() + 60 * 864e5).toISOString()}`)).items;
  assert.deepEqual((await list()).map((p) => p.id), [a.id]);
  assert.deepEqual((await me.call('GET', '/posts?status=draft')).items.map((p) => p.id), [d.id]);
  const moved = await me.call('PUT', `/posts/${a.id}`, { ...a, at: soon(40 * 1440) });
  assert.deepEqual((await list()).map((p) => p.at), [moved.at]);
  const done = await me.call('PUT', `/posts/${d.id}`, { ...post({ action: 'schedule', at: soon(90) }), version: d.version });
  assert.equal((await list()).length, 2);
  assert.deepEqual((await me.call('GET', '/posts?status=draft')).items, []);
  await me.call('DELETE', `/posts/${done.id}`);
  await me.call('DELETE', `/posts/${a.id}`);
  assert.deepEqual(await list(), []);
  for (const p of ['posts/', 'cal/', 'drafts/', 'due/', 'used/']) assert.deepEqual(await keys(p), [], p);
  await me.call('GET', `/posts/${a.id}`, undefined, 404);
});

test('a draft keeps its hour and still is not sent', async () => {
  const d = await me.call('POST', '/posts', post({ action: 'draft', at: soon(1) }));
  assert.ok(d.at);
  const real = Date.now;
  Date.now = () => real() + 3 * 36e5;
  try { assert.deepEqual(await dueNow(), []); } finally { Date.now = real; }
});

test('Orbit refuses what a network would refuse', async () => {
  const no = async (p) => (await me.call('POST', '/posts', post(p), 422)).error;
  assert.match(await no({ accounts: [] }), /τουλάχιστον έναν λογαριασμό/);
  assert.match(await no({ accounts: ['x_other'] }), /τουλάχιστον έναν λογαριασμό/);
  assert.match(await no({ accounts: [IG] }), /Instagram: Χρειάζεται εικόνα ή βίντεο/);
  assert.match(await no({ text: 'α'.repeat(281) }), /X: Το κείμενο ξεπερνά το όριο κατά 1 χαρακτήρα/);
  assert.match(await no({ action: 'schedule' }), /ημέρα και ώρα/);
  assert.match(await no({ action: 'schedule', at: '2020-01-01T10:00:00Z' }), /έχει περάσει/);
  assert.match(await no({ action: 'schedule', at: 'ποτέ' }), /ημέρα και ώρα/);
  assert.match(await no({ action: 'explode' }), /Άγνωστη ενέργεια/);
  await me.call('POST', '/posts', post({ media: [{ id: 'f'.repeat(32) }] }), 404);
  assert.equal(o.world.calls.length, 0);
});

test('a post of an account that was disconnected fails with a reason', async () => {
  const p = await me.call('POST', '/posts', post({ action: 'schedule', at: soon(1), accounts: [X, FB] }));
  await me.call('DELETE', `/accounts/${X}`);
  await change(p.id, { due: Date.now() - 1 });
  await run(p.id, o.origin);
  const q = await me.call('GET', `/posts/${p.id}`);
  assert.equal(q.status, 'partial');
  assert.match(q.results[X].error, /δεν είναι πια συνδεδεμένος/);
  await me.call('POST', `/posts/${p.id}/retry`, { account: X }, 422);
});

test('only Orbit itself can start the worker', async () => {
  const p = await me.call('POST', '/posts', post({ action: 'schedule', at: soon(1) }));
  await change(p.id, { due: Date.now() - 1 });
  const url = `${o.origin}/.netlify/functions/worker-background`;
  await fetch(url, { method: 'POST', body: JSON.stringify({ post: p.id }) });
  await fetch(url, { method: 'POST', body: JSON.stringify({ post: p.id }), headers: { 'x-orbit-at': String(Date.now()), 'x-orbit-sign': 'x'.repeat(43) } });
  await new Promise((ok) => { setTimeout(ok, 150); });
  assert.equal(sent('/2/tweets'), 0);
});
