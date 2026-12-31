// From the first login to nine connected networks, the way a person does it.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { KEYS } from '../client.mjs';
import { start } from './window.mjs';

let o, page;
before(async () => { o = await start(); page = await o.open('wide', { as: null }); });
after(() => o?.stop());

const see = (text) => page.getByText(text, { exact: false }).first().waitFor();
const press = (name, where = page) => where.getByRole('button', { name, exact: true }).click();

test('the door opens only with the right password', async () => {
  page.expects = [/40[13]/]; // the browser reports a refused password in its console
  await page.getByLabel('Κωδικός').fill('something else');
  await press('Είσοδος');
  await see('Ο κωδικός δεν είναι σωστός.');
  await page.getByLabel('Κωδικός').fill(process.env.APP_PASSWORD);
  await press('Είσοδος');
  await page.getByRole('heading', { name: 'Φέρε τους λογαριασμούς σου σε τροχιά' }).waitFor();
  page.expects = [];
});

/** Fills in the keys of a guide. Returns once they are saved. */
async function keys(app, form = page.locator('form.opts').first()) {
  const labels = { meta: ['App ID', 'App secret'], x: ['Client ID', 'Client Secret'], tiktok: ['Client key', 'Client secret'], linkedin: ['Client ID', 'Primary Client Secret'], google: ['Client ID', 'Client secret'] }[app];
  await form.getByLabel(labels[0]).fill(KEYS[app].id);
  await form.getByLabel(labels[1]).fill(KEYS[app].secret);
  await press('Αποθήκευση', form);
  await see('Τα κλειδιά αποθηκεύτηκαν κρυπτογραφημένα.');
}
/** Through the platform's window, and keeps what it offers. */
async function allow(button) {
  await press(button);
  await page.locator('#allow').click();
  await page.getByRole('heading', { name: 'Ποιους να κρατήσω;' }).waitFor();
}
const keep = async () => { await page.getByRole('button', { name: /^Κράτησε/ }).click(); await page.waitForURL(/#settings\/accounts$/); };

test('Facebook and Instagram come together with one window', async () => {
  await page.getByRole('link', { name: /^Facebook/ }).click();
  await page.getByRole('heading', { name: 'Facebook', exact: true }).waitFor();
  assert.ok(await page.getByRole('button', { name: 'Σύνδεση με Facebook' }).isDisabled(), 'closed until there are keys');
  await see(`${o.origin}/api/connect/callback/meta`);
  await page.getByLabel('Το έκανα').first().check();
  await page.getByLabel('Configuration ID (προαιρετικό)').waitFor(); // and `keys` leaves it empty
  await keys('meta');
  await allow('Σύνδεση με Facebook');
  assert.equal(await page.locator('main input[type=checkbox]:checked').count(), 2, 'the page and its Instagram account');
  await keep();
  await see('Συνδέθηκαν 2 λογαριασμοί.');
  await page.goto(`${o.origin}/#connect-facebook`);
  assert.deepEqual(await page.locator('.step:not(.done) h3').allTextContents(), ['Κάνε την εφαρμογή Live'], 'the rest was needed to get here, but this one Orbit cannot know');
  const saved = await page.evaluate(() => JSON.stringify(localStorage));
  assert.ok(!saved.includes(KEYS.meta.secret) && !saved.includes(KEYS.meta.id), 'no key stays in the browser');
});

test('a closed window says so, and leads back to the guide', async () => {
  await page.goto(`${o.origin}/#connect-x`);
  await keys('x');
  await press('Σύνδεση με X');
  page.expects = [/422/];
  await page.locator('#deny').click();
  await see('Η σύνδεση ακυρώθηκε στο παράθυρο της πλατφόρμας.');
  page.expects = [];
  await page.goto(`${o.origin}/#connect-x`);
  await allow('Σύνδεση με X');
  await keep();
  await see('Ο λογαριασμός συνδέθηκε.');
});

test('TikTok, with the file that proves whose address it is', async () => {
  await page.goto(`${o.origin}/#connect-tiktok`);
  await page.getByLabel('Αρχείο υπογραφής (.txt)').setInputFiles({ name: 'tiktokAbC123.txt', mimeType: 'text/plain', buffer: Buffer.from('tiktok-developers-site-verification=AbC123') });
  await see('Έτοιμο. Πάτα Verify στο TikTok.');
  assert.equal(await (await fetch(`${o.origin}/tiktokAbC123.txt`)).text(), 'tiktok-developers-site-verification=AbC123');
  await keys('tiktok');
  await allow('Σύνδεση με TikTok');
  await keep();
});

test('LinkedIn, the profile and then the company page', async () => {
  await page.goto(`${o.origin}/#connect-linkedin`);
  await keys('linkedin');
  await allow('Σύνδεση με LinkedIn');
  await keep();
  await page.goto(`${o.origin}/#connect-linkedin`);
  await keys('linkedin', page.locator('form.opts').last());
  await allow('Σύνδεση εταιρικής σελίδας');
  await keep();
});

test('Google: one set of keys for Business Profile, Analytics and Play', async () => {
  await page.goto(`${o.origin}/#connect-gbp`);
  await keys('google');
  await allow('Σύνδεση με Google Business');
  assert.equal(await page.locator('main input[type=checkbox]:disabled').count(), 1, 'an unverified place cannot be picked');
  await keep();
  await page.goto(`${o.origin}/#connect-ga4`);
  await see('Αποθηκευμένα κλειδιά Google');
  await allow('Σύνδεση με Google Analytics');
  await page.getByText('Εφαρμογή Πεταλιά').click(); // not this one
  await keep();
  await page.goto(`${o.origin}/#connect-play`);
  await press('Σύνδεση με Google Play');
  await page.locator('#allow').click();
  await page.getByLabel('Όνομα πακέτου').fill('com.example.petalia');
  await press('Σύνδεση');
  await page.waitForURL(/#settings\/accounts$/);
});

test('App Store Connect, with its key file', async () => {
  await page.goto(`${o.origin}/#connect-appstore`);
  await page.getByLabel('Issuer ID').fill(KEYS.appstore.issuer);
  await page.getByLabel('Key ID').fill(KEYS.appstore.key);
  await page.getByLabel('Αρχείο .p8').setInputFiles({ name: 'AuthKey.p8', mimeType: 'application/pkcs8', buffer: Buffer.from(KEYS.appstore.p8) });
  await press('Αποθήκευση');
  await see('Αποθηκευμένα κλειδιά App Store Connect');
  await press('Φέρε τις εφαρμογές μου');
  await page.getByRole('heading', { name: 'Ποιους να κρατήσω;' }).waitFor();
  await keep();
});

test('everything is on the connections screen, and can be checked or removed', async () => {
  await page.goto(`${o.origin}/#connect`);
  assert.equal((await o.me.accounts()).length, 10);
  await page.locator('.conn .acc').nth(9).waitFor();
  await press('Ενέργειες για petalia.example');
  await press('Έλεγχος σύνδεσης');
  await see('Η σύνδεση δουλεύει.');
  await press('Ενέργειες για petalia.example');
  await press('Αποσύνδεση');
  await page.getByRole('dialog').getByRole('button', { name: 'Αποσύνδεση' }).click();
  await see('Αποσυνδέθηκε.');
  await page.locator('.conn .acc').nth(9).waitFor({ state: 'detached' });
  assert.equal(await page.locator('.conn .acc').count(), 9);
});

test('a connection the platform cut off asks to be made again', async () => {
  const { x } = await import('../mock/x.mjs');
  x.db.access.clear(); x.db.refresh.clear();
  page.expects = [/424/];
  await press('Ενέργειες για Πεταλιά', page.locator('.conn', { hasText: 'Αναρτήσεις, mentions, αριθμοί' }));
  await press('Έλεγχος σύνδεσης');
  await page.locator('.conn', { hasText: 'Θέλει σύνδεση' }).waitFor();
  await page.goto(`${o.origin}/#home`);
  await page.locator('.alert', { hasText: 'Πεταλιά, X' }).waitFor();
  await page.getByRole('button', { name: 'Ειδοποιήσεις 1' }).click();
  await page.locator('.notice', { hasText: 'Πεταλιά, X' }).click();
  await allow('Σύνδεση με X');
  await keep();
  assert.ok((await o.me.accounts()).every((a) => a.health === 'ok'));
  page.expects = [];
});

test('settings reach the public pages, and logging out closes the door', async () => {
  await page.getByRole('link', { name: 'Ρυθμίσεις' }).click();
  await page.getByRole('link', { name: 'Δημόσιες σελίδες' }).click();
  await page.getByLabel('Όνομα ή επιχείρηση').fill('Πεταλιά');
  await page.getByLabel('Email επικοινωνίας').fill('hello@petalia.example');
  await press('Αποθήκευση');
  await see('Αποθηκεύτηκε.');
  const visitor = await (await page.context().browser().newContext()).newPage();
  await visitor.goto(`${o.origin}/privacy`);
  await visitor.getByText('hello@petalia.example').first().waitFor();
  await press('Ο λογαριασμός σου: Ιδιοκτήτης');
  await press('Έξοδος');
  await page.getByRole('button', { name: 'Είσοδος', exact: true }).waitFor();
  page.expects = [/401/]; // the only way to find out that nobody is signed in
  await page.goto(`${o.origin}/#inbox`);
  await page.reload();
  await page.getByRole('button', { name: 'Είσοδος', exact: true }).waitFor();
});

test('the browser had nothing to complain about', () => assert.deepEqual(o.trouble, []));
