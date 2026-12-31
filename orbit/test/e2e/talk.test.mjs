// Comments, reviews and reports, through the screen.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { apple } from '../mock/apple.mjs';
import { google } from '../mock/google.mjs';
import { meta } from '../mock/meta.mjs';
import { x } from '../mock/x.mjs';
import { hands } from './hands.mjs';
import { start } from './window.mjs';

let o, page, press, see, go, until;
before(async () => {
  o = await start(); await o.me.connectAll();
  x.db.mentions.unshift({ id: '3002', text: 'Πρώτη φορά με ηλεκτρικό. Ευχαριστώ @petalia_bikes!', author_id: '78', created_at: new Date(Date.now() - 6 * 36e5).toISOString() });
  page = await o.open('wide', { route: 'inbox' }); ({ press, see, go, until } = hands(o, page));
});
after(() => o?.stop());

const message = (who) => page.getByRole('region', { name: `Μήνυμα από ${who}` });
const read = async (who) => { await page.locator('.msg', { hasText: who }).locator('.opener').click(); await message(who).waitFor(); };
const answer = () => page.getByLabel('Απάντηση', { exact: true }).and(page.locator('textarea'));
const rows = (n, what) => until(async () => await page.locator('.msg').count() === n, what);
const counter = (n) => page.getByRole('link', { name: `Inbox ${n}`, exact: true }).waitFor();
const marks = async (id) => { const m = (await Promise.all((await o.me.accounts()).filter((a) => a.can.includes('inbox')).map((a) => o.me.call('GET', `/live/inbox?account=${a.id}`)))).flatMap((r) => r.items).find((x) => x.text.includes(id)); return { done: m.done, saved: m.saved, tags: m.tags.length }; };

test('a comment is answered and leaves the list', async () => {
  await rows(5, 'five are open');
  await counter(5);
  await read('elena.kom');
  await answer().fill('Ναι, μετά από κάθε χρήση.');
  await press('Απάντηση', page.locator('.answer'));
  await see('Η απάντηση στάλθηκε.');
  await page.locator('.say.mine', { hasText: 'Ναι, μετά από κάθε χρήση.' }).waitFor();
  assert.equal(meta.db.ig[0].comments[0].replies[0].message, 'Ναι, μετά από κάθε χρήση.');
  await counter(4);
  await rows(4, 'the others stay');
});

test('done without an answer, and back again', async () => {
  await read('Στέλιος Μάνος');
  await press('Ολοκλήρωση', message('Στέλιος Μάνος'));
  await see('Ολοκληρώθηκε.');
  await rows(3, 'it leaves the list');
  assert.equal(await message('Στέλιος Μάνος').count(), 0, 'and the next one is open');
  await press('Αναίρεση');
  await rows(4, 'it comes back');
  await read('Στέλιος Μάνος');
  await press('Ολοκλήρωση', message('Στέλιος Μάνος'));
  await rows(3, 'and leaves again');
  await page.getByRole('link', { name: 'Ολοκληρωμένα' }).click();
  await rows(2, 'the answered one and this one');
  await page.reload();
  await counter(3); // the server remembers
});

test('one account at a time, and the finished ones too when asked', async () => {
  await go('inbox');
  await press('Λογαριασμοί');
  await page.locator('.opt', { hasText: '@petalia_bikes' }).click();
  await rows(2, 'only those from X');
  await see('το κίτρινο κράνος είναι δικό μου');
  await page.keyboard.press('Escape');
  await press('Καθαρισμός φίλτρων');
  await rows(3, 'all of them again');
  await page.getByRole('switch', { name: 'Κρύψε τα ολοκληρωμένα' }).uncheck();
  await rows(5, 'with the finished ones');
  await page.getByRole('switch', { name: 'Κρύψε τα ολοκληρωμένα' }).check();
  await page.getByRole('link', { name: 'Mentions' }).click();
  await page.getByRole('heading', { name: 'Mentions' }).waitFor();
  await rows(1, 'the one that is not an answer to us');
});

test('a reply that failed stays in the box', async () => {
  page.expects = [/50[023]|42\d/];
  await go('inbox');
  o.world.fail = (c, when) => (when === 'before' && c.path === '/2/tweets' ? o.mock.json({ title: 'Forbidden', detail: 'You are not permitted to perform this action.' }, 403) : null);
  await read('Ορέστης');
  await answer().fill('Σε περιμένουμε!');
  await page.keyboard.press('Control+Enter');
  await page.locator('.toast').first().waitFor();
  assert.equal(await answer().inputValue(), 'Σε περιμένουμε!');
  await read('Μέλος του LinkedIn');
  assert.equal(await answer().inputValue(), '');
  await read('Ορέστης');
  assert.equal(await answer().inputValue(), 'Σε περιμένουμε!', 'and waits there while another message is read');
  await answer().fill('');
  o.world.fail = null;
  page.expects = [];
});

