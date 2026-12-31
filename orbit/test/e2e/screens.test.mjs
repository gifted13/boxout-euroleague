// Every screen, at the size of a computer, a phone and a small phone.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ORDER } from '../../public/js/shared/networks.js';
import { SIZES, start } from './window.mjs';

let o;
before(async () => { o = await start({ seeded: true }); });
after(() => o?.stop());

const ROUTES = ['home', 'inbox', 'inbox/comments', 'inbox/mentions', 'inbox/mine', 'inbox/saved', 'inbox/done', 'calendar', 'queue', 'drafts', 'approval', 'rejected', 'failed', 'reviews', 'reports', 'reports/posts',
  'reports/facebook_104400110022', 'reports/instagram_17841400000000001', 'reports/ga4_321', 'reports/gbp_4455667788', 'settings', ...['me', 'accounts', 'team', 'tags', 'replies', 'queue', 'pages', 'data'].map((s) => `settings/${s}`), ...ORDER.map((n) => `connect-${n}`)];
const PAGES = 4;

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
/** Until nothing is loading and nothing is sliding in. */
const settle = async (page) => {
  await page.waitForLoadState('networkidle');
  await page.locator('.spin').first().waitFor({ state: 'detached' });
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
};

for (const size of Object.keys(SIZES)) {
  test(`${size}: every screen fits and can be read`, async () => {
    const found = {};
    await Promise.all(Array.from({ length: PAGES }, async (_, k) => {
      const page = await o.open(size);
      for (const r of ROUTES.filter((__, n) => n % PAGES === k)) {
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
    const page = await o.open(size, { route: 'calendar' });
    const dialog = page.getByRole('dialog');
    const check = async (what) => { await settle(page); assert.deepEqual((await page.evaluate(faults)).filter((f) => !/main headings/.test(f)), [], what); };
    for (const mode of ['Μήνας', 'Εβδομάδα', 'Λίστα']) {
      await page.getByRole('button', { name: mode, exact: true }).click();
      await check(mode);
      if (mode !== 'Εβδομάδα') continue;
      const today = await page.locator('.dayhead.now').boundingBox();
      assert.ok(today.x >= 0 && today.x + today.width <= SIZES[size].width + 1, 'the week opens with today in sight');
      await page.locator('.hours').evaluate((e) => { e.scrollLeft = e.scrollWidth; });
      const edge = await page.locator('.hours').boundingBox(), hour = await page.locator('.hour').first().boundingBox();
      assert.ok(Math.abs(hour.x - edge.x) < 2, 'the hours stay beside the last day too');
    }
    await page.locator('.pcard', { hasText: 'Ήρθαν τα νέα κράνη' }).locator('.pbody').click();
    await dialog.waitFor();
    await check('a post');
    await dialog.getByRole('button', { name: 'Επεξεργασία' }).click();
    await dialog.getByRole('heading', { name: 'Επεξεργασία' }).waitFor();
    await dialog.getByRole('button', { name: /^Λογαριασμοί:/ }).click();
    await check('the list of accounts');
    await dialog.getByRole('button', { name: 'Όλοι' }).click();
    await page.keyboard.press('Escape');
    await dialog.getByRole('switch', { name: 'Προσαρμογή ανά δίκτυο' }).check();
    await check('the composer with every account');
    // The button that finishes the job must be within reach without scrolling.
    const go = await dialog.getByRole('button', { name: 'Προγραμματισμός', exact: true }).boundingBox();
    assert.ok(go && go.y + go.height <= SIZES[size].height && go.x + go.width <= SIZES[size].width, 'the main button is on the screen');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Πέταξέ τες' }).click();
    await dialog.waitFor({ state: 'detached' });
    await page.goto(`${o.origin}/#inbox`);
    await page.locator('.msg .opener').first().click();
    await page.locator('.thread').waitFor();
    await check('a message');
    await page.locator('.read').getByRole('button', { name: 'Ανάθεση' }).click();
    await page.getByLabel('Σημείωση (προαιρετική)').waitFor();
    await check('who takes care of it');
    await page.keyboard.press('Escape');
    if (size !== 'wide') { await page.getByRole('button', { name: 'Πίσω στη λίστα' }).click(); await page.locator('.msg').first().waitFor(); }
    await page.getByRole('button', { name: 'Επιλογές για το inbox' }).click();
    await page.getByRole('button', { name: 'Επιλογή πολλών' }).click();
    await page.locator('.msg').getByRole('checkbox').first().check();
    await page.getByRole('group', { name: 'Ενέργειες για τα επιλεγμένα' }).waitFor();
    await check('several at once');
    await page.close();
  });

  test(`${size}: the menu, the notifications and the help`, async () => {
    const page = await o.open(size);
    const dialog = page.getByRole('dialog');
    const check = async (what) => { await settle(page); assert.deepEqual((await page.evaluate(faults)).filter((f) => !/main headings/.test(f)), [], what); };
    const menu = async () => { if (size !== 'wide') { await page.getByRole('button', { name: /^Μενού/ }).click(); await dialog.waitFor(); } };
    await menu();
    await check('the menu');
    await page.getByRole('button', { name: /^Ειδοποιήσεις/ }).last().click();
    await page.locator('.notice').first().waitFor();
    await check('the notifications');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await menu();
    await page.getByRole('button', { name: 'Βοήθεια' }).last().click();
    await dialog.getByRole('heading', { name: 'Συντομεύσεις' }).waitFor();
    await check('the help');
    await page.close();
  });

  test(`${size}: the doors`, async () => {
    const page = await o.open(size, { as: null });
    const check = async (what) => { await settle(page); assert.deepEqual(await page.evaluate(faults), [], what); await page.screenshot({ path: process.env.SHOTS && `${process.env.SHOTS}/${what.replaceAll(' ', '-')}-${size}.png` }); };
    page.expects = [/40[13]/];
    await page.getByLabel('Κωδικός').fill('something else');
    await page.getByRole('button', { name: 'Είσοδος', exact: true }).click();
    await page.getByRole('alert').waitFor();
    await check('the door of the owner');
    await page.getByRole('button', { name: 'Είσοδος ως μέλος της ομάδας' }).click();
    await page.getByLabel('Email').waitFor();
    await check('the door of a member');
    const { member, link } = await o.me.call('POST', '/team', { name: 'Νέο μέλος', email: `${size}@petalia.example`, role: 'read' });
    await page.goto(link);
    await page.reload();
    await page.getByLabel('Νέος κωδικός').fill('a long enough password');
    await page.getByLabel('Ξανά ο κωδικός').fill('another');
    await check('the door of somebody new');
    await page.getByLabel('Ξανά ο κωδικός').fill('a long enough password');
    await o.me.call('DELETE', `/team/${member.id}`);
    await page.getByRole('button', { name: 'Μπες στο Orbit' }).click();
    await page.getByRole('alert').waitFor();
    await page.goto(link);
    await page.reload();
    await page.getByText('Ο σύνδεσμος έχει ήδη χρησιμοποιηθεί ή έληξε.').waitFor();
    await check('the door after a used link');
    await page.close();
  });
}

test('the menu folds, and stays folded', async () => {
  const page = await o.open('wide', { route: 'queue' });
  const queue = page.locator('.side').getByRole('link', { name: /^Ουρά/ });
  assert.equal(await queue.getAttribute('aria-current'), 'page');
  await page.getByRole('button', { name: 'Υπομενού: Δημοσίευση' }).click();
  await queue.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Υπομενού: Αναφορές' }).click();
  await page.locator('.side').getByRole('link', { name: 'petalia.example' }).waitFor();
  await page.getByRole('button', { name: 'Σύμπτυξη μενού' }).click();
  await page.locator('.app.slim').waitFor();
  assert.ok((await page.locator('.column').boundingBox()).width < 100);
  await page.reload();
  await page.locator('.app.slim').waitFor();
  assert.deepEqual(await page.evaluate(faults), []);
  await page.getByRole('button', { name: 'Άνοιγμα μενού' }).click();
  await page.locator('.app:not(.slim)').waitFor();
  await page.close();
});

test('no name in the menu is cut, even next to a scrollbar', async () => {
  const page = await o.open('wide');
  await page.locator('.side nav').evaluate((nav) => { nav.style.paddingRight = '25px'; });
  for (const name of ['Inbox', 'Δημοσίευση', 'Αναφορές']) {
    const fold = page.getByRole('button', { name: `Υπομενού: ${name}` });
    if (await fold.getAttribute('aria-expanded') === 'false') await fold.click();
  }
  const names = page.locator('.side nav .sub a:not(:has(svg)) .clip');
  assert.ok(await names.count() >= 14);
  assert.deepEqual(await names.evaluateAll((all) => all.filter((x) => x.scrollWidth > x.clientWidth).map((x) => x.textContent)), []);
  await page.close();
});

test('the month keeps every hour in sight when the window gets narrow', async () => {
  const page = await o.open('wide', { route: 'calendar' });
  await page.getByRole('button', { name: 'Μήνας', exact: true }).click();
  await page.locator('.slip').first().waitFor();
  for (const width of [1440, 1200, 1024, 820]) {
    await page.setViewportSize({ width, height: 860 });
    assert.deepEqual(await page.locator('.slip').evaluateAll((all) => all.filter((s) => {
      const t = s.querySelector('.t'), a = t.getBoundingClientRect(), b = s.querySelector('.marks').getBoundingClientRect();
      return t.scrollWidth > t.clientWidth + 1 || s.scrollWidth > s.clientWidth + 1 || (a.right > b.left && a.bottom > b.top && a.top < b.bottom);
    }).map((s) => s.textContent)), [], `${width} pixels`);
  }
  await page.close();
});

test('the keyboard is enough', async () => {
  const page = await o.open('wide', { route: 'calendar' });
  await page.getByRole('button', { name: 'Λίστα', exact: true }).click();
  await page.locator('.pbody').first().focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  assert.ok(await page.evaluate(() => document.querySelector('dialog').contains(document.activeElement)), 'the focus is inside the open window');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.ok(await page.evaluate(() => document.activeElement?.matches('.pbody')), 'and goes back to where it was');
  await page.getByRole('button', { name: 'Εβδομάδα', exact: true }).click();
  await page.locator('.hcard[role=button]').first().focus();
  await page.keyboard.press('Enter');
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: /^Ο λογαριασμός σου/ }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('link', { name: 'Το προφίλ μου' }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Το προφίλ μου' }).waitFor({ state: 'detached' });
  await page.locator('h1').click();
  await page.keyboard.press('c');
  await page.getByRole('dialog', { name: 'Νέα ανάρτηση' }).waitFor();
  assert.ok(await page.evaluate(() => document.activeElement?.matches('.pen textarea')), 'ready to write');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  for (const [key, title] of [['i', 'Όλα τα μηνύματα'], ['q', 'Ουρά'], ['d', 'Πρόχειρα'], ['r', 'Κριτικές'], ['a', 'Όλοι οι λογαριασμοί'], ['s', 'Ρυθμίσεις'], ['c', 'Ημερολόγιο']]) {
    await page.keyboard.press('g'); await page.keyboard.press(key);
    await page.getByRole('heading', { name: title, level: 1, exact: true }).waitFor();
  }
  await page.close();
});

test('an address that leads nowhere opens the first screen, and the old ones still lead somewhere', async () => {
  const page = await o.open('wide', { route: 'nothing-here' });
  const first = page.locator('.homes');
  await first.waitFor();
  await page.goto(`${o.origin}/#connect-nothing`);
  await page.getByText('Δεν υπάρχει αυτός ο οδηγός').waitFor();
  await page.goto(`${o.origin}/#%E0%A4%A`);
  await first.waitFor();
  for (const [from, title] of [['schedule', 'Ημερολόγιο'], ['connect', 'Συνδέσεις'], ['preferences', 'Ρυθμίσεις']]) {
    await page.goto(`${o.origin}/#${from}`);
    await page.getByRole('heading', { name: title, level: 1, exact: true }).waitFor();
  }
  await page.goto(`${o.origin}/#today`);
  await first.waitFor();
  await page.close();
});

test('an answer that comes while a screen is being drawn is not missed', async () => {
  const page = await o.open('wide');
  const text = await page.evaluate(async () => {
    const [{ setBackend, touch, useApi }, { html, render }] = await Promise.all([import('/js/api.js'), import('/vendor/preact-htm.js')]);
    const box = document.createElement('div'), Probe = () => html`<p>${useApi('/probe').data || 'old'}</p>`;
    let answer;
    setBackend(() => new Promise((yes) => { answer = yes; }));
    touch('/probe'); // asked by the screen before this one
    render(html`<${Probe}/>`, box); // drawn, and not listening yet
    answer('new');
    await new Promise((yes) => { setTimeout(yes, 400); });
    return box.textContent;
  });
  assert.equal(text, 'new');
  await page.close();
});

test('the browser had nothing to complain about', () => assert.deepEqual(o.trouble, []));
