import { html, useEffect, useState } from '../../vendor/preact-htm.js';
import { Bubble, Btn, Dialog, Icon, Note, Pill, Thumb, ask, toast, useAction, useApp } from '../ui.js';
import { del, get, invalidate, isDemo, post as send } from '../api.js';
import { NETWORKS, netName, textFor } from '../shared/networks.js';
import { clock, count, when } from '../format.js';
import { Tiles } from './metrics.js';

export const POST_STATE = {
  draft: { label: 'Πρόχειρο', icon: 'edit', kind: '' },
  scheduled: { label: 'Προγραμματισμένη', icon: 'clock', kind: 'go' },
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

/** Follows a post until every network has answered, then says how it went. */
export async function follow(id, byId) {
  for (let k = 0; k < 90; k += 1) {
    await new Promise((r) => setTimeout(r, k < 5 ? 2000 : 6000));
    const p = await get(`/posts/${id}`).catch(() => null);
    if (!p || p.status === 'publishing') continue;
    invalidate('/posts', '/live/feed');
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
  const next = isDemo() ? Infinity : Math.min(...items.map((p) => { const at = new Date(p.at).getTime(); return p.status === 'publishing' ? now + Math.max(8000, (now - at) / 10) : p.status === 'scheduled' ? Math.max(at, now) + 20_000 : Infinity; }));
  useEffect(() => {
    if (next - Date.now() > 864e5) return undefined;
    const t = setTimeout(() => invalidate('/posts'), next - Date.now());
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

function Sheet({ item, onClose }) {
  const { byId, compose, accounts } = useApp();
  const mine = Boolean(item.accounts);
  const change = () => { invalidate('/posts'); onClose(); };
  const [remove, removing] = useAction(async () => {
    const yes = await ask({ title: item.status === 'draft' ? 'Διαγραφή του πρόχειρου;' : 'Διαγραφή της ανάρτησης;', text: item.status === 'scheduled' ? 'Δεν θα δημοσιευτεί.' : item.status === 'draft' ? '' : 'Φεύγει από το Orbit. Όσα ανέβηκαν μένουν στα δίκτυα.', options: [[false, 'Άκυρο'], [true, 'Διαγραφή', 'danger']] });
    if (!yes) return;
    await del(`/posts/${item.id}`); toast('Διαγράφηκε.'); change();
  });
  const [act, acting] = useAction(async (path, account, done) => { await send(`/posts/${item.id}/${path}`, { account }); toast(done); change(); if (path === 'retry') follow(item.id, byId); });
  const st = mine && POST_STATE[item.status];
  const editable = mine && ['draft', 'scheduled'].includes(item.status);
  const shown = mine ? { ...item, text: item.text || textFor(item, byId(item.accounts[0])?.network) } : item;
  const owner = !mine && accounts.find((a) => a.id === item.account);

  return html`<${Dialog} class="box wide" label="Ανάρτηση" onClose=${onClose}><div style="max-height:calc(100dvh - 48px);overflow-y:auto">
    <div class="row">${mine ? html`<${Pill} kind=${st.kind} i=${st.icon}>${st.label}<//>` : html`<${Bubble} a=${owner} s=${36}/><b class="clip">${owner?.name}</b>`}
      <span class="muted small grow">${item.at ? when(item.at) : ''}</span><button type="button" class="ibtn slim" aria-label="Κλείσιμο" onClick=${onClose}><${Icon} i="x"/></button></div>
    ${shown.text && html`<p class="pre">${shown.text}</p>`}
    ${item.media.length > 0 && html`<div class="view"><${Media} media=${item.media}/></div>`}
    ${!mine && item.metrics?.length > 0 && html`<${Tiles} items=${item.metrics}/>`}
    ${mine && html`<div>${item.accounts.map((id) => { const a = byId(id), r = item.results?.[id]; const rs = RESULT[r?.status || 'waiting'];
      return html`<div class="acc" key=${id} style="align-items:flex-start"><${Bubble} a=${a || { name: '?' }} s=${36}/>
        <div class="grow"><b class="clip" style="display:block">${a?.name || 'Λογαριασμός που αφαιρέθηκε'}</b>${a && html`<span class="small muted">${netName(a.network)}</span>`}
          ${r?.error && html`<p class="small" style="color:var(--bad)">${r.error}</p>`}
          ${r?.note && html`<p class="small muted">${r.note}</p>`}
          ${r?.status === 'handed' && html`<p class="small muted">Άνοιξε το TikTok στο κινητό, στα εισερχόμενα, για να το δημοσιεύσεις.</p>`}
          ${r?.status === 'unknown' && html`<p class="small muted">Το δίκτυο δεν επιβεβαίωσε. Κοίτα τον λογαριασμό πριν ξαναδοκιμάσεις, για να μη βγει δύο φορές.</p>
            <div class="row wrap" style="margin-top:8px"><${Btn} kind="slim" busy=${acting} onClick=${() => act('confirm', id, 'Σημειώθηκε ως δημοσιευμένη.')}>Ανέβηκε<//><${Btn} kind="slim" busy=${acting} onClick=${() => act('retry', id, 'Ξεκίνησε νέα προσπάθεια.')}>Δεν ανέβηκε, ξανά<//></div>`}
          ${r?.status === 'failed' && html`<div style="margin-top:8px"><${Btn} kind="slim" i="refresh" busy=${acting} onClick=${() => act('retry', id, 'Ξεκίνησε νέα προσπάθεια.')}>Ξανά<//></div>`}
        </div>
        ${r?.url ? html`<a class="btn slim" href=${r.url} target="_blank" rel="noopener noreferrer"><${Icon} i="out" s=${16}/>Άνοιγμα</a>` : item.status !== 'draft' && item.status !== 'scheduled' && html`<${Pill} kind=${rs.kind} i=${rs.icon}>${rs.label}<//>`}</div>`; })}</div>`}
    <div class="acts">
      ${mine && html`<${Btn} kind="quiet danger" i="trash" busy=${removing} onClick=${remove}>Διαγραφή<//><${Btn} onClick=${() => { compose({ ...item, id: undefined, version: undefined, status: 'draft', at: null, results: {} }); onClose(); }}>Αντίγραφο<//>`}
      ${editable && html`<${Btn} kind="main" i="edit" onClick=${() => { compose(item); onClose(); }}>Επεξεργασία<//>`}
      ${!mine && item.url && html`<a class="btn main" href=${item.url} target="_blank" rel="noopener noreferrer"><${Icon} i="out" s=${17}/>Άνοιγμα στο ${netName(item.network)}</a>`}
    </div>
  </div><//>`;
}

/** [dialog, open(item)] for any screen that lists posts. */
export function usePostSheet() {
  const [item, setItem] = useState(null);
  return [item && html`<${Sheet} item=${item} onClose=${() => setItem(null)}/>`, setItem];
}
