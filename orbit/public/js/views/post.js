// One post: its states, how it will look on each network, its card in a list
// and its own window.

import { html, useEffect, useState } from '../../vendor/preact-htm.js';
import { Bubble, Btn, Dialog, Icon, Marks, Menu, Note, Pill, Thumb, ask, toast, useAction, useApp } from '../ui.js';
import { get, isDemo, invalidate, post as send, postsChanged, put, del, useApi } from '../api.js';
import { NETWORKS, netName, textFor } from '../shared/networks.js';
import { ago, clock, count, time, when } from '../format.js';
import { FormWindow, TagPick, Tags } from './parts.js';
import { Tiles } from './metrics.js';

export const POST_STATE = {
  draft: { label: 'Πρόχειρο', icon: 'edit', kind: '' },
  pending: { label: 'Περιμένει έγκριση', icon: 'clock', kind: 'warn' },
  rejected: { label: 'Δεν εγκρίθηκε', icon: 'no', kind: 'bad' },
  scheduled: { label: 'Προγραμματισμένη', icon: 'clock', kind: 'go' },
  queued: { label: 'Στην ουρά', icon: 'stack', kind: 'go' },
  publishing: { label: 'Ανεβαίνει', icon: 'refresh', kind: 'go' },
  published: { label: 'Δημοσιεύτηκε', icon: 'check', kind: 'ok' },
  partial: { label: 'Βγήκε εν μέρει', icon: 'warn', kind: 'warn' },
  unknown: { label: 'Θέλει έλεγχο', icon: 'warn', kind: 'warn' },
  failed: { label: 'Δεν βγήκε', icon: 'warn', kind: 'bad' },
};
const RESULT = {
  waiting: { label: 'Περιμένει', icon: 'clock', kind: '' },
  publishing: { label: 'Ανεβαίνει', icon: 'refresh', kind: 'go' },
  published: { label: 'Δημοσιεύτηκε', icon: 'check', kind: 'ok' },
  handed: { label: 'Στάλθηκε ως πρόχειρο', icon: 'check', kind: 'ok' },
  unknown: { label: 'Άγνωστο', icon: 'warn', kind: 'warn' },
  failed: { label: 'Δεν βγήκε', icon: 'warn', kind: 'bad' },
};
const OPEN = ['draft', 'pending', 'rejected', 'scheduled', 'queued'];
export const authorOf = (p) => p.by?.name || 'Ιδιοκτήτης';
export const lineOf = (p, account) => p.text || (p.accounts && account && textFor(p, account.network)) || 'Χωρίς κείμενο';

/** Follows a post until every network has answered, then says how it went. */
export async function follow(id, byId) {
  for (let k = 0; k < 90; k += 1) {
    await new Promise((r) => setTimeout(r, k < 5 ? 2000 : 6000));
    const p = await get(`/posts/${id}`).catch(() => null);
    if (!p || p.status === 'publishing') continue;
    invalidate('/posts', '/counts', '/live/feed');
    const rs = Object.entries(p.results || {});
    const good = rs.filter(([, r]) => r.status === 'published' || r.status === 'handed').length;
    const bad = rs.filter(([, r]) => r.status === 'failed' || r.status === 'unknown').map(([a]) => netName(byId(a)?.network));
    toast(bad.length ? `Δεν βγήκε παντού. Δες: ${bad.join(', ')}.` : `Δημοσιεύτηκε σε ${count(good, 'λογαριασμό', 'λογαριασμούς')}.`);
    return;
  }
}

/** Asks again once a post's time has come, and while one is on its way. */
export function useDue(items = []) {
  const now = Date.now();
  // The longer something is late, the less often it is worth asking.
  const next = isDemo() ? Infinity : Math.min(...items.map((p) => { const at = new Date(p.at).getTime(); return p.status === 'publishing' ? now + Math.max(8000, (now - at) / 10) : ['scheduled', 'queued'].includes(p.status) && p.at ? Math.max(at, now) + 20_000 : Infinity; }));
  useEffect(() => {
    if (next - Date.now() > 864e5) return undefined;
    const t = setTimeout(postsChanged, next - Date.now());
    return () => clearTimeout(t);
  }, [next]);
}

