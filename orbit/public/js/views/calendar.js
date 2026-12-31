// The calendar: everything that goes out and everything that went out, as a
// list, a week by the hour, or a month.

import { html, useEffect, useRef, useState } from '../../vendor/preact-htm.js';
import { Btn, Choose, Dialog, Empty, Failures, Head, Icon, Marks, Seg, Spin, Thumb, Wait, toast, useApp, useKept, useSaved, useScreen } from '../ui.js';
import { live, postsChanged, put, useApi, useMany } from '../api.js';
import { netName, textFor } from '../shared/networks.js';
import { addDays, cap, count, dayName, dayShort, isoDay, month, pad, sameDay, startOfDay, startOfWeek, time, weekday } from '../format.js';
import { POST_STATE, PostCard, lineOf, useDue, usePostActions } from './post.js';
import { AccountFilter, ColorPick, FormWindow, NoAccounts, Reset, TagFilter } from './parts.js';

const NONE = { accounts: [], types: [], tags: [] };
const TYPES = [['scheduled', 'Προγραμματισμένες'], ['queued', 'Στην ουρά'], ['pending', 'Περιμένουν έγκριση'], ['draft', 'Πρόχειρα με ημέρα'], ['sent', 'Δημοσιευμένες'], ['stuck', 'Δεν βγήκαν'], ['native', 'Εκτός Orbit'], ['notes', 'Σημειώσεις']];
const typeOf = (p) => (!p.accounts ? 'native' : ['published', 'publishing'].includes(p.status) ? 'sent' : ['partial', 'unknown', 'failed'].includes(p.status) ? 'stuck' : p.status);
const LOOK = { native: 'done', sent: 'done', draft: 'idea', pending: 'wait' };
const start = (text = '') => text.replace(/\s+/g, ' ').trim().slice(0, 40);
const look = (p) => (p.status === 'failed' ? 'bad' : LOOK[typeOf(p)] || (typeOf(p) === 'stuck' ? 'warn' : ''));

/* What waits for its time can be dragged. Firefox does not drag buttons, so
   this is a plain element that behaves like one. */
function Item({ p, drag, cls, children }) {
  const { openPost, byId } = useApp();
  const nets = (p.accounts || [p.account]).map(byId).filter(Boolean);
  const name = `${dayName(p.at)}, ${time(p.at)}, ${nets.map((a) => netName(a.network)).join(', ')}, ${p.accounts ? POST_STATE[p.status].label : 'Εκτός Orbit'}: ${lineOf(p, nets[0]).slice(0, 80)}`;
  const same = { class: `${cls} ${look(p)}`, 'aria-label': name, onClick: (e) => { e.stopPropagation(); openPost(p); } };
  return drag ? html`<div role="button" tabindex="0" ...${drag} ...${same} onKeyDown=${(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPost(p); } }}>${children(nets)}</div>` : html`<button type="button" ...${same}>${children(nets)}</button>`;
}

function NoteWindow({ note, onClose }) {
  const { keep, drop } = useApp();
  const [n, setN] = useState(note);
  return html`<${FormWindow} title=${note.id ? 'Σημείωση' : 'Νέα σημείωση'} ready=${Boolean(n.text.trim() && n.day)} onClose=${onClose} save=${() => keep('notes', note.id, { day: n.day, text: n.text.trim(), color: n.color })}
    danger=${note.id && html`<${Btn} kind="quiet danger" i="trash" onClick=${() => drop('notes', note.id).then(onClose, (e) => toast(e.message))}>Διαγραφή<//>`}>
    <label class="field"><span>Κείμενο</span><textarea class="input" rows="3" maxlength="500" autofocus value=${n.text} onInput=${(e) => setN({ ...n, text: e.target.value })}></textarea></label>
    <label class="field"><span>Ημέρα</span><input type="date" class="input" required value=${n.day} onInput=${(e) => setN({ ...n, day: e.target.value })}/></label>
    <div class="field"><span>Χρώμα</span><${ColorPick} value=${n.color} onChange=${(color) => setN({ ...n, color })}/></div><//>`;
}

