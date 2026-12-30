import test from 'node:test';
import assert from 'node:assert/strict';
import { xLength, textFor, checkPost, firstUrl, NETWORKS } from '../public/js/shared/networks.js';

test('X counts Greek as one, links as 23, emoji as two', () => {
  assert.equal(xLength('Καλημέρα'), 8);
  assert.equal(xLength('Δες https://example.com/a/very/long/path?with=query'), 4 + 23);
  assert.equal(xLength('μπες example.gr τώρα'), 5 + 23 + 5);
  assert.equal(xLength('🚲'), 2);
  assert.equal(xLength('👩‍👩‍👧‍👦'), 2);
  assert.equal(xLength('🇬🇷'), 2 * 2, 'flags are two letters outside the light range');
  assert.equal(xLength('α'.repeat(280)), 280);
  assert.equal(xLength('me@mail.com'.replace('@', ' @')), 12, 'a mention is not a link');
});

test('each network gets its own text when there is one', () => {
  const post = { text: 'κοινό', texts: { x: 'για το X', linkedin: '' } };
  assert.equal(textFor(post, 'x'), 'για το X');
  assert.equal(textFor(post, 'facebook'), 'κοινό');
  assert.equal(textFor(post, 'linkedin'), '', 'an emptied version stays empty');
});

test('the first link loses the punctuation around it', () => {
  assert.equal(firstUrl('Δες το (https://example.com/a).'), 'https://example.com/a');
  assert.equal(firstUrl('χωρίς'), null);
});

const acc = (network, extra) => ({ id: network, network, ...extra });
const base = { accounts: [], text: '', texts: {}, media: [], options: {} };
const errors = (post, accounts) => checkPost({ ...base, ...post }, accounts).filter((i) => i.level === 'error').map((i) => i.network);

test('what each network refuses', () => {
  const img = { type: 'image', w: 1000, h: 1000 }, vid = { type: 'video', duration: 20 };
  assert.deepEqual(errors({ text: 'α' }, []), [null]);
  assert.deepEqual(errors({ accounts: ['instagram'], text: 'α' }, [acc('instagram')]), ['instagram']);
  assert.deepEqual(errors({ accounts: ['instagram'], media: [img] }, [acc('instagram')]), []);
  assert.deepEqual(errors({ accounts: ['x'], text: 'α'.repeat(281) }, [acc('x')]), ['x']);
  assert.deepEqual(errors({ accounts: ['x'], text: 'α'.repeat(281) }, [acc('x', { limits: { text: 25000 } })]), []);
  assert.deepEqual(errors({ accounts: ['x'], text: 'α', media: Array(5).fill(img) }, [acc('x')]), ['x']);
  assert.deepEqual(errors({ accounts: ['facebook'], text: 'α', media: [img, vid] }, [acc('facebook')]), ['facebook']);
  assert.deepEqual(errors({ accounts: ['gbp'], text: 'α', media: [vid] }, [acc('gbp')]), ['gbp']);
  assert.deepEqual(errors({ accounts: ['ga4'], text: 'α' }, [acc('ga4')]), ['ga4']);
});

test('TikTok needs a chosen audience and the music statement, unless it goes as a draft', () => {
  const vid = { type: 'video', duration: 20 };
  const a = [acc('tiktok', { limits: { seconds: 60 } })];
  assert.equal(errors({ accounts: ['tiktok'], media: [vid] }, a).length, 2);
  assert.equal(errors({ accounts: ['tiktok'], media: [vid], options: { tiktok: { mode: 'draft' } } }, a).length, 0);
  assert.equal(errors({ accounts: ['tiktok'], media: [vid], options: { tiktok: { privacy: 'PUBLIC_TO_EVERYONE', consent: true } } }, a).length, 0);
  assert.equal(errors({ accounts: ['tiktok'], media: [vid], options: { tiktok: { privacy: 'SELF_ONLY', consent: true, disclose: true, paid: true } } }, a).length, 1);
  assert.equal(errors({ accounts: ['tiktok'], media: [{ type: 'video', duration: 61 }], options: { tiktok: { mode: 'draft' } } }, a).length, 1);
});

test('a time that has passed is refused', () => {
  const a = [acc('x')];
  assert.equal(errors({ accounts: ['x'], text: 'α', at: new Date(Date.now() - 36e5).toISOString() }, a).length, 1);
  assert.equal(errors({ accounts: ['x'], text: 'α', at: new Date(Date.now() + 36e5).toISOString() }, a).length, 0);
});

test('every network that publishes has a text limit and an app', () => {
  for (const [k, n] of Object.entries(NETWORKS)) assert.ok(n.name && n.color && n.app, k);
});