function Media({ media }) {
  if (!media?.length) return null;
  const [m] = media;
  if (m.type === 'video') {
    return html`<div class="pic" style="position:relative">${m.url && !m.poster ? html`<video src=${m.url} controls playsinline preload="metadata"></video>` : html`<img src=${m.poster || m.thumb} alt=${m.alt || ''}/>`}
      <span class="pill" style="position:absolute;left:10px;bottom:10px;background:rgb(28 18 48 / .82);color:#fff"><${Icon} i="play" s=${14}/>${m.duration ? clock(m.duration) : 'Βίντεο'}</span></div>`;
  }
  if (media.length === 1) return html`<div class="pic"><img src=${m.url || m.thumb} alt=${m.alt || ''} style=${`height:auto;${m.w ? `aspect-ratio:${m.w}/${m.h};` : ''}max-height:520px`}/></div>`;
  const shown = media.slice(0, 4);
  return html`<div class="pic grid2">${shown.map((x, k) => html`<div key=${x.id || k} style=${`position:relative;overflow:hidden;${shown.length === 3 && k === 0 ? 'grid-column:span 2;aspect-ratio:2/1' : ''}`}>
    ${x.type === 'video' ? html`<img src=${x.poster || x.thumb} alt=""/>` : html`<img src=${x.url || x.thumb} alt=${x.alt || ''}/>`}
    ${k === 3 && media.length > 4 && html`<b style="position:absolute;inset:0;display:grid;place-items:center;background:rgb(28 18 48 / .55);color:#fff;font-size:26px">+${media.length - 4}</b>`}</div>`)}</div>`;
}

/** What one account will show. Orbit's own card, not a copy of the network's. */
export function Preview({ post, account }) {
  const [open, setOpen] = useState(false);
  const n = account.network;
  const text = textFor(post, n), fold = NETWORKS[n].fold;
  const opts = post.options?.[n] || {};
  const video = post.media.length === 1 && post.media[0].type === 'video';
  const tall = (n === 'tiktok' && post.media.length) || (n === 'instagram' && (video || opts.format === 'story')) || (n === 'facebook' && video && opts.format === 'reel');
  const long = fold && text.length > fold && !open;
  const kind = n === 'instagram' ? (opts.format === 'story' ? 'Story' : video ? 'Reel' : post.media.length > 1 ? 'Carousel' : 'Ανάρτηση')
    : n === 'facebook' && tall ? 'Reel' : n === 'tiktok' && opts.mode === 'draft' ? 'Πρόχειρο στο TikTok' : netName(n);
  const body = text && opts.format !== 'story' && html`<div class="txt pre">${long ? `${text.slice(0, fold).trimEnd()}… ` : text}${long && html`<button type="button" onClick=${() => setOpen(true)}>περισσότερα</button>`}</div>`;
  return html`<article class=${`view ${tall ? 'tall' : ''}`}>
    <div class="by"><${Bubble} a=${account} s=${38}/><span class="grow"><b class="clip" style="display:block">${account.name}</b><span class="small muted">${kind}</span></span></div>
    ${n !== 'instagram' && n !== 'tiktok' && body}<${Media} media=${post.media}/>
    ${(n === 'instagram' || n === 'tiktok') && html`<div style="height:12px"></div>${body}`}
    ${n === 'gbp' && opts.button && html`<div style="padding:0 14px 14px"><span class="pill go">${BUTTONS[opts.button]}</span></div>`}
  </article>`;
}

export const BUTTONS = { LEARN_MORE: 'Μάθετε περισσότερα', BOOK: 'Κράτηση', ORDER: 'Παραγγελία', SHOP: 'Αγορά', SIGN_UP: 'Εγγραφή', CALL: 'Κλήση' };

/* ---------- what can be done with a post ---------- */

/** The same post once more. TikTok wants its choices made anew every time. */
export const copyOf = ({ options, ...p }) => ({ ...p, options: { ...options, tiktok: options?.tiktok && { mode: options.tiktok.mode } }, id: undefined, version: undefined, status: undefined, at: null, want: null, log: [], results: {} });

