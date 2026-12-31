// Sends a post to its networks, at most once each.
//
// No network lets us ask "did you already publish this?", so Orbit must never
// send twice by accident. Three things make sure of that:
//  1. One worker holds a post at a time, through a lease in the post itself.
//  2. Right before the one call that makes something public, the worker writes
//     "committing". If it cannot write that, it does not make the call.
//  3. If a worker dies after that, the result is "unknown" and a person decides.
//     Before that point nothing is public, so starting over is safe.

import { takesComment, textFor } from '../public/js/shared/networks.js';
import { Problem } from './problem.mjs';
import { newId } from './crypto.mjs';
import { cache, read, swap } from './store.mjs';
import { one, use } from './accounts.mjs';
import { load } from './media.mjs';
import { commit as commitPost, keyOf } from './posts.mjs';
import { pause } from './http.mjs';

const LEASE = 16 * 60_000; // a background function is stopped after 15 minutes
const BUDGET = 11 * 60_000; // no new attempt starts after this
const TRIES = 3;
const UNSURE = 'Το δίκτυο δεν επιβεβαίωσε ότι τη δημοσίευσε.';
const NO_WORD = 'Η ανάρτηση βγήκε, αλλά δεν ήρθε επιβεβαίωση για το πρώτο σχόλιο. Κοίτα αν μπήκε.';
const BYTES = ['facebook', 'x', 'linkedin']; // the others fetch pictures from Orbit's address

class Lost extends Error {}

/** The only way the worker changes a post: one write at a time, and only while the lease is its own. */
function desk(id, start) {
  let cur = start, queue = Promise.resolve();
  const lease = start.data.lease.id;
  const change = (edit) => {
    const job = queue.then(async () => {
      for (;;) {
        const next = structuredClone(cur.data);
        edit(next);
        const etag = await swap(keyOf(id), next, cur.etag);
        if (etag) { cur = { data: next, etag }; return next; }
        const now = await read(keyOf(id));
        if (now?.data.lease?.id !== lease) throw new Lost();
        cur = now;
      }
    });
    queue = job.catch(() => {});
    return job;
  };
  return { change, result: (account, patch) => change((p) => { p.results[account] = { ...p.results[account], ...patch }; }), get post() { return cur.data; }, idle: () => queue, get cur() { return cur; } };
}

/** The first comment, once the post is out. Whatever happens to it, the post is not sent again. */
async function comment(d, account, { remoteId, note }) {
  const said = [note];
  try {
    await use(account, (ctx, platform) => platform.comment(ctx, { remoteId, text: d.post.comment }));
  } catch (e) {
    if (!(e instanceof Problem)) console.error('comment', d.post.id, e);
    said.push(e.unsure ? NO_WORD : `Η ανάρτηση βγήκε, αλλά το πρώτο σχόλιο δεν μπήκε. ${e instanceof Problem ? e.message : ''}`.trim());
  }
  await d.result(account, { first: undefined, note: said.filter(Boolean).join(' ') || undefined }).catch((e) => { if (!(e instanceof Lost)) throw e; });
}

async function send(d, account, files, origin, end) {
  const p = d.post;
  for (;;) {
    const tries = (d.post.results[account].tries || 0) + 1;
    await d.result(account, { status: 'publishing', phase: 'preparing', tries, error: undefined });
    let committing = false;
    try {
      const to = await one(account).catch(() => { throw new Problem('Ο λογαριασμός δεν είναι πια συνδεδεμένος.', 424); });
      const { network } = to;
      const media = await Promise.all(p.media.map(async (m) => ({ ...m, url: `${origin}${m.url}`, ...((m.type === 'video' || BYTES.includes(network)) && { blob: await files(m.id) }) })));
      const post = { text: textFor(p, network).trim(), media, options: p.options[network] || {} };
      const out = await use(account, (ctx, platform) => platform.publish(ctx, post, async (go) => {
        await d.result(account, { phase: 'committing' });
        committing = true;
        return go();
      }));
      const comments = Boolean(p.comment && out?.remoteId && !out.handed && takesComment(to, p.options));
      await d.result(account, { status: out?.handed ? 'handed' : 'published', phase: undefined, url: out?.url, remoteId: out?.remoteId, note: out?.note, ...(comments && { first: 'waiting' }) });
      if (comments) await comment(d, account, out).catch((e) => console.error('comment', p.id, e));
      return;
    } catch (e) {
      if (e instanceof Lost) return;
      const known = e instanceof Problem;
      if (!known) console.error('publish', p.id, e);
      if (committing && (!known || e.unsure)) { await d.result(account, { status: 'unknown', phase: undefined, error: known ? e.message : UNSURE }); return; }
      if (known && e.retry && tries < TRIES) {
        const wait = e.after || 6000 * 3 ** (tries - 1);
        if (Date.now() + wait < end) { await d.result(account, { phase: 'preparing' }); await pause(wait); continue; }
        await d.result(account, { status: 'waiting', phase: undefined }); // the next run goes on from here
        return;
      }
      await d.result(account, { status: 'failed', phase: undefined, error: known ? e.message : 'Κάτι πήγε στραβά στο Orbit πριν σταλεί. Δοκίμασε ξανά.' });
      return;
    }
  }
}

/** Takes a post that is due, if nobody else has it, and sees it through. */
export async function run(id, origin) {
  const cur = await read(keyOf(id));
  const p = cur && structuredClone(cur.data);
  const now = Date.now();
  if (!p?.due || p.due > now + 60_000 || !(p.state === 'scheduled' || (p.state === 'running' && !(p.lease?.until > now)))) return false;
  p.state = 'running';
  p.lease = { id: newId(), until: now + LEASE };
  for (const a of p.accounts) {
    const r = p.results[a] ||= { status: 'waiting', tries: 0 };
    if (r.phase === 'committing') p.results[a] = { ...r, status: 'unknown', phase: undefined, error: UNSURE };
    else if (r.first === 'waiting') p.results[a] = { ...r, first: undefined, note: NO_WORD };
    else if (r.status === 'publishing') p.results[a] = r.tries >= TRIES ? { ...r, status: 'failed', phase: undefined, error: 'Η αποστολή σταμάτησε στη μέση πριν δημοσιευτεί κάτι. Δοκίμασε ξανά.' } : { ...r, status: 'waiting', phase: undefined };
  }
  const etag = await swap(keyOf(id), p, cur.etag);
  if (!etag) return false;

  const d = desk(id, { data: p, etag });
  const held = new Map();
  const files = (m) => { if (!held.has(m)) held.set(m, load(m)); return held.get(m); };
  const todo = p.accounts.filter((a) => p.results[a].status === 'waiting');
  // Each account on its own: one that fails or waits does not hold the others.
  await Promise.all(todo.map((a) => send(d, a, files, origin, now + BUDGET).catch((e) => { if (!(e instanceof Lost)) console.error('publish', id, e); })));
  await d.idle();

  const left = Object.values(d.post.results).some((r) => r.status === 'waiting' || r.status === 'publishing');
  try {
    if (left) await d.change((x) => { x.lease = null; });
    else await commitPost(d.cur, { ...d.post, state: 'done', lease: null, due: null, queue: null });
  } catch (e) { console.error('publish', id, 'finish', e.message); }
  await Promise.all(todo.map((a) => cache().delete(`feed/${a}`).catch(() => {})));
  return true;
}

