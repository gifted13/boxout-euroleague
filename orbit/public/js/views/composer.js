import { html, useEffect, useMemo, useRef, useState } from '../../vendor/preact-htm.js';
import { Bubble, Btn, Dialog, Glyph, Icon, Note, Spin, Thumb, ask, toast, useApp } from '../ui.js';
import { invalidate, post, put, useApi } from '../api.js';
import { NETWORKS, STEP, checkPost, netName, textFor, textLength, textLimit } from '../shared/networks.js';
import { addDays, cap, dayName, dayShort, isoDay, pad, sameDay, startOfDay, weekday, when } from '../format.js';
import { prepare, upload } from '../media.js';
import { BUTTONS, Preview, follow } from './post.js';

const nextStep = (ms) => new Date(Math.ceil(ms / STEP) * STEP);

export function Composer({ start, onClose }) {
  const { accounts, byId } = useApp();
  const publishers = accounts.filter((a) => a.can.includes('publish'));
  const [p, setP] = useState(() => ({ text: '', texts: {}, accounts: [], options: {}, at: null, ...start, media: (start.media || []).map((m) => ({ ...m, key: m.id })) }));
  const [later, setLater] = useState(() => Boolean(start.at));
  const [tab, setTab] = useState('');
  const [busy, setBusy] = useState('');
  const [tried, setTried] = useState(false);
  const [altFor, setAltFor] = useState(null);
  const [over, setOver] = useState(false);
  const dirty = useRef(false);
  const file = useRef(null);

  const set = (patch) => { dirty.current = true; setP((x) => ({ ...x, ...(typeof patch === 'function' ? patch(x) : patch) })); };
  const setOpt = (n, patch) => set((x) => ({ options: { ...x.options, [n]: { ...x.options[n], ...patch } } }));
  const chosen = p.accounts.map(byId).filter(Boolean);
  const nets = [...new Set(chosen.map((a) => a.network))];
  const active = nets.includes(tab) ? tab : '';
  const at = later ? p.at : null;
  const issues = useMemo(() => checkPost({ ...p, at }, accounts), [p, at, accounts]);
  const errors = issues.filter((i) => i.level === 'error');
  const uploading = p.media.some((m) => m.pending);
  const shownText = active ? textFor(p, active) : p.text;

  const toggle = (a) => set((x) => ({ accounts: x.accounts.includes(a.id) ? x.accounts.filter((i) => i !== a.id) : [...x.accounts, a.id] }));
  const write = (text) => (active ? set((x) => ({ texts: { ...x.texts, [active]: text } })) : set({ text }));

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

  const save = async (action) => {
    if (action !== 'draft') { setTried(true); if (errors.length) return; }
    if (uploading) { toast('Περίμενε να ανέβουν τα αρχεία.'); return; }
    setBusy(action);
    const body = { action, version: p.version, text: p.text, texts: p.texts, accounts: p.accounts, options: p.options, at: action === 'now' ? null : at,
      media: p.media.map((m) => ({ id: m.id, alt: m.alt || '' })) };
    try {
      const r = p.id ? await put(`/posts/${p.id}`, body) : await post('/posts', body);
      dirty.current = false;
      invalidate('/posts');
      toast(action === 'draft' ? 'Αποθηκεύτηκε στα πρόχειρα.' : action === 'now' ? 'Ανεβαίνει στα δίκτυα…' : `Μπήκε στο πρόγραμμα: ${when(r.at)}.`);
      if (action === 'now') follow(r.id, byId);
      onClose();
    } catch (e) { toast(e.message); setBusy(''); }
  };
  const close = async () => {
    if (!dirty.current || (!p.text && !p.media.length && !Object.keys(p.texts).length)) { onClose(); return; }
    const v = await ask({ title: 'Να κρατηθεί ό,τι έγραψες;', options: [['drop', 'Πέταξέ το', 'danger'], ['keep', 'Συνέχισε να γράφεις'], ...(uploading ? [] : [['save', 'Κράτα το στα πρόχειρα', 'main']])] });
    if (v === 'drop') onClose();
    if (v === 'save') save('draft');
  };

  const count1 = active || nets.length === 1 ? active || nets[0] : null;
  const Counter = ({ n }) => { const len = textLength(n, textFor(p, n).trim()), max = textLimit(n, chosen);
    return html`<span class=${`count ${len > max ? 'over' : ''}`} title=${netName(n)}><${Glyph} n=${n}/>${len}/${max}</span>`; };

  return html`<${Dialog} class="sheet" label="Νέα ανάρτηση" onClose=${close}><div>
    <header><h2 class="grow">${p.id ? 'Επεξεργασία' : 'Νέα ανάρτηση'}</h2><button type="button" class="ibtn" aria-label="Κλείσιμο" onClick=${close}><${Icon} i="x"/></button></header>
    <div class="body">
      <div class="write" onPaste=${(e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); add(f); } }}
        onDragOver=${(e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave=${() => setOver(false)}
        onDrop=${(e) => { if (e.dataTransfer?.files.length) { e.preventDefault(); setOver(false); add([...e.dataTransfer.files]); } }}>
        <fieldset><legend class="label" style="margin-bottom:9px">Πού θα βγει</legend>
          <div class="who">${publishers.map((a) => html`<button type="button" key=${a.id} class=${`chip ${a.health === 'broken' ? 'off' : ''}`} aria-pressed=${String(p.accounts.includes(a.id))} onClick=${() => toggle(a)}>
            <${Bubble} a=${a} s=${32}/><span class="clip">${a.handle || a.name}</span></button>`)}</div></fieldset>
        <div class="pen">
          ${nets.length > 1 && html`<div class="subtabs" role="tablist" aria-label="Κείμενο ανά δίκτυο">
            <button type="button" role="tab" aria-selected=${String(!active)} onClick=${() => setTab('')}>Κοινό κείμενο</button>
            ${nets.map((n) => html`<button type="button" role="tab" key=${n} aria-selected=${String(active === n)} onClick=${() => setTab(n)}><${Glyph} n=${n}/>${netName(n)}${typeof p.texts[n] === 'string' && html`<span class="dot" title="Έχει δικό του κείμενο"></span>`}</button>`)}</div>`}
          <textarea aria-label=${active ? `Κείμενο για ${netName(active)}` : 'Κείμενο'} placeholder=${active ? `Κείμενο μόνο για ${netName(active)}` : 'Τι θέλεις να πεις;'} value=${shownText} onInput=${(e) => write(e.target.value)} autofocus></textarea>
          <div class="foot">${count1 ? html`<${Counter} n=${count1}/>` : nets.map((n) => html`<${Counter} n=${n} key=${n}/>`)}
            ${active && typeof p.texts[active] === 'string' && html`<button type="button" class="btn quiet slim" style="margin-left:auto" onClick=${() => set((x) => { const t = { ...x.texts }; delete t[active]; return { texts: t }; })}>Πάλι το κοινό κείμενο</button>`}</div>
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
        ${issues.filter((i) => i.level === 'warn' || tried).map((i) => html`<${Note} key=${`${i.network}${i.text}`} kind=${i.level === 'error' ? 'bad' : 'warn'}>${i.network && html`<b>${netName(i.network)}. </b>`}${i.text}<//>`)}
      </div>
      <aside class="see" aria-label="Προεπισκόπηση">${chosen.length ? chosen.filter((a) => !active || a.network === active).map((a) => html`<${Preview} key=${a.id} post=${p} account=${a}/>`)
        : html`<p class="muted">Διάλεξε λογαριασμό για να δεις πώς θα φαίνεται η ανάρτηση σε κάθε δίκτυο.</p>`}</aside>
    </div>
    <footer>
      <${Btn} busy=${busy === 'draft'} disabled=${Boolean(busy)} onClick=${() => save('draft')}>Στα πρόχειρα<//>
      <div class="when">
        <div class="seg" role="group" aria-label="Πότε"><button type="button" aria-pressed=${String(!later)} onClick=${() => { dirty.current = true; setLater(false); }}>Τώρα</button>
          <button type="button" aria-pressed=${String(later)} onClick=${() => { setLater(true); if (!p.at) set({ at: nextStep(Date.now() + 36e5).toISOString() }); }}>Αργότερα</button></div>
        ${later && p.at && html`<${When} value=${p.at} onChange=${(d) => set({ at: d.toISOString() })}/>`}
        <button type="button" class="btn main" disabled=${Boolean(busy)} onClick=${() => save(later ? 'schedule' : 'now')}>${busy && busy !== 'draft' ? html`<${Spin}/>` : html`<${Icon} i=${later ? 'clock' : 'check'} s=${18}/>`}${later ? 'Προγραμμάτισε' : 'Δημοσίευσε τώρα'}</button>
      </div>
    </footer></div>
    ${altFor && html`<${AltText} m=${altFor} onClose=${() => setAltFor(null)} onSave=${(alt) => { set((x) => ({ media: x.media.map((y) => (y.key === altFor.key ? { ...y, alt } : y)) })); setAltFor(null); }}/>`}
  <//>`;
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