test('many at once: tagged, saved, done', async () => {
  await press('Επιλογές για το inbox');
  await press('Επιλογή πολλών');
  await page.getByLabel('Επιλογή: Ορέστης').check();
  await see('1 επιλεγμένο');
  await page.getByLabel('Όλα όσα φαίνονται').check();
  await see('3 επιλεγμένα');
  const bulk = page.getByRole('group', { name: 'Ενέργειες για τα επιλεγμένα' });
  await press('Ετικέτες', bulk);
  await page.getByLabel('Βρες ή φτιάξε ετικέτα').fill('Ερώτηση');
  await page.keyboard.press('Enter');
  await until(async () => await page.locator('.msg .tag', { hasText: 'Ερώτηση' }).count() === 3, 'all of them wear the tag');
  await page.keyboard.press('Escape');
  await press('Αποθήκευση', bulk);
  await until(async () => await page.locator('.msg .sign', { hasText: 'Αποθηκευμένο' }).count() === 3, 'and are saved');
  await press('Ολοκλήρωση', bulk);
  await see('Ολοκληρώθηκαν 3.');
  await page.getByRole('heading', { name: 'Όλα απαντημένα' }).waitFor();
  assert.deepEqual(await marks('κίτρινο κράνος'), { done: true, saved: true, tags: 1 });
  await page.getByRole('link', { name: 'Αποθηκευμένα' }).click();
  await rows(3, 'they wait among the saved ones');
});

test('a view keeps its filters, for everybody', async () => {
  await go('inbox');
  await page.getByRole('switch', { name: 'Κρύψε τα ολοκληρωμένα' }).uncheck();
  await page.locator('.head').getByRole('button', { name: 'Ετικέτες' }).click();
  await page.locator('.opt', { hasText: 'Ερώτηση' }).click();
  await page.keyboard.press('Escape');
  await rows(3, 'only what has the tag');
  await press('Νέα προβολή');
  await page.getByLabel('Όνομα').fill('Ερωτήσεις πελατών');
  await press('Αποθήκευση', page.getByRole('dialog'));
  await page.getByRole('heading', { name: 'Ερωτήσεις πελατών' }).waitFor();
  await rows(3, 'the same three');
  await page.getByRole('link', { name: 'Ερωτήσεις πελατών' }).waitFor(); // in the menu
  const other = await o.open('wide', { route: page.url().split('#')[1] });
  await other.getByRole('heading', { name: 'Ερωτήσεις πελατών' }).waitFor();
  await until(async () => await other.locator('.msg').count() === 3, 'the same for somebody else');
  await other.close();
  await press('Επιλογές για το inbox');
  await press('Διαγραφή προβολής');
  await press('Διαγραφή', page.getByRole('dialog'));
  await page.getByRole('heading', { name: 'Όλα τα μηνύματα' }).waitFor();
  assert.equal(await page.getByRole('link', { name: 'Ερωτήσεις πελατών' }).count(), 0);
  await press('Καθαρισμός φίλτρων');
});

