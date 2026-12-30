// Every screen, at the size of a computer, a phone and a small phone.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ORDER } from '../../public/js/shared/networks.js';
import { SIZES, start } from './window.mjs';

let o;
before(async () => { o = await start({ seeded: true }); });
after(() => o?.stop());

const ROUTES = ['today', 'schedule', 'inbox', 'reviews', 'reports', 'connect', ...ORDER.map((n) => `connect-${n}`), 'preferences'];

/** What a page must not have, whatever is on it. */
const faults = () => {
  const out = [];
  const shown = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0'; };
  const scrolls = (e) => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (['auto', 'scroll', 'hidden', 'clip'].includes(getComputedStyle(x).overflowX)) return true; return false; };
  const what = (e) => `${e.tagName.toLowerCase()}.${e.getAttribute('class') || ''} "${(e.textContent || '').trim().slice(0, 40)}"`;
  if (document.documentElement.scrollWidth > innerWidth) out.push(`the page is ${document.documentElement.scrollWidth}px wide on a ${innerWidth}px screen`);
  for (const e of document.querySelectorAll('body *')) {
    if (!shown(e)) continue;
    const r = e.getBoundingClientRect();
    if ((r.right > innerWidth + 1 || r.left < -1) && !scrolls(e)) out.push(`outside the screen: ${what(e)}`);
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && !e.closest('svg, .bub') && parseFloat(getComputedStyle(e).fontSize) < 12.5) out.push(`too small to read: ${what(e)}`);
  }
  const named = (e) => (e.getAttribute('aria-label') || e.textContent || e.title || (e.labels && [...e.labels].map((l) => l.textContent).join('')) || e.placeholder || '').trim();
  for (const e of document.querySelectorAll('button, a, input, select, textarea, [role=button]')) if (shown(e) && !named(e)) out.push(`without a name: ${what(e)}`);
  for (const e of document.querySelectorAll('img')) if (!e.hasAttribute('alt')) out.push(`picture without alt: ${e.src}`);
  for (const e of document.querySelectorAll('img')) if (e.complete && !e.naturalWidth && shown(e)) out.push(`broken picture: ${e.src}`);
  if (document.querySelectorAll('h1').length !== 1) out.push(`${document.querySelectorAll('h1').length} main headings`);
  if (/undefined|NaN|\[object|Invalid Date|null/.test(document.body.innerText)) out.push(`a value that did not turn into text: ${document.body.innerText.match(/.{0,40}(undefined|NaN|\[object|Invalid Date|null).{0,40}/)[0]}`);
  return out;
};
const settle = async (page) => { await page.waitForLoadState('networkidle'); await page.locator('.spin').first().waitFor({ state: 'detached' }); };

for (const size of Object.keys(SIZES)) {
  test(`${size}: every screen fits and can be read`, async () => {
    const found = {};
    await Promise.all([0, 1, 2].map(async (k) => {
      const page = await o.open(size);
      for (const r of ROUTES.filter((_, n) => n % 3 === k)) {
        await page.goto(`${o.origin}/#${r}`);
        await page.locator('h1').first().waitFor();
        await settle(page);
        const bad = await page.evaluate(faults);
        if (bad.length) found[r] = bad;
        assert.ok(await page.locator('main').innerText(), r);
      }
      await page.close();
    }));
    assert.deepEqual(found, {});
  });

  test(`${size}: the calendar, a post, a message and the composer`, async () => {
    const page = await o.open(size, { route: 'schedule' });
    const dialog = page.getByRole('dialog');
    const check = async (what) => { await settle(page); assert.deepEqual((await page.evaluate(faults)).filter((f) => !/main headings/.test(f)), [], what); };
    for (const mode of ['Μήνας', 'Εβδομάδα', 'Λίστα', 'Πρόχειρα']) { await page.getByRole('button', { name: mode, exact: true }).click(); await check(mode); }
    await page.locator('.slot').first().click();
    await dialog.waitFor();
    await check('a post');
    await dialog.getByRole('button', { name: 'Επεξεργασία' }).click();
    await dialog.getByRole('heading', { name: 'Επεξεργασία' }).waitFor();
    for (const c of await dialog.locator('.who .chip').all()) if (await c.getAttribute('aria-pressed') === 'false') await c.click();
    await dialog.getByRole('button', { name: 'Αργότερα' }).click();
    await check('the composer with every account');
    // The buttons that finish the job must be within reach without scrolling.
    const go = await dialog.getByRole('button', { name: 'Προγραμμάτισε' }).boundingBox();
    assert.ok(go && go.y + go.height <= SIZES[size].height && go.x + go.width <= SIZES[size].width, 'the main button is on the screen');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Πέταξέ το' }).click();
    await dialog.waitFor({ state: 'detached' });
    await page.goto(`${o.origin}/#inbox`);
    await page.locator('.msg').first().click();
    await page.locator('.thread').waitFor();
    await check('a message');
    if (size !== 'wide') { await page.getByRole('button', { name: 'Πίσω στη λίστα' }).click(); await page.locator('.msg').first().waitFor(); }
    await page.close();
  });
}

test('the keyboard is enough', async () => {
  const page = await o.open('wide', { route: 'schedule' });
  await page.locator('.slip').first().waitFor();
  await page.locator('.slip[role=button]').first().focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  assert.ok(await page.evaluate(() => document.querySelector('dialog').contains(document.activeElement)), 'the focus is inside the open window');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.ok(await page.evaluate(() => document.activeElement?.matches('.slip')), 'and goes back to where it was');
  await page.getByRole('button', { name: 'Μενού' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('link', { name: 'Ρυθμίσεις' }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Ρυθμίσεις' }).waitFor({ state: 'detached' });
  await page.close();
});

test('an address that leads nowhere opens the first screen', async () => {
  const page = await o.open('wide', { route: 'nothing-here' });
  await page.locator('.dial').waitFor();
  await page.goto(`${o.origin}/#connect-nothing`);
  await page.getByText('Δεν υπάρχει αυτός ο οδηγός').waitFor();
  await page.goto(`${o.origin}/#%E0%A4%A`);
  await page.locator('.dial').waitFor();
  await page.close();
});

test('the browser had nothing to complain about', () => assert.deepEqual(o.trouble, []));
