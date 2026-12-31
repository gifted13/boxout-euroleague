// Drafts, the schedule and the calendar, through the screen.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { meta } from '../mock/meta.mjs';
import { file, hands } from './hands.mjs';
import { start } from './window.mjs';

const FB = 'facebook_104400110022';
let o, page, sheet, press, see, card, go, write, when, closed, posts, until;
before(async () => { o = await start(); await o.me.connectAll(); page = await o.open('wide'); ({ sheet, press, see, card, go, write, when, closed, posts, until } = hands(o, page)); });
after(() => o?.stop());

const here = (iso) => new Date(iso).toLocaleString('sv', { timeZone: 'Europe/Athens' });
const waiting = async () => (await posts()).find((q) => q.status === 'scheduled').at;
/** The days on the screen, and which of them has something that can be dragged. */
const turnTo = async (what) => { if (!await page.locator(what).first().waitFor({ timeout: 1500 }).then(() => true, () => false)) { await press('Επόμενο'); await page.locator(what).first().waitFor(); } };

test('leaving halfway offers to keep the text', async () => {
  await write('Ιδέα: ποιο ποδήλατο ταιριάζει σε κάθε γειτονιά', 'Facebook');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Να κρατηθεί ό,τι έγραψες;' }).waitFor();
  await press('Συνέχισε να γράφεις');
  assert.equal(await sheet.getByLabel('Κείμενο', { exact: true }).inputValue(), 'Ιδέα: ποιο ποδήλατο ταιριάζει σε κάθε γειτονιά');
  await page.keyboard.press('Escape');
  await press('Κράτα το στα πρόχειρα');
  await closed();
  await go('calendar');
  await page.getByRole('link', { name: 'Πρόχειρα 1' }).click();
  await press('Επεξεργασία', card('Ιδέα: ποιο ποδήλατο'));
  assert.ok(await sheet.getByRole('switch', { name: 'Πρόχειρο' }).isChecked(), 'it is still a draft');
  await sheet.getByRole('switch', { name: 'Πρόχειρο' }).uncheck();
  await when('schedule', 3, '09:30');
  await press('Προγραμματισμός', sheet);
  await see('Μπήκε στο πρόγραμμα:');
  await page.getByRole('heading', { name: 'Κανένα πρόχειρο' }).waitFor();
  const at = here(await waiting());
  assert.match(at, / 09:30:00$/, 'the hour is the one on the screen, wherever the server is');
  assert.equal(Math.round((new Date(at.slice(0, 10)) - new Date(new Date().toLocaleDateString('sv', { timeZone: 'Europe/Athens' }))) / 864e5), 3);
});

test('dragging a post in the calendar moves it, and the move can be undone', async () => {
  await go('calendar');
  await page.setViewportSize({ width: 1280, height: 1300 }); // the whole month, so that nothing scrolls during the drag
  await press('Μήνας');
  await turnTo('.slip[draggable=true]'); // the post may be in the next month, on the first page or on both
  const slip = page.locator('.slip[draggable=true]').first();
  const from = page.locator('.day', { has: page.locator('.slip[draggable=true]') }).first();
  const before = await waiting();
  const days = await page.locator('.day').all();
  const k = (await Promise.all(days.map((d) => d.locator('.slip[draggable=true]').count()))).findIndex(Boolean);
  const to = days[k + 1] || days[k - 1], step = days[k + 1] ? 1 : -1;
  await slip.dragTo(to);
  await see('Μεταφέρθηκε:');
  assert.equal(Math.round((new Date(await waiting()) - new Date(before)) / 36e5 / 24), step);
  await to.locator('.slip[draggable=true]').waitFor();
  await press('Αναίρεση');
  await from.locator('.slip[draggable=true]').waitFor();
  await page.waitForFunction(() => !document.querySelector('.toast button'));
  await until(async () => await waiting() === before, 'the old day again');
});

test('in the week it moves to another hour, and keeps its minutes', async () => {
  await press('Σήμερα');
  await press('Εβδομάδα');
  await turnTo('.hcard[draggable=true]');
  const before = await waiting();
  const cells = await page.locator('.cell').all();
  const k = (await Promise.all(cells.map((c) => c.locator('.hcard[draggable=true]').count()))).findIndex(Boolean);
  await page.locator('.hcard[draggable=true]').first().dragTo(cells[k + 14]); // seven days to a row: two hours later
  await see('Μεταφέρθηκε:');
  await until(async () => new Date(await waiting()) - new Date(before) === 2 * 36e5, 'two hours later, at the same minutes');
  assert.match(here(await waiting()), / 11:30:00$/);
});