/** The same actions on a card, in a list and in the post's own window. `after` runs once something changed. */
export function usePostActions(after = () => {}) {
  const { compose, byId, may, me } = useApp();
  // The window closes first, so that it does not ask once more for a post that is gone.
  const [run, busy] = useAction(async (job) => { if (await job() !== false) { after(); setTimeout(postsChanged); } });
  return {
    busy,
    /** May this person change it? What was approved belongs to those who approve. */
    edits: (p) => OPEN.includes(p.status) && may(['scheduled', 'queued'].includes(p.status) ? 'full' : 'needs'),
    removes: (p) => p.status !== 'publishing' && may(['draft', 'pending', 'rejected'].includes(p.status) ? 'needs' : 'full'),
    decides: (p) => p.status === 'pending' && may('full'),
    sends: (p) => ['draft', 'scheduled', 'queued'].includes(p.status) && may('full'),
    edit: (p) => { compose(p); after(); },
    copy: (p) => { compose(copyOf(p)); after(); },
    remove: (p) => run(async () => {
      const yes = await ask({ title: p.status === 'draft' ? 'Διαγραφή του πρόχειρου;' : 'Διαγραφή της ανάρτησης;', text: ['scheduled', 'queued', 'pending'].includes(p.status) ? 'Δεν θα δημοσιευτεί.' : ['draft', 'rejected'].includes(p.status) ? '' : 'Φεύγει από το Orbit. Όσα ανέβηκαν μένουν στα δίκτυα.', options: [[false, 'Άκυρο'], [true, 'Διαγραφή', 'danger']] });
      if (!yes) return false;
      await del(`/posts/${p.id}`); toast('Διαγράφηκε.');
      return true;
    }),
    now: (p) => run(async () => {
      const where = p.accounts.map(byId).filter(Boolean).map((a) => netName(a.network)).join(', ');
      if (!(await ask({ title: 'Να δημοσιευτεί τώρα;', text: `Βγαίνει αμέσως: ${where || 'κανένας λογαριασμός ακόμη'}.`, options: [[false, 'Άκυρο'], [true, 'Δημοσίευση τώρα', 'main']] }))) return false;
      const r = await put(`/posts/${p.id}`, { ...p, action: 'now' });
      toast('Ανεβαίνει στα δίκτυα…'); follow(r.id, byId);
      return true;
    }),
    approve: (p) => run(async () => {
      const r = await send(`/posts/${p.id}/decide`, { ok: true, version: p.version });
      toast(r.status === 'publishing' ? 'Εγκρίθηκε και ανεβαίνει.' : r.at ? `Εγκρίθηκε. Βγαίνει ${when(r.at)}.` : 'Εγκρίθηκε.');
      if (r.status === 'publishing') follow(r.id, byId);
    }),
    reject: (p, note) => run(async () => { await send(`/posts/${p.id}/decide`, { ok: false, note, version: p.version }); toast('Επέστρεψε στον συντάκτη.'); }),
    settle: (p, path, account, done) => run(async () => { await send(`/posts/${p.id}/${path}`, { account }); toast(done); if (path === 'retry') follow(p.id, byId); }),
    tag: (p, tag, on) => run(async () => { await put(`/posts/${p.id}/tags`, { tags: on ? [...p.tags, tag] : p.tags.filter((t) => t !== tag) }); }),
    mine: (p) => p.by?.id === me.id,
  };
}

export function RejectWindow({ onClose, reject }) {
  const [note, setNote] = useState('');
  return html`<${FormWindow} title="Τι να αλλάξει;" text="Η ανάρτηση γυρίζει στον συντάκτη μαζί με όσα γράψεις." action="Απόρριψη" save=${() => reject(note.trim())} onClose=${onClose}>
    <label class="field"><span>Σημείωση (προαιρετική)</span><textarea class="input" rows="3" maxlength="2000" autofocus value=${note} onInput=${(e) => setNote(e.target.value)}></textarea></label><//>`;
}

/** Where the post stands: when it goes out, or why it does not. */
const moment = (p) => (p.status === 'draft' ? p.at && `Σκέψη για ${when(p.at)}` : p.status === 'pending' ? { now: 'Μόλις εγκριθεί', queue: 'Στην ουρά, μόλις εγκριθεί' }[p.want?.action] || (p.at && when(p.at)) : p.at ? when(p.at) : p.status === 'queued' ? 'Χωρίς ώρα ακόμη' : '');

/** Its picture and its text. The text is the button, the picture only makes it larger for the mouse. */
const Gist = ({ m, text, onOpen }) => html`${m && html`<div class="pthumb" onClick=${onOpen}><${Thumb} m=${m}/></div>`}<button type="button" class="pbody" onClick=${onOpen}><span class="clamp3 pre">${text}</span></button>`;

