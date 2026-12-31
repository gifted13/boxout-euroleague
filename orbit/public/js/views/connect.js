// Connections: which accounts Orbit uses, and a guide for every platform.

import { html, useEffect, useState } from '../../vendor/preact-htm.js';
import { Bubble, Btn, Empty, Head, Icon, Menu, NetMark, Note, Pill, Wait, ask, toast, useAction, useApp } from '../ui.js';
import { api, del, invalidate, isDemo, post, put, useApi } from '../api.js';
import { ORDER, netName } from '../shared/networks.js';
import { APPS, GUIDES } from '../guides.js';

const GIVES = {
  facebook: 'Αναρτήσεις, σχόλια, συστάσεις, στατιστικά', instagram: 'Αναρτήσεις, σχόλια, στατιστικά', x: 'Αναρτήσεις, mentions, αριθμοί',
  tiktok: 'Βίντεο, αριθμοί', linkedin: 'Αναρτήσεις. Στις σελίδες και σχόλια, στατιστικά', gbp: 'Κριτικές, αναρτήσεις, στατιστικά', ga4: 'Επισκέψεις και πηγές', appstore: 'Κριτικές εφαρμογής', play: 'Κριτικές εφαρμογής',
};
const HEALTH = { ok: ['ok', 'check', 'Συνδεδεμένος'], expiring: ['warn', 'clock', 'Λήγει σύντομα'], broken: ['bad', 'warn', 'Θέλει σύνδεση'] };

const begin = async (network) => {
  if (isDemo()) { toast('Στο σχέδιο δεν ανοίγει πραγματική σύνδεση.'); return; }
  if (network === 'appstore') { const r = await post('/connect/appstore'); location.hash = `pick-${r.pending}`; return; }
  location.href = `/api/connect/${network}/start`;
};

function Account({ a }) {
  const { reload } = useApp();
  const [kind, icon, label] = HEALTH[a.health] || HEALTH.ok;
  const [check] = useAction(async () => { const r = await post(`/accounts/${encodeURIComponent(a.id)}/check`); toast(r.health === 'ok' ? 'Η σύνδεση δουλεύει.' : r.healthNote); reload(); });
  const [remove] = useAction(async () => {
    if (!(await ask({ title: `Αποσύνδεση: ${a.name};`, text: 'Το Orbit σβήνει τα κλειδιά του λογαριασμού. Όσες αναρτήσεις τον περιμένουν δεν θα βγουν εκεί.', options: [[false, 'Άκυρο'], [true, 'Αποσύνδεση', 'danger']] }))) return;
    await del(`/accounts/${encodeURIComponent(a.id)}`); toast('Αποσυνδέθηκε.'); await reload(); invalidate('/posts', '/counts');
  });
  return html`<div class="acc"><${Bubble} a=${a} s=${38} badge=${false}/><div class="grow"><b class="clip" style="display:block">${a.name}</b><span class=${`small muted ${a.health === 'ok' ? 'clip' : ''}`} style="display:block">${a.health === 'ok' ? a.handle || a.detail || '' : a.healthNote}</span></div>
    ${a.health !== 'ok' && html`<${Pill} kind=${kind} i=${icon}>${label}<//>`}
    <${Menu} slim label=${`Ενέργειες για ${a.name}`}><button type="button" onClick=${check}><${Icon} i="refresh" s=${18}/>Έλεγχος σύνδεσης</button><button type="button" onClick=${() => begin(a.app || a.network)}><${Icon} i="link" s=${18}/>Σύνδεση ξανά</button><button type="button" class="danger" onClick=${remove}><${Icon} i="trash" s=${18}/>Αποσύνδεση</button><//></div>`;
}

