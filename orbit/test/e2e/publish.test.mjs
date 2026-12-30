// Writing and publishing, through the screen.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { meta } from '../mock/meta.mjs';
import { x } from '../mock/x.mjs';
import { file, hands } from './hands.mjs';
import { start } from './window.mjs';

let o, page, sheet, press, see, chip, go, write, closed, uploaded, posts;
before(async () => { o = await start(); await o.me.connectAll(); page = await o.open('wide'); ({ sheet, press, see, chip, go, write, closed, uploaded, posts } = hands(o, page)); });
after(() => o?.stop());

test('one text for all, another for X, a picture, and out', async () => {
  await write('Ηλιοβασίλεμα από τη σέλα. Ποια είναι η δική σου ώρα;', 'Facebook', 'Instagram', 'X');
  await sheet.getByRole('tab', { name: 'X' }).click();
  await sheet.getByLabel('Κείμενο για X').fill('Ηλιοβασίλεμα από τη σέλα.');
  await sheet.getByText('25/280').waitFor();
  await sheet.getByRole('tab', { name: 'Κοινό κείμενο' }).click();
  await sheet.locator('input[type=file]').setInputFiles(file('promenade.jpg'));
  await uploaded(1);
  await press('Περιγραφή', sheet);
  await page.getByRole('dialog', { name: 'Περιγραφή εικόνας' }).getByRole('textbox').fill('Ποδήλατο δίπλα στη θάλασσα');
  await press('Αποθήκευση');
  await press('Περιγραφή ✓', sheet).catch(() => assert.fail('the description is not kept'));
  await press('Άκυρο');
  assert.equal(await sheet.locator('.see .view').count(), 3, 'one preview per account');
  assert.equal((await sheet.locator('.see .view', { has: page.locator('[title$=", X"]') }).locator('.txt').textContent()).trim(), 'Ηλιοβασίλεμα από τη σέλα.');
  await press('Δημοσίευσε τώρα');
  await closed();
  await see('Δημοσιεύτηκε σε 3 λογαριασμούς.');
  assert.equal(meta.db.posts[0].message, 'Ηλιοβασίλεμα από τη σέλα. Ποια είναι η δική σου ώρα;');
  assert.equal(meta.db.ig[0].alt, 'Ποδήλατο δίπλα στη θάλασσα');
  assert.equal(x.db.tweets[0].text, 'Ηλιοβασίλεμα από τη σέλα.');
  assert.ok(Object.values(meta.db.photos)[0].size > 20_000, 'a real picture arrived');
});

test('it is on today\'s ring and list, with a link to each network', async () => {
  await go('today');
  await page.locator('.sat').first().waitFor();
  await page.locator('.sky .slot', { hasText: 'Δημοσιεύτηκε' }).click();
  await sheet.getByRole('link', { name: 'Άνοιγμα' }).nth(2).waitFor();
  for (const a of await sheet.getByRole('link', { name: 'Άνοιγμα' }).all()) { assert.match(await a.getAttribute('href'), /^https:\/\//); assert.match(await a.getAttribute('rel'), /noopener/); }
  await page.keyboard.press('Escape');
  await closed();
});

test('what a network would refuse is said before it is sent', async () => {
  const calls = o.world.calls.length;
  await write('Χωρίς εικόνα', 'Instagram');
  await press('Δημοσίευσε τώρα');
  await see('Χρειάζεται εικόνα ή βίντεο.', sheet);
  await chip('Instagram').click();
  await see('Διάλεξε τουλάχιστον έναν λογαριασμό.', sheet);
  await chip('X').click();
  await sheet.getByLabel('Κείμενο', { exact: true }).fill('α'.repeat(290));
  await see('Το κείμενο ξεπερνά το όριο κατά 10 χαρακτήρες.', sheet);
  await press('Δημοσίευσε τώρα');
  await sheet.waitFor();
  assert.equal(o.world.calls.length, calls, 'nothing was asked of a platform');
  await press('Κλείσιμο', sheet);
  await press('Πέταξέ το');
  await closed();
});

test('a network that refuses says why, and only that one is tried again', async () => {
  page.expects = [/424/]; // the latest posts of X cannot be read either
  x.db.credits = false;
  await write('Σήμερα το συνεργείο μένει ανοιχτό ως τις 21:00.', 'Facebook', 'X');
  await press('Δημοσίευσε τώρα');
  await see('Δεν βγήκε παντού. Δες: X.');
  await go('today');
  await page.locator('.slot', { hasText: 'Βγήκε εν μέρει' }).click();
  await see('Τελείωσαν οι μονάδες του λογαριασμού', sheet);
  x.db.credits = true;
  await press('Ξανά', sheet);
  await see('Ξεκίνησε νέα προσπάθεια.');
  await see('Δημοσιεύτηκε σε 2 λογαριασμούς.');
  await page.locator('.slot', { hasText: 'Βγήκε εν μέρει' }).waitFor({ state: 'detached' });
  assert.equal(x.db.tweets.filter((t) => t.text.startsWith('Σήμερα το συνεργείο')).length, 1);
  assert.equal(meta.db.posts.filter((q) => q.message?.startsWith('Σήμερα το συνεργείο')).length, 1, 'Facebook had it already');
  page.expects = [];
});

test('when nobody knows whether it went out, a person decides', async () => {
  o.world.fail = (c, when) => (when === 'after' && c.path === '/2/tweets' ? o.mock.lost() : null);
  await write('Κάθε Τρίτη, όλες οι ενοικιάσεις με 20% έκπτωση.', 'X');
  await press('Δημοσίευσε τώρα');
  await page.locator('.slot', { hasText: 'Θέλει έλεγχο' }).click();
  o.world.fail = null;
  await see('Κοίτα τον λογαριασμό πριν ξαναδοκιμάσεις', sheet);
  await press('Ανέβηκε', sheet);
  await see('Σημειώθηκε ως δημοσιευμένη.');
  await page.locator('.slot', { hasText: 'Θέλει έλεγχο' }).waitFor({ state: 'detached' });
  assert.equal(x.db.tweets.filter((t) => t.text.startsWith('Κάθε Τρίτη')).length, 1, 'once');
});

test('the browser had nothing to complain about', () => assert.deepEqual(o.trouble, []));
