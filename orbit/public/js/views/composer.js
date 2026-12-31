// Writing a post, in the order one thinks of it: where, what, with which files,
// and at the end when. What each network will show stands next to it.

import { html, useRef, useState } from '../../vendor/preact-htm.js';
import { Bubble, Btn, Choices, Dialog, Glyph, Icon, Menu, Note, Pop, Spin, Switch, Thumb, ask, toast, useApp, useSaved } from '../ui.js';
import { post, postsChanged, put, useApi } from '../api.js';
import { COMMENT, STEP, checkPost, netName, takesComment, textFor, textLength, textLimit } from '../shared/networks.js';
import { hasTimes, slots } from '../shared/queue.js';
import { addDays, cap, count, dayName, dayShort, isoDay, pad, sameDay, startOfDay, weekday, when } from '../format.js';
import { prepare, upload } from '../media.js';
import { BUTTONS, Preview, copyOf, follow } from './post.js';
import { EmojiPick, TagPick, Tags, accountOption } from './parts.js';

const nextStep = (ms) => new Date(Math.ceil(ms / STEP) * STEP);
const soon = () => nextStep(Date.now() + 36e5).toISOString();

/** Where a post that is opened again stands, as the choices of this window. */
function plan(start) {
  const { status, want } = start, action = want?.action || (status === 'queued' ? 'queue' : start.at ? 'schedule' : 'now');
  return { when: status === 'queued' ? 'stay' : action === 'queue' ? (want?.place === 'next' ? 'next' : 'last') : action, times: [action === 'schedule' && start.at ? start.at : soon()], draft: status === 'draft', approval: status === 'pending', note: '' };
}

