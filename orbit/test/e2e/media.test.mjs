// Pictures and videos, through the screen.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { meta } from '../mock/meta.mjs';
import { tiktok } from '../mock/tiktok.mjs';
import { file, hands } from './hands.mjs';
import { start } from './window.mjs';

let o, page, sheet, press, see, write, closed, uploaded, posts;
before(async () => { o = await start(); await o.me.connectAll(); page = await o.open('wide'); ({ sheet, press, see, write, closed, uploaded, posts } = hands(o, page)); });
after(() => o?.stop());

test('a video becomes a TikTok, a reel and a story', async () => {
  await write('Τρία πράγματα που ελέγχουμε πριν βγει ένα ποδήλατο από το συνεργείο.', 'TikTok', 'Facebook', 'Instagram');
  await sheet.locator('input[type=file]').setInputFiles(file('clip.mp4'));
  await uploaded(1);
  const box = (name) => sheet.locator('.opts', { has: page.getByRole('heading', { name, exact: true }) });
  await press('Reel', box('Facebook'));
  await press('Story', box('Instagram'));
  await press('Δημοσίευσε τώρα');
  await see('Διάλεξε ποιος θα βλέπει την ανάρτηση.', sheet);
  await see('Αποδέξου τη δήλωση μουσικής του TikTok.', sheet);
  const tik = box('TikTok');
  assert.equal(await tik.getByRole('checkbox', { checked: true }).count(), 0, 'TikTok wants nothing ticked beforehand');
  assert.deepEqual(await tik.getByRole('option').allTextContents(), ['Διάλεξε', 'Όλοι', 'Φίλοι', 'Μόνο εγώ'], 'what this account allows');
  await tik.getByRole('combobox').selectOption('PUBLIC_TO_EVERYONE');
  await tik.getByLabel('Σχόλια').check();
  await tik.getByLabel(/^Αποδέχομαι/).check();
  await press('Δημοσίευσε τώρα');
  await closed();
  await see('Δημοσιεύτηκε σε 3 λογαριασμούς.');
  const job = Object.values(tiktok.db.jobs).at(-1);
  assert.deepEqual([job.info.privacy_level, job.info.disable_comment, job.info.disable_duet, job.info.disable_stitch], ['PUBLIC_TO_EVERYONE', false, true, true]);
  assert.ok(meta.db.posts[0].reel);
  assert.equal(meta.db.ig[0].kind, 'STORIES');
  const [p] = (await posts()).filter((q) => q.text.startsWith('Τρία πράγματα'));
  assert.deepEqual([p.media[0].w, p.media[0].h, p.media[0].duration], [540, 960, 3]);
  const poster = await fetch(`${o.origin}${p.media[0].poster}`);
  assert.equal(poster.headers.get('content-type'), 'image/jpeg', 'a frame of it as its picture');
});

test('files are told apart by what they are', async () => {
  await write('', 'Facebook');
  const drop = sheet.locator('input[type=file]');
  await drop.setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  await see('Το «notes.pdf» δεν είναι εικόνα ή βίντεο.');
  await drop.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
  await see('Το «broken.png» δεν ανοίγει σε αυτόν τον browser.');
  await drop.setInputFiles([file('sale.jpg'), file('basket.jpg'), file('helmets.jpg')]);
  await uploaded(3);
  await sheet.getByRole('button', { name: 'Πιο πίσω' }).first().click();
  await sheet.getByRole('button', { name: /^Αφαίρεση/ }).nth(1).click();
  assert.equal(await sheet.locator('.shot').count(), 2);
  await press('Δημοσίευσε τώρα');
  await see('Δημοσιεύτηκε σε 1 λογαριασμό.');
  assert.equal(meta.db.posts[0].photos.length, 2);
});

test('the browser had nothing to complain about', () => assert.deepEqual(o.trouble, []));
