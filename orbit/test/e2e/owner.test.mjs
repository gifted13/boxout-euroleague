// The first time the owner opens Orbit: a link, a password, and from then on
// the front door.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { newLink } from '../../lib/owner.mjs';
import { hands } from './hands.mjs';
import { start } from './window.mjs';

const FIRST = 'ποδήλατο στην παραλία', SECOND = 'μια βόλτα ως το Μέγαρο';
const link = newLink(), route = `join-${link.token}`;
let o, page, I;
before(async () => { o = await start(); delete process.env.APP_PASSWORD; });
after(() => o?.stop());

test('before the link, the address says what to do', async () => {
  const early = await o.open('phone', { as: null });
  early.expects = [/503/];
  await early.getByRole('heading', { name: 'Μένει η πρώτη είσοδος' }).waitFor();
  await early.close();
});

test('the link asks for a password and opens Orbit', async () => {
  process.env.APP_OWNER_LINK = link.print;
  page = await o.open('phone', { as: null, route });
  page.expects = [/401/];
  I = hands(o, page);
  await I.see('Αυτό το Orbit είναι δικό σου.');
  await page.getByLabel('Νέος κωδικός').fill(FIRST);
  assert.ok(await page.getByRole('button', { name: 'Μπες στο Orbit' }).isDisabled());
  await page.getByLabel('Ξανά ο κωδικός').fill(FIRST);
  await I.press('Μπες στο Orbit');
  await page.locator('main.page-home').waitFor();
  assert.ok(!page.url().includes('join-'));
  await I.go('settings/accounts');
  await page.getByRole('heading', { name: 'Google Analytics' }).waitFor();
});

test('opened again, the same link is one more way in', async () => {
  await page.goto('about:blank');
  await I.go(route);
  await page.locator('main.page-home').waitFor();

  const other = await o.open('wide', { as: null, route });
  other.expects = [/401|403/];
  await other.getByText('Ο σύνδεσμος έχει ήδη χρησιμοποιηθεί ή έληξε.').waitFor();
  assert.equal(await other.getByLabel('Email').count(), 0, 'the owner’s door, and not the team’s');
  await other.getByLabel('Κωδικός').fill('κάτι άλλο εντελώς');
  await hands(o, other).press('Είσοδος');
  await other.getByRole('alert').getByText('Ο κωδικός δεν είναι σωστός.').waitFor();
  await other.getByLabel('Κωδικός').fill(FIRST);
  await hands(o, other).press('Είσοδος');
  await other.locator('main.page-home').waitFor();
});

test('the password changes in the settings', async () => {
  await I.go('settings/me');
  await page.getByLabel('Τωρινός κωδικός').fill(FIRST);
  await page.getByLabel('Νέος κωδικός').fill(SECOND);
  await I.press('Αλλαγή κωδικού');
  await I.see('Ο κωδικός άλλαξε.');
  await page.reload();
  await page.getByLabel('Τωρινός κωδικός').waitFor();
});

test('a member’s used link leads to the team’s door', async () => {
  await page.context().clearCookies();
  await page.goto('about:blank');
  await I.go('join-000000000000.gone');
  await page.getByLabel('Email').waitFor();
  await I.see('Ο σύνδεσμος έχει ήδη χρησιμοποιηθεί ή έληξε.');
});

test('nothing complained on the way', () => assert.deepEqual(o.trouble, []));