export function Composer({ start, onClose }) {
  const { byId, of, may, team, board, compose, go } = useApp();
  const publishers = of('publish');
  const [p, setP] = useState(() => ({ text: '', texts: {}, options: {}, comment: '', tags: [], ...start, accounts: start.accounts || (publishers.length === 1 ? [publishers[0].id] : []), media: (start.media || []).map((m) => ({ ...m, key: m.id })) }));
  const [how, setHow] = useState(() => plan(start));
  const [each, setEach] = useState(() => Object.keys(start.texts || {}).length > 0);
  const [tab, setTab] = useState('');
  const [says, setSays] = useState(() => Boolean(start.comment));
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [altFor, setAltFor] = useState(null);
  const [over, setOver] = useState(false);
  const [big, setBig] = useSaved('orbit:big', false);
  const dirty = useRef(false), gone = useRef(false), file = useRef(null), pen = useRef(null);

  const set = (patch) => { dirty.current = true; setP((x) => ({ ...x, ...(typeof patch === 'function' ? patch(x) : patch) })); };
  const plans = (patch) => { dirty.current = true; setHow((x) => ({ ...x, ...patch })); };
  const end = () => { gone.current = true; onClose(); };
  const setOpt = (n, patch) => set((x) => ({ options: { ...x.options, [n]: { ...x.options[n], ...patch } } }));
  const chosen = p.accounts.map(byId).filter(Boolean);
  const nets = [...new Set(chosen.map((a) => a.network))];
  const active = each && nets.includes(tab) ? tab : '';
  const queued = ['next', 'last', 'stay'].includes(how.when);
  const asks = !may('full') || how.approval;
  const times = how.when !== 'schedule' ? [] : how.draft ? how.times.slice(0, 1) : how.times;
  const issues = [
    ...checkPost({ ...p, at: times.length ? times.reduce((a, b) => (a < b ? a : b)) : null }, publishers),
    ...(queued ? chosen.filter((a) => !hasTimes(board.queues[a.id])).map((a) => ({ level: 'error', network: a.network, text: 'Η ουρά του δεν έχει ώρες ακόμη.', hours: true })) : []),
  ];
  const errors = issues.filter((i) => i.level === 'error');
  const uploading = p.media.some((m) => m.pending);

  const write = (text) => (active ? set((x) => ({ texts: { ...x.texts, [active]: text } })) : set({ text }));
  const insert = (what) => { const t = pen.current; t.setRangeText(what, t.selectionStart, t.selectionEnd, 'end'); write(t.value); };
  const split = async (on) => {
    if (!on && Object.keys(p.texts).length) {
      if (!(await ask({ title: 'Ένα κείμενο για όλα;', text: 'Ό,τι έγραψες για κάθε δίκτυο χωριστά θα χαθεί.', options: [[false, 'Άκυρο'], [true, 'Ένα κείμενο', 'main']] }))) return;
      set({ texts: {} });
    }
    setEach(on); setTab('');
  };

  const add = async (files) => {
    for (const f of files) {
      let m;
      try { m = await prepare(f); } catch (e) { toast(e.message); continue; }
      set((x) => ({ media: [...x.media, m] }));
      const patch = (v) => setP((x) => ({ ...x, media: x.media.map((y) => (y.key === m.key ? { ...y, ...v } : y)) }));
      upload(m, (progress) => patch({ progress })).then((r) => patch({ ...r, url: m.url, poster: m.poster, pending: false }),
        (e) => { setP((x) => ({ ...x, media: x.media.filter((y) => y.key !== m.key) })); toast(`Το «${m.name}» δεν ανέβηκε. ${e.message}`); });
    }
  };
  const shift = (k, d) => set((x) => { const l = [...x.media]; const [m] = l.splice(k, 1); l.splice(k + d, 0, m); return { media: l }; });

  /** One post, or one for every hour that was given. */
  const save = async ({ draft = how.draft, again = false } = {}) => {
    if (!draft) { setTried(true); if (errors.length) return; }
    if (uploading) { toast('Περίμενε να ανέβουν τα αρχεία.'); return; }
    setBusy(true);
    const action = draft ? 'draft' : queued ? 'queue' : how.when;
    const body = { action, approval: !draft && asks, note: how.note, place: how.when === 'stay' ? undefined : how.when, text: p.text, texts: each ? p.texts : {}, accounts: p.accounts, options: p.options, comment: p.comment, tags: p.tags, media: p.media.map((m) => ({ id: m.id, alt: m.alt || '' })) };
    let left = draft ? [times[0] || null] : times.length ? [...times] : [null], own = { id: p.id, version: p.version }, r;
    try {
      while (left.length) {
        r = await (own.id ? put(`/posts/${own.id}`, { ...body, version: own.version, at: left[0] }) : post('/posts', { ...body, at: left[0] }));
        left = left.slice(1); own = {};
      }
    } catch (e) { // what was saved is saved: only the rest stays here
      if (r) { postsChanged(); setP((x) => ({ ...x, ...own, id: own.id, version: own.version })); plans({ times: left }); }
      toast(e.message); setBusy(false); return;
    }
    dirty.current = false;
    postsChanged();
    toast(r.status === 'draft' ? 'Αποθηκεύτηκε στα πρόχειρα.' : r.status === 'pending' ? 'Στάλθηκε για έγκριση.' : action === 'now' ? 'Ανεβαίνει στα δίκτυα…'
      : action === 'queue' ? (chosen.length > 1 ? 'Μπήκε στην ουρά, χωριστά για κάθε λογαριασμό.' : `Μπήκε στην ουρά${r.at ? `: ${when(r.at)}` : ''}.`)
      : times.length > 1 ? `Μπήκε στο πρόγραμμα, ${count(times.length, 'φορά', 'φορές')}.` : `Μπήκε στο πρόγραμμα: ${when(r.at)}.`);
    if (action === 'now' && r.status !== 'pending') follow(r.id, byId);
    if (again) compose(copyOf({ ...p, texts: body.texts })); else end();
  };
  const close = async () => {
    if (!dirty.current || (!p.text && !p.media.length && !Object.keys(p.texts).length && !p.comment)) { end(); return; }
    const kept = !start.status || start.status === 'draft';
    const v = await ask({ title: kept ? 'Να κρατηθεί ό,τι έγραψες;' : 'Να χαθούν οι αλλαγές;', options: [['drop', kept ? 'Πέταξέ το' : 'Πέταξέ τες', 'danger'], ['keep', 'Συνέχισε να γράφεις'], ...(uploading || !kept ? [] : [['save', 'Κράτα το στα πρόχειρα', 'main']])] });
    if (v === 'drop') end();
    if (v === 'save') await save({ draft: true });
  };
  const leaveFor = async (route) => { await close(); if (gone.current) go(route); };

  const counter = (n) => { const len = textLength(n, textFor(p, n).trim()), max = textLimit(n, chosen);
    return html`<span key=${n} class=${`count ${len > max ? 'over' : ''}`} title=${netName(n)}><${Glyph} n=${n}/>${len}/${max}</span>`; };
  const commenters = chosen.filter((a) => takesComment(a, p.options));
  const main = how.draft ? ['save', p.id && start.status === 'draft' ? 'Αποθήκευση' : 'Αποθήκευση πρόχειρου'] : asks ? ['ok', 'Αποστολή για έγκριση'] : queued ? ['stack', how.when === 'stay' ? 'Αποθήκευση' : 'Στην ουρά'] : how.when === 'schedule' ? ['clock', 'Προγραμματισμός'] : ['send', 'Δημοσίευση τώρα'];
  const outcome = how.draft ? 'Δεν βγαίνει πουθενά ακόμη.' : asks ? 'Βγαίνει αφού εγκριθεί.' : how.when === 'schedule' ? (times.length > 1 ? `Βγαίνει ${count(times.length, 'φορά', 'φορές')}.` : `Βγαίνει ${when(times[0])}.`) : queued ? 'Βγαίνει όταν έρθει η σειρά της.' : 'Βγαίνει αμέσως.';

  return html`<${Dialog} class=${`sheet ${big ? 'full' : ''}`} label=${p.id ? 'Επεξεργασία ανάρτησης' : 'Νέα ανάρτηση'} onClose=${close}><div onKeyDown=${(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !busy) { e.preventDefault(); save(); } }}>
    <header><h2 class="grow">${p.id ? 'Επεξεργασία' : 'Νέα ανάρτηση'}</h2><button type="button" class="ibtn hide-m" aria-label=${big ? 'Μικρό παράθυρο' : 'Πλήρης οθόνη'} title=${big ? 'Μικρό παράθυρο' : 'Πλήρης οθόνη'} onClick=${() => setBig(!big)}><${Icon} i="big" s=${19}/></button><button type="button" class="ibtn" aria-label="Κλείσιμο" onClick=${close}><${Icon} i="x"/></button></header>
    <div class="parts">
      <div class="write" onPaste=${(e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); add(f); } }}
        onDragOver=${(e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave=${() => setOver(false)}
        onDrop=${(e) => { if (e.dataTransfer?.files.length) { e.preventDefault(); setOver(false); add([...e.dataTransfer.files]); } }}>
        <${Picker} accounts=${publishers} value=${p.accounts} missing=${tried && !chosen.length} onChange=${(accounts) => set({ accounts })}/>
        <div class="pen">
          ${nets.length > 1 && html`<div class="penhead"><${Switch} on=${each} onChange=${split}>Προσαρμογή ανά δίκτυο<//></div>`}
          ${each && nets.length > 1 && html`<div class="subtabs" role="tablist" aria-label="Κείμενο ανά δίκτυο">
            <button type="button" role="tab" aria-selected=${String(!active)} onClick=${() => setTab('')}>Κοινό κείμενο</button>
            ${nets.map((n) => html`<button type="button" role="tab" key=${n} aria-selected=${String(active === n)} onClick=${() => setTab(n)}><${Glyph} n=${n}/>${netName(n)}${typeof p.texts[n] === 'string' && html`<span class="dot" title="Έχει δικό του κείμενο"></span>`}</button>`)}</div>`}
          <textarea ref=${pen} aria-label=${active ? `Κείμενο για ${netName(active)}` : 'Κείμενο'} placeholder=${active ? `Κείμενο μόνο για ${netName(active)}` : 'Τι θέλεις να πεις;'} value=${active ? textFor(p, active) : p.text} onInput=${(e) => write(e.target.value)} autofocus></textarea>
          <div class="foot"><${EmojiPick} onPick=${insert}/>
            <button type="button" class="ibtn slim" aria-label="Εικόνα ή βίντεο" title="Εικόνα ή βίντεο" onClick=${() => file.current.click()}><${Icon} i="image"/></button><span class="grow"></span>
            ${active && typeof p.texts[active] === 'string' && html`<button type="button" class="btn quiet slim" onClick=${() => set((x) => { const t = { ...x.texts }; delete t[active]; return { texts: t }; })}>Πάλι το κοινό κείμενο</button>`}
            ${(active ? [active] : nets).map(counter)}</div>
        </div>
        <div class=${`drop ${over ? 'over' : ''}`}>
          ${p.media.map((m, k) => html`<div class="shot" key=${m.key}><${Thumb} m=${m}/>
            ${m.pending && html`<div class="load" role="status"><span class="num">${Math.round((m.progress || 0) * 100)}%</span></div>`}
            <button type="button" class="ibtn" aria-label=${`Αφαίρεση: ${m.name || 'αρχείο'}`} onClick=${() => set((x) => ({ media: x.media.filter((y) => y.key !== m.key) }))}><${Icon} i="x" s=${16}/></button>
            <span class="row" style="gap:0">${p.media.length > 1 && html`<button type="button" class="alt" style="width:32px" disabled=${!k} aria-label="Πιο μπροστά" onClick=${() => shift(k, -1)}><${Icon} i="left" s=${14}/></button>`}
              <button type="button" class="alt grow" onClick=${() => setAltFor(m)}>${m.alt ? 'Περιγραφή ✓' : 'Περιγραφή'}</button>
              ${p.media.length > 1 && html`<button type="button" class="alt" style="width:32px" disabled=${k === p.media.length - 1} aria-label="Πιο πίσω" onClick=${() => shift(k, 1)}><${Icon} i="right" s=${14}/></button>`}</span></div>`)}
          <button type="button" class="adder" onClick=${() => file.current.click()}><${Icon} i="image" s=${24}/>Εικόνα ή βίντεο</button>
          <input ref=${file} type="file" hidden multiple accept="image/*,video/mp4,video/quicktime" onChange=${(e) => { add([...e.target.files]); e.target.value = ''; }}/>
        </div>
        ${nets.map((n) => html`<${Options} key=${n} n=${n} p=${p} set=${(v) => setOpt(n, v)} accounts=${chosen.filter((a) => a.network === n)} need=${tried}/>`)}
        ${commenters.length > 0 && (says ? html`<label class="field"><span>Πρώτο σχόλιο</span><textarea class="input" rows="2" maxlength=${COMMENT.facebook} value=${p.comment} onInput=${(e) => set({ comment: e.target.value })}></textarea><span class="small muted" style="font-weight:400">Ανεβαίνει αμέσως μετά: ${[...new Set(commenters.map((a) => netName(a.network)))].join(', ')}.</span></label>`
          : html`<div><${Btn} kind="slim" i="bubble" onClick=${() => setSays(true)}>Πρώτο σχόλιο<//></div>`)}
        <div class="row wrap"><${TagPick} label="Ετικέτες της ανάρτησης" cls="btn slim" button=${html`<${Icon} i="tag" s=${17}/>Ετικέτες`} has=${(t) => p.tags.includes(t)} onToggle=${(t, on) => set((x) => ({ tags: on ? [...x.tags.filter((y) => y !== t), t] : x.tags.filter((y) => y !== t) }))}/><${Tags} ids=${p.tags}/></div>
        <section class="opts"><h3>Πότε θα βγει</h3>
          <select class="input" aria-label="Πότε θα βγει" value=${how.when} onChange=${(e) => plans({ when: e.target.value })}>
            ${start.status === 'queued' && html`<option value="stay">Στη θέση της στην ουρά</option>`}
            <option value="now">${asks ? 'Μόλις εγκριθεί' : 'Αμέσως'}</option><option value="schedule">Συγκεκριμένη ημέρα και ώρα</option><option value="next">Στην ουρά, επόμενη</option><option value="last">Στην ουρά, τελευταία</option></select>
          ${times.map((t, k) => html`<div class="row" key=${k}><${When} value=${t} onChange=${(d) => plans({ times: how.times.map((x, n) => (n === k ? d.toISOString() : x)) })}/>${times.length > 1 && html`<button type="button" class="ibtn slim" aria-label="Αφαίρεση αυτής της ώρας" onClick=${() => plans({ times: how.times.filter((_, n) => n !== k) })}><${Icon} i="x" s=${17}/></button>`}</div>`)}
          ${times.length > 0 && !how.draft && times.length < 10 && html`<div><${Btn} kind="quiet slim" i="plus" onClick=${() => plans({ times: [...how.times, addDays(new Date(how.times.at(-1)), 1).toISOString()] })}>Κι άλλη ημέρα<//></div>`}
          ${queued && chosen.length > 0 && html`<${Hours} accounts=${chosen} place=${how.when} own=${p}/>`}
          ${!how.draft && (may('full') ? (team.length > 0 || how.approval) && html`<${Switch} on=${how.approval} onChange=${(approval) => plans({ approval })}>Να εγκριθεί πρώτα από κάποιον<//>` : html`<p class="small muted">Θα τη δει πρώτα κάποιος που εγκρίνει αναρτήσεις.</p>`)}
          ${!how.draft && asks && html`<label class="field"><span>Σημείωση για όποιον εγκρίνει (προαιρετική)</span><input class="input" maxlength="2000" value=${how.note} onInput=${(e) => plans({ note: e.target.value })}/></label>`}
        </section>
        ${issues.filter((i) => i.level === 'warn' || tried).map((i) => html`<${Note} key=${`${i.network}${i.text}`} kind=${i.level === 'error' ? 'bad' : 'warn'}>${i.network && html`<b>${netName(i.network)}. </b>`}${i.text}${i.hours && may('full') && html` <a href="#settings/queue" style="color:inherit;font-weight:640" onClick=${(e) => { e.preventDefault(); leaveFor('settings/queue'); }}>Όρισε ώρες</a>`}<//>`)}
      </div>
      <aside class="see" aria-label="Προεπισκόπηση"><h3>Προεπισκόπηση</h3>${chosen.length ? chosen.filter((a) => !active || a.network === active).map((a) => html`<${Preview} key=${a.id} post=${each ? p : { ...p, texts: {} }} account=${a}/>`)
        : html`<p class="muted">Διάλεξε λογαριασμό για να δεις πώς θα φαίνεται η ανάρτηση σε κάθε δίκτυο.</p>`}</aside>
    </div>
    <footer><${Switch} on=${how.draft} onChange=${(draft) => plans({ draft })}>Πρόχειρο<//><span class="small muted grow outcome" role="status">${outcome}</span>
      <span class="twin"><button type="button" class="btn main" disabled=${busy} onClick=${() => save()}>${busy ? html`<${Spin}/>` : html`<${Icon} i=${main[0]} s=${18}/>`}${main[1]}</button>
        <${Menu} label="Περισσότεροι τρόποι" cls="btn main" button=${html`<${Icon} i="up" s=${16}/>`}><button type="button" onClick=${() => save({ again: true })}><${Icon} i="copy" s=${18}/>${main[1]}, και άνοιξε αντίγραφο</button><//></span>
    </footer></div>
    ${altFor && html`<${AltText} m=${altFor} onClose=${() => setAltFor(null)} onSave=${(alt) => { set((x) => ({ media: x.media.map((y) => (y.key === altFor.key ? { ...y, alt } : y)) })); setAltFor(null); }}/>`}
  <//>`;
}

