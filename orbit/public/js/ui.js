// Small shared pieces: icons, account bubbles, page heads, filters, panels,
// dialogs and messages.

import { html, render, useEffect, useLayoutEffect, useMemo, useRef, useState, createContext, useContext } from '../vendor/preact-htm.js';
import { GLYPHS } from './glyphs.js';
import { NETWORKS, netName } from './shared/networks.js';
import { plain, time } from './format.js';

export const App = createContext(null);
export const useApp = () => useContext(App);

const P = {
  home: '<path d="M4 11.2 12 4.5l8 6.7"/><path d="M6 9.8v9.7h12V9.8M10 19.5v-5.2h4v5.2"/>',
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
  send: '<path d="M20.2 3.8 3.8 10.4l6.6 3.2 3.2 6.6z"/><path d="m20.2 3.8-9.8 9.8"/>',
  tag: '<path d="M12.6 4H19a1 1 0 0 1 1 1v6.4a1.4 1.4 0 0 1-.4 1l-6.8 6.8a1.4 1.4 0 0 1-2 0l-6-6a1.4 1.4 0 0 1 0-2l6.8-6.8a1.4 1.4 0 0 1 1-.4z"/><path d="M15.9 8.1v.1" stroke-width="2.6"/>',
  stack: '<path d="M12 4 3.8 8.3 12 12.6l8.2-4.3z"/><path d="m3.8 12.2 8.2 4.3 8.2-4.3"/><path d="m3.8 16.1 8.2 4.3 8.2-4.3"/>',
  bell: '<path d="M6.2 16.8V11a5.8 5.8 0 0 1 11.6 0v5.8l1.4 1.4H4.8z"/><path d="M10 20.8h4"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.7 9.7a2.4 2.4 0 1 1 3.4 2.2c-.7.4-1.1.9-1.1 1.7M12 16.4v.1"/>',
  team: '<circle cx="9" cy="8.6" r="3.2"/><path d="M3.4 19.2a5.6 5.6 0 0 1 11.2 0M15.6 5.6a3.2 3.2 0 0 1 0 6M17.4 14.2a5.6 5.6 0 0 1 3.2 5"/>',
  note: '<path d="M5 4.5h14v9.7l-5.3 5.3H5z"/><path d="M19 14.2h-5.3v5.3"/>',
  filter: '<path d="M4 7h16M7 12h10M10 17h4"/>',
  mark: '<path d="M6.8 4.5h10.4v15L12 15.7l-5.2 3.8z"/>',
  marked: '<path d="M6.8 4.5h10.4v15L12 15.7l-5.2 3.8z" fill="currentColor"/>',
  search: '<circle cx="11" cy="11" r="6.4"/><path d="m15.8 15.8 4.2 4.2"/>',
  smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.4 14a4.3 4.3 0 0 0 7.2 0M9.2 9.6v.1M14.8 9.6v.1"/>',
  pause: '<path d="M9 6v12M15 6v12" stroke-width="2.6"/>',
  copy: '<rect x="8.8" y="8.8" width="10.7" height="10.7" rx="2.4"/><path d="M15.2 8.8V6.5a2 2 0 0 0-2-2H6.5a2 2 0 0 0-2 2v6.7a2 2 0 0 0 2 2h2.3"/>',
  up: '<path d="m5.5 14.5 6.5-6 6.5 6"/>',
  panel: '<rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M9.5 5v14"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="M4.6 6.5h.1M4.6 12h.1M4.6 17.5h.1" stroke-width="2.8"/>',
  grid: '<rect x="4" y="4" width="6.8" height="6.8" rx="1.6"/><rect x="13.2" y="4" width="6.8" height="6.8" rx="1.6"/><rect x="4" y="13.2" width="6.8" height="6.8" rx="1.6"/><rect x="13.2" y="13.2" width="6.8" height="6.8" rx="1.6"/>',
  big: '<path d="M14 4.5h5.5V10M10 19.5H4.5V14M19.5 4.5l-6 6M4.5 19.5l6-6"/>',
  ok: '<circle cx="12" cy="12" r="8.5"/><path d="m8.3 12.3 2.5 2.5 4.9-5.3"/>',
  print: '<path d="M7 8.5v-4h10v4M7 17H5.5a2 2 0 0 1-2-2v-4.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2H17"/><path d="M7 13.5h10v6H7z"/>',
  person: '<circle cx="12" cy="8.4" r="3.8"/><path d="M5 19.5a7 7 0 0 1 14 0"/>',
  like: '<path d="M7.6 11 11.3 4.4a2.1 2.1 0 0 1 2.3 2.6L13 10h4.9a2 2 0 0 1 2 2.4l-1 5.4a2 2 0 0 1-2 1.7H7.6z"/><path d="M4.3 11h3.3v8.5H4.3z"/>',
  hide: '<path d="M9.8 6.1a9 9 0 0 1 2.2-.3c6 0 9.2 6.2 9.2 6.2a15 15 0 0 1-2.7 3.4M6.3 7.7A15 15 0 0 0 2.8 12S6 18.2 12 18.2a9 9 0 0 0 4-.9"/><path d="m4.5 4.5 15 15"/>',
  drag: '<path d="M9 6v.1M15 6v.1M9 12v.1M15 12v.1M9 18v.1M15 18v.1" stroke-width="2.8"/>',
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
  return html`<span class="bub" style=${`--s:${s}px`}>
    <i aria-hidden="true" title=${a ? `${a.name}${n ? `, ${netName(n)}` : ''}` : ''} style=${a?.tint ? `background:${a.tint}` : ''}>${a?.avatar && !broken ? html`<img src=${a.avatar} alt="" loading="lazy" referrerpolicy="no-referrer" onError=${() => setBroken(true)}/>` : initials(a?.name)}</i>
    ${badge && n && html`<b style=${`background:${NETWORKS[n].color}`}><${Glyph} n=${n}/><span class="sr">${netName(n)}</span></b>`}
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
export const Fresh = ({ at, loading, onRefresh, from = 'Από τις πλατφόρμες' }) => html`<button type="button" class="btn quiet slim fresh" aria-label=${at ? `Ανανέωση. ${from}, ${time(at)}` : 'Ανανέωση'} title="Ανανέωση" onClick=${onRefresh} disabled=${loading}>
  <span>${loading ? 'Φορτώνει' : at ? `${from}, ${time(at)}` : 'Ανανέωση'}</span>${loading ? html`<${Spin}/>` : html`<${Icon} i="refresh" s=${17}/>`}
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

/* ---- a button and the small panel it opens ---- */

/** Next to its button, on the side with more room. On a phone it is a sheet from the bottom, see .pop in orbit.css. */
function place(button, panel, end) {
  if (!button || !panel?.matches(':popover-open')) return;
  panel.style.cssText = '';
  if (window.matchMedia('(max-width: 640px)').matches) return;
  const b = button.getBoundingClientRect(), edge = 8, gap = 6;
  const below = window.innerHeight - b.bottom - gap - edge, above = b.top - gap - edge;
  const up = panel.offsetHeight > below && above > below;
  const left = end ? b.right - panel.offsetWidth : b.left;
  Object.assign(panel.style, { left: `${Math.max(edge, Math.min(window.innerWidth - panel.offsetWidth - edge, left))}px`, maxHeight: `${up ? above : below}px`,
    ...(up ? { bottom: `${window.innerHeight - b.top + gap}px` } : { top: `${b.bottom + gap}px` }) });
}

let serial = 0;
/** Escape or a click elsewhere closes it, which the browser takes care of. `children` gets a function that closes it. */
export function Pop({ button, label, title, cls = 'btn', panel = '', end, disabled, children }) {
  const id = useMemo(() => `pop-${serial += 1}`, []);
  const [open, setOpen] = useState(false);
  const from = useRef(null), host = useRef(null);
  const settle = () => place(from.current, host.current, end);
  useEffect(() => {
    if (!open) return undefined;
    const again = (e) => { if (!(e.target instanceof Node) || !host.current?.contains(e.target)) settle(); };
    const size = new ResizeObserver(settle);
    size.observe(host.current);
    window.addEventListener('resize', again);
    window.addEventListener('scroll', again, { capture: true, passive: true });
    return () => { size.disconnect(); window.removeEventListener('resize', again); window.removeEventListener('scroll', again, { capture: true }); };
  }, [open]);
  return html`<button type="button" ref=${from} class=${cls} popovertarget=${id} aria-label=${label} title=${title} aria-expanded=${String(open)} disabled=${disabled}>${button}</button>
    <div id=${id} ref=${host} popover="auto" class=${`pop ${panel}`} onBeforeToggle=${(e) => { setOpen(e.newState === 'open'); if (e.newState === 'open') requestAnimationFrame(settle); }}>${open && children(() => host.current?.hidePopover())}</div>`;
}

/** A list of actions. Whichever is chosen closes it. */
export const Menu = ({ label, i = 'more', slim, end = true, cls, button, children }) => html`<${Pop} label=${label} end=${end} cls=${cls || `ibtn ${slim ? 'slim' : ''}`} panel="menu" button=${button || html`<${Icon} i=${i}/>`}>
  ${(close) => html`<div class="items" onClick=${close}>${children}</div>`}<//>`;

/** Whether a window or a panel has the keyboard now. */
export const covered = () => Boolean(document.querySelector('dialog[open], .pop:popover-open'));

const canHover = () => window.matchMedia('(hover: hover)').matches;
/** Follows a media query, for what a style sheet alone cannot change. */
export function useScreen(query) {
  const [m] = useState(() => window.matchMedia(query));
  const [on, setOn] = useState(m.matches);
  useEffect(() => { const turn = () => setOn(m.matches); m.addEventListener('change', turn); return () => m.removeEventListener('change', turn); }, []);
  return on;
}

/** Boxes to tick, or one to pick, with a search field when there are many. */
export function Choices({ options, value, onChange, single, empty = 'Τίποτα εδώ ακόμη.' }) {
  const [find, setFind] = useState('');
  const list = options.filter((o) => plain(`${o.text} ${o.sub || ''}`).includes(plain(find)));
  const flip = (id) => onChange(single ? [id] : value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return html`${options.length > 7 && html`<div class="find"><${Icon} i="search" s=${17}/><input type="search" class="input" aria-label="Αναζήτηση" placeholder="Αναζήτηση" autofocus=${canHover()} value=${find} onInput=${(e) => setFind(e.target.value)}/></div>`}
    <div class="opts-list">${list.map((o) => html`<label class="opt" key=${o.id}><input type=${single ? 'radio' : 'checkbox'} checked=${value.includes(o.id)} disabled=${o.off} onChange=${() => flip(o.id)}/>${o.node}<span class="grow clip">${o.text}</span>${o.sub && html`<span class="small muted">${o.sub}</span>`}</label>`)}
      ${!list.length && html`<p class="small muted" style="padding:10px 12px">${options.length ? 'Δεν βρέθηκε κάτι.' : empty}</p>`}</div>`;
}

/** A filter. Nothing ticked means everything is shown. */
export function Choose({ label, options, value, onChange, empty }) {
  const on = options.filter((o) => value.includes(o.id));
  return html`<${Pop} cls=${`fbtn ${on.length ? 'on' : ''}`} panel="choose" button=${html`<span>${label}</span>${on.length > 0 && html`<b class="clip">${on.length === 1 ? on[0].text : on.length}</b>`}<${Icon} i="down" s=${14}/>`}>
    ${() => html`<${Choices} options=${options} value=${value} onChange=${onChange} empty=${empty}/>
      ${on.length > 0 && html`<div class="foot"><button type="button" class="btn quiet slim" onClick=${() => onChange([])}>Καθαρισμός</button></div>`}`}<//>`;
}

export const Switch = ({ on, onChange, disabled, children }) => html`<label class="switch"><input type="checkbox" role="switch" checked=${Boolean(on)} disabled=${disabled} onChange=${(e) => onChange(e.target.checked)}/><span>${children}</span></label>`;

/** The top of every screen: its name, what can be done here and, under them, the filters. */
export const Head = ({ title, children, bar }) => html`<header class="head"><div class="line1"><h1>${title}</h1><div class="tools">${children}</div></div>
  ${bar && html`<div class="bar" role="group" aria-label="Φίλτρα">${bar}</div>`}</header>`;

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

/* ---- what a screen remembers ---- */
const kept = new Map();
/** Until the page closes: filters stay as they were when you come back to a screen. */
export function useKept(key, first) {
  const [v, setV] = useState(() => (kept.has(key) ? kept.get(key) : first));
  return [v, (x) => { kept.set(key, x); setV(x); }];
}
export const forget = () => kept.clear();
/** On this device, for how somebody likes their screen. */
export function useSaved(key, first) {
  const [v, setV] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) ?? first; } catch { return first; } });
  return [v, (x) => { setV(x); try { localStorage.setItem(key, JSON.stringify(x)); } catch { /* a private window */ } }];
}

/* ---- messages and questions, usable from anywhere ---- */
let pushToast = () => {};
export const toast = (text, action) => pushToast({ id: Math.random(), text, action });

export function Toasts() {
  const [list, setList] = useState([]);
  const box = useRef(null);
  useEffect(() => { box.current.showPopover(); }, []);
  // An open window lies above the page: the messages go above it once more.
  useLayoutEffect(() => { if (list.length && document.querySelector('dialog[open]')) { box.current.hidePopover(); box.current.showPopover(); } }, [list]);
  useEffect(() => {
    pushToast = (t) => { setList((l) => [...l.slice(-2), t]); setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), t.action ? 8000 : 4500); };
  }, []);
  return html`<div ref=${box} popover="manual" class="toasts" role="status" aria-live="polite">${list.map((t) => html`<div class="toast" key=${t.id}><span class="grow">${t.text}</span>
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
