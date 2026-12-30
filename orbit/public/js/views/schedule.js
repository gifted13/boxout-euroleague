import { html, useState } from '../../vendor/preact-htm.js';
import { Btn, Empty, Failures, Icon, Marks, Pill, Seg, Thumb, Wait, toast, useApp } from '../ui.js';
import { invalidate, put, useApi, useMany } from '../api.js';
import { netName, textFor } from '../shared/networks.js';
import { addDays, cap, count, dayName, dayShort, isoDay, month, sameDay, startOfDay, startOfWeek, time, weekday } from '../format.js';
import { POST_STATE, useDue, usePostSheet } from './post.js';

const small = () => window.matchMedia('(max-width: 760px)').matches;
const LOOK = { published: 'done', partial: 'warn', unknown: 'warn', failed: 'bad' };

/* What waits for its time can be dragged to another day. Firefox does not drag
   buttons, so this is a plain element that behaves like one. */
const Item = ({ p, onOpen, children, ...rest }) => (p.status !== 'scheduled' ? html`<button type="button" ...${rest} onClick=${() => onOpen(p)}>${children}</button>`
  : html`<div role="button" tabindex="0" draggable="true" ...${rest} onClick=${() => onOpen(p)}
    onKeyDown=${(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(p); } }}
    onDragStart=${(e) => { e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'move'; }}>${children}</div>`);