/** Which accounts get the post: a list with a search field, behind one button that shows the choice. */
function Picker({ accounts, value, missing, onChange }) {
  const on = accounts.filter((a) => value.includes(a.id));
  return html`<div class="field"><span>Λογαριασμοί</span>
    <${Pop} cls=${`input picker ${missing ? 'missing' : ''}`} label=${`Λογαριασμοί: ${on.map((a) => `${a.name}, ${netName(a.network)}`).join('; ') || 'κανένας'}`} panel="choose wide"
      button=${html`<span class="picked grow">${on.map((a) => html`<span class="chosen" key=${a.id}><${Bubble} a=${a} s=${26}/><span class="clip">${a.handle || a.name}</span></span>`)}${!on.length && html`<span class="muted">Διάλεξε πού θα βγει</span>`}</span><${Icon} i="down" s=${16}/>`}>
      ${() => html`<${Choices} options=${accounts.map((a) => ({ ...accountOption(a), ...(a.health === 'broken' && { sub: 'θέλει σύνδεση ξανά' }) }))} value=${value} onChange=${onChange}/>
        <div class="foot row"><button type="button" class="btn quiet slim" onClick=${() => onChange(accounts.map((a) => a.id))}>Όλοι</button><button type="button" class="btn quiet slim" onClick=${() => onChange([])}>Κανένας</button></div>`}<//></div>`;
}