test('the keyboard alone: down, answer with a saved reply, done', async () => {
  await o.me.call('POST', '/board/replies', { name: 'Ώρες λειτουργίας', text: 'Οι βάσεις λειτουργούν κάθε μέρα, 07:00 με 23:00.' });
  await page.reload();
  await rows(5, 'all five');
  const names = await page.locator('.msg .meta b').allTextContents();
  await page.locator('h1').click();
  await page.keyboard.press('ArrowDown');
  await message(names[1]).waitFor();
  await page.keyboard.press('ArrowUp');
  await message(names[0]).waitFor();
  const text = await page.locator('.msg.on .clamp2').textContent(), { saved } = await marks(text);
  await page.keyboard.press('s');
  await until(async () => (await marks(text)).saved === !saved, 'S saves, or takes it back');
  await page.keyboard.press('r');
  assert.ok(await answer().evaluate((e) => e === document.activeElement), 'R goes to the box');
  await press('Έτοιμες απαντήσεις');
  await page.locator('.opt', { hasText: 'Ώρες λειτουργίας' }).click();
  assert.equal(await answer().inputValue(), 'Οι βάσεις λειτουργούν κάθε μέρα, 07:00 με 23:00.');
  await answer().fill('');
  await page.keyboard.press('Escape');
  await page.keyboard.press('g');
  await page.keyboard.press('r');
  await page.waitForURL(/#reviews$/);
});

test('a comment is liked, hidden and shown again, and deleted for good', async () => {
  await go('inbox');
  await read('Στέλιος Μάνος');
  const said = meta.db.posts[0].comments[0], acts = page.getByRole('group', { name: 'Ενέργειες για το σχόλιο' });
  await press('Μου αρέσει', acts);
  await acts.getByRole('button', { name: 'Μου αρέσει', pressed: true }).waitFor();
  assert.equal(said.user_likes, true);
  await press('Απόκρυψη', acts);
  await see('Το σχόλιο δεν φαίνεται πια στο Facebook.');
  assert.equal(said.is_hidden, true);
  await page.locator('.msg', { hasText: 'Στέλιος Μάνος' }).getByText('Κρυμμένο').waitFor();
  await press('Εμφάνιση', acts);
  await see('Το σχόλιο φαίνεται ξανά στο Facebook.');
  assert.equal(said.is_hidden, false);
  await read('elena.kom');
  await press('Διαγραφή', acts);
  await press('Άκυρο', page.getByRole('dialog'));
  assert.equal(meta.db.ig[0].comments.length, 1);
  await press('Διαγραφή', acts);
  await press('Διαγραφή', page.getByRole('dialog'));
  await see('Το σχόλιο διαγράφηκε.');
  await rows(4, 'it left the list');
  assert.equal(meta.db.ig[0].comments.length, 0);
  assert.equal(await message('elena.kom').count(), 0, 'and the next one is open');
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
  await page.getByRole('switch', { name: 'Κρύψε τις ολοκληρωμένες' }).uncheck();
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
  const one = (who) => until(async () => await page.locator('.rev').count() === 1 && (await page.locator('.rev').textContent()).includes(who), who);
  await press('Βαθμός');
  await page.locator('.opt', { hasText: '2 αστέρια' }).click();
  await one('mariosk_');
  await page.keyboard.press('Escape');
  await press('Καθαρισμός φίλτρων');
  await press('Λογαριασμοί');
  await page.locator('.opt', { hasText: 'Google Play' }).click();
  await one('Παναγιώτης');
  await page.keyboard.press('Escape');
  await press('Καθαρισμός φίλτρων');
});

test('all accounts next to each other, each with its own numbers', async () => {
  await go('reports');
  const fb = page.locator('.rcards .panel', { hasText: 'Facebook' });
  await fb.getByText('8.206').waitFor();
  await fb.getByRole('link', { name: 'Αναφορά' }).click();
  await page.locator('.tile', { hasText: 'Ακόλουθοι' }).getByText('8.206').waitFor();
  await page.getByRole('heading', { name: 'Κορυφαίες αναρτήσεις' }).waitFor();
});

test('a report shows the platform\'s numbers, by period, as a chart and as a table', async () => {
  await page.locator('.side').getByRole('link', { name: 'petalia.example' }).click();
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

test('every post by one of its numbers', async () => {
  await page.locator('.side').getByRole('link', { name: 'Αναρτήσεις', exact: true }).click();
  await page.getByRole('heading', { name: 'Αναρτήσεις', exact: true, level: 1 }).waitFor();
  await page.locator('.postcell').nth(5).waitFor();
  await page.getByLabel('Σειρά').selectOption({ label: 'Κατά: Προβολές' });
  const col = (await page.locator('thead th').allTextContents()).indexOf('Προβολές');
  const views = (await page.locator('tbody tr').evaluateAll((l, k) => l.map((r) => r.cells[k].textContent), col)).filter((v) => /\d/.test(v)).map((v) => Number(v.replaceAll('.', '')));
  assert.ok(views.length > 2);
  assert.deepEqual(views, [...views].sort((a, b) => b - a), 'the largest first');
  await press('Κάρτες');
  await page.locator('.ppost').first().locator('.opener').click();
  await page.getByRole('dialog').getByRole('link', { name: /^Άνοιγμα στο/ }).waitFor();
  await page.keyboard.press('Escape');
});

test('when one platform is down, the others still show', async () => {
  page.expects = [/50[023]|424/];
  o.world.fail = (c, when) => (when === 'before' && c.host === 'graph.facebook.com' ? o.mock.json({ error: { message: 'Service temporarily unavailable', code: 2 } }, 503) : null);
  await go('home');
  await page.reload();
  await press(/^Ανανέωση/);
  await page.locator('.note.warn', { hasText: 'Facebook' }).first().waitFor();
  await page.locator('.line', { hasText: 'κίτρινο κράνος' }).first().waitFor();
  o.world.fail = null;
  page.expects = [];
});

test('the browser had nothing to complain about', () => assert.deepEqual(o.trouble, []));