export function Schedule() {
  const { accounts, lens, byId, compose } = useApp();
  const [mode, setMode] = useState(() => (small() ? 'list' : 'month'));
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  const [over, setOver] = useState(null);
  const [day, setDay] = useState(null);
  const [sheet, openPost] = usePostSheet();
  const now = new Date();

  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const from = mode === 'month' ? startOfWeek(first) : mode === 'week' ? startOfWeek(cursor) : cursor;
  const weeks = Math.ceil((new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate() + ((first.getDay() + 6) % 7)) / 7);
  const span = mode === 'month' ? weeks * 7 : mode === 'week' ? 7 : 28;
  const days = Array.from({ length: span }, (_, k) => addDays(from, k));
  const to = addDays(from, span);

  const mine = useApi(mode === 'drafts' ? '/posts?status=draft' : `/posts?from=${from.toISOString()}&to=${to.toISOString()}`);
  // What went up outside Orbit, as the platforms list it. Only for days that have passed.
  const native = useMany(mode !== 'drafts' && from < now ? accounts.filter((a) => a.can.includes('feed') && (!lens || a.id === lens)).map((a) => `/live/feed?account=${encodeURIComponent(a.id)}`) : []);

  useDue(mine.data?.items);
  const own = (mine.data?.items || []).filter((p) => !lens || p.accounts.includes(lens));
  const known = new Set(own.flatMap((p) => Object.values(p.results || {}).map((r) => r.remoteId).filter(Boolean)));
  const outside = native.rows.flatMap((r) => r.data?.items || []).filter((p) => !known.has(p.remoteId) && new Date(p.at) >= from && new Date(p.at) < to);
  const items = [...own, ...outside].sort((a, b) => new Date(a.at) - new Date(b.at));
  const on = (d) => items.filter((p) => p.at && sameDay(p.at, d));
  const accs = (p) => (p.accounts || [p.account]).map(byId).filter(Boolean);
  const text = (p) => p.text || (p.accounts && accs(p)[0] && textFor(p, accs(p)[0].network)) || 'Χωρίς κείμενο';

  const move = async (id, d) => {
    const p = own.find((x) => x.id === id);
    setOver(null);
    if (!p || p.status !== 'scheduled' || sameDay(p.at, d)) return;
    const at = new Date(d); const old = new Date(p.at); at.setHours(old.getHours(), old.getMinutes(), 0, 0);
    if (at < new Date()) { toast('Αυτή η ώρα έχει περάσει. Διάλεξε επόμενη ημέρα.'); return; }
    const save = async (when, version) => { const r = await put(`/posts/${id}`, { ...p, version, at: when }); invalidate('/posts'); return r; };
    try {
      const r = await save(at.toISOString(), p.version);
      toast(`Μεταφέρθηκε: ${dayName(at)}, ${time(at)}.`, { label: 'Αναίρεση', run: () => save(p.at, r.version).catch((e) => toast(e.message)) });
    } catch (e) { toast(e.message); }
  };
  const drop = (d) => ({
    onDragOver: (e) => { e.preventDefault(); setOver(isoDay(d)); },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); },
    onDrop: (e) => { e.preventDefault(); move(e.dataTransfer.getData('text/plain'), d); },
  });
  const write = (d) => { const at = new Date(d); if (sameDay(d, now)) at.setTime(Math.ceil((now.getTime() + 36e5) / 36e5) * 36e5); else at.setHours(12, 0, 0, 0); compose({ at: at.toISOString() }); };
  const step = (k) => setCursor(mode === 'month' ? new Date(cursor.getFullYear(), cursor.getMonth() + k, 1) : addDays(cursor, k * (mode === 'week' ? 7 : 28)));

  const slip = (p) => html`<${Item} p=${p} key=${p.id} class=${`slip ${p.accounts ? LOOK[p.status] || '' : 'done'}`} onOpen=${openPost}
    aria-label=${`${time(p.at)}, ${accs(p).map((a) => netName(a.network)).join(', ')}: ${text(p).slice(0, 80)}`}>
    <span class="t">${time(p.at)}</span><${Marks} accounts=${accs(p)} s=${18} max=${3}/><span class="x clip grow">${text(p)}</span><//>`;
  const row = (p) => {
    const draft = p.status === 'draft';
    const st = draft ? p.at && { kind: '', icon: 'clock', label: `${dayShort(p.at)}, ${time(p.at)}` } : p.accounts && POST_STATE[p.status];
    return html`<button type="button" class=${`slot ${draft ? 'nodate' : ''}`} key=${p.id} onClick=${() => openPost(p)}>
    ${!draft && html`<time datetime=${p.at}>${time(p.at)}</time>`}<${Thumb} m=${p.media[0]}/><span class="clamp2">${text(p)}</span>
    <span class="side"><${Marks} accounts=${accs(p)}/>${st && html`<${Pill} kind=${st.kind} i=${st.icon}>${st.label}<//>`}</span></button>`; };

  const title = mode === 'drafts' ? 'Πρόχειρα' : mode === 'month' ? month(cursor) : `${dayShort(from)} έως ${dayShort(addDays(to, -1))}`;
  const listed = days.filter((d) => on(d).length || sameDay(d, now));

  return html`<div class="head"><h1>${title}</h1>
    ${mode !== 'drafts' && html`<div class="row" style="gap:2px"><button type="button" class="ibtn" aria-label="Προηγούμενο" onClick=${() => step(-1)}><${Icon} i="left"/></button>
      <${Btn} kind="quiet" onClick=${() => { setCursor(startOfDay(new Date())); setDay(null); }}>Σήμερα<//><button type="button" class="ibtn" aria-label="Επόμενο" onClick=${() => step(1)}><${Icon} i="right"/></button></div>`}
    <${Seg} label="Προβολή" value=${mode} onChange=${(m) => { setMode(m); setDay(null); }} options=${[['month', 'Μήνας'], ['week', 'Εβδομάδα'], ['list', 'Λίστα'], ['drafts', 'Πρόχειρα']]}/></div>
  <${Failures} rows=${[...native.rows]} accounts=${accounts}/>
  ${mine.error ? html`<${Empty} i="warn" title="Το πρόγραμμα δεν φόρτωσε">${mine.error.message}<//>` : !mine.data ? html`<${Wait}/>`
    : mode === 'drafts' ? (own.length ? html`<div class="dayrow" style="grid-template-columns:minmax(0,1fr);border:0;padding-top:0"><div class="agenda">${own.map(row)}</div></div>`
      : html`<${Empty} i="edit" title="Κανένα πρόχειρο" action=${html`<${Btn} kind="main" i="plus" onClick=${() => compose()}>Νέα ανάρτηση<//>`}>Ό,τι αποθηκεύεις στα πρόχειρα μένει εδώ μέχρι να το προγραμματίσεις.<//>`)
    : mode === 'month' ? html`<div class="dow">${days.slice(0, 7).map((d) => html`<span key=${d.getDay()}>${cap(weekday(d))}</span>`)}</div>
      <div class="month">${days.map((d) => { const l = on(d), key = isoDay(d); return html`<div key=${key} class=${`day ${d.getMonth() !== cursor.getMonth() ? 'out' : ''} ${sameDay(d, now) ? 'now' : ''} ${over === key ? 'over' : ''}`} ...${drop(d)}>
        <button type="button" class="dn" aria-label=${`${dayName(d)}, ${count(l.length, 'ανάρτηση', 'αναρτήσεις')}`} onClick=${() => setDay(day && sameDay(day, d) ? null : d)}>${d.getDate()}</button>
        ${d >= startOfDay(now) && html`<button type="button" class="ibtn slim add" aria-label=${`Νέα ανάρτηση, ${dayName(d)}`} onClick=${() => write(d)}><${Icon} i="plus" s=${17}/></button>`}
        ${l.slice(0, l.length > 4 ? 3 : 4).map(slip)}${l.length > 4 && html`<button type="button" class="more-link" onClick=${() => setDay(d)}>+${l.length - 3} ακόμη</button>`}</div>`; })}</div>
      ${day && html`<section class="block"><div class="sect"><h2>${dayName(day)}</h2>${day >= startOfDay(now) && html`<${Btn} kind="slim" i="plus" onClick=${() => write(day)}>Νέα ανάρτηση<//>`}</div>
        <div class="dayrow" style="grid-template-columns:minmax(0,1fr);border:0;padding-top:0"><div class="agenda">${on(day).length ? on(day).map(row) : html`<p class="muted">Καμία ανάρτηση.</p>`}</div></div></section>`}`
    : mode === 'week' ? html`<div class="week">${days.map((d) => { const key = isoDay(d); return html`<div key=${key} class=${`wk ${sameDay(d, now) ? 'now' : ''} ${over === key ? 'over' : ''}`} ...${drop(d)}>
        <h3><span>${cap(weekday(d))}</span><b class="num">${d.getDate()}</b></h3>
        ${on(d).map((p) => html`<${Item} p=${p} key=${p.id} class="card" onOpen=${openPost}>
          <span class="row" style="justify-content:space-between"><b class="num">${time(p.at)}</b><${Marks} accounts=${accs(p)} s=${20} max=${4}/></span>
          ${p.media[0] && html`<${Thumb} m=${p.media[0]}/>`}<span class="clamp3 small">${text(p)}</span>
          ${p.accounts && p.status !== 'scheduled' && html`<span><${Pill} kind=${POST_STATE[p.status].kind} i=${POST_STATE[p.status].icon}>${POST_STATE[p.status].label}<//></span>`}<//>`)}
        ${d >= startOfDay(now) && html`<${Btn} kind="quiet slim" i="plus" aria-label=${`Νέα ανάρτηση, ${dayName(d)}`} onClick=${() => write(d)}/>`}</div>`; })}</div>`
    : listed.map((d) => html`<section class="dayrow" key=${isoDay(d)}><h3>${dayName(d)}</h3><div class="agenda">${on(d).length ? on(d).map(row) : html`<p class="muted" style="padding:14px 0">Καμία ανάρτηση.</p>`}</div></section>`)}
  ${sheet}`;
}
