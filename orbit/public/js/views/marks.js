// Completing, saving and tagging messages and reviews: one, or many together.

import { html } from '../../vendor/preact-htm.js';
import { Btn, Icon, toast, useApp } from '../ui.js';
import { amend, put } from '../api.js';
import { count } from '../format.js';
import { TagPick } from './parts.js';

export const keyOf = (x) => `${x.account}|${x.id}`;
const changed = (x, c) => ({ ...x, ...(typeof c.done === 'boolean' && { done: c.done }), ...(typeof c.saved === 'boolean' && { saved: c.saved }),
  ...(c.tag && { tags: [...x.tags.filter((t) => t !== c.tag), c.tag] }), ...(c.untag && { tags: x.tags.filter((t) => t !== c.untag) }) });

/** Every screen shows the change at once, and takes it back if Orbit could not keep it. `kind` is inbox or reviews. */
export async function mark(kind, items, change) {
  const old = new Map(items.map((x) => [keyOf(x), x]));
  const each = (edit) => amend(`/live/${kind}`, (d) => ({ ...d, items: d.items.map((x) => (old.has(keyOf(x)) ? edit(x) : x)) }));
  each((x) => changed(x, change));
  try { await put('/marks', { items: items.map(({ account, id }) => ({ account, id })), ...change }); } catch (e) {
    each((x) => { const { done, saved, tags } = old.get(keyOf(x)); return { ...x, done, saved, tags }; });
    toast(e.message);
    return false;
  }
  if (change.done) toast(items.length > 1 ? `Ολοκληρώθηκαν ${items.length}.` : 'Ολοκληρώθηκε.', { label: 'Αναίρεση', run: () => mark(kind, items, { done: false }) });
  return true;
}

/** Complete, save, tag: the same three buttons wherever a message or a review stands. */
export function MarkButtons({ kind, x, onDone, saves = true }) {
  const { may } = useApp();
  if (!may('needs')) return null;
  const name = x.done ? 'Άνοιξέ το ξανά' : 'Ολοκλήρωση', keep = x.saved ? 'Να μη μείνει στα αποθηκευμένα' : 'Αποθήκευση για μετά';
  return html`<${TagPick} end has=${(t) => x.tags.includes(t)} onToggle=${(t, on) => mark(kind, [x], on ? { tag: t } : { untag: t })}/>
    ${saves && html`<button type="button" class="ibtn slim" aria-label=${keep} title=${keep} aria-pressed=${String(Boolean(x.saved))} onClick=${() => mark(kind, [x], { saved: !x.saved })}><${Icon} i=${x.saved ? 'marked' : 'mark'} s=${19}/></button>`}
    <button type="button" class=${`ibtn slim ${x.done ? 'isdone' : ''}`} aria-label=${name} title=${name} onClick=${() => { if (onDone) onDone(!x.done); else mark(kind, [x], { done: !x.done }); }}><${Icon} i=${x.done ? 'ok' : 'check'} s=${19}/></button>`;
}

export const Tick = ({ name, on, onChange }) => html`<label class="tickbox"><input type="checkbox" aria-label=${`Επιλογή: ${name}`} checked=${on} onChange=${onChange}/></label>`;

/** Appears once something is ticked, and works on all of it. `onDone` hears what was finished. */
export function Bulk({ kind, shown, picked, onPick, onDone, saves = true }) {
  const items = shown.filter((x) => picked.has(keyOf(x)));
  if (!items.length) return null;
  const run = async (change) => { if (change.done) onDone?.(items); if (await mark(kind, items, change) && change.done) onPick(new Set()); };
  const all = items.length === shown.length;
  return html`<div class="bulk" role="group" aria-label="Ενέργειες για τα επιλεγμένα">
    <label class="check"><input type="checkbox" checked=${all} aria-label="Όλα όσα φαίνονται" onChange=${() => onPick(new Set(all ? [] : shown.map(keyOf)))}/><b>${count(items.length, 'επιλεγμένο', 'επιλεγμένα')}</b></label><span class="grow"></span>
    <${Btn} kind="slim" i="check" onClick=${() => run({ done: true })}>Ολοκλήρωση<//>
    <${TagPick} cls="btn slim" button=${html`<${Icon} i="tag" s=${17}/>Ετικέτα`} has=${(t) => items.every((x) => x.tags.includes(t))} onToggle=${(t, on) => run(on ? { tag: t } : { untag: t })}/>
    ${saves && html`<${Btn} kind="slim" i="mark" onClick=${() => run({ saved: true })}>Αποθήκευση<//>`}
    <button type="button" class="ibtn slim" aria-label="Καμία επιλογή" title="Καμία επιλογή" onClick=${() => onPick(new Set())}><${Icon} i="x" s=${18}/></button></div>`;
}
/** Ticks one, or takes its tick away. */
export const flip = (picked, x) => { const next = new Set(picked), k = keyOf(x); if (!next.delete(k)) next.add(k); return next; };
