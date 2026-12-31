// The queue: its hours, its order, a pause, and the hour that comes.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { x } from '../mock/x.mjs';
import { slots } from '../../public/js/shared/queue.js';
import { hands } from './hands.mjs';
import { start } from './window.mjs';

const X = 'x_1500000001';
let o, page, sheet, press, see, go, write, when, closed, until;
before(async () => { o = await start(); await o.me.connectAll(); page = await o.open('wide'); ({ sheet, press, see, go, write, when, closed, until } = hands(o, page)); });
after(() => o?.stop());

const line = () => page.getByRole('region', { name: 'Πεταλιά, X' });
const texts = async () => (await line().locator('.pbody').allTextContents()).map((t) => t.trim());
const queued = async () => (await o.me.call('GET', '/posts?status=queued')).items;
const hours = async (n) => slots((await o.me.call('GET', '/state')).board.queues[X], Date.now() + 6e4, n).map((t) => new Date(t).toISOString());

test('without hours nothing can wait in line, and the window leads to them', async () => {
  await write('Πρώτη στη σειρά', 'X');
  await when('last');
  await press('Στην ουρά', sheet);
  await see('Η ουρά του δεν έχει ώρες ακόμη.', sheet);
  await sheet.getByRole('link', { name: 'Όρισε ώρες' }).click();
  await press('Κράτα το στα πρόχειρα');
  await page.waitForURL(/#settings\/queue$/);
});

test('the hours of an account, day by day', async () => {
  await page.locator('.chip', { hasText: '@petalia_bikes' }).click();
  await press('Κάθε ημέρα');
  await page.getByLabel('Ώρα', { exact: true }).selectOption('10');
  await page.getByLabel('Λεπτά').selectOption('15');
  await press('Προσθήκη');
  await page.getByLabel('Ώρα', { exact: true }).selectOption('18');
  await press('Προσθήκη');
  await press('Αφαίρεση: Κυριακή, 18:15');
  await see('Δεν έχει αποθηκευτεί ακόμη.');
  await press('Αποθήκευση');
  await see('Αποθηκεύτηκε.');
  const q = (await o.me.call('GET', '/state')).board.queues[X];
  assert.deepEqual(q, { times: { ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((d) => [d, [615, 1095]])), 7: [615] }, zone: 'Europe/Athens' });
});

test('a post takes the next free hour, and the first place if it is asked for', async () => {
  await go('drafts');
  await press('Επεξεργασία', page.locator('.pcard', { hasText: 'Πρώτη στη σειρά' }));
  await sheet.getByRole('switch', { name: 'Πρόχειρο' }).uncheck();
  await when('last');
  await sheet.getByText('@petalia_bikes, X:').waitFor(); // and the hour it would get
  await press('Στην ουρά', sheet);
  await see('Μπήκε στην ουρά:');
  await write('Δεύτερη στη σειρά', 'X');
  await when('last');
  await press('Στην ουρά', sheet);
  await closed();
  await go('queue');
  await until(async () => (await texts()).join() === 'Πρώτη στη σειρά,Δεύτερη στη σειρά', 'in the order they came');
  await press('Νέα ανάρτηση', line());
  await sheet.getByRole('button', { name: 'Λογαριασμοί: Πεταλιά, X' }).waitFor(); // the account is already chosen
  await sheet.getByLabel('Κείμενο', { exact: true }).fill('Προηγείται');
  await when('next');
  await press('Στην ουρά', sheet);
  await until(async () => (await texts()).join() === 'Προηγείται,Πρώτη στη σειρά,Δεύτερη στη σειρά', 'it passes the others');
  assert.deepEqual((await queued()).map((p) => p.at), await hours(3));
});

test('another order, with the arrows and with the mouse', async () => {
  await press('Μία θέση κάτω', line().locator('.pcard').first());
  await until(async () => (await texts()).join() === 'Πρώτη στη σειρά,Προηγείται,Δεύτερη στη σειρά', 'one place down');
  await line().getByRole('button', { name: 'Μία θέση κάτω' }).first().and(page.locator(':enabled')).waitFor(); // the server has answered
  await line().locator('.pcard').nth(2).dragTo(line().locator('.pcard').first());
  await until(async () => (await texts())[0] === 'Δεύτερη στη σειρά', 'the last one goes first');
  await until(async () => (await queued()).map((p) => p.text).join() === 'Δεύτερη στη σειρά,Πρώτη στη σειρά,Προηγείται', 'and Orbit keeps it');
  assert.deepEqual((await queued()).map((p) => p.at), await hours(3), 'the hours stay, the posts change places');
});

test('a paused queue keeps everything, and goes on when it is told to', async () => {
  await press('Παύση', line());
  await see('Σε παύση. Δεν βγαίνει τίποτα μέχρι να συνεχίσεις.');
  await line().getByText('Σε παύση', { exact: true }).waitFor();
  const [first] = await hours(1), real = Date.now, gap = new Date(first) - real() + 1000;
  Date.now = () => real() + gap;
  try { await o.tick(); } finally { Date.now = real; }
  assert.equal((await queued()).length, 3);
  assert.ok(!x.db.tweets.some((t) => t.text === 'Δεύτερη στη σειρά'));
  await press('Συνέχιση', line());
  await see('Η ουρά συνεχίζει.');
  await until(async () => (await queued()).every((p) => p.at), 'they have hours again');
});

test('when the hour comes the first one goes out, and the others move up', async () => {
  const [first] = await queued(), real = Date.now, gap = new Date(first.at) - real() + 1000;
  Date.now = () => real() + gap;
  try { await o.tick(); await o.me.settled(first.id); } finally { Date.now = real; }
  assert.equal(x.db.tweets.filter((t) => t.text === 'Δεύτερη στη σειρά').length, 1);
  await page.reload();
  await until(async () => (await texts()).join() === 'Πρώτη στη σειρά,Προηγείται', 'two are left');
  await page.getByRole('link', { name: 'Ουρά 2' }).waitFor();
});

test('the browser had nothing to complain about', () => assert.deepEqual(o.trouble, []));