export function Connections() {
  const { accounts, state, go } = useApp();
  return html`<div class="conns">${ORDER.map((n) => { const list = accounts.filter((a) => a.network === n); const ready = state.apps[GUIDES[n].app]?.ready; return html`<section class="conn" key=${n}>
      <div class="top2"><${NetMark} n=${n} s=${44}/><div class="grow"><h2 style="font-size:18.5px">${netName(n)}</h2><p class="small muted">${GIVES[n]}</p></div></div>
      <div>${list.length ? list.map((a) => html`<${Account} key=${a.id} a=${a}/>`) : GUIDES[n].approval ? html`<${Pill} i="clock">Θέλει έγκριση της πλατφόρμας<//>` : null}</div>
      <div class="acts">${ready && html`<${Btn} kind=${list.length ? 'slim' : 'slim main'} i="plus" onClick=${() => begin(n)}>${list.length ? 'Κι άλλος λογαριασμός' : 'Σύνδεση'}<//>`}
        <${Btn} kind=${ready || list.length ? 'slim quiet' : 'slim main'} onClick=${() => go(`connect-${n}`)}>${ready || list.length ? 'Οδηγός' : 'Οδηγός σύνδεσης'}<//></div></section>`; })}</div>`;
}

const WORK = { yes: ['check', 'var(--ok)', 'Δουλεύει'], ask: ['clock', 'var(--warn)', 'Μετά από έγκριση'], no: ['no', 'var(--ink-3)', 'Δεν γίνεται'] };

export function Guide() {
  const { state, accounts, may, rest: [n] } = useApp();
  const guide = GUIDES[n];
  const key = `orbit:guide:${n}`;
  const [ticks, setTicks] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } });
  if (!may('owner')) return html`<${Head} title="Σύνδεση λογαριασμού"/><div class="body"><${Empty} i="key" title="Συνδέσεις κάνει μόνο ο ιδιοκτήτης">Οι λογαριασμοί και τα κλειδιά τους είναι στα χέρια του. Ζήτησέ του τη σύνδεση που χρειάζεσαι.<//></div>`;
  if (!guide) return html`<${Head} title="Σύνδεση λογαριασμού"/><div class="body"><${Empty} title="Δεν υπάρχει αυτός ο οδηγός" action=${html`<a class="btn main" href="#settings/accounts">Συνδέσεις</a>`}/></div>`;
  const mine = accounts.filter((a) => a.network === n);
  const c = { origin: state.origin, redirect: (app) => `${state.origin}/api/connect/callback/${app}` };
  const tick = (id) => { const t = { ...ticks, [id]: !ticks[id] }; setTicks(t); try { localStorage.setItem(key, JSON.stringify(t)); } catch { /* private window */ } };
  const ready = (app) => Boolean(state.apps[app]?.ready);
  const done = (s) => (s.id === 'connect' ? mine.length > 0 : s.keys && !s.optional ? ready(s.keys) : Boolean(ticks[s.id]) || (!s.optional && !s.file && s.id !== 'review' && s.id !== 'live' && mine.length > 0));

  return html`<${Head} title=${html`<span class="row" style="gap:13px"><${NetMark} n=${n} s=${40}/>${netName(n)}</span>`}><a class="btn slim" href="#settings/accounts"><${Icon} i="left" s=${17}/>Συνδέσεις</a><//>
    <div class="body guide">
      <div><p style="font-size:17.5px;max-width:58ch;margin-bottom:30px">${guide.lead}</p>
        <div class="steps">${guide.steps.map((s) => { const ok = done(s); const auto = s.keys || s.connect; return html`<section class=${`step ${ok ? 'done' : ''}`} key=${s.id}><h3>${s.title}</h3><div class="in">
          ${s.body(c)}
          ${s.keys && html`<${Keys} app=${s.keys}/>`}
          ${s.file && html`<${VerifyFile}/>`}
          ${s.connect && html`<div><${Btn} kind=${mine.length ? '' : 'main'} i="link" disabled=${!ready(s.keys || guide.app)} onClick=${() => begin(s.connect[0]).catch((e) => toast(e.message))}>${s.connect[1]}<//>${!ready(s.keys || guide.app) && html`<p class="small muted" style="margin-top:8px">Ανοίγει μόλις αποθηκεύσεις τα κλειδιά.</p>`}</div>`}
          ${s.id === 'connect' && mine.length > 0 && html`<div>${mine.map((a) => html`<${Account} key=${a.id} a=${a}/>`)}</div>`}
          ${!auto && html`<label class="check small"><input type="checkbox" checked=${ok} onChange=${() => tick(s.id)}/><span>Το έκανα</span></label>`}</div></section>`; })}</div>
        ${guide.trouble?.length > 0 && html`<section class="block" style="max-width:720px"><h2 style="margin-bottom:12px">Αν κάτι δεν πάει καλά</h2><dl class="stack" style="gap:16px">${guide.trouble.map(([q, a]) => html`<div key=${q}><dt><b>${q}</b></dt><dd class="muted">${a}</dd></div>`)}</dl></section>`}
      </div>
      <aside class="aside">
        <div><h3>Τι χρειάζεσαι</h3><ul>${guide.needs.map((x) => html`<li key=${x}><${Icon} i="key" s=${17}/><span>${x}</span></li>`)}</ul></div>
        <div><h3>Τι θα δουλεύει</h3><ul>${guide.works.map(([k, x]) => html`<li key=${x} style=${`color:${k === 'no' ? 'var(--ink-2)' : 'inherit'}`}><span style=${`color:${WORK[k][1]}`}><${Icon} i=${WORK[k][0]} s=${17} label=${WORK[k][2]}/></span><span>${x}</span></li>`)}</ul></div>
        ${guide.approval ? html`<div><h3 class="row" style="gap:7px;color:var(--warn)"><${Icon} i="clock" s=${17}/>Θέλει έγκριση</h3><p class="small">${guide.approval}</p></div>` : html`<div><h3 class="row" style="gap:7px;color:var(--ok)"><${Icon} i="check" s=${17}/>Χωρίς αναμονή</h3><p class="small">Δεν χρειάζεται έγκριση για τους δικούς σου λογαριασμούς.</p></div>`}
        ${guide.cost && html`<div><h3>Να ξέρεις</h3><p class="small">${guide.cost}</p></div>`}
      </aside>
    </div>`;
}

