// Small shared pieces: icons, account bubbles, dialogs, messages.

import { html, render, useEffect, useRef, useState, createContext, useContext } from '../vendor/preact-htm.js';
import { GLYPHS } from './glyphs.js';
import { NETWORKS, netName } from './shared/networks.js';
import { time } from './format.js';

export const App = createContext(null);
export const useApp = () => useContext(App);

const P = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  inbox: '<path d="M4 13.5 6.2 6a2 2 0 0 1 1.9-1.5h7.8A2 2 0 0 1 17.8 6L20 13.5V17a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17z"/><path d="M4 13.5h4.5a3.5 3.5 0 0 0 7 0H20"/>',
  star: '<path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',
  chart: '<path d="M4 4v13.5A2.5 2.5 0 0 0 6.5 20H20"/><path d="m8 14.5 3.5-4 3 2.5L19.5 7"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
  gear: '<path d="M4 8h8.5M18.5 8H20M4 16h1.5M11.5 16H20"/><circle cx="15.5" cy="8" r="2.8"/><circle cx="8.5" cy="16" r="2.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  warn: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17v.1"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.1"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17.5 5-4.5 3.5 3 3-2.5 4 3.5"/>',
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9"/><path d="M19.5 4.5V9H15"/>',
  more: '<path d="M6 12h.1M12 12h.1M18 12h.1" stroke-width="3"/>',
  reply: '<path d="M9.5 6 4 11.5 9.5 17"/><path d="M4.5 11.5H14a6 6 0 0 1 6 6V19"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10 11v5M14 11v5"/>',
  edit: '<path d="M4.5 19.5 5.5 15 16 4.5l3.5 3.5L9 18.5z"/>',
  out: '<path d="M14 4.5h5.5V10M19.5 4.5 11 13"/><path d="M17.5 14v3.5a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2H10"/>',
  left: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  right: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
  down: '<path d="m5.5 9.5 6.5 6 6.5-6"/>',
  exit: '<path d="M10 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H10M15 8l4.5 4-4.5 4M19 12H9.5"/>',
  text: '<path d="M5 7h14M5 12h14M5 17h9"/>',
  save: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
  key: '<circle cx="8" cy="15.5" r="4"/><path d="m11 12.5 8-8M16 7.5l2.5 2.5"/>',
  no: '<circle cx="12" cy="12" r="8.5"/><path d="M6.5 6.5l11 11"/>',
  bubble: '<path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11l-4.5 3.5v-3.5a2 2 0 0 1-2-2z"/>',
  eye: '<path d="M2.8 12S6 5.8 12 5.8 21.2 12 21.2 12 18 18.2 12 18.2 2.8 12 2.8 12z"/><circle cx="12" cy="12" r="2.8"/>',
};

export const Icon = ({ i, s = 20, label }) => html`<svg viewBox="0 0 24 24" width=${s} height=${s} fill="none" stroke="currentColor" stroke-width="1.9"
  stroke-linecap="round" stroke-linejoin="round" role=${label ? 'img' : undefined} aria-label=${label} aria-hidden=${label ? undefined : 'true'}
  style="flex:none" dangerouslySetInnerHTML=${{ __html: P[i] || '' }}></svg>`;

export const Glyph = ({ n }) => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d=${GLYPHS[n]}/></svg>`;
export const NetMark = ({ n, s = 40 }) => html`<span class="mark" style=${`--s:${s}px;background:${NETWORKS[n].color}`}><${Glyph} n=${n}/></span>`;

const initials = (name = '') => name.replace(/^@/, '').split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '·';

/** A circle is always an account (or a person, when there is no network badge). */
export function Bubble({ a, s = 32, badge = true }) {
  const [broken, setBroken] = useState(false);
  const n = a?.network;
  return html`<span class="bub" style=${`--s:${s}px`} title=${a ? `${a.name}${n ? `, ${netName(n)}` : ''}` : ''}>
    <i style=${a?.tint ? `background:${a.tint}` : ''}>${a?.avatar && !broken ? html`<img src=${a.avatar} alt="" loading="lazy" referrerpolicy="no-referrer" onError=${() => setBroken(true)}/>` : initials(a?.name)}</i>
    ${badge && n && html`<b style=${`background:${NETWORKS[n].color}`}><${Glyph} n=${n}/></b>`}
  </span>`;
}

/** Where a post goes: one mark per account, named for whoever cannot tell by the colour. */
export const Marks = ({ accounts, s = 24, max = 5 }) => html`<span class="marks" role="img" aria-label=${accounts.map((a) => `${a.name}, ${netName(a.network)}`).join('; ')}>
  ${accounts.slice(0, max).map((a) => html`<span key=${a.id} title=${`${a.name}, ${netName(a.network)}`} style="display:contents"><${NetMark} n=${a.network} s=${s}/></span>`)}
  ${accounts.length > max && html`<b class="small">+${accounts.length - max}</b>`}