export function Calendar() {
  const { of, byId, compose, board, may, accounts } = useApp();
  const phone = useScreen('(max-width: 760px)');
  const [view, setView] = useSaved('orbit:calendar', {});
  const [cursor, setCursor] = useKept('calendar:day', startOfDay(new Date()));
  const [f, setF] = useKept('calendar', NONE);
  const [over, setOver] = useState(null);
  const [day, setDay] = useState(null);
  const [note, setNote] = useState(null);
  const act = usePostActions();
  const mode = view.mode || (phone ? 'list' : 'month'), tight = Boolean(view.tight), now = new Date();
  const writes = may('needs') && of('publish').length > 0;

  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const from = mode === 'month' ? startOfWeek(first) : mode === 'week' ? startOfWeek(cursor) : startOfDay(cursor);
  const weeks = Math.ceil((new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate() + ((first.getDay() + 6) % 7)) / 7);
  const days = Array.from({ length: mode === 'month' ? weeks * 7 : mode === 'week' ? 7 : 28 }, (_, k) => addDays(from, k));
  const to = addDays(from, days.length);
  const wants = (type) => !f.types.length || f.types.includes(type);
  const picked = (id) => !f.accounts.length || f.accounts.includes(id);

  const mine = useApi(`/posts?from=${from.toISOString()}&to=${to.toISOString()}`);
  // What went up without Orbit, as the platforms list it. Only for days that have passed.
  const native = useMany(from < now && wants('native') ? live.feed(of('feed').filter((a) => picked(a.id))) : []);
  useDue(mine.data?.items);
  const all = mine.data?.items || [];
  const known = new Set(all.flatMap((p) => Object.values(p.results || {}).map((r) => r.remoteId).filter(Boolean)));
  // Whoever says by hand that a post went up gives no address for it. There its first words tell that it is the same one.
  const byHand = new Set(all.flatMap((p) => Object.entries(p.results || {}).filter(([, r]) => r.status === 'published' && !r.remoteId).map(([id]) => `${id} ${start(textFor(p, byId(id)?.network))}`)));
  const outside = native.rows.flatMap((r) => r.data?.items || []).filter((p) => !known.has(p.remoteId) && !byHand.has(`${p.account} ${start(p.text)}`) && new Date(p.at) >= from && new Date(p.at) < to);
  const items = [...all, ...outside].filter((p) => p.at && wants(typeOf(p)) && (p.accounts || [p.account]).some(picked) && (!f.tags.length || p.tags?.some((t) => f.tags.includes(t))))
    .sort((a, b) => new Date(a.at) - new Date(b.at));
  const on = (d) => items.filter((p) => sameDay(p.at, d));
  const notes = (d) => (wants('notes') ? board.notes.filter((n) => n.day === isoDay(d)) : []);

  /** Drops a post on a day, or on an hour of it. Its minutes stay. */
  const move = async (id, d, hour) => {
    const p = all.find((x) => x.id === id);
    setOver(null);
    if (!p) return;
    const old = new Date(p.at), at = new Date(d);
    at.setHours(hour ?? old.getHours(), old.getMinutes(), 0, 0);
    if (at.getTime() === old.getTime()) return;
    if (at < new Date()) { toast(sameDay(at, new Date()) ? 'Αυτή η ώρα έχει περάσει.' : 'Αυτή η ώρα έχει περάσει. Διάλεξε επόμενη ημέρα.'); return; }
    const save = async (when, version) => { const r = await put(`/posts/${id}`, { ...p, version, at: when }); postsChanged(); return r; };
    try {
      const r = await save(at.toISOString(), p.version);
      toast(`Μεταφέρθηκε: ${dayName(at)}, ${time(at)}.`, { label: 'Αναίρεση', run: () => save(p.at, r.version).catch((e) => toast(e.message)) });
    } catch (e) { toast(e.message); }
  };
  const dragOf = (p) => (p.accounts && ['scheduled', 'pending', 'draft'].includes(p.status) && act.edits(p) ? { draggable: true, onDragStart: (e) => { e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'move'; } } : null);
  const dropOn = (d, hour) => { const key = `${isoDay(d)}${hour ?? ''}`; return {
    onDragOver: (e) => { e.preventDefault(); if (over !== key) setOver(key); },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); },
    onDrop: (e) => { e.preventDefault(); move(e.dataTransfer.getData('text/plain'), d, hour); } }; };
  const lit = (d, hour) => (over === `${isoDay(d)}${hour ?? ''}` ? 'over' : '');
  const write = (d, hour) => {
    const at = new Date(d);
    if (hour !== undefined) at.setHours(hour, 0, 0, 0); else at.setHours(12, 0, 0, 0);
    if (at < now) at.setTime(Math.ceil((Date.now() + 36e5) / 36e5) * 36e5);
    compose({ at: at.toISOString() });
  };
  const step = (k) => setCursor(mode === 'month' ? new Date(cursor.getFullYear(), cursor.getMonth() + k, 1) : addDays(cursor, k * days.length));
  const ahead = (d) => writes && d >= startOfDay(now);

  const noteLine = (n) => html`<button type="button" key=${n.id} class=${`cnote c-${n.color}`} disabled=${!may('needs')} title=${n.text} onClick=${(e) => { e.stopPropagation(); setNote(n); }}><span class="clip">${n.text}</span></button>`;
  const plus = (d, cls = '') => ahead(d) && html`<button type="button" class=${`ibtn slim ${cls}`} aria-label=${`Νέα ανάρτηση, ${dayName(d)}`} title="Νέα ανάρτηση" onClick=${() => write(d)}><${Icon} i="plus" s=${17}/></button>`;
  const num = (d) => html`<button type="button" class="dn" aria-label=${`${dayName(d)}, ${count(on(d).length, 'ανάρτηση', 'αναρτήσεις')}`} onClick=${() => setDay(d)}>${d.getDate()}</button>`;
  const shared = { days, on, notes, now, dragOf, dropOn, lit, write, ahead, noteLine, plus, num, tight };

  const label = mode === 'month' ? month(cursor) : `${dayShort(from)} έως ${dayShort(addDays(to, -1))}`;
  const set = (patch) => setF({ ...f, ...patch });
  const bar = html`<div class="row nav"><button type="button" class="ibtn slim" aria-label="Προηγούμενο" onClick=${() => step(-1)}><${Icon} i="left"/></button>
      <${Btn} kind="slim" onClick=${() => setCursor(startOfDay(new Date()))}>Σήμερα<//><button type="button" class="ibtn slim" aria-label="Επόμενο" onClick=${() => step(1)}><${Icon} i="right"/></button></div>
    <h2 class="range" aria-live="polite">${label}</h2>${(native.loading || (mine.loading && mine.data)) && html`<${Spin}/>`}<span class="grow"></span>
    <${AccountFilter} accounts=${accounts.filter((a) => a.can.includes('publish') || a.can.includes('feed'))} value=${f.accounts} onChange=${(v) => set({ accounts: v })}/>
    <${Choose} label="Τι φαίνεται" options=${TYPES.map(([id, text]) => ({ id, text }))} value=${f.types} onChange=${(types) => set({ types })}/>
    <${TagFilter} value=${f.tags} onChange=${(tags) => set({ tags })}/><${Reset} on=${f.accounts.length || f.types.length || f.tags.length} onClick=${() => setF(NONE)}/>`;
  if (!accounts.length) return html`<${Head} title="Ημερολόγιο"/><div class="body"><${NoAccounts} i="calendar" title="Το ημερολόγιο περιμένει">Σύνδεσε έναν λογαριασμό και θα δεις εδώ ό,τι βγαίνει και ό,τι έχει ήδη βγει.<//></div>`;

  return html`<${Head} title="Ημερολόγιο" bar=${bar}>
      ${may('needs') && html`<${Btn} kind="quiet slim hide-s" i="note" onClick=${() => setNote({ day: isoDay(now), text: '', color: 'amber' })}>Σημείωση<//>`}
      <button type="button" class="ibtn slim hide-s" aria-label="Εκτύπωση ή PDF" title="Εκτύπωση ή PDF" onClick=${() => window.print()}><${Icon} i="print"/></button>
      ${mode !== 'list' && !phone && html`<${Seg} label="Πυκνότητα" value=${tight} onChange=${(v) => setView({ ...view, mode, tight: v })} options=${[[false, 'Αναλυτικά'], [true, 'Συνοπτικά']]}/>`}
      <${Seg} label="Προβολή" value=${mode} onChange=${(m) => setView({ ...view, mode: m })} options=${[['list', 'Λίστα'], ['week', 'Εβδομάδα'], ['month', 'Μήνας']]}/><//>
    <div class=${`body ${mode === 'week' ? 'fill' : ''}`}><${Failures} rows=${native.rows} accounts=${accounts}/>
      ${mine.error && !mine.data ? html`<${Empty} i="warn" title="Το ημερολόγιο δεν φόρτωσε" action=${html`<${Btn} onClick=${mine.refresh}>Δοκίμασε ξανά<//>`}>${mine.error.message}<//>` : !mine.data ? html`<${Wait}/>`
        : mode === 'month' ? html`<${Month} ...${shared} tight=${tight || phone} phone=${phone} within=${cursor.getMonth()} onDay=${setDay}/>` : mode === 'week' ? html`<${Week} ...${shared}/>` : html`<${List} ...${shared}/>`}</div>
    ${day && html`<${Day} d=${day} ...${shared} onNote=${may('needs') && (() => setNote({ day: isoDay(day), text: '', color: 'amber' }))} onClose=${() => setDay(null)}/>`}
    ${note && html`<${NoteWindow} note=${note} onClose=${() => setNote(null)}/>`}`;
}

const slip = (p, drag) => html`<${Item} key=${p.id} p=${p} drag=${drag} cls="slip">${(nets) => html`<span class="t">${time(p.at)}</span><${Marks} accounts=${nets} s=${17} max=${2}/><span class="clip grow">${lineOf(p, nets[0])}</span>`}<//>`;

