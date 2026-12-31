// A real browser for the tests, on an Orbit with made-up platforms.
// Needs Playwright: npm install --no-save playwright, npx playwright install chromium

import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setPace } from '../../lib/http.mjs';
import { serve } from '../../scripts/dev.mjs';
import { Client } from '../client.mjs';
import { seed } from '../seed.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
export const SIZES = { wide: { width: 1280, height: 860 }, phone: { width: 390, height: 844 }, small: { width: 360, height: 740 } };

/** Orbit on its own port with its own store, and a browser next to it. */
export async function start({ seeded = false, pace = 0.02 } = {}) {
  setPace(pace);
  const data = await mkdtemp(join(tmpdir(), 'orbit-e2e-'));
  const [app, browser] = await Promise.all([serve({ port: 0, data, demo: true, clock: false, quiet: true }), chromium.launch()]);
  const me = new Client(app.origin);
  await me.login();
  const people = seeded ? await seed(me) : {};
  const trouble = [];

  /** A window of `as`, or of nobody. Whatever the browser complains about ends up in `trouble`. */
  async function open(size = 'wide', { as = me, route = '' } = {}) {
    const touch = size !== 'wide';
    const context = await browser.newContext({ viewport: SIZES[size], isMobile: touch, hasTouch: touch, locale: 'el-GR', timezoneId: 'Europe/Athens', acceptDownloads: true });
    if (as) await context.addCookies(Object.entries(as.jar).map(([name, value]) => ({ name, value, url: app.origin })));
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !(page.expects || []).some((x) => x.test(m.text()))) trouble.push(`${size} ${page.url().replace(app.origin, '')}: ${m.text()}`); });
    page.on('pageerror', (e) => trouble.push(`${size} ${page.url().replace(app.origin, '')}: ${e.stack || e.message}`));
    await page.goto(`${app.origin}/${route && `#${route}`}`);
    return page;
  }
  return { ...app, ...people, world: app.mock.world, me, trouble, open, stop: async () => { await browser.close(); await app.stop(); await rm(data, { recursive: true, force: true }); } };
}