function Keys({ app }) {
  const { state, reload } = useApp();
  const saved = state.apps[app];
  const [edit, setEdit] = useState(!saved?.ready);
  const [v, setV] = useState({});
  const { fields, name } = APPS[app];
  const [save, busy] = useAction(async () => { await put(`/apps/${app}`, v); setV({}); setEdit(false); toast('Τα κλειδιά αποθηκεύτηκαν κρυπτογραφημένα.'); await reload(); });
  if (saved?.ready && !edit) return html`<div class="note ok"><${Icon} i="check"/><span class="grow">Αποθηκευμένα κλειδιά ${name}${saved.hint ? html`, <span class="num">${saved.hint}</span>` : ''}</span><button type="button" class="btn slim" onClick=${() => setEdit(true)}>Αλλαγή</button></div>`;
  const full = fields.every(([k, , type]) => type === 'optional' || v[k]?.trim());
  return html`<form class="opts" onSubmit=${(e) => { e.preventDefault(); if (full) save(); }} autocomplete="off">
    ${fields.map(([k, label, type]) => html`<label class="field" key=${k}><span>${label}</span>${type === 'file'
      ? html`<input class="input" type="file" accept=".p8" disabled=${isDemo()} onChange=${async (e) => { const f = e.target.files[0]; if (f) setV({ ...v, [k]: await f.text() }); }}/>`
      : html`<input class="input" type=${k === 'secret' ? 'password' : 'text'} autocomplete="off" spellcheck="false" disabled=${isDemo()} value=${v[k] || ''} onInput=${(e) => setV({ ...v, [k]: e.target.value })}/>`}</label>`)}
    ${isDemo() ? html`<p class="small muted">Στο σχέδιο τα πεδία είναι κλειστά. Στην εφαρμογή τα κλειδιά κρυπτογραφούνται και δεν ξαναεμφανίζονται.</p>`
      : html`<div class="row"><button type="submit" class="btn main" disabled=${busy || !full}>${busy ? 'Αποθήκευση…' : 'Αποθήκευση'}</button>${saved?.ready && html`<${Btn} kind="quiet" onClick=${() => setEdit(false)}>Άκυρο<//>`}</div>`}
  </form>`;
}

/** TikTok proves who owns the address by reading a small file from it. */
function VerifyFile() {
  const { state, reload } = useApp();
  const [save, busy] = useAction(async (f) => { const text = await f.text(); await put('/settings', { verifyFile: { name: f.name, text } }); toast('Έτοιμο. Πάτα Verify στο TikTok.'); await reload(); });
  return html`<div class="opts">${state.settings.verifyFile && html`<p class="small">Σερβίρεται τώρα: <a href=${`${state.origin}/${state.settings.verifyFile}`} target="_blank" rel="noopener noreferrer">${state.settings.verifyFile}</a></p>`}
    <label class="field"><span>Αρχείο υπογραφής (.txt)</span><input class="input" type="file" accept=".txt" disabled=${busy || isDemo()} onChange=${(e) => e.target.files[0] && save(e.target.files[0])}/></label></div>`;
}