function Month({ days, on, notes, now, dragOf, dropOn, lit, noteLine, plus, num, tight, phone, within, onDay }) {
  const { byId } = useApp();
  return html`<div class="dow" aria-hidden="true">${days.slice(0, 7).map((d) => html`<span key=${d.getDay()}>${cap(weekday(d))}</span>`)}</div>
    <div class=${`month ${tight ? 'tight' : ''}`}>${days.map((d) => { const list = on(d);
      return html`<div key=${isoDay(d)} class=${`day ${d.getMonth() !== within ? 'out' : ''} ${sameDay(d, now) ? 'now' : ''} ${lit(d)}`} ...${dropOn(d)}>${num(d)}${plus(d, 'add')}
        ${notes(d).map(noteLine)}
        ${tight ? list.length > 0 && html`<button type="button" class="tally" onClick=${() => onDay(d)}><b>${list.length}</b><span class="hide-s">${list.length === 1 ? 'ανάρτηση' : 'αναρτήσεις'}</span><${Marks} accounts=${[...new Map(list.flatMap((p) => p.accounts || [p.account]).map(byId).filter(Boolean).map((a) => [a.network, a])).values()]} s=${phone ? 15 : 17} max=${4}/></button>`
          : html`${list.slice(0, 5).map((p) => slip(p, dragOf(p)))}${list.length > 5 && html`<button type="button" class="more-link" onClick=${() => onDay(d)}>+${list.length - 5} ακόμη</button>`}`}</div>`; })}</div>`;
}

