// The frame around every screen: the column on the left with all the places of
// Orbit, the bar at the bottom of a phone, the notifications and the help.

import { html, useState } from '../vendor/preact-htm.js';
import { Bubble, Dialog, Icon, Logo, Marks, Menu, NetMark, Switch, Wait, useApp } from './ui.js';
import { useMany } from './api.js';
import { ORDER, netName, textFor } from './shared/networks.js';
import { ROLES } from './shared/board.js';
import { ago, count } from './format.js';

export const meName = (me) => me.name || (me.role === 'owner' ? 'Ιδιοκτήτης' : '');

/** Everything the menu leads to. `n` is the number next to a name. */
function places({ of, board, counts, open, waiting, team, mine }) {
  const n = counts || {};
  const reports = of('insights');
  return [
    { id: 'home', to: 'home', name: 'Αρχική', icon: 'home' },
    { id: 'inbox', to: 'inbox', name: 'Inbox', icon: 'inbox', n: open, sub: [
      ['inbox', 'Όλα τα μηνύματα'], ['inbox/comments', 'Σχόλια'], ['inbox/mentions', 'Mentions'],
      ...(team.length ? [['inbox/mine', 'Ανάθεση σε μένα', mine.filter((x) => x.to !== 'reviews').length]] : []), ['inbox/saved', 'Αποθηκευμένα'], ['inbox/done', 'Ολοκληρωμένα'],
      ...board.views.map((v) => [`inbox/view-${v.id}`, v.name])] },
    { id: 'publish', to: 'calendar', name: 'Δημοσίευση', icon: 'calendar', sub: [
      ['calendar', 'Ημερολόγιο'], ['queue', 'Ουρά', n.queued], ['drafts', 'Πρόχειρα', n.draft], ['approval', 'Προς έγκριση', n.pending], ['rejected', 'Απορρίφθηκαν', n.rejected], ['failed', 'Δεν βγήκαν', n.failed, 'bad']] },
    { id: 'reviews', to: 'reviews', name: 'Κριτικές', icon: 'star', n: waiting },
    { id: 'reports', to: 'reports', name: 'Αναφορές', icon: 'chart', sub: [
      ['reports', 'Όλοι οι λογαριασμοί'], ['reports/posts', 'Αναρτήσεις'], ...reports.map((a) => [`reports/${a.id}`, a.handle || a.name, 0, '', a])] },
  ];
}
const Count = ({ n, kind = '' }) => (n > 0 ? html`<span class=${`n ${kind}`}>${n}</span>` : null);

const link = (path, to) => ({ href: `#${to}`, 'aria-current': path === to ? 'page' : undefined });

function Section({ p, path, slim, open, onFold, onMove }) {
  const here = p.to === path || p.sub?.some(([to]) => to === path);
  return html`<li class=${`sec ${here ? 'here' : ''} ${open ?? here ? 'open' : ''}`}>
    <div class="secline"><a ...${link(path, p.to)} aria-current=${!p.sub && here ? 'page' : undefined} title=${slim ? p.name : undefined} onClick=${onMove}><${Icon} i=${p.icon} s=${21}/><span class="grow">${p.name}</span><${Count} n=${p.n}/></a>
      ${p.sub && html`<button type="button" class="ibtn slim fold" aria-expanded=${String(open ?? here)} aria-label=${`Υπομενού: ${p.name}`} onClick=${() => onFold(!(open ?? here))}><${Icon} i="down" s=${16}/></button>`}</div>
    ${p.sub && html`<ul class="sub" aria-label=${p.name}>${p.sub.map(([to, name, n, kind, a]) => html`<li key=${to}><a ...${link(path, to)}>${a && html`<${NetMark} n=${a.network} s=${18}/>`}<span class="grow clip" title=${name}>${name}</span><${Count} n=${n} kind=${kind}/></a></li>`)}</ul>`}
  </li>`;
}