/** The hour each account's queue would give to this post. */
function Hours({ accounts, place, own }) {
  const { board } = useApp();
  const { data } = useApi('/posts?status=queued');
  const hour = (a) => {
    const q = board.queues[a.id], n = (data?.items || []).filter((p) => p.id !== own.id && p.accounts.includes(a.id)).length;
    return place === 'stay' ? own.at : slots(q, Date.now() + 6e4, place === 'next' ? 1 : n + 1).at(-1);
  };
  return data && html`<ul class="small muted stack" style="gap:4px">${accounts.filter((a) => hasTimes(board.queues[a.id])).map((a) => { const at = hour(a); return html`<li key=${a.id}><b>${a.handle || a.name}, ${netName(a.network)}:</b> ${board.queues[a.id].paused ? 'σε παύση' : at ? when(at) : 'χωρίς ώρα'}</li>`; })}</ul>`;
}

/* Day, hour and minutes as plain lists: the browser's own date field follows
   the computer's language and would show 12/30 and PM to some people. */
function When({ value, onChange }) {
  const d = new Date(value), today = startOfDay(new Date());
  const days = Array.from({ length: 181 }, (_, k) => addDays(today, k));
  if (!days.some((x) => sameDay(x, d))) days.unshift(startOfDay(d));
  const minutes = Array.from({ length: 12 }, (_, k) => k * 5);
  if (!minutes.includes(d.getMinutes())) minutes.unshift(d.getMinutes());
  const put = (fn) => { const x = new Date(d); fn(x); onChange(x); };
  const label = (x) => (sameDay(x, today) || sameDay(x, addDays(today, 1)) ? dayName(x) : `${cap(weekday(x))} ${dayShort(x)}${x.getFullYear() === today.getFullYear() ? '' : ` ${x.getFullYear()}`}`);
  return html`<span class="row" style="gap:6px">
    <select class="input" aria-label="Ημέρα" value=${isoDay(d)} onChange=${(e) => put((x) => { const [y, m, n] = e.target.value.split('-').map(Number); x.setFullYear(y, m - 1, n); })}>${days.map((x) => html`<option key=${isoDay(x)} value=${isoDay(x)}>${label(x)}</option>`)}</select>
    <select class="input" aria-label="Ώρα" value=${d.getHours()} onChange=${(e) => put((x) => x.setHours(Number(e.target.value)))}>${Array.from({ length: 24 }, (_, h) => html`<option key=${h} value=${h}>${pad(h)}</option>`)}</select>
    <select class="input" aria-label="Λεπτά" value=${d.getMinutes()} onChange=${(e) => put((x) => x.setMinutes(Number(e.target.value), 0, 0))}>${minutes.map((m) => html`<option key=${m} value=${m}>${pad(m)}</option>`)}</select></span>`;
}