function Week({ days, on, notes, now, dragOf, dropOn, lit, write, ahead, noteLine, plus, num, tight }) {
  const box = useRef(null);
  const taken = new Set(days.flatMap(on).map((p) => new Date(p.at).getHours()));
  const hours = Array.from({ length: 24 }, (_, h) => h).filter((h) => !tight || taken.has(h));
  const key = isoDay(days[0]);
  useEffect(() => { // opens at today, a little before now, or at the start of a working day
    const today = box.current?.querySelector('.dayhead.now');
    if (today) box.current.scrollLeft = today.offsetLeft - box.current.querySelector('.corner').offsetWidth;
    if (tight) return;
    const at = now >= days[0] && now < addDays(days[6], 1) ? Math.max(0, now.getHours() - 2) : 8;
    const row = box.current?.querySelector(`[data-hour="${at}"]`);
    if (row) box.current.scrollTop = row.offsetTop - box.current.querySelector('.dayhead').offsetHeight - 6;
  }, [key, tight]);
  return html`<div class="hours" ref=${box} tabindex="0" role="region" aria-label="Η εβδομάδα ανά ώρα"><div class="hgrid">
    <div class="dayhead corner"></div>${days.map((d) => html`<div key=${isoDay(d)} class=${`dayhead ${sameDay(d, now) ? 'now' : ''}`}><div class="row"><span class="grow">${cap(weekday(d))}</span>${plus(d)}${num(d)}</div>${notes(d).map(noteLine)}</div>`)}
    ${hours.map((h) => html`<div class=${`hour ${now >= days[0] && now < addDays(days[6], 1) && now.getHours() === h ? 'now' : ''}`} data-hour=${h} key=${`h${h}`}><span>${pad(h)}:00</span></div>
      ${days.map((d) => html`<div key=${`${isoDay(d)}-${h}`} class=${`cell ${lit(d, h)}`} ...${dropOn(d, h)} onClick=${ahead(d) ? (e) => { if (e.target === e.currentTarget) write(d, h); } : undefined}>
        ${on(d).filter((p) => new Date(p.at).getHours() === h).map((p) => html`<${Item} key=${p.id} p=${p} drag=${dragOf(p)} cls="hcard">${(nets) => html`<span class="row"><b class="grow">${time(p.at)}</b><${Marks} accounts=${nets} s=${18} max=${3}/></span>
          <span class="row" style="align-items:flex-start;gap:7px">${p.media[0] && html`<${Thumb} m=${p.media[0]}/>`}<span class="clamp2 grow">${lineOf(p, nets[0])}</span></span>`}<//>`)}</div>`)}`)}
    ${!hours.length && html`<p class="none muted">Καμία ανάρτηση αυτή την εβδομάδα.</p>`}</div></div>`;
}

function List({ days, on, notes, now, noteLine, plus }) {
  const full = days.filter((d) => on(d).length || notes(d).length);
  if (!full.length) return html`<${Empty} i="calendar" title="Καμία ανάρτηση σε αυτές τις ημέρες"/>`;
  const listed = days.filter((d) => full.includes(d) || sameDay(d, now));
  return html`<div class="agenda">${listed.map((d) => html`<section key=${isoDay(d)} class="dayrow"><div class="row"><h3 class="grow">${dayName(d)}</h3>${plus(d)}</div>
    ${notes(d).map(noteLine)}${on(d).map((p) => html`<${PostCard} key=${p.id} p=${p} short/>`)}${!on(d).length && html`<p class="muted small">Καμία ανάρτηση.</p>`}</section>`)}</div>`;
}

/** Everything of one day, next to the calendar. */
function Day({ d, on, notes, ahead, write, noteLine, onNote, onClose }) {
  const list = on(d);
  return html`<${Dialog} class="drawer" label=${dayName(d)} onClose=${onClose}><div>
    <header class="dhead"><h2 class="grow">${dayName(d)}</h2><button type="button" class="ibtn" aria-label="Κλείσιμο" onClick=${onClose}><${Icon} i="x"/></button></header>
    <div class="pad stack">${(ahead(d) || onNote) && html`<div class="row wrap">${ahead(d) && html`<${Btn} kind="slim main" i="plus" onClick=${() => { onClose(); write(d); }}>Νέα ανάρτηση<//>`}${onNote && html`<${Btn} kind="slim" i="note" onClick=${onNote}>Σημείωση<//>`}</div>`}
      ${notes(d).map(noteLine)}${list.map((p) => html`<${PostCard} key=${p.id} p=${p} short/>`)}${!list.length && html`<p class="muted">Καμία ανάρτηση.</p>`}</div></div><//>`;
}