/** A post that went up without Orbit, as the platform lists it. */
function Outside({ p, short }) {
  const { byId, openPost } = useApp();
  return html`<article class="pcard"><div class="phead"><div class="pline"><${Pill} i="out">Εκτός Orbit<//><span class="when2">${short ? time(p.at) : when(p.at)}</span><${Marks} accounts=${[byId(p.account)].filter(Boolean)}/></div>
      ${p.url && html`<div class="pacts"><a class="ibtn slim" href=${p.url} target="_blank" rel="noopener noreferrer" aria-label=${`Άνοιγμα στο ${netName(p.network)}`} title=${`Άνοιγμα στο ${netName(p.network)}`}><${Icon} i="out" s=${18}/></a></div>`}</div>
    <${Gist} m=${p.media[0]} text=${lineOf(p)} onOpen=${() => openPost(p)}/></article>`;
}

export const PostCard = (props) => (props.p.accounts ? html`<${Own} ...${props}/>` : html`<${Outside} ...${props}/>`);

/** A post in a list. `place` is the number it has in a queue, `short` leaves out the day because it is written above. */
function Own({ p, place, short, drag, children }) {
  const { byId, openPost } = useApp();
  const act = usePostActions();
  const [back, setBack] = useState(false);
  const accounts = p.accounts.map(byId).filter(Boolean), st = POST_STATE[p.status];
  const last = p.log?.at(-1), said = p.log?.filter((l) => l.kind === 'note').length;
  const wrong = Object.entries(p.results || {}).filter(([, r]) => r.error || r.status === 'unknown');
  const late = p.status === 'pending' && p.at && new Date(p.at) < Date.now();
  const at = short && p.at && p.status !== 'draft' ? time(p.at) : moment(p);
  const more = [
    ...wrong.map(([id, r]) => html`<p key=${id} class="small perr"><b>${netName(byId(id)?.network) || 'Λογαριασμός που αφαιρέθηκε'}:</b> ${r.error || 'Το δίκτυο δεν επιβεβαίωσε ότι βγήκε.'}</p>`),
    p.status === 'rejected' && last?.kind === 'rejected' && html`<div class="psaid"><b>${last.by.name || 'Ιδιοκτήτης'}</b>${last.text ? `: ${last.text}` : ' δεν την ενέκρινε.'}</div>`,
    late && html`<${Note} kind="warn">Η ώρα της πέρασε. Άλλαξέ την πριν την εγκρίνεις.<//>`,
  ].filter(Boolean);
  return html`<article class="pcard" ...${drag}>
    <div class="phead"><div class="pline">${place}${(!place || p.status !== 'queued') && html`<${Pill} kind=${st.kind} i=${st.icon}>${st.label}<//>`}${at && html`<span class="when2">${at}</span>`}${!place && html`<${Marks} accounts=${accounts}/>`}</div>
      <div class="pacts">${children}
        ${act.edits(p) && html`<button type="button" class="ibtn slim" aria-label="Επεξεργασία" title="Επεξεργασία" onClick=${() => act.edit(p)}><${Icon} i="edit" s=${18}/></button>`}
        <${Menu} slim label="Ενέργειες για την ανάρτηση"><button type="button" onClick=${() => openPost(p)}><${Icon} i="eye" s=${18}/>Προεπισκόπηση</button>
          ${act.sends(p) && html`<button type="button" onClick=${() => act.now(p)}><${Icon} i="send" s=${18}/>Δημοσίευση τώρα</button>`}
          ${act.removes({ status: 'draft' }) && html`<button type="button" onClick=${() => act.copy(p)}><${Icon} i="copy" s=${18}/>Αντίγραφο</button>`}
          ${act.removes(p) && html`<button type="button" class="danger" onClick=${() => act.remove(p)}><${Icon} i="trash" s=${18}/>Διαγραφή</button>`}<//></div></div>
    <${Gist} m=${p.media[0]} text=${lineOf(p, accounts[0])} onOpen=${() => openPost(p)}/>
    ${more.length > 0 && html`<div class="pmore">${more}</div>`}
    <div class="pfoot"><span class="small muted">${authorOf(p)}</span><${Tags} ids=${p.tags}/>
      ${said > 0 && html`<button type="button" class="btn quiet slim" onClick=${() => openPost(p)}><${Icon} i="bubble" s=${16}/>${count(said, 'σημείωση', 'σημειώσεις')}</button>`}
      ${act.decides(p) && html`<span class="row decide"><${Btn} kind="slim" i="no" disabled=${act.busy} onClick=${() => setBack(true)}>Απόρριψη<//><${Btn} kind="slim main" i="check" busy=${act.busy} onClick=${() => act.approve(p)}>Έγκριση<//></span>`}
      ${p.status === 'rejected' && act.edits(p) && html`<span class="decide"><${Btn} kind="slim main" i="edit" onClick=${() => act.edit(p)}>Διόρθωση<//></span>`}
      ${['partial', 'failed', 'unknown'].includes(p.status) && html`<span class="decide"><${Btn} kind="slim main" onClick=${() => openPost(p)}>Δες τι έγινε<//></span>`}</div>
    ${back && html`<${RejectWindow} onClose=${() => setBack(false)} reject=${(note) => act.reject(p, note)}/>`}
  </article>`;
}

const SAID = { submitted: 'ζήτησε έγκριση', approved: 'την ενέκρινε', rejected: 'δεν την ενέκρινε' };

/** The post on its own: everything about it, and everything that can be done with it. */
export function PostWindow({ item, onClose }) {
  const { byId, accounts, may } = useApp();
  const own = Boolean(item.accounts);
  const p = useApi(own ? `/posts/${item.id}` : null).data || item;
  const act = usePostActions();
  const leave = usePostActions(onClose);
  const [back, setBack] = useState(false);
  const [say, setSay] = useState('');
  const [remark, saying] = useAction(async () => { await send(`/posts/${p.id}/remark`, { text: say.trim() }); setSay(''); postsChanged(); });
  useDue(own ? [p] : []);
  const st = own && POST_STATE[p.status];
  const owner = !own && accounts.find((a) => a.id === p.account);
  const shown = own ? { ...p, text: lineOf(p, byId(p.accounts[0])) } : p;
  const nets = own ? Object.entries(p.texts || {}).filter(([n, t]) => t !== shown.text && p.accounts.some((id) => byId(id)?.network === n)) : [];

  return html`<${Dialog} class="box wide" label="Ανάρτηση" onClose=${onClose}><div class="tall">
    <div class="row">${own ? html`<${Pill} kind=${st.kind} i=${st.icon}>${st.label}<//>` : html`<${Bubble} a=${owner} s=${36}/><b class="clip">${owner?.name}</b>`}
      <span class="muted small grow">${own ? moment(p) : when(p.at)}</span><button type="button" class="ibtn slim" aria-label="Κλείσιμο" onClick=${onClose}><${Icon} i="x"/></button></div>
    ${shown.text && html`<p class="pre">${shown.text}</p>`}
    ${nets.map(([n, t]) => html`<p key=${n} class="pre small"><b>${netName(n)}: </b>${t}</p>`)}
    ${p.media.length > 0 && html`<div class="view"><${Media} media=${p.media}/></div>`}
    ${own && p.comment && html`<div class="psaid"><b>Πρώτο σχόλιο: </b>${p.comment}</div>`}
    ${!own && p.metrics?.length > 0 && html`<${Tiles} items=${p.metrics}/>`}
    ${own && html`<div>${p.accounts.map((id) => { const a = byId(id), r = p.results?.[id]; const rs = RESULT[r?.status || 'waiting'];
      return html`<div class="acc" key=${id} style="align-items:flex-start"><${Bubble} a=${a || { name: '?' }} s=${36}/>
        <div class="grow"><b class="clip" style="display:block">${a?.name || 'Λογαριασμός που αφαιρέθηκε'}</b>${a && html`<span class="small muted">${netName(a.network)}</span>`}
          ${r?.error && html`<p class="small" style="color:var(--bad)">${r.error}</p>`}
          ${r?.note && html`<p class="small muted">${r.note}</p>`}
          ${r?.status === 'handed' && html`<p class="small muted">Άνοιξε το TikTok στο κινητό, στα εισερχόμενα, για να το δημοσιεύσεις.</p>`}
          ${r?.status === 'unknown' && html`<p class="small muted">Το δίκτυο δεν επιβεβαίωσε. Κοίτα τον λογαριασμό πριν ξαναδοκιμάσεις, για να μη βγει δύο φορές.</p>
            ${may('full') && html`<div class="row wrap" style="margin-top:8px"><${Btn} kind="slim" busy=${act.busy} onClick=${() => act.settle(p, 'confirm', id, 'Σημειώθηκε ως δημοσιευμένη.')}>Ανέβηκε<//><${Btn} kind="slim" busy=${act.busy} onClick=${() => act.settle(p, 'retry', id, 'Ξεκίνησε νέα προσπάθεια.')}>Δεν ανέβηκε, ξανά<//></div>`}`}
          ${r?.status === 'failed' && may('full') && html`<div style="margin-top:8px"><${Btn} kind="slim" i="refresh" busy=${act.busy} onClick=${() => act.settle(p, 'retry', id, 'Ξεκίνησε νέα προσπάθεια.')}>Ξανά<//></div>`}
        </div>
        ${r?.url ? html`<a class="btn slim" href=${r.url} target="_blank" rel="noopener noreferrer"><${Icon} i="out" s=${16}/>Άνοιγμα</a>` : !OPEN.includes(p.status) && html`<${Pill} kind=${rs.kind} i=${rs.icon}>${rs.label}<//>`}</div>`; })}</div>`}
    ${own && html`<div class="row wrap" style="gap:8px"><span class="small muted">Συντάκτης: ${authorOf(p)}</span><${Tags} ids=${p.tags}/>
      ${may('needs') && p.status !== 'publishing' && html`<${TagPick} cls="btn quiet slim" button=${html`<${Icon} i="tag" s=${16}/>Ετικέτες`} has=${(t) => (p.tags || []).includes(t)} onToggle=${(t, on) => act.tag(p, t, on)}/>`}</div>`}
    ${own && (p.log?.length > 0 || OPEN.includes(p.status)) && html`<section class="activity"><h3>Συζήτηση της ομάδας</h3>
      ${p.log?.length > 0 && html`<ul>${p.log.map((l, k) => html`<li key=${k}><b>${l.by.name || 'Ιδιοκτήτης'}</b> ${SAID[l.kind]} <time class="small muted" datetime=${l.at}>${ago(l.at)}</time>${l.text && html`<p class="pre">${l.text}</p>`}</li>`)}</ul>`}
      ${may('needs') && p.status !== 'publishing' && html`<form class="row" onSubmit=${(e) => { e.preventDefault(); if (say.trim()) remark(); }}><input class="input" maxlength="2000" aria-label="Σημείωση για την ομάδα" placeholder="Σημείωση για την ομάδα. Δεν τη βλέπει κανένα δίκτυο." value=${say} onInput=${(e) => setSay(e.target.value)}/><button type="submit" class="btn" disabled=${saying || !say.trim()}>Προσθήκη</button></form>`}</section>`}
    <div class="acts">
      ${own && html`<span class="row aside-acts">${act.removes(p) && html`<button type="button" class="ibtn" style="color:var(--bad)" aria-label="Διαγραφή" title="Διαγραφή" disabled=${leave.busy} onClick=${() => leave.remove(p)}><${Icon} i="trash"/></button>`}
        ${may('needs') && html`<button type="button" class="ibtn" aria-label="Αντίγραφο" title="Αντίγραφο" onClick=${() => leave.copy(p)}><${Icon} i="copy"/></button>`}</span>`}
      ${own && act.edits(p) && html`<${Btn} kind=${act.decides(p) ? '' : 'main'} i="edit" onClick=${() => leave.edit(p)}>Επεξεργασία<//>`}
      ${own && act.decides(p) && html`<${Btn} i="no" onClick=${() => setBack(true)}>Απόρριψη<//><${Btn} kind="main" i="check" busy=${leave.busy} onClick=${() => leave.approve(p)}>Έγκριση<//>`}
      ${!own && p.url && html`<a class="btn main" href=${p.url} target="_blank" rel="noopener noreferrer"><${Icon} i="out" s=${17}/>Άνοιγμα στο ${netName(p.network)}</a>`}
    </div>
    ${back && html`<${RejectWindow} onClose=${() => setBack(false)} reject=${(note) => leave.reject(p, note)}/>`}
  </div><//>`;
}