function AltText({ m, onSave, onClose }) {
  const [v, setV] = useState(m.alt || '');
  return html`<${Dialog} label="Περιγραφή εικόνας" onClose=${onClose}><div><h2>Περιγραφή</h2><p class="muted">Για όσους χρησιμοποιούν αναγνώστη οθόνης. Τη στέλνουμε στα δίκτυα που τη δέχονται.</p>
    <textarea class="input" rows="4" maxlength="1000" autofocus value=${v} onInput=${(e) => setV(e.target.value)}></textarea>
    <div class="acts"><button type="button" class="btn" onClick=${onClose}>Άκυρο</button><button type="button" class="btn main" onClick=${() => onSave(v.trim())}>Αποθήκευση</button></div></div><//>`;
}

const Box = ({ n, children }) => html`<section class="opts"><h3 class="row" style="gap:8px"><span style="display:contents"><${GlyphInk} n=${n}/></span>${netName(n)}</h3>${children}</section>`;
const GlyphInk = ({ n }) => html`<span style="width:17px;height:17px;fill:currentColor;flex:none"><${Glyph} n=${n}/></span>`;
const Check = ({ on, onChange, disabled, children }) => html`<label class="check"><input type="checkbox" checked=${on} disabled=${disabled} onChange=${(e) => onChange(e.target.checked)}/><span>${children}</span></label>`;