export function Side({ slim, onSlim, onPanel, onLeave }) {
  const app = useApp();
  const { path, page, me, may, notices, compose, of, state } = app;
  const [moved, setMoved] = useState({}); // sections somebody opened or closed by hand
  const writes = may('needs') && of('publish').length > 0;
  return html`<div class="side">
    <div class="row brandrow"><a class="brand" href="#home" aria-label="Orbit, αρχική"><${Logo}/><span>Orbit</span></a>
      ${onSlim && html`<button type="button" class="ibtn slim" aria-label=${slim ? 'Άνοιγμα μενού' : 'Σύμπτυξη μενού'} title=${slim ? 'Άνοιγμα μενού' : 'Σύμπτυξη μενού'} onClick=${() => onSlim(!slim)}><${Icon} i="panel" s=${19}/></button>`}</div>
    ${writes ? html`<button type="button" class="btn new" title=${slim ? 'Νέα ανάρτηση' : undefined} onClick=${() => compose()}><${Icon} i="plus" s=${20}/><span>Νέα ανάρτηση</span></button>`
      : may('owner') && html`<a class="btn new" href="#connect" title=${slim ? 'Σύνδεση λογαριασμού' : undefined}><${Icon} i="link" s=${20}/><span>Σύνδεση λογαριασμού</span></a>`}
    <nav aria-label="Κύρια πλοήγηση"><ul class="secs">${places(app).map((p) => html`<${Section} key=${p.id} p=${p} path=${path} slim=${slim} open=${moved[p.id]} onFold=${(v) => setMoved({ ...moved, [p.id]: v })} onMove=${() => setMoved({ ...moved, [p.id]: undefined })}/>`)}</ul></nav>
    <div class="low">
      <button type="button" class="lowline" title=${slim ? 'Ειδοποιήσεις' : undefined} onClick=${() => onPanel('notices')}><${Icon} i="bell" s=${21}/><span class="grow">Ειδοποιήσεις</span><${Count} n=${notices} kind="bad"/></button>
      <button type="button" class="lowline" title=${slim ? 'Βοήθεια' : undefined} onClick=${() => onPanel('help')}><${Icon} i="help" s=${21}/><span class="grow">Βοήθεια</span></button>
      <a class="lowline" href="#settings" aria-current=${['settings', 'guide', 'pick'].includes(page) ? 'page' : undefined} title=${slim ? 'Ρυθμίσεις' : undefined}><${Icon} i="gear" s=${21}/><span class="grow">Ρυθμίσεις</span></a>
      <${Menu} end=${false} label=${`Ο λογαριασμός σου: ${meName(me)}`} cls="lowline who" button=${html`<${Bubble} a=${{ name: meName(me) }} s=${30} badge=${false}/><span class="grow"><b class="clip">${meName(me)}</b><span class="small clip">${state.settings.name || ROLES[me.role].name}</span></span><${Icon} i="up" s=${16}/>`}>
        <a href="#settings/me"><${Icon} i="key" s=${18}/>Το προφίλ μου</a><button type="button" onClick=${onLeave}><${Icon} i="exit" s=${18}/>Έξοδος</button><//>
    </div></div>`;
}

export function Dock({ onMenu }) {
  const { page, open, notices, compose, may, of } = useApp();
  const one = (to, name, icon, n) => html`<a href=${`#${to}`} aria-current=${page === to ? 'page' : undefined}><${Icon} i=${icon} s=${23}/>${name}<${Count} n=${n}/></a>`;
  return html`<nav class="dock" aria-label="Γρήγορη πλοήγηση">${one('home', 'Αρχική', 'home')}${one('inbox', 'Inbox', 'inbox', open)}
    ${may('needs') && of('publish').length ? html`<button type="button" class="new" aria-label="Νέα ανάρτηση" onClick=${() => compose()}><${Icon} i="plus" s=${26}/></button>` : one('reviews', 'Κριτικές', 'star')}
    ${one('calendar', 'Ημερολόγιο', 'calendar')}<button type="button" aria-label=${notices ? `Μενού, ${count(notices, 'ειδοποίηση', 'ειδοποιήσεις')}` : 'Μενού'} onClick=${onMenu}><${Icon} i="menu" s=${23}/>Μενού<${Count} n=${notices} kind="bad"/></button></nav>`;
}