test('a click on an empty hour starts a post for it', async () => {
  await press('Επόμενο');
  await page.locator('.cell').nth(15 * 7 + 2).click(); // Wednesday at three
  assert.equal(await sheet.getByLabel('Πότε θα βγει').inputValue(), 'schedule');
  assert.deepEqual([await sheet.getByLabel('Ώρα', { exact: true }).inputValue(), await sheet.getByLabel('Λεπτά').inputValue()], ['15', '0']);
  assert.equal(new Date(await sheet.getByLabel('Ημέρα').inputValue()).getUTCDay(), 3);
  await page.keyboard.press('Escape');
  await closed();
});

test('a scheduled post goes out when its time comes, and an open screen notices', async () => {
  const at = new Date(Math.ceil(Date.now() / 6e4) * 6e4 + 10 * 6e4).toISOString();
  const p = await o.me.call('POST', '/posts', { action: 'schedule', at, text: 'Στην ώρα της', accounts: [FB] });
  const other = await o.open('wide', { route: 'calendar' });
  await other.clock.install({ time: new Date() });
  await other.reload();
  await other.getByRole('button', { name: 'Λίστα', exact: true }).click();
  const slot = other.locator('.pcard', { hasText: 'Στην ώρα της' });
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
  await o.me.settled((await o.me.call('POST', '/posts', { action: 'now', text: 'Ηλιοβασίλεμα από τη σέλα.', accounts: [FB], media: [{ id }] })).id);
  await go('home');
  await page.reload();
  await page.locator('.sched', { hasText: 'Ηλιοβασίλεμα' }).click();
  await press('Αντίγραφο', sheet);
  await sheet.getByRole('heading', { name: 'Νέα ανάρτηση' }).waitFor();
  assert.equal(await sheet.locator('.shot').count(), 1, 'with its picture');
  await sheet.getByLabel('Κείμενο', { exact: true }).fill('Ξανά, αλλά αύριο.');
  await when('schedule', 1);
  await press('Προγραμματισμός', sheet);
  await closed();
  await go('calendar');
  await press('Λίστα');
  await card('Ξανά, αλλά αύριο.').locator('.pbody').click();
  await press('Διαγραφή', sheet);
  await page.getByRole('dialog', { name: 'Διαγραφή της ανάρτησης;' }).getByRole('button', { name: 'Διαγραφή' }).click();
  await see('Διαγράφηκε.');
  await card('Ξανά, αλλά αύριο.').waitFor({ state: 'detached' });
  assert.ok(!(await posts()).some((q) => q.text === 'Ξανά, αλλά αύριο.'));
});

test('one text on several days becomes one post for each', async () => {
  await write('Ανοιχτά και την Κυριακή.', 'Facebook');
  await when('schedule', 1, '11:00');
  await press('Κι άλλη ημέρα', sheet);
  await see('Βγαίνει 2 φορές.', sheet);
  await press('Προγραμματισμός', sheet);
  await see('Μπήκε στο πρόγραμμα, 2 φορές.');
  const days = (await posts()).filter((q) => q.text === 'Ανοιχτά και την Κυριακή.').map((q) => here(q.at)).sort();
  assert.equal(days.length, 2);
  assert.ok(days.every((d) => d.endsWith(' 11:00:00')) && days[0] !== days[1]);
});

test('a note on a day: written, changed, deleted', async () => {
  await go('calendar');
  await press('Μήνας');
  await press('Σημείωση');
  await page.getByLabel('Κείμενο', { exact: true }).fill('Αγώνας δρόμου στην παραλία');
  await page.getByTitle('Μπλε').click();
  await press('Αποθήκευση');
  await page.locator('.day.now .cnote', { hasText: 'Αγώνας δρόμου' }).click();
  await page.getByLabel('Κείμενο', { exact: true }).fill('Αγώνας δρόμου, κλειστή η παραλιακή');
  await press('Αποθήκευση');
  await page.locator('.day.now .cnote', { hasText: 'κλειστή η παραλιακή' }).click();
  await press('Διαγραφή');
  await page.locator('.cnote').waitFor({ state: 'detached' });
  assert.deepEqual((await o.me.call('GET', '/state')).board.notes, []);
});

test('a day on its own, and what a filter leaves', async () => {
  await page.locator('.day.now .dn').click();
  await sheet.locator('.pcard', { hasText: 'Στην ώρα της' }).waitFor();
  assert.ok(await sheet.getByRole('button', { name: 'Νέα ανάρτηση' }).isVisible());
  await page.keyboard.press('Escape');
  await closed();
  const all = await page.locator('.slip').count();
  await press('Τι φαίνεται');
  await page.locator('.opt', { hasText: 'Εκτός Orbit' }).click();
  await until(async () => { const n = await page.locator('.slip').count(); return n < all && n === await page.locator('.slip[aria-label*="Εκτός Orbit"]').count(); }, 'only what went up without Orbit');
  await page.keyboard.press('Escape');
  await press('Καθαρισμός φίλτρων');
  await until(async () => await page.locator('.slip').count() === all, 'everything again');
});

test('the browser had nothing to complain about', () => assert.deepEqual(o.trouble, []));