function Options({ n, p, set, accounts, need }) {
  const o = p.options[n] || {};
  const video = p.media.length === 1 && p.media[0].type === 'video';
  if (n === 'facebook' && video) {
    return html`<${Box} n=${n}><div class="seg" role="group" aria-label="Μορφή"><button type="button" aria-pressed=${String(o.format !== 'reel')} onClick=${() => set({ format: 'post' })}>Βίντεο</button><button type="button" aria-pressed=${String(o.format === 'reel')} onClick=${() => set({ format: 'reel' })}>Reel</button></div><//>`;
  }
  if (n === 'instagram' && p.media.length === 1) {
    return html`<${Box} n=${n}><div class="seg" role="group" aria-label="Μορφή"><button type="button" aria-pressed=${String(o.format !== 'story')} onClick=${() => set({ format: 'post' })}>${video ? 'Reel' : 'Ανάρτηση'}</button><button type="button" aria-pressed=${String(o.format === 'story')} onClick=${() => set({ format: 'story' })}>Story</button></div>
      ${video && o.format !== 'story' && html`<${Check} on=${o.feed !== false} onChange=${(v) => set({ feed: v })}>Να εμφανίζεται και στο πλέγμα του προφίλ<//>`}<//>`;
  }
  if (n === 'linkedin' && accounts.some((a) => a.kind === 'person')) {
    return html`<${Box} n=${n}><label class="field"><span>Ποιος τη βλέπει</span><select class="input" value=${o.visibility || 'PUBLIC'} onChange=${(e) => set({ visibility: e.target.value })}><option value="PUBLIC">Όλοι</option><option value="CONNECTIONS">Μόνο οι επαφές μου</option></select></label><//>`;
  }
  if (n === 'gbp') {
    return html`<${Box} n=${n}><label class="field"><span>Κουμπί</span><select class="input" value=${o.button || ''} onChange=${(e) => set({ button: e.target.value })}><option value="">Χωρίς κουμπί</option>${Object.entries(BUTTONS).map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select></label>
      ${o.button === 'CALL' && html`<p class="small muted">Καλεί το τηλέφωνο που έχει το προφίλ.</p>`}
      ${o.button && o.button !== 'CALL' && html`<label class="field"><span>Σύνδεσμος</span><input class="input" type="url" placeholder="https://" value=${o.link || ''} onInput=${(e) => set({ link: e.target.value })}/></label>`}<//>`;
  }
  if (n === 'tiktok') return html`<${TikTok} o=${o} set=${set} a=${accounts[0]} photos=${p.media.length > 0 && !video} need=${need}/>`;
  return null;
}

