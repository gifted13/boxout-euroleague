// More than one person: an invitation, a post that waits for a yes, and what
// each of them may do.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { meta } from '../mock/meta.mjs';
import { hands } from './hands.mjs';
import { start } from './window.mjs';

let o, owner, maria, link, I, she;
before(async () => { o = await start(); await o.me.connectAll(); owner = await o.open('wide', { route: 'settings/team' }); I = hands(o, owner); });
after(() => o?.stop());

test('the owner makes a link for somebody new', async () => {
  await I.press('Νέο μέλος');
  await owner.getByLabel('Όνομα').fill('Μαρία');
  await owner.getByLabel('Email').fill('maria@petalia.example');
  await owner.getByRole('radio', { name: /^Με έγκριση/ }).check();
  await I.press('Φτιάξε σύνδεσμο');
  link = await owner.locator('.copy code').textContent();
  assert.ok(link.startsWith(`${o.origin}/#join-`));
  await I.press('Έτοιμο');
  await owner.locator('.rows li', { hasText: 'Μαρία' }).getByText('Δεν μπήκε ακόμη').waitFor();
});

test('she comes in with a password of her own', async () => {
  maria = await o.open('wide', { as: null, route: link.split('#')[1] });
  she = hands(o, maria);
  await maria.getByLabel('Νέος κωδικός').fill('ποδήλατο στην παραλία');
  await maria.getByLabel('Ξανά ο κωδικός').fill('ποδήλατο');
  await she.see('Δεν είναι ίδιοι.');
  assert.ok(await maria.getByRole('button', { name: 'Μπες στο Orbit' }).isDisabled());
  await maria.getByLabel('Ξανά ο κωδικός').fill('ποδήλατο στην παραλία');
  await she.press('Μπες στο Orbit');
  await maria.getByRole('button', { name: 'Ο λογαριασμός σου: Μαρία' }).waitFor();
  assert.ok(!maria.url().includes('join-'), 'the link does not stay in the address');
});

test('she sees what is hers to do, and not the keys or the connections', async () => {
  await she.go('settings');
  await maria.getByRole('navigation', { name: 'Ρυθμίσεις' }).getByRole('link', { name: 'Ετικέτες' }).waitFor();
  assert.equal(await maria.getByRole('navigation', { name: 'Ρυθμίσεις' }).getByRole('link', { name: 'Συνδέσεις' }).count(), 0);
  await she.go('connect-x');
  await maria.getByRole('heading', { name: 'Συνδέσεις κάνει μόνο ο ιδιοκτήτης' }).waitFor();
  await she.go('inbox');
  await maria.locator('.msg').first().click();
  await she.see('Απαντά όποιος έχει πλήρη δικαιώματα.');
});

test('what she writes waits for a yes', async () => {
  await she.write('Οι φθηνότερες ενοικιάσεις της πόλης.', 'Facebook');
  await she.see('Θα τη δει πρώτα κάποιος που εγκρίνει αναρτήσεις.', she.sheet);
  await maria.getByLabel('Σημείωση για όποιον εγκρίνει (προαιρετική)').fill('Δες αν στέκει.');
  await she.press('Αποστολή για έγκριση');
  await she.see('Στάλθηκε για έγκριση.');
  assert.ok(!meta.db.posts.some((p) => p.message?.startsWith('Οι φθηνότερες')));
  await she.go('approval');
  assert.equal(await she.card('Οι φθηνότερες').getByRole('button', { name: 'Έγκριση' }).count(), 0, 'she cannot say yes to herself');
});

test('a no comes back with its reason', async () => {
  await owner.reload();
  await owner.getByRole('button', { name: 'Ειδοποιήσεις 1' }).click();
  await owner.locator('.notice', { hasText: 'Περιμένει έγκριση: Μαρία' }).click();
  await I.see('Δες αν στέκει.', I.sheet);
  await I.press('Απόρριψη', I.sheet);
  await owner.getByLabel('Σημείωση (προαιρετική)').fill('Δεν το έχουμε μετρήσει. Γράψε για την έκπτωση.');
  await owner.getByRole('dialog', { name: 'Τι να αλλάξει;' }).getByRole('button', { name: 'Απόρριψη' }).click();
  await I.see('Επέστρεψε στον συντάκτη.');
  await I.closed();
  await she.go('home');
  await maria.reload();
  await maria.locator('.alert', { hasText: '1 ανάρτηση γύρισε για διόρθωση' }).click();
  await she.see('Δεν το έχουμε μετρήσει. Γράψε για την έκπτωση.', she.card('Οι φθηνότερες'));
});

test('corrected, sent again and approved, it goes out', async () => {
  await she.press('Διόρθωση', she.card('Οι φθηνότερες'));
  await she.sheet.getByLabel('Κείμενο', { exact: true }).fill('Κάθε Τρίτη, 20% έκπτωση.');
  await she.press('Αποστολή για έγκριση');
  await she.see('Στάλθηκε για έγκριση.');
  await maria.getByRole('heading', { name: 'Καμία απόρριψη' }).waitFor();
  await I.go('approval');
  await owner.reload();
  await I.press('Έγκριση', I.card('Κάθε Τρίτη, 20% έκπτωση.'));
  await I.see('Εγκρίθηκε και ανεβαίνει.');
  await I.see('Δημοσιεύτηκε σε 1 λογαριασμό.');
  assert.equal(meta.db.posts[0].message, 'Κάθε Τρίτη, 20% έκπτωση.');
});

