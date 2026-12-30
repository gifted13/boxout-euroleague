// Drafts, the schedule and the calendar, through the screen.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { meta } from '../mock/meta.mjs';
import { file, hands } from './hands.mjs';
import { start } from './window.mjs';

let o, page, sheet, press, see, go, write, closed, posts;
before(async () => { o = await start(); await o.me.connectAll(); page = await o.open('wide'); ({ sheet, press, see, go, write, closed, posts } = hands(o, page)); });
after(() => o?.stop());

test('leaving halfway offers to keep the text', async () => {
  await write('Ιδέα: ποιο ποδήλατο ταιριάζει σε κάθε γειτονιά', 'Facebook');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Να κρατηθεί ό,τι έγραψες;' }).waitFor();
  await press('Συνέχισε να γράφεις');
  assert.equal(await sheet.getByLabel('Κείμενο', { exact: true }).inputValue(), 'Ιδέα: ποιο ποδήλατο ταιριάζει σε κάθε γειτονιά');
  await page.keyboard.press('Escape');
  await press('Κράτα το στα πρόχειρα');
  await closed();
  await go('schedule');
  await press('Πρόχειρα');
  await page.locator('.slot', { hasText: 'Ιδέα: ποιο ποδήλατο' }).click();
  await press('Επεξεργασία', sheet);
  await press('Αργότερα', sheet);
  await sheet.getByLabel('Ημέρα').selectOption({ index: 3 });
  await sheet.getByLabel('Ώρα').selectOption('9');
  await sheet.getByLabel('Λεπτά').selectOption('30');
  await press('Προγραμμάτισε', sheet);
  await see('Μπήκε στο πρόγραμμα:');
  await page.getByRole('heading', { name: 'Κανένα πρόχειρο' }).waitFor();
  const [p] = (await posts()).filter((q) => q.status === 'scheduled');
  const at = new Date(p.at).toLocaleString('sv', { timeZone: 'Europe/Athens' });
  assert.match(at, / 09:30:00$/, 'the hour is the one on the screen, wherever the server is');
  assert.equal(Math.round((new Date(at.slice(0, 10)) - new Date(new Date().toLocaleDateString('sv', { timeZone: 'Europe/Athens' }))) / 864e5), 3);
});

test('dragging a post in the calendar moves it, and the move can be undone', async () => {
  await page.setViewportSize({ width: 1280, height: 1300 }); // the whole month, so that nothing scrolls during the drag
  await press('Εβδομάδα');
  await page.locator('.wk').first().waitFor();
  await press('Μήνας');
  // The post may be in the next month, on the first page or on both.
  if (!await page.locator('.slip[draggable=true]').first().waitFor({ timeout: 1500 }).then(() => true, () => false)) { await press('Επόμενο'); await page.locator('.slip[draggable=true]').first().waitFor(); }
  const slip = page.locator('.slip[draggable=true]').first();
  const from = page.locator('.day', { has: page.locator('.slip[draggable=true]') }).first();
  const before = (await posts()).find((q) => q.status === 'scheduled').at;
  const days = await page.locator('.day').all();
  const k = (await Promise.all(days.map((d) => d.locator('.slip[draggable=true]').count()))).findIndex(Boolean);
  const to = days[k + 1] || days[k - 1], step = days[k + 1] ? 1 : -1;
  await slip.dragTo(to);
  await see('Μεταφέρθηκε:');
  const moved = (await posts()).find((q) => q.status === 'scheduled').at;
  assert.equal(Math.round((new Date(moved) - new Date(before)) / 36e5 / 24), step);
  await to.locator('.slip[draggable=true]').waitFor();
  await press('Αναίρεση');
  await from.locator('.slip[draggable=true]').waitFor();
  await page.waitForFunction(() => !document.querySelector('.toast button'));
  for (let n = 0; n < 40 && (await posts()).find((q) => q.status === 'scheduled').at !== before; n += 1) await page.waitForTimeout(50);
  assert.equal((await posts()).find((q) => q.status === 'scheduled').at, before);
});

test('a scheduled post goes out when its time comes, and an open screen notices', async () => {
  const at = new Date(Math.ceil(Date.now() / 6e4) * 6e4 + 10 * 6e4).toISOString();
  const p = await o.me.call('POST', '/posts', { action: 'schedule', at, text: 'Στην ώρα της', accounts: ['facebook_104400110022'] });
  const other = await o.open('wide', { route: 'schedule' });
  await other.clock.install({ time: new Date() });
  await other.reload();
  await other.getByRole('button', { name: 'Λίστα', exact: true }).click();
  const slot = other.locator('.slot', { hasText: 'Στην ώρα της' });
  await slot.getByText('Προγραμματισμένη').waitFor();
  const real = Date.now, gap = new Date(at) - real() + 1000;
  Date.now = () => real() + gap;
  try { await o.tick(); await o.me.settled(p.id); } finally { Date.now = real; }
  assert.equal(meta.db.posts.filter((q) => q.message === 'Στην ώρα της').length, 1);
  await other.clock.fastForward(gap + 60_000);
  await slot.getByText('Δημοσιεύτηκε').waitFor();
  await other.close();
});

test('a copy can be changed and scheduled, and a scheduled post removed', async () => {
  const { id } = await o.me.upload(await readFile(file('promenade.jpg')));
  await o.me.settled((await o.me.call('POST', '/posts', { action: 'now', text: 'Ηλιοβασίλεμα από τη σέλα.', accounts: ['facebook_104400110022'], media: [{ id }] })).id);
  await go('today');
  await page.reload();
  await page.locator('.sky .slot', { hasText: 'Ηλιοβασίλεμα' }).click();
  await press('Αντίγραφο', sheet);
  await sheet.getByRole('heading', { name: 'Νέα ανάρτηση' }).waitFor();
  assert.equal(await sheet.locator('.shot').count(), 1, 'with its picture');
  await sheet.getByLabel('Κείμενο', { exact: true }).fill('Ξανά, αλλά αύριο.');
  await press('Αργότερα', sheet);
  await sheet.getByLabel('Ημέρα').selectOption({ index: 1 });
  await press('Προγραμμάτισε', sheet);
  await closed();
  await go('schedule');
  await press('Λίστα');
  await page.locator('.slot', { hasText: 'Ξανά, αλλά αύριο.' }).click();
  await press('Διαγραφή', sheet);
  await page.getByRole('dialog', { name: 'Διαγραφή της ανάρτησης;' }).getByRole('button', { name: 'Διαγραφή' }).click();
  await see('Διαγράφηκε.');
  await page.locator('.slot', { hasText: 'Ξανά, αλλά αύριο.' }).waitFor({ state: 'detached' });
  assert.ok(!(await posts()).some((q) => q.text === 'Ξανά, αλλά αύριο.'));
});

test('the browser had nothing to complain about', () => assert.deepEqual(o.trouble, []));
