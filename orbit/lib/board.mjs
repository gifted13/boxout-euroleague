// What people set up inside Orbit: tags, saved replies, views of the inbox,
// notes on the calendar and the hours of the queues. All of it is small, so it
// is one document, and one read brings everything a screen needs.

import { COLORS } from '../public/js/shared/board.js';
import { QUEUE, isZone } from '../public/js/shared/queue.js';
import { Problem } from './problem.mjs';
import { newId } from './crypto.mjs';
import { get, update } from './store.mjs';

const KEY = 'board';
const words = (v, max, missing) => {
  const s = typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max) : '';
  if (!s) throw new Problem(missing, 422);
  return s;
};
const color = (v) => (Object.hasOwn(COLORS, v) ? v : 'violet');
const some = (v, ok) => [...new Set(Array.isArray(v) ? v : [])].filter((x) => typeof x === 'string' && x.length <= 200 && ok(x)).slice(0, 100);
const any = () => true;

const KINDS = {
  tags: { max: 200, clean: (b) => ({ name: words(b.name, 40, 'Δώσε όνομα στην ετικέτα.').replace(/\s+/g, ' '), color: color(b.color) }), same: 'Υπάρχει ήδη ετικέτα με αυτό το όνομα.' },
  replies: { max: 200, clean: (b) => ({ name: words(b.name, 80, 'Δώσε τίτλο στην απάντηση.'), text: words(b.text, 4000, 'Γράψε το κείμενο της απάντησης.') }) },
  views: { max: 50, clean: (b) => ({ name: words(b.name, 60, 'Δώσε όνομα στην προβολή.'), accounts: some(b.accounts, any), kinds: some(b.kinds, (k) => ['comment', 'mention'].includes(k)), tags: some(b.tags, any), people: some(b.people, any), done: b.done === true }), same: 'Υπάρχει ήδη προβολή με αυτό το όνομα.' },
  notes: { max: 1000, clean: (b) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(b.day || '')) throw new Problem('Διάλεξε ημέρα.', 422);
    return { day: b.day, text: words(b.text, 500, 'Γράψε τη σημείωση.'), color: color(b.color) };
  } },
};
const rule = (kind) => { if (!Object.hasOwn(KINDS, kind)) throw new Problem('Δεν υπάρχει αυτή η διεύθυνση.', 404); return KINDS[kind]; };
const gone = () => new Problem('Δεν υπάρχει πια. Ίσως το έσβησε κάποιος άλλος.', 404);

export async function board() {
  const d = await get(KEY);
  return { tags: d?.tags || [], replies: d?.replies || [], views: d?.views || [], notes: d?.notes || [], queues: d?.queues || {} };
}

/** Adds one, or changes the one with that id. */
export async function keep(kind, id, body) {
  const { max, clean, same } = rule(kind);
  const item = { id: id || newId(6), ...clean(body) };
  await update(KEY, (d) => {
    const list = d?.[kind] || [], k = list.findIndex((x) => x.id === item.id);
    if (id && k < 0) throw gone();
    if (!id && list.length >= max) throw new Problem(`Χωράνε έως ${max}. Σβήσε κάτι παλιό πρώτα.`, 422);
    if (same && list.some((x) => x.id !== item.id && x.name.localeCompare(item.name, 'el', { sensitivity: 'base' }) === 0)) throw new Problem(same, 422);
    return { ...d, [kind]: k < 0 ? [...list, item] : list.with(k, item) };
  });
  return item;
}
export async function drop(kind, id) {
  rule(kind);
  await update(KEY, (d) => (d?.[kind]?.some((x) => x.id === id) ? { ...d, [kind]: d[kind].filter((x) => x.id !== id) } : undefined));
}

/** The ids of a list that are tags. Those of deleted tags fall away. */
export async function onlyTags(ids) {
  if (!Array.isArray(ids) || !ids.length) return [];
  const { tags } = await board();
  return tags.filter((t) => ids.includes(t.id)).map((t) => t.id);
}

/* ---------- queues ---------- */

function hours(times) {
  const out = {};
  for (let day = 1; day <= 7; day += 1) {
    const list = [...new Set(Array.isArray(times?.[day]) ? times[day] : [])].filter((m) => Number.isInteger(m) && m >= 0 && m < 1440 && m % 5 === 0).sort((a, b) => a - b);
    if (list.length > QUEUE.times) throw new Problem(`Κάθε ημέρα χωράει έως ${QUEUE.times} ώρες.`, 422);
    if (list.length) out[day] = list;
  }
  return out;
}
export async function saveQueue(account, body) {
  const patch = {};
  if (body.times) {
    if (!isZone(body.zone)) throw new Problem('Άγνωστη ζώνη ώρας.', 422);
    Object.assign(patch, { times: hours(body.times), zone: body.zone });
  }
  if (typeof body.paused === 'boolean') patch.paused = body.paused;
  await update(KEY, (d) => ({ ...d, queues: { ...d?.queues, [account]: { times: {}, zone: 'Europe/Athens', ...d?.queues?.[account], ...patch } } }));
}
export const dropQueue = (account) => update(KEY, (d) => { if (!d?.queues?.[account]) return undefined; const { [account]: _, ...queues } = d.queues; return { ...d, queues }; });
