// What the tests of the writing and the calendar screens share.

import { fileURLToPath } from 'node:url';

export const file = (name) => fileURLToPath(new URL(`../../demo/media/${name}`, import.meta.url));

export function hands(o, page) {
  const sheet = page.getByRole('dialog');
  const press = (name, where = page) => where.getByRole('button', { name, exact: true }).click();
  const chip = (network) => sheet.locator('.who .chip', { has: page.locator(`[title$=", ${network}"]`) }).first();
  return {
    sheet, press, chip,
    see: (text, where = page) => where.getByText(text, { exact: false }).first().waitFor(),
    go: (route) => page.goto(`${o.origin}/#${route}`),
    write: async (text, ...networks) => {
      await press('Νέα ανάρτηση');
      for (const n of networks) await chip(n).click();
      if (text) await sheet.getByLabel('Κείμενο', { exact: true }).fill(text);
    },
    closed: () => sheet.waitFor({ state: 'detached' }),
    uploaded: async (n) => { await sheet.locator('.shot').nth(n - 1).waitFor(); await sheet.locator('.shot .load').first().waitFor({ state: 'detached' }); },
    posts: async () => (await o.me.call('GET', `/posts?from=${new Date(Date.now() - 864e5).toISOString()}&to=${new Date(Date.now() + 90 * 864e5).toISOString()}`)).items,
  };
}