test('a message changes hands, with a word about it', async () => {
  await I.go('inbox');
  await owner.locator('.msg', { hasText: 'Στέλιος Μάνος' }).locator('.opener').click();
  const talk = owner.getByRole('region', { name: 'Μήνυμα από Στέλιος Μάνος' });
  await I.press('Ανάθεση', talk);
  await owner.getByLabel('Σημείωση (προαιρετική)').fill('Ξέρεις πόσα ποδήλατα πάνε τη Δευτέρα;');
  await I.press('Μαρία');
  await I.see('Ανατέθηκε: Μαρία.');
  await I.see('Ανάθεση: Μαρία', talk);
  await owner.locator('.msg', { hasText: 'Στέλιος Μάνος' }).getByText('Μαρία').waitFor();

  await maria.reload();
  await maria.getByRole('button', { name: 'Ειδοποιήσεις 1' }).click();
  await maria.locator('.notice', { hasText: 'Ξέρεις πόσα ποδήλατα' }).click();
  await maria.getByRole('heading', { name: 'Ανατέθηκαν σε μένα' }).waitFor();
  await maria.getByRole('link', { name: 'Ανατέθηκαν σε μένα 1' }).waitFor();
  const hers = maria.getByRole('region', { name: 'Μήνυμα από Στέλιος Μάνος' });
  await she.see('Ξέρεις πόσα ποδήλατα πάνε τη Δευτέρα;', hers);
  assert.equal(await hers.getByRole('button', { name: 'Απόκρυψη' }).count(), 0, 'she organises, and does not touch what is public');
  await she.press('Ανάθεση', hers);
  await maria.getByLabel('Σημείωση (προαιρετική)').fill('Δεκαπέντε.');
  await she.press('Ιδιοκτήτης');
  await she.see('Ανάθεση: Ιδιοκτήτης', hers); // still open, in case it was a mistake
  await she.see('Δεν έμεινε άλλο ανοιχτό.');
  await maria.getByRole('link', { name: 'Ανατέθηκαν σε μένα', exact: true }).click();
  await maria.getByRole('heading', { name: 'Τίποτα για σένα' }).waitFor();

  await owner.reload();
  await owner.getByRole('button', { name: 'Ειδοποιήσεις 1' }).click();
  await owner.locator('.notice', { hasText: 'Ανάθεση από: Μαρία' }).click();
  await I.see('Δεκαπέντε.', talk);
  await I.press('Ολοκλήρωση', talk);
  await owner.getByRole('heading', { name: 'Τίποτα για σένα' }).waitFor();
  await I.go('inbox');
  await I.press('Ανάθεση', owner.locator('.head'));
  await owner.locator('.opt', { hasText: 'Χωρίς ανάθεση' }).click();
  await I.until(async () => await owner.locator('.msg').count() === 3, 'the open ones that nobody has');
  await owner.keyboard.press('Escape');
});

test('the owner can ask for a second pair of eyes too', async () => {
  await I.go('approval');
  await I.write('Από Δευτέρα η βάση της Καλαμαριάς έχει δεκαπέντε ποδήλατα.', 'Facebook');
  await I.sheet.getByRole('switch', { name: 'Να εγκριθεί πρώτα από κάποιον' }).check();
  await I.press('Αποστολή για έγκριση');
  await I.card('Από Δευτέρα').waitFor();
  await I.card('Από Δευτέρα').locator('.pbody').click();
  await owner.getByLabel('Σημείωση για την ομάδα').fill('Περιμένω τον αριθμό από το συνεργείο.');
  await I.press('Προσθήκη', I.sheet);
  await owner.locator('.activity', { hasText: 'Περιμένω τον αριθμό' }).waitFor();
  await owner.keyboard.press('Escape');
  await I.see('1 σημείωση', I.card('Από Δευτέρα'));
});

test('with other rights the screen changes, and without any the door closes', async () => {
  await I.go('settings/team');
  await owner.getByLabel('Δικαιώματα: Μαρία').selectOption('read');
  await I.see('Άλλαξε.');
  await maria.reload();
  await maria.getByRole('button', { name: 'Ο λογαριασμός σου: Μαρία' }).waitFor();
  assert.equal(await maria.locator('.side .new').count(), 0, 'she only looks now');
  await I.press('Ενέργειες για Μαρία');
  await I.press('Αφαίρεση');
  await owner.getByRole('dialog').getByRole('button', { name: 'Αφαίρεση' }).click();
  await I.see('Αφαιρέθηκε.');
  maria.expects = [/401/];
  await she.go('drafts');
  await maria.getByRole('button', { name: 'Είσοδος', exact: true }).waitFor();
});

test('a member signs in with an email, and the page remembers which door it was', async () => {
  const niko = await o.me.bring('Νίκος', 'full', 'nikos@petalia.example');
  await maria.getByLabel('Email').fill(niko.email);
  maria.expects = [/40[13]/];
  await maria.getByLabel('Κωδικός').fill('something else');
  await she.press('Είσοδος');
  await she.see('δεν είναι σωστ');
  maria.expects = [];
  await maria.getByLabel('Κωδικός').fill('a long enough password');
  await she.press('Είσοδος');
  await maria.getByRole('button', { name: 'Ο λογαριασμός σου: Νίκος' }).click();
  await maria.getByRole('link', { name: 'Το προφίλ μου' }).click();
  await maria.getByLabel('Τωρινός κωδικός').fill('a long enough password');
  await maria.getByLabel('Νέος κωδικός').fill('another long password');
  await she.press('Αλλαγή κωδικού');
  await she.see('Ο κωδικός άλλαξε. Οι άλλες συσκευές αποσυνδέθηκαν.');
  await niko.call('GET', '/state', undefined, 401);
});

test('the browser had nothing to complain about', () => assert.deepEqual(o.trouble, []));