</span>`;

export function Thumb({ m, alt = '' }) {
  const src = m && (m.poster || m.thumb || (m.type !== 'video' && m.url));
  const [broken, setBroken] = useState(false);
  if (!src || broken) return html`<span class="thumb txt"><${Icon} i=${m ? (m.type === 'video' ? 'play' : 'image') : 'text'} s=${18}/></span>`;
  return html`<img class="thumb" src=${src} alt=${alt || m.alt || ''} loading="lazy" referrerpolicy="no-referrer" onError=${() => setBroken(true)}/>`;
}

export const Stars = ({ n }) => html`<span class="stars" role="img" aria-label=${`${n} από 5 αστέρια`}>
  ${[1, 2, 3, 4, 5].map((k) => html`<svg viewBox="0 0 24 24" class=${k <= n ? '' : 'o'} fill="currentColor" aria-hidden="true"><path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3l-5.9 3.2 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>`)}
</span>`;

/** Facebook has recommendations instead of stars. */
export const Verdict = ({ r }) => (r.stars ? html`<${Stars} n=${r.stars}/>` : typeof r.recommends === 'boolean' ? html`<${Pill} kind=${r.recommends ? 'ok' : 'bad'} i=${r.recommends ? 'check' : 'no'}>${r.recommends ? 'Συστήνει' : 'Δεν συστήνει'}<//>` : null);

export const Note = ({ kind = '', children }) => html`<div class=${`note ${kind}`} role=${kind === 'bad' ? 'alert' : undefined}><${Icon} i=${kind === 'warn' || kind === 'bad' ? 'warn' : kind === 'ok' ? 'check' : 'info'}/><div class="grow">${children}</div></div>`;
export const Pill = ({ kind = '', i, children }) => html`<span class=${`pill ${kind}`}>${i && html`<${Icon} i=${i} s=${14}/>`}${children}</span>`;
export const Spin = ({ label = 'Φορτώνει' }) => html`<span class="spin" role="status" aria-label=${label}></span>`;
export const Wait = ({ children = 'Φορτώνει…' }) => html`<div class="wait row"><${Spin}/><span>${children}</span></div>`;

export const Empty = ({ i, title, children, action }) => html`<div class="empty">
  ${i && html`<${Icon} i=${i} s=${34}/>`}<h2>${title}</h2>${children && html`<p>${children}</p>`}${action}
</div>`;

export const Seg = ({ value, options, onChange, label }) => html`<div class="seg" role="group" aria-label=${label}>
  ${options.map(([v, text]) => html`<button type="button" key=${v} aria-pressed=${String(v === value)} onClick=${() => onChange(v)}>${text}</button>`)}
</div>`;

export function Btn({ kind = '', i, busy, children, ...rest }) {
  return html`<button type="button" class=${`btn ${kind}`} ...${rest} disabled=${rest.disabled || busy}>${busy ? html`<${Spin}/>` : i && html`<${Icon} i=${i} s=${18}/>`}${children && html`<span>${children}</span>`}</button>`;
}

/** Says when the platform answered, and asks it again. */
export const Fresh = ({ at, loading, onRefresh, from = 'Από τις πλατφόρμες' }) => html`<button type="button" class="btn quiet slim fresh" onClick=${onRefresh} disabled=${loading}>
  ${loading ? html`<${Spin}/>` : html`<${Icon} i="refresh" s=${17}/>`}<span>${loading ? 'Φορτώνει' : at ? `${from}, ${time(at)}` : 'Ανανέωση'}</span>
</button>`;