/** After the platform sends you back: which of its accounts should Orbit keep. */
export function Pick() {
  const { go, reload, rest: [pending] } = useApp();
  const { data, error } = useApi(`/pending/${pending}`);
  const [on, setOn] = useState(null);
  const [pkg, setPkg] = useState('');
  useEffect(() => { if (data && !on) setOn(data.candidates.filter((c) => !c.off).map((c) => c.id)); }, [data]);
  const [save, busy] = useAction(async () => {
    const r = await post(`/pending/${pending}`, data.ask === 'package' ? { package: pkg.trim() } : { ids: on });
    toast(r.added === 1 ? 'Ο λογαριασμός συνδέθηκε.' : `Συνδέθηκαν ${r.added} λογαριασμοί.`);
    await reload(); go('settings/accounts');
  });
  const page = (title, body) => html`<${Head} title=${title}/><div class="body">${body}</div>`;
  if (error) return page('Σύνδεση λογαριασμού', html`<${Empty} i="warn" title="Η σύνδεση δεν ολοκληρώθηκε" action=${html`<a class="btn main" href="#settings/accounts">Συνδέσεις</a>`}>${error.message}<//>`);
  if (!data) return page('Σύνδεση λογαριασμού', html`<${Wait}>Ρωτάει ποιους λογαριασμούς έχεις…<//>`);
  if (data.ask === 'package') {
    return page(html`<span class="row" style="gap:13px"><${NetMark} n="play" s=${40}/>Ποια εφαρμογή;</span>`, html`<form style="max-width:520px" class="stack" onSubmit=${(e) => { e.preventDefault(); save(); }}>
      <label class="field"><span>Όνομα πακέτου</span><input class="input" autofocus required pattern="[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z][A-Za-z0-9_]*)+" placeholder="com.example.app" value=${pkg} onInput=${(e) => setPkg(e.target.value)}/></label>
      <p class="small muted">Είναι στη διεύθυνση της εφαρμογής στο Google Play, μετά το id=.</p><div><button type="submit" class="btn main" disabled=${busy || !pkg}>${busy ? 'Έλεγχος…' : 'Σύνδεση'}</button></div></form>`);
  }
  if (!data.candidates.length) return page('Σύνδεση λογαριασμού', html`<${Empty} i="warn" title="Δεν βρέθηκε λογαριασμός" action=${html`<a class="btn main" href=${`#connect-${data.network}`}>Πίσω στον οδηγό</a>`}>${data.note || 'Η σύνδεση πέτυχε, αλλά η πλατφόρμα δεν έδωσε λογαριασμό που να μπορεί να χρησιμοποιηθεί.'}<//>`);
  const toggle = (id) => setOn((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  return page('Ποιους να κρατήσω;', html`<div style="max-width:620px"><p class="muted" style="margin-bottom:18px">Διάλεξε όσους θέλεις να βλέπεις και να χρησιμοποιείς στο Orbit.</p>
    <div>${data.candidates.map((x) => html`<label class="acc" key=${x.id} style="cursor:pointer"><input type="checkbox" style="width:20px;height:20px;accent-color:var(--focus)" checked=${on?.includes(x.id)} disabled=${x.off} onChange=${() => toggle(x.id)}/>
      <${Bubble} a=${x} s=${44}/><span class="grow"><b class="clip" style="display:block">${x.name}</b><span class="small muted">${[netName(x.network), x.off || x.handle || x.detail].filter(Boolean).join(', ')}</span></span></label>`)}</div>
    ${data.note && html`<div style="margin-top:14px"><${Note}>${data.note}<//></div>`}
    <div class="row" style="margin-top:20px"><${Btn} kind="main" busy=${busy} disabled=${!on?.length} onClick=${save}>Κράτησε ${on?.length === 1 ? 'τον' : 'τους'} ${on?.length || ''}<//><a class="btn quiet" href="#settings/accounts">Άκυρο</a></div></div>`);
}
