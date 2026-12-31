// What a person does again and again, for the tests that write posts.

import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

export const file = (name) => fileURLToPath(new URL(`../../demo/media/${name}`, import.meta.url));

export function hands(o, page) {
  const sheet = page.getByRole('dialog');
  const press = (name, where = page) => where.getByRole('button', { name, exact: true }).click();
  const see = (text, where = page) => where.getByText(text, { exact: false }).first().waitFor();
  /** Ticks the first account of each network, or takes its tick away. */
  const pick = async (...networks) => {
    await sheet.getByRole('button', { name: /^Λογαριασμοί:/ }).click();
    for (const n of networks) await sheet.locator('.opt', { has: page.getByText(n, { exact: true }) }).first().click();
    await page.keyboard.press('Escape'); // the list, and not the window under it
  };
  const posts = async () => (await o.me.call('GET', `/posts?from=${new Date(Date.now() - 864e5).toISOString()}&to=${new Date(Date.now() + 90 * 864e5).toISOString()}`)).items;
  /** Asks until it is so. */
  const until = async (check, what) => { for (let n = 0; n < 125; n += 1) { if (await check()) return; await page.waitForTimeout(40); } assert.fail(what); };
  return {
    sheet, press, see, pick, posts, until,
    go: (route) => page.goto(`${o.origin}/#${route}`),
    card: (text) => page.locator('.pcard', { hasText: text }),
    write: async (text, ...networks) => {
      await page.locator('.side .new').click();
      if (networks.length) await pick(...networks);
      if (text) await sheet.getByLabel('Κείμενο', { exact: true }).fill(text);
    },
    /** `day` counts from today, `at` is 'HH:MM'. */
    when: async (how, day, at) => {
      await sheet.getByLabel('Πότε θα βγει').selectOption(how);
      if (day !== undefined) await sheet.getByLabel('Ημέρα').selectOption({ index: day });
      if (at) { await sheet.getByLabel('Ώρα', { exact: true }).selectOption(String(Number(at.slice(0, 2)))); await sheet.getByLabel('Λεπτά').selectOption(String(Number(at.slice(3)))); }
    },
    closed: () => sheet.waitFor({ state: 'detached' }),
    uploaded: async (n) => { await sheet.locator('.shot').nth(n - 1).waitFor(); await sheet.locator('.shot .load').first().waitFor({ state: 'detached' }); },
    /** Waits for the post with this text to be on every network. */
    out: (text) => until(async () => (await posts()).some((p) => p.text === text && p.status === 'published'), `«${text}» did not go out`),
  };
}