/** One line per account that did not answer. The rest of the screen still works. */
export function Failures({ rows, accounts }) {
  const { go } = useApp();
  const bad = rows.filter((r) => r.error);
  if (!bad.length) return null;
  return html`<div class="stack" style="gap:8px;margin-bottom:18px">${bad.map((r) => {
    const id = new URLSearchParams(r.path.split('?')[1]).get('account');
    const a = accounts.find((x) => x.id === id);
    return html`<${Note} kind="warn" key=${r.path}><b>${a ? `${a.name}, ${netName(a.network)}` : 'Λογαριασμός'}</b>: ${r.error.message}
      ${r.error.data?.reconnect && a && html` <a href=${`#connect-${a.network}`} style="color:inherit;font-weight:640" onClick=${(e) => { e.preventDefault(); go(`connect-${a.network}`); }}>Σύνδεση ξανά</a>`}<//>`;
  })}</div>`;
}

export function Dialog({ onClose, class: cls = 'box', label, children }) {
  const ref = useRef(null);
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.open && d.close(); }, []);
  return html`<dialog ref=${ref} class=${cls} aria-label=${label} onCancel=${(e) => { if (e.target !== ref.current) return; e.preventDefault(); onClose(); }}
    onMouseDown=${(e) => { if (e.target === ref.current) onClose(); }}>${children}</dialog>`;
}

export function Menu({ label, i = 'more', slim, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', off);
    return () => document.removeEventListener('pointerdown', off);
  }, [open]);
  const esc = (e) => { if (open && e.key === 'Escape') { e.stopPropagation(); setOpen(false); ref.current.querySelector('button').focus(); } };
  return html`<div class="menu" ref=${ref} onKeyDown=${esc}>
    <button type="button" class=${`ibtn ${slim ? 'slim' : ''}`} aria-label=${label} aria-expanded=${String(open)} onClick=${() => setOpen(!open)}><${Icon} i=${i}/></button>
    ${open && html`<div onClick=${() => setOpen(false)}>${children}</div>`}
  </div>`;
}

export function Copy({ text }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
    }
    setDone(true); setTimeout(() => setDone(false), 1800);
  };
  return html`<div class="copy"><code>${text}</code><button type="button" onClick=${copy} aria-live="polite">${done ? 'Αντιγράφηκε' : 'Αντιγραφή'}</button></div>`;
}

/* ---- messages and questions, usable from anywhere ---- */
let pushToast = () => {};
export const toast = (text, action) => pushToast({ id: Math.random(), text, action });

export function Toasts() {
  const [list, setList] = useState([]);
  useEffect(() => {
    pushToast = (t) => { setList((l) => [...l.slice(-2), t]); setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), t.action ? 8000 : 4500); };
  }, []);
  return html`<div class="toasts" role="status" aria-live="polite">${list.map((t) => html`<div class="toast" key=${t.id}><span class="grow">${t.text}</span>
    ${t.action && html`<button type="button" onClick=${() => { setList((l) => l.filter((x) => x.id !== t.id)); t.action.run(); }}>${t.action.label}</button>`}</div>`)}</div>`;
}

/** Resolves with the chosen value, or null when dismissed. */
export function ask({ title, text, options }) {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    document.body.append(host);
    const done = (v) => { render(null, host); host.remove(); resolve(v); };
    render(html`<${Dialog} label=${title} onClose=${() => done(null)}><div><h2>${title}</h2>${text && html`<p class="muted">${text}</p>`}
      <div class="acts">${options.map(([v, label, kind]) => html`<button type="button" class=${`btn ${kind || ''}`} onClick=${() => done(v)}>${label}</button>`)}</div></div><//>`, host);
  });
}

export const Logo = () => html`<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="15" cy="17" r="10.5" fill="none" stroke="currentColor" stroke-width="4.5"/>
  <circle cx="24.5" cy="7.5" r="5.5" fill="var(--sun)" stroke="var(--ring,#fff)" stroke-width="2.5"/></svg>`;

/** Runs an action with a busy flag and shows its error as a message. */
export function useAction(fn) {
  const [busy, setBusy] = useState(false);
  const run = async (...args) => {
    if (busy) return undefined;
    setBusy(true);
    try { return await fn(...args); } catch (e) { toast(e.message || 'Κάτι πήγε στραβά.'); return undefined; } finally { setBusy(false); }
  };
  return [run, busy];
}