const Notice = ({ i, kind, title, sub, at, onClick, end }) => html`<li><button type="button" class="notice" onClick=${onClick}><span class=${`dotic ${kind}`}><${Icon} i=${i} s=${18}/></span><span class="grow"><b>${title}</b><span class="clamp2 small muted">${sub}</span>${end}</span>${at && html`<time class="small muted" datetime=${at}>${ago(at)}</time>`}</button></li>`;
/** What needs a person: posts that did not go out, approvals, connections that ended. */
export function Notices({ onClose }) {
  const { accounts, byId, openPost, me, may, go, news, nameOf } = useApp();
  const { rows, loading } = useMany(['failed', 'pending', 'rejected'].map((s) => `/posts?status=${s}`));
  const [failed, pending, rejected] = rows.map((r) => r.data?.items || []);
  const text = (p) => p.text || textFor(p, byId(p.accounts[0])?.network) || 'Χωρίς κείμενο';
  const show = (p) => { onClose(); openPost(p); };
  const marks = (p) => html`<span style="display:block;margin-top:6px"><${Marks} accounts=${p.accounts.map(byId).filter(Boolean)} s=${20}/></span>`;
  const sick = accounts.filter((a) => a.health !== 'ok');
  const mine = rejected.filter((p) => p.by?.id === me.id);
  const none = !news.length && !failed.length && !sick.length && !mine.length && !(may('full') && pending.length);
  return html`<${Dialog} class="drawer" label="Ειδοποιήσεις" onClose=${onClose}><div>
    <header class="dhead"><h2 class="grow">Ειδοποιήσεις</h2><button type="button" class="ibtn" aria-label="Κλείσιμο" onClick=${onClose}><${Icon} i="x"/></button></header>
    ${none ? (loading ? html`<div class="pad"><${Wait}/></div>` : html`<div class="pad"><p class="muted">Όλα εντάξει. Εδώ θα δεις ό,τι σου αναθέτουν, αναρτήσεις που δεν βγήκαν ή περιμένουν έγκριση και λογαριασμούς που θέλουν νέα σύνδεση.</p></div>`) : html`<ul class="notices">
      ${sick.map((a) => html`<${Notice} key=${a.id} i="link" kind=${a.health === 'broken' ? 'bad' : 'warn'} title=${`${a.name}, ${netName(a.network)}`} sub=${a.healthNote} onClick=${() => { onClose(); go(`connect-${a.network}`); }}/>`)}
      ${news.map((x) => html`<${Notice} key=${`${x.account}${x.id}`} i="person" kind="go" title=${`Ανάθεση από: ${nameOf(x.task.by)}`} sub=${x.task.note || x.text || 'Χωρίς κείμενο'} at=${x.task.at} onClick=${() => { onClose(); go(x.to); }}/>`)}
      ${failed.map((p) => html`<${Notice} key=${p.id} i="warn" kind="bad" title=${p.status === 'partial' ? 'Δεν βγήκε παντού' : p.status === 'unknown' ? 'Θέλει έλεγχο' : 'Δεν βγήκε'} sub=${text(p)} at=${p.at} end=${marks(p)} onClick=${() => show(p)}/>`)}
      ${may('full') && pending.map((p) => html`<${Notice} key=${p.id} i="clock" kind="go" title=${`Περιμένει έγκριση: ${p.by?.name || 'Ιδιοκτήτης'}`} sub=${text(p)} at=${p.log?.at(-1)?.at} end=${marks(p)} onClick=${() => show(p)}/>`)}
      ${mine.map((p) => html`<${Notice} key=${p.id} i="no" kind="warn" title="Δεν εγκρίθηκε" sub=${p.log?.findLast((l) => l.kind === 'rejected')?.text || text(p)} at=${p.log?.at(-1)?.at} end=${marks(p)} onClick=${() => show(p)}/>`)}</ul>`}
  </div><//>`;
}

export const SHORTCUTS = [
  ['C', 'Νέα ανάρτηση'], ['G, μετά H', 'Αρχική'], ['G, μετά I', 'Inbox'], ['G, μετά C', 'Ημερολόγιο'], ['G, μετά Q', 'Ουρά'], ['G, μετά D', 'Πρόχειρα'], ['G, μετά R', 'Κριτικές'], ['G, μετά A', 'Αναφορές'],
  ['↓ και ↑', 'Στο Inbox, το επόμενο και το προηγούμενο μήνυμα'], ['R', 'Στο Inbox, απάντηση'], ['E', 'Στο Inbox, ολοκλήρωση'], ['S', 'Στο Inbox, αποθήκευση'], ['X', 'Στο Inbox, επιλογή για μαζική ενέργεια'], ['Ctrl/⌘ + Enter', 'Αποστολή απάντησης ή ανάρτησης'], ['?', 'Αυτό το παράθυρο'],
];
export function Help({ onClose, keys, onKeys }) {
  const { state, may } = useApp();
  return html`<${Dialog} class="box wide" label="Βοήθεια" onClose=${onClose}><div class="tall">
    <div class="row"><h2 class="grow">Βοήθεια</h2><button type="button" class="ibtn slim" aria-label="Κλείσιμο" onClick=${onClose}><${Icon} i="x"/></button></div>
    ${may('owner') && html`<section class="stack" style="gap:10px"><h3>Οδηγοί σύνδεσης</h3><div class="row wrap" style="gap:8px">${ORDER.map((n) => html`<a key=${n} class="btn slim" href=${`#connect-${n}`} onClick=${onClose}><${NetMark} n=${n} s=${20}/>${netName(n)}</a>`)}</div></section>`}
    <section class="stack" style="gap:10px"><h3>Συντομεύσεις</h3><dl class="keys">${SHORTCUTS.map(([k, what]) => html`<div key=${k}><dt><kbd>${k}</kbd></dt><dd>${what}</dd></div>`)}</dl>
      <${Switch} on=${keys} onChange=${onKeys}>Ένα πλήκτρο αρκεί. Κλείσ' το αν σε ενοχλεί.<//></section>
    <section class="stack" style="gap:6px"><h3>Δημόσιες σελίδες</h3><p><a href=${`${state.origin}/privacy`} target="_blank" rel="noopener noreferrer">Πολιτική απορρήτου</a> και <a href=${`${state.origin}/terms`} target="_blank" rel="noopener noreferrer">όροι χρήσης</a></p></section>
  </div><//>`;
}
