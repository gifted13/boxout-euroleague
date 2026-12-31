// Settings: a list of places on the left, one of them open on the right.

import { html, useState } from '../../vendor/preact-htm.js';
import { Bubble, Btn, Choose, Copy, Dialog, Empty, Head, Icon, Menu, Pill, ask, toast, useAction, useApp, useScreen } from '../ui.js';
import { postsChanged, del, post, put } from '../api.js';
import { QUEUE, hasTimes, slots } from '../shared/queue.js';
import { ROLES } from '../shared/board.js';
import { count, pad, when } from '../format.js';
import { meName } from '../shell.js';
import { Connections } from './connect.js';
import { ColorPick, Dot, FormWindow, NoAccounts, accountOption } from './parts.js';

const PLACES = [
  ['Προσωπικά', [['me', 'Το προφίλ μου', 'key', 'read', Me]]],
  ['Λογαριασμοί και ομάδα', [['accounts', 'Συνδέσεις', 'link', 'owner', Connections], ['team', 'Ομάδα και δικαιώματα', 'team', 'read', Team]]],
  ['Κοινά για την ομάδα', [['tags', 'Ετικέτες', 'tag', 'read', TagList], ['replies', 'Έτοιμες απαντήσεις', 'bubble', 'read', Replies]]],
  ['Δημοσίευση', [['queue', 'Ώρες της ουράς', 'clock', 'read', Hours]]],
  ['Το Orbit', [['pages', 'Δημόσιες σελίδες', 'text', 'owner', Pages], ['data', 'Τι κρατάει', 'info', 'read', Data]]],
];

