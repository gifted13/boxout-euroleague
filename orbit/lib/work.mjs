// What runs without a browser: the clock, and the worker it starts.

import { originOf } from './env.mjs';
import { fromInside } from './auth.mjs';
import { ready } from './ready.mjs';
import { create, docs, get, keys, remove } from './store.mjs';
import { checkAll } from './accounts.mjs';
import { PENDING } from './connect.mjs';
import { board } from './board.mjs';
import { arrange, dueNow } from './posts.mjs';
import { run } from './publish.mjs';
import { wake } from './api.mjs';
import * as live from './live.mjs';
import * as media from './media.mjs';

/** Every five minutes: start whatever is due. Once a day: look after the house. */
export async function tick(req) {
  const ids = await dueNow();
  const now = new Date(), today = now.toISOString().slice(0, 10);
  const jobs = ids.map((post) => ({ post }));
  if (now.getUTCHours() >= 3 && await create(`daily/${today}`, {})) jobs.push({ daily: today });
  await Promise.all(jobs.map((job) => wake(req, job)));
  return ids.length;
}

async function daily(today) {
  for (const job of [checkAll, live.sweep, media.sweep, async () => { for (const id of Object.keys((await board()).queues)) await arrange(id); }, async () => {
    for (const k of await keys('pending/')) { const p = await get(k); if (!p || Date.now() - p.at > PENDING) await remove(k); }
    for (const k of await keys('daily/')) if (k !== `daily/${today}`) await docs().delete(k);
  }]) await job().catch((e) => console.error('daily', e));
}

export async function worker(req) {
  const body = await req.text();
  await ready();
  if (req.method !== 'POST' || !fromInside(req, body)) return new Response('Not found', { status: 404 });
  const job = JSON.parse(body);
  if (job.post) await run(job.post, originOf(req));
  if (job.daily) await daily(job.daily);
  return new Response(null, { status: 204 });
}
