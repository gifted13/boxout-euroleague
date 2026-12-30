// Comments, reviews and reports, through the screen.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { apple } from '../mock/apple.mjs';
import { google } from '../mock/google.mjs';
import { meta } from '../mock/meta.mjs';
import { start } from './window.mjs';

let o, page;
before(async () => { o = await start(); await o.me.connectAll(); page = await o.open('wide', { route: 'inbox' }); });
after(() => o?.stop());

const press = (name, where = page) => where.getByRole('button', { name, exact: true }).click();
const see = (text, where = page) => where.getByText(text, { exact: false }).first().waitFor();
const go = (route) => page.goto(`${o.origin}/#${route}`);
const pick = async (who) => { await page.locator('.msg', { hasText: who }).click(); await page.getByRole('region', { name: `Μήνυμα από ${who}` }).waitFor(); };
const answer = () => page.getByLabel('Απάντηση', { exact: true });
const open = () => page.locator('.tabs .pip').textContent();
const until = async (check, what) => { for (let n = 0; n < 100; n += 1) { if (await check()) return; await page.waitForTimeout(40); } assert.fail(what); };

test('a comment is answered and leaves the list', async () => {
  await page.locator('.msg').nth(3).waitFor();
  assert.equal(await open(), '4');
  await pick('elena.kom');
  await answer().fill('Ναι, μετά από κάθε χρήση.');
  await page.locator('.answer').getByRole('button', { name: 'Απάντηση' }).click();
  await see('Η απάντηση στάλθηκε.');
  await page.locator('.say.mine', { hasText: 'Ναι, μετά από κάθε χρήση.' }).waitFor();
  assert.equal(meta.db.ig[0].comments[0].replies[0].message, 'Ναι, μετά από κάθε χρήση.');
  await until(async () => await open() === '3', 'the counter goes down');
  assert.equal(await page.locator('.msg').count(), 3);
});

test('done without an answer, and back again', async () => {
  await pick('Στέλιος Μάνος');
  await press('Ολοκλήρωση');
  await see('Ολοκληρώθηκε.');
  await until(async () => await page.locator('.msg').count() === 2, 'it leaves the list');
  await press('Αναίρεση');
  await until(async () => await page.locator('.msg').count() === 3, 'it comes back');
  await pick('Στέλιος Μάνος');
  await press('Ολοκλήρωση');
  await press('Ολοκληρωμένα');
  await until(async () => await page.locator('.msg').count() === 2, 'the answered one and this one');
  await page.reload();
  await until(async () => await open() === '2', 'the server remembers');
});

test('one account at a time', async () => {
  await page.locator('.lens .chip', { hasText: 'petalia_bikes' }).click();
  await until(async () => await page.locator('.msg').count() === 1, 'only the one from X');
  await see('το κίτρινο κράνος είναι δικό μου');
  await press('Όλοι');
  await until(async () => await page.locator('.msg').count() === 2, 'all of them again');
});

test('a reply that failed stays in the box', async () => {
  page.expects = [/50[023]|42\d/];
  o.world.fail = (c, when) => (when === 'before' && c.path === '/2/tweets' ? o.mock.json({ title: 'Forbidden', detail: 'You are not permitted to perform this action.' }, 403) : null);
  await pick('Ορέστης');
  await answer().fill('Σε περιμένουμε!');
  await page.keyboard.press('Control+Enter');
  await page.locator('.toast').first().waitFor();
  assert.equal(await answer().inputValue(), 'Σε περιμένουμε!');
  await pick('Μέλος του LinkedIn');
  assert.equal(await answer().inputValue(), '');
  await pick('Ορέστης');
  assert.equal(await answer().inputValue(), 'Σε περιμένουμε!', 'and waits there while another message is read');
  o.world.fail = null;
  page.expects = [];
});

test('reviews: answer, change, delete', async () => {
  await go('reviews');
  const card = page.locator('.rev', { hasText: 'Αναστασία Γ.' });
  await press('Απάντηση', card);
  await card.getByLabel('Απάντηση στην κριτική').fill('Ευχαριστούμε πολύ!');
  await press('Δημοσίευση απάντησης', card);
  await see('Η απάντηση στάλθηκε.');
  await card.waitFor({ state: 'detached' });
  assert.equal(google.db.reviews[0].reply.comment, 'Ευχαριστούμε πολύ!');
  await press('Όλες');
  await see('Ελέγχεται από την Google', card);
  await press('Άλλαξε την απάντηση', card);
  await card.getByLabel('Απάντηση στην κριτική').fill('Σας ευχαριστούμε πολύ!');
  await press('Δημοσίευση απάντησης', card);
  await see('Σας ευχαριστούμε πολύ!', card);
  await press('Διαγραφή', card);
  await page.getByRole('dialog').getByRole('button', { name: 'Διαγραφή' }).click();
  await see('Η απάντηση διαγράφηκε.');
  assert.equal(google.db.reviews[0].reply, undefined);
});