export function Settings() {
  const { rest, may } = useApp();
  const groups = PLACES.map(([name, list]) => [name, list.filter(([, , , role]) => may(role))]).filter(([, list]) => list.length);
  const all = groups.flatMap(([, list]) => list);
  const chosen = all.find(([id]) => id === rest[0]), listOnly = useScreen('(max-width: 980px)') && !chosen;
  const [id, name, , , View] = chosen || all.find(([x]) => x === (may('owner') ? 'accounts' : 'me'));
  return html`<${Head} title=${chosen ? name : 'Ρυθμίσεις'}>${chosen && html`<a class="btn slim only-m" href="#settings"><${Icon} i="left" s=${17}/>Ρυθμίσεις</a>`}<//>
    <div class=${`body setts ${chosen ? 'inside' : ''}`}>
      <nav aria-label="Ρυθμίσεις">${groups.map(([group, list]) => html`<div key=${group}><h2>${group}</h2><ul>${list.map(([to, text, icon]) => html`<li key=${to}><a href=${`#settings/${to}`} aria-current=${to === id && !listOnly ? 'page' : undefined}><${Icon} i=${icon} s=${19}/>${text}</a></li>`)}</ul></div>`)}</nav>
      <div class="pane">${!chosen && html`<h2 style="margin-bottom:18px">${name}</h2>`}<${View} key=${id}/></div></div>`;
}

/* ---------- personal ---------- */

function Me() {
  const { me, state, reload } = useApp();
  const [name, setName] = useState(me.name || '');
  const [save, busy] = useAction(async () => { await put('/settings', { owner: name }); toast('Αποθηκεύτηκε.'); await reload(); });
  const owner = me.role === 'owner';
  return html`<div class="stack narrow"><div class="row" style="gap:16px"><${Bubble} a=${{ name: meName(me) }} s=${64} badge=${false}/><div><h3 style="font-size:19px">${meName(me)}</h3><p class="muted">${[me.name && ROLES[me.role].name, state.settings.name].filter(Boolean).join(', ')}</p></div></div>
    ${owner ? html`<form class="stack" onSubmit=${(e) => { e.preventDefault(); save(); }}><label class="field"><span>Το όνομά σου</span><input class="input" maxlength="60" autocomplete="name" value=${name} onInput=${(e) => setName(e.target.value)}/><span class="small muted" style="font-weight:400">Το βλέπει μόνο η ομάδα σου, στις εγκρίσεις και στις σημειώσεις.</span></label><div><button type="submit" class="btn main" disabled=${busy || name === me.name}>Αποθήκευση</button></div></form>` : html`<p class="muted">${ROLES[me.role].about} Τα δικαιώματα τα αλλάζει ο ιδιοκτήτης.</p>`}
    ${me.fixed ? html`<section class="stack block"><h3>Κωδικός</h3><p class="muted">Αλλάζει στο Netlify, στα Environment variables, στη μεταβλητή <b>APP_PASSWORD</b>. Με την αλλαγή αποσυνδέονται όλες οι συσκευές σου.</p></section>` : html`<${Password}/>`}</div>`;
}
function Password() {
  const [p, setP] = useState({ old: '', password: '' });
  const [change, busy] = useAction(async () => { await put('/password', p); setP({ old: '', password: '' }); toast('Ο κωδικός άλλαξε. Οι άλλες συσκευές αποσυνδέθηκαν.'); });
  return html`<form class="stack block" onSubmit=${(e) => { e.preventDefault(); if (p.password.length >= 12) change(); }}><h3>Κωδικός</h3>
    <label class="field"><span>Τωρινός κωδικός</span><input class="input" type="password" autocomplete="current-password" required value=${p.old} onInput=${(e) => setP({ ...p, old: e.target.value })}/></label>
    <label class="field"><span>Νέος κωδικός</span><input class="input" type="password" autocomplete="new-password" minlength="12" required value=${p.password} onInput=${(e) => setP({ ...p, password: e.target.value })}/><span class="small muted" style="font-weight:400">Τουλάχιστον 12 χαρακτήρες.</span></label>
    <div><button type="submit" class="btn main" disabled=${busy || !p.old || p.password.length < 12}>Αλλαγή κωδικού</button></div></form>`;
}

/* ---------- the team ---------- */

const GIVEN = ['full', 'needs', 'read'];
function Team() {
  const { state, team, me, may, setTeam } = useApp();
  const [adding, setAdding] = useState(null);
  const [link, setLink] = useState(null);
  const [run, busy] = useAction((job) => job());
  const owner = may('owner');
  const again = (m) => run(async () => { const r = await post(`/team/${m.id}/invite`); setLink({ name: m.name, link: r.link }); setTeam(team.map((x) => (x.id === m.id ? { ...x, invited: new Date(Date.now() + 7 * 864e5).toISOString() } : x))); });
  const role = (m, to) => run(async () => { await put(`/team/${m.id}`, { role: to }); setTeam(team.map((x) => (x.id === m.id ? { ...x, role: to } : x))); toast('Άλλαξε.'); });
  const remove = (m) => run(async () => {
    if (!(await ask({ title: `Να φύγει από την ομάδα: ${m.name};`, text: 'Αποσυνδέεται αμέσως. Όσα έγραψε μένουν.', options: [[false, 'Άκυρο'], [true, 'Αφαίρεση', 'danger']] }))) return;
    await del(`/team/${m.id}`); setTeam(team.filter((x) => x.id !== m.id)); toast('Αφαιρέθηκε.');
  });
  return html`<div class="stack"><div class="row wrap"><p class="muted grow" style="flex-basis:300px">${owner ? 'Κάθε μέλος μπαίνει με δικό του email και κωδικό. Συνδέσεις, κλειδιά και ομάδα τα αλλάζεις μόνο εσύ.' : 'Όσοι δουλεύουν σε αυτό το Orbit. Μέλη προσθέτει ο ιδιοκτήτης.'}</p>${owner && html`<${Btn} kind="main" i="plus" onClick=${() => setAdding({ name: '', email: '', role: 'full' })}>Νέο μέλος<//>`}</div>
    <ul class="rows"><li><${Bubble} a=${{ name: state.settings.owner || 'Ιδιοκτήτης' }} s=${40} badge=${false}/><div class="grow"><b>${state.settings.owner || 'Ιδιοκτήτης'}</b><span class="small muted">${ROLES.owner.name}</span></div></li>
      ${team.map((m) => html`<li key=${m.id}><${Bubble} a=${{ name: m.name }} s=${40} badge=${false}/><div class="grow"><b class="clip">${m.name}${m.id === me.id ? ' (εσύ)' : ''}</b><span class="small muted clip">${m.email || ROLES[m.role].name}</span>${owner && !m.joined && html`<${Pill} kind=${m.invited ? 'warn' : 'bad'} i="clock">${m.invited ? 'Δεν μπήκε ακόμη' : 'Ο σύνδεσμος έληξε'}<//>`}</div>
        ${owner && html`<select class="input slimsel" aria-label=${`Δικαιώματα: ${m.name}`} disabled=${busy} value=${m.role} onChange=${(e) => role(m, e.target.value)}>${GIVEN.map((r) => html`<option key=${r} value=${r}>${ROLES[r].name}</option>`)}</select>
          <${Menu} slim label=${`Ενέργειες για ${m.name}`}><button type="button" onClick=${() => again(m)}><${Icon} i="link" s=${18}/>${m.joined ? 'Σύνδεσμος για νέο κωδικό' : 'Νέος σύνδεσμος'}</button><button type="button" class="danger" onClick=${() => remove(m)}><${Icon} i="trash" s=${18}/>Αφαίρεση</button><//>`}</li>`)}</ul>
    <dl class="roles">${GIVEN.map((r) => html`<div key=${r}><dt>${ROLES[r].name}</dt><dd class="muted">${ROLES[r].about}</dd></div>`)}</dl>
    ${adding && html`<${FormWindow} title="Νέο μέλος" text="Το Orbit δεν στέλνει email. Θα σου δώσει έναν σύνδεσμο για να τον στείλεις εσύ." action="Φτιάξε σύνδεσμο" ready=${Boolean(adding.name.trim() && adding.email.trim())} onClose=${() => setAdding(null)}
        save=${async () => { const r = await post('/team', adding); setTeam([...team, r.member]); setLink({ name: r.member.name, link: r.link }); }}>
      <label class="field"><span>Όνομα</span><input class="input" maxlength="60" autofocus value=${adding.name} onInput=${(e) => setAdding({ ...adding, name: e.target.value })}/></label>
      <label class="field"><span>Email</span><input class="input" type="email" value=${adding.email} onInput=${(e) => setAdding({ ...adding, email: e.target.value })}/></label>
      <fieldset class="stack" style="gap:10px"><legend class="label" style="margin-bottom:8px">Δικαιώματα</legend>${GIVEN.map((r) => html`<label class="check" key=${r}><input type="radio" name="role" checked=${adding.role === r} onChange=${() => setAdding({ ...adding, role: r })}/><span><b>${ROLES[r].name}</b><span class="small muted" style="display:block">${ROLES[r].about}</span></span></label>`)}</fieldset><//>`}
    ${link && html`<${Dialog} label="Σύνδεσμος πρόσκλησης" onClose=${() => setLink(null)}><div><h2>Στείλε αυτόν τον σύνδεσμο</h2><p class="muted">Είναι για: ${link.name}. Ισχύει 7 ημέρες και δουλεύει μία φορά. Δεν θα ξαναεμφανιστεί.</p><${Copy} text=${link.link}/><div class="acts"><${Btn} kind="main" onClick=${() => setLink(null)}>Έτοιμο<//></div></div><//>`}</div>`;
}

/* ---------- shared ---------- */

function TagList() {
  const { board, may, keep, drop } = useApp();
  const [t, setT] = useState(null);
  const remove = async (x) => {
    if (!(await ask({ title: `Διαγραφή της ετικέτας «${x.name}»;`, text: 'Φεύγει από όσες αναρτήσεις και μηνύματα την έχουν.', options: [[false, 'Άκυρο'], [true, 'Διαγραφή', 'danger']] }))) return;
    await drop('tags', x.id).then(() => toast('Διαγράφηκε.'), (e) => toast(e.message));
  };
  return html`<div class="stack"><div class="row wrap"><p class="muted grow" style="flex-basis:300px">Μπαίνουν σε αναρτήσεις, μηνύματα και κριτικές, και φιλτράρεις με αυτές κάθε οθόνη.</p>${may('full') && html`<${Btn} kind="main" i="plus" onClick=${() => setT({ name: '', color: 'violet' })}>Νέα ετικέτα<//>`}</div>
    ${board.tags.length ? html`<ul class="rows">${board.tags.map((x) => html`<li key=${x.id}><${Dot} c=${x.color}/><b class="grow clip">${x.name}</b>${may('full') && html`<button type="button" class="ibtn slim" aria-label=${`Αλλαγή: ${x.name}`} title="Αλλαγή" onClick=${() => setT(x)}><${Icon} i="edit" s=${18}/></button><button type="button" class="ibtn slim" aria-label=${`Διαγραφή: ${x.name}`} title="Διαγραφή" onClick=${() => remove(x)}><${Icon} i="trash" s=${18}/></button>`}</li>`)}</ul>` : html`<${Empty} i="tag" title="Καμία ετικέτα ακόμη"/>`}
    ${t && html`<${FormWindow} title=${t.id ? 'Αλλαγή ετικέτας' : 'Νέα ετικέτα'} ready=${Boolean(t.name.trim())} onClose=${() => setT(null)} save=${() => keep('tags', t.id, { name: t.name.trim(), color: t.color })}>
      <label class="field"><span>Όνομα</span><input class="input" maxlength="40" autofocus value=${t.name} onInput=${(e) => setT({ ...t, name: e.target.value })}/></label><div class="field"><span>Χρώμα</span><${ColorPick} value=${t.color} onChange=${(color) => setT({ ...t, color })}/></div><//>`}</div>`;
}

function Replies() {
  const { board, may, keep, drop } = useApp();
  const [r, setR] = useState(null);
  const remove = async (x) => {
    if (!(await ask({ title: `Διαγραφή: ${x.name};`, options: [[false, 'Άκυρο'], [true, 'Διαγραφή', 'danger']] }))) return;
    await drop('replies', x.id).then(() => toast('Διαγράφηκε.'), (e) => toast(e.message));
  };
  return html`<div class="stack"><div class="row wrap"><p class="muted grow" style="flex-basis:300px">Κείμενα που γράφεις συχνά. Τα βάζεις με δύο κλικ όταν απαντάς σε μήνυμα ή κριτική, και τα αλλάζεις πριν τα στείλεις.</p>${may('full') && html`<${Btn} kind="main" i="plus" onClick=${() => setR({ name: '', text: '' })}>Νέα απάντηση<//>`}</div>
    ${board.replies.length ? html`<ul class="rows">${board.replies.map((x) => html`<li key=${x.id}><div class="grow"><b class="clip">${x.name}</b><span class="clamp2 small muted">${x.text}</span></div>${may('full') && html`<button type="button" class="ibtn slim" aria-label=${`Αλλαγή: ${x.name}`} title="Αλλαγή" onClick=${() => setR(x)}><${Icon} i="edit" s=${18}/></button><button type="button" class="ibtn slim" aria-label=${`Διαγραφή: ${x.name}`} title="Διαγραφή" onClick=${() => remove(x)}><${Icon} i="trash" s=${18}/></button>`}</li>`)}</ul>` : html`<${Empty} i="bubble" title="Καμία έτοιμη απάντηση"/>`}
    ${r && html`<${FormWindow} title=${r.id ? 'Αλλαγή απάντησης' : 'Νέα απάντηση'} ready=${Boolean(r.name.trim() && r.text.trim())} onClose=${() => setR(null)} save=${() => keep('replies', r.id, { name: r.name.trim(), text: r.text.trim() })}>
      <label class="field"><span>Τίτλος, για να τη βρίσκεις</span><input class="input" maxlength="80" autofocus value=${r.name} onInput=${(e) => setR({ ...r, name: e.target.value })}/></label><label class="field"><span>Κείμενο</span><textarea class="input" rows="5" maxlength="4000" value=${r.text} onInput=${(e) => setR({ ...r, text: e.target.value })}></textarea></label><//>`}</div>`;
}

/* ---------- the hours of the queues ---------- */

const DAYS = ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή'];
const clockOf = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const zoneHere = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

function Hours() {
  const { of, board, may, rest, go } = useApp();
  const accounts = of('publish');
  const a = accounts.find((x) => x.id === rest[1]) || accounts[0];
  if (!a) return html`<${NoAccounts} i="clock" title="Κανένας λογαριασμός για αναρτήσεις ακόμη">Οι ώρες ορίζονται χωριστά για κάθε λογαριασμό που δημοσιεύει.<//>`;
  return html`<div class="stack"><p class="muted">Σε ποιες ώρες της εβδομάδας βγαίνει ό,τι βάζεις στην ουρά. Κάθε λογαριασμός έχει τις δικές του.</p>
    <div class="chips" role="group" aria-label="Λογαριασμός">${accounts.map((x) => html`<button type="button" key=${x.id} class="chip" aria-pressed=${String(x.id === a.id)} onClick=${() => go(`settings/queue/${x.id}`)}><${Bubble} a=${x} s=${28}/><span class="clip">${x.handle || x.name}</span>${hasTimes(board.queues[x.id]) && html`<${Icon} i="clock" s=${15} label="Έχει ώρες"/>`}</button>`)}</div>
    <${Week} key=${a.id} a=${a} q=${board.queues[a.id]} accounts=${accounts} writes=${may('full')}/></div>`;
}

function Week({ a, q, accounts, writes }) {
  const { setQueues } = useApp();
  const [times, setTimes] = useState(() => q?.times || {});
  const [zone, setZone] = useState(() => q?.zone || zoneHere());
  const [at, setAt] = useState(18 * 60);
  const [on, setOn] = useState([1, 2, 3, 4, 5]);
  const [also, setAlso] = useState([]);
  const changed = JSON.stringify([times, zone]) !== JSON.stringify([q?.times || {}, q?.zone || zoneHere()]) || also.length > 0;
  const add = () => {
    const full = on.filter((d) => (times[d] || []).length >= QUEUE.times && !times[d].includes(at));
    if (full.length) toast(`Κάθε ημέρα χωράει έως ${QUEUE.times} ώρες.`);
    setTimes({ ...times, ...Object.fromEntries(on.filter((d) => !full.includes(d)).map((d) => [d, [...new Set([...(times[d] || []), at])].sort((x, y) => x - y)])) });
  };
  const cut = (d, m) => { const left = times[d].filter((x) => x !== m), { [d]: _, ...others } = times; setTimes(left.length ? { ...times, [d]: left } : others); };
  const [save, busy] = useAction(async () => {
    let all;
    for (const id of [a.id, ...also]) all = await put(`/queues/${id}`, { times, zone });
    setQueues(all); setAlso([]); postsChanged(); toast(also.length ? `Αποθηκεύτηκε σε ${count(also.length + 1, 'λογαριασμό', 'λογαριασμούς')}.` : 'Αποθηκεύτηκε.');
  });
  const next = slots({ times, zone }, Date.now(), 1)[0];
  const zones = [...new Set([zone, zoneHere(), ...Intl.supportedValuesOf('timeZone')])];
  const preset = (list, text) => html`<button type="button" class="btn quiet slim" onClick=${() => setOn(list)}>${text}</button>`;
  return html`<div class="stack">
    ${writes && html`<form class="opts" onSubmit=${(e) => { e.preventDefault(); add(); }}><div class="row wrap"><b>Πρόσθεσε</b>
        <select class="input slimsel" aria-label="Ώρα" value=${Math.floor(at / 60)} onChange=${(e) => setAt(Number(e.target.value) * 60 + (at % 60))}>${Array.from({ length: 24 }, (_, h) => html`<option key=${h} value=${h}>${pad(h)}</option>`)}</select>
        <select class="input slimsel" aria-label="Λεπτά" value=${at % 60} onChange=${(e) => setAt(Math.floor(at / 60) * 60 + Number(e.target.value))}>${Array.from({ length: 12 }, (_, m) => html`<option key=${m} value=${m * 5}>${pad(m * 5)}</option>`)}</select>
        <button type="submit" class="btn slim main" disabled=${!on.length}>Προσθήκη</button></div>
      <div class="row wrap" style="gap:6px"><div class="daypick" role="group" aria-label="Ημέρες">${DAYS.map((name, k) => html`<button type="button" key=${name} aria-pressed=${String(on.includes(k + 1))} aria-label=${name} onClick=${() => setOn(on.includes(k + 1) ? on.filter((d) => d !== k + 1) : [...on, k + 1])}>${name.slice(0, 3)}</button>`)}</div>
        ${preset([1, 2, 3, 4, 5], 'Καθημερινές')}${preset([6, 7], 'Σαββατοκύριακο')}${preset([1, 2, 3, 4, 5, 6, 7], 'Κάθε ημέρα')}</div></form>`}
    <div class="qweek">${DAYS.map((name, k) => html`<section key=${name}><h3>${name}</h3>${(times[k + 1] || []).map((m) => (writes ? html`<button type="button" key=${m} class="hourchip" aria-label=${`Αφαίρεση: ${name}, ${clockOf(m)}`} title="Αφαίρεση" onClick=${() => cut(k + 1, m)}>${clockOf(m)}<${Icon} i="x" s=${13}/></button>` : html`<span key=${m} class="hourchip">${clockOf(m)}</span>`))}${!times[k + 1]?.length && html`<span class="small muted">Καμία</span>`}</section>`)}</div>
    ${next && html`<p class="small muted">Η επόμενη ώρα: ${when(next)}, στη δική σου ώρα.</p>`}
    ${writes && html`<div class="row wrap" style="gap:12px 20px"><label class="row small" style="gap:8px">Ζώνη ώρας <select class="input slimsel" value=${zone} onChange=${(e) => setZone(e.target.value)}>${zones.map((z) => html`<option key=${z} value=${z}>${z.replaceAll('_', ' ')}</option>`)}</select></label>
        ${accounts.length > 1 && html`<span class="row small" style="gap:8px">Οι ίδιες ώρες και σε <${Choose} label="Λογαριασμοί" options=${accounts.filter((x) => x.id !== a.id).map(accountOption)} value=${also} onChange=${setAlso}/></span>`}</div>
      <div class="row"><${Btn} kind="main" busy=${busy} disabled=${!changed} onClick=${save}>Αποθήκευση<//>${changed && html`<span class="small muted" role="status">Δεν έχει αποθηκευτεί ακόμη.</span>`}</div>`}</div>`;
}

/* ---------- about this Orbit ---------- */

function Pages() {
  const { state, reload } = useApp();
  const [v, setV] = useState({ name: state.settings.name || '', contact: state.settings.contact || '' });
  const [save, busy] = useAction(async () => { await put('/settings', v); toast('Αποθηκεύτηκε.'); await reload(); });
  return html`<form class="stack narrow" onSubmit=${(e) => { e.preventDefault(); save(); }}>
    <p class="muted">Το Meta, το TikTok, το LinkedIn και η Google ζητούν σελίδα απορρήτου. Το Orbit τη φτιάχνει με αυτά τα στοιχεία. Τη βλέπει όποιος έχει τη διεύθυνση.</p>
    <label class="field"><span>Όνομα ή επιχείρηση</span><input class="input" maxlength="80" value=${v.name} onInput=${(e) => setV({ ...v, name: e.target.value })}/></label>
    <label class="field"><span>Email επικοινωνίας</span><input class="input" type="email" value=${v.contact} onInput=${(e) => setV({ ...v, contact: e.target.value })}/></label>
    <div><button type="submit" class="btn main" disabled=${busy}>Αποθήκευση</button></div>
    <div class="field"><span>Πολιτική απορρήτου</span><${Copy} text=${`${state.origin}/privacy`}/></div><div class="field"><span>Όροι χρήσης</span><${Copy} text=${`${state.origin}/terms`}/></div></form>`;
}

function Data() {
  return html`<div class="stack narrow"><ul class="dots">
    <li>Τα κλειδιά και τις συνδέσεις, κρυπτογραφημένα.</li><li>Τις αναρτήσεις, τα πρόχειρα, την ουρά και τα αρχεία που ανεβάζεις εδώ, μαζί με τις εγκρίσεις και τις σημειώσεις τους.</li>
    <li>Τις ετικέτες, τις έτοιμες απαντήσεις, τις προβολές και τις σημειώσεις του ημερολογίου.</li><li>Ποια μηνύματα και ποιες κριτικές έχεις ολοκληρώσει, αποθηκεύσει, βάλει σε ετικέτα ή αναθέσει, ώσπου να αποσυνδεθεί ο λογαριασμός.</li>
    <li>Από κάθε μέλος της ομάδας όνομα, email και δικαιώματα. Από κάθε κωδικό ένα αποτύπωμα, όχι τον ίδιο τον κωδικό.</li></ul>
  <p class="muted">Σχόλια, κριτικές και αριθμοί έρχονται από τις πλατφόρμες όταν ανοίγεις την οθόνη. Μένουν λίγα λεπτά για να μη ρωτά συνέχεια τα ίδια, και μία ώρα για το X που χρεώνει. Το Orbit δεν υπολογίζει δικούς του δείκτες.</p></div>`;
}