const PRIVACY = { PUBLIC_TO_EVERYONE: 'Όλοι', FOLLOWER_OF_CREATOR: 'Ακόλουθοι', MUTUAL_FOLLOW_FRIENDS: 'Φίλοι', SELF_ONLY: 'Μόνο εγώ' };

/* TikTok requires these choices to be made by a person, with nothing chosen
   for them, and to come from what the account allows at that moment. */
function TikTok({ o, set, a, photos, need }) {
  const direct = o.mode !== 'draft';
  const { data, error } = useApi(direct ? `/live/creator?account=${encodeURIComponent(a.id)}` : null);
  return html`<${Box} n="tiktok">
    <div class="seg" role="group" aria-label="Τρόπος"><button type="button" aria-pressed=${String(direct)} onClick=${() => set({ mode: 'direct' })}>Απευθείας</button><button type="button" aria-pressed=${String(!direct)} onClick=${() => set({ mode: 'draft' })}>Ως πρόχειρο στο TikTok</button></div>
    ${!direct ? html`<p class="small muted">Θα το βρεις στα εισερχόμενα του TikTok στο κινητό. Εκεί βάζεις κείμενο και ήχο και πατάς δημοσίευση.</p>` : error ? html`<${Note} kind="warn">${error.message}<//>` : html`
      <label class="field"><span>Ποιος τη βλέπει στο @${(data?.username || a.handle || '').replace(/^@/, '')}</span>
        <select class="input" value=${o.privacy || ''} aria-invalid=${String(Boolean(need && !o.privacy))} onChange=${(e) => set({ privacy: e.target.value })}><option value="" disabled>Διάλεξε</option>
          ${(data?.privacy || []).map((v) => html`<option value=${v} disabled=${v === 'SELF_ONLY' && o.paid}>${PRIVACY[v] || v}</option>`)}</select></label>
      <div class="row wrap" style="gap:10px 22px"><${Check} on=${o.comment} disabled=${data?.commentOff} onChange=${(v) => set({ comment: v })}>Σχόλια<//>
        ${!photos && html`<${Check} on=${o.duet} disabled=${data?.duetOff} onChange=${(v) => set({ duet: v })}>Duet<//><${Check} on=${o.stitch} disabled=${data?.stitchOff} onChange=${(v) => set({ stitch: v })}>Stitch<//>`}</div>
      <${Check} on=${o.disclose} onChange=${(v) => set({ disclose: v, ...(!v && { ownBrand: false, paid: false }) })}>Προωθεί προϊόν, υπηρεσία ή επωνυμία<//>
      ${o.disclose && html`<div class="stack" style="gap:10px;padding-left:30px"><${Check} on=${o.ownBrand} onChange=${(v) => set({ ownBrand: v })}>Τη δική μου επωνυμία. Θα γράφει «Προωθητικό περιεχόμενο».<//>
        <${Check} on=${o.paid} onChange=${(v) => set({ paid: v })}>Άλλη επωνυμία, με πληρωμή. Θα γράφει «Πληρωμένη συνεργασία».<//></div>`}
      ${!photos && html`<${Check} on=${o.ai} onChange=${(v) => set({ ai: v })}>Φτιάχτηκε με τεχνητή νοημοσύνη<//>`}
      <${Check} on=${o.consent} onChange=${(v) => set({ consent: v })}>Αποδέχομαι ${o.paid && html`την <a href="https://www.tiktok.com/legal/page/global/bc-policy/en" target="_blank" rel="noopener noreferrer">Πολιτική επώνυμου περιεχομένου</a> και `}τη <a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noopener noreferrer">Δήλωση χρήσης μουσικής</a> του TikTok.<//>
      <p class="small muted">Το TikTok μπορεί να χρειαστεί μερικά λεπτά μέχρι να εμφανιστεί στο προφίλ.</p>`}
  <//>`;
}