test('the App Store, Google Play and Facebook, each with its own rules', async () => {
  const mario = page.locator('.rev', { hasText: 'mariosk_' });
  await press('Απάντηση', mario);
  await mario.getByLabel('Απάντηση στην κριτική').fill('Διορθώθηκε στην έκδοση 4.2.1.');
  await press('Δημοσίευση απάντησης', mario);
  await see('Θα δημοσιευτεί από την Apple', mario);
  assert.equal(Object.values(apple.db.replies)[0].attributes.responseBody, 'Διορθώθηκε στην έκδοση 4.2.1.');
  const pan = page.locator('.rev', { hasText: 'Παναγιώτης Λ.' });
  await press('Απάντηση', pan);
  assert.equal(await pan.getByLabel('Απάντηση στην κριτική').getAttribute('maxlength'), '350');
  await pan.getByLabel('Απάντηση στην κριτική').fill('Το φτιάχνουμε.');
  await press('Δημοσίευση απάντησης', pan);
  await see('Το φτιάχνουμε.', pan);
  assert.equal(await pan.getByRole('button', { name: 'Διαγραφή' }).count(), 0, 'Google Play does not let an answer go');
  await see('Συστήνει', page.locator('.rev', { hasText: 'Βάσω Τερζή' }));
});

test('reviews by stars and by place', async () => {
  await page.getByLabel('Αστέρια', { exact: true }).selectOption('2');
  await until(async () => await page.locator('.rev').count() === 1, 'the one with two stars');
  await page.getByLabel('Αστέρια', { exact: true }).selectOption('0');
  await page.locator('.src', { hasText: 'Google Play' }).click();
  await until(async () => await page.locator('.rev').count() === 1 && (await page.locator('.rev').textContent()).includes('Παναγιώτης'), 'Google Play');
});

test('reports show the platform\'s numbers, by period, as a chart and as a table', async () => {
  await go('reports');
  await page.locator('.tile', { hasText: 'Ακόλουθοι' }).getByText('8.206').waitFor();
  await page.locator('.lens .chip', { hasText: 'petalia.example' }).click();
  await page.locator('.tile', { hasText: 'Ποσοστό αφοσίωσης' }).getByText('61,7%').waitFor();
  await press('90 ημέρες');
  const plot = page.locator('.plot').first();
  await until(async () => (await plot.locator('svg').getAttribute('aria-label')).includes('90 ημέρες'), 'ninety days');
  await plot.locator('svg').focus();
  await page.keyboard.press('ArrowRight');
  await plot.locator('.tip').waitFor();
  await press('Πίνακας', plot);
  assert.equal(await plot.locator('tbody tr').count(), 90);
  await see('Organic Search');
});

test('the same numbers in a file', async () => {
  const [file] = await Promise.all([page.waitForEvent('download'), press('CSV')]);
  assert.match(file.suggestedFilename(), /^orbit-ga4-\d{4}-\d\d-\d\d-\d{4}\.csv$/);
  const csv = await readFile(await file.path(), 'utf8');
  assert.ok(csv.startsWith('\ufeffpetalia.example;Google Analytics'));
  assert.match(csv, /Ποσοστό αφοσίωσης;engagementRate;0\.617/, 'as Google sent it');
  assert.match(csv, /Organic Search;/);
});

test('when one platform is down, the others still show', async () => {
  page.expects = [/50[023]|424/];
  o.world.fail = (c, when) => (when === 'before' && c.host === 'graph.facebook.com' ? o.mock.json({ error: { message: 'Service temporarily unavailable', code: 2 } }, 503) : null);
  await go('today');
  await page.reload();
  await page.locator('.sect').getByRole('button').click();
  await page.locator('.note.warn', { hasText: 'Facebook' }).first().waitFor();
  await page.locator('.line', { hasText: 'κίτρινο κράνος' }).first().waitFor();
  o.world.fail = null;
  page.expects = [];
});

test('the browser had nothing to complain about', () => assert.deepEqual(o.trouble, []));
