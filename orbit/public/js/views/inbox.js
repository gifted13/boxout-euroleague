// The inbox: comments and mentions from every account in one stream, read
// through views and filters, answered next to it.

import { html, useEffect, useRef, useState } from '../../vendor/preact-htm.js';
import { Bubble, Btn, Choose, Dialog, Empty, Failures, Fresh, Head, Icon, Menu, Pop, Switch, Thumb, Wait, ask, covered, toast, useAction, useApp, useKept, useSaved, useScreen } from '../ui.js';
import { amend, invalidate, live, post, useMany } from '../api.js';
import { netName } from '../shared/networks.js';
import { ago, count, plain, when } from '../format.js';
import { AccountFilter, EmojiPick, FormWindow, NoAccounts, PeopleFilter, Reset, TagFilter, Tags, givenTo } from './parts.js';
import { Bulk, MarkButtons, Task, Tick, flip, keyOf, mark } from './marks.js';

const KINDS = [{ id: 'comment', text: 'Σχόλια' }, { id: 'mention', text: 'Mentions' }];
const kindName = (m) => (m.kind === 'mention' ? 'Mention' : 'Σχόλιο');
const VIEWS = {
  all: { name: 'Όλα τα μηνύματα', ok: () => true },
  comments: { name: 'Σχόλια', ok: (m) => m.kind === 'comment' },
  mentions: { name: 'Mentions', ok: (m) => m.kind === 'mention' },
  mine: { name: 'Ανατέθηκαν σε μένα', ok: (m, me) => m.task?.to === me.id, none: 'Τίποτα για σένα', text: 'Εδώ έρχονται τα μηνύματα που σου αναθέτει κάποιος από την ομάδα.' },
  saved: { name: 'Αποθηκευμένα', ok: (m) => m.saved, whole: true, none: 'Τίποτα αποθηκευμένο', text: 'Με τον σελιδοδείκτη ενός μηνύματος το κρατάς εδώ για μετά.' },
  done: { name: 'Ολοκληρωμένα', ok: (m) => m.done, whole: true, none: 'Τίποτα ακόμη εδώ', text: 'Ό,τι ολοκληρώνεις ή απαντάς μεταφέρεται εδώ.' },
};
const NONE = { accounts: [], kinds: [], tags: [], people: [] };

const filtersOf = (v) => ({ accounts: v.accounts, kinds: v.kinds, tags: v.tags, people: v.people || [], all: v.done });

export function Inbox() {
  const { rest, board, of } = useApp();
  const own = board.views.find((v) => `view-${v.id}` === rest[0]);
  const id = own || VIEWS[rest[0]] ? rest[0] : 'all';
  if (!of('inbox').length) return html`<${Head} title="Inbox"/><div class="body"><${NoAccounts} i="inbox" title="Το inbox είναι άδειο">Σύνδεσε Facebook, Instagram, X ή εταιρική σελίδα LinkedIn και τα σχόλια και τα mentions θα έρχονται εδώ.<//></div>`;
  return html`<${Stream} key=${id} id=${id} view=${own ? { name: own.name, ok: () => true } : VIEWS[id]} own=${own}/>`;
}

function Stream({ id, view, own }) {
  const { of, accounts, byId, rest, go, may, drop, keys, me, people } = useApp();
  const sources = of('inbox'), wide = !useScreen('(max-width: 980px)');
  const [f, setF] = useKept(`inbox:${id}`, own ? { ...NONE, ...filtersOf(own) } : NONE);
  const [hide, setHide] = useSaved('orbit:hide', true);
  const [old, setOld] = useSaved('orbit:oldest', false);
  const [panes, setPanes] = useSaved('orbit:panes', true);
  const [picked, setPicked] = useState(() => new Set());
  const [ticks, setTicks] = useState(false);
  const [edit, setEdit] = useState(null); // the window for a view
  const [here, setHere] = useState(null); // the message on the right that nobody asked for by address
  const byKeys = useRef(false);

  const { rows, loading, refresh } = useMany(live.inbox(sources.filter((a) => !f.accounts.length || f.accounts.includes(a.id))));
  const every = rows.flatMap((r) => r.data?.items || []);
  const hides = own ? !f.all : !view.whole && hide;
  const list = every.filter((m) => view.ok(m, me) && !(hides && m.done) && givenTo(m, f.people, people) && (!f.kinds.length || f.kinds.includes(m.kind)) && (!f.tags.length || m.tags.some((t) => f.tags.includes(t))))
    .sort((a, b) => (old ? 1 : -1) * (new Date(a.at) - new Date(b.at)));
  const stamp = rows.map((r) => r.data?.fetchedAt).filter(Boolean).sort()[0];
  const split = wide && panes, wanted = rest[1];
  const item = every.find((m) => m.id === (wanted || here)) || (split && !wanted && list[0]) || null;

  const base = `inbox/${id}`;
  const show = (m, keyed = false) => { byKeys.current = keyed; setHere(null); go(m ? `${base}/${m.id}` : id === 'all' ? 'inbox' : base); };
  const beside = (m) => { const k = list.findIndex((x) => keyOf(x) === keyOf(m)); return list[k + 1] || list[k - 1]; };
  /** When the open message leaves the list, the next one takes its place. */
  const finish = async (m, done, keyed = false) => {
    const leaves = done ? hides : id === 'done';
    if (leaves && item && keyOf(m) === keyOf(item)) show(split ? beside(m) : null, keyed);
    await mark('inbox', [m], { done });
  };

  const now = useRef(null);
  now.current = { list, item, split, show, finish };
  useEffect(() => {
    if (!keys) return undefined;
    const on = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input:not([type=checkbox]), textarea, select') || covered()) return;
      const { list: l, item: m, show: to, finish: end } = now.current;
      const k = m ? l.findIndex((x) => keyOf(x) === keyOf(m)) : -1;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const n = l[k + (e.key === 'ArrowDown' ? 1 : -1)]; e.preventDefault(); if (n) { to(n, true); requestAnimationFrame(() => document.querySelector('.msg.on')?.scrollIntoView({ block: 'nearest' })); } return; }
      if (!m) return;
      if (e.code === 'KeyR') { const box = document.querySelector('.answer textarea'); if (box) { e.preventDefault(); box.focus(); } }
      if (!may('needs')) return;
      if (e.code === 'KeyE') end(m, !m.done, true);
      if (e.code === 'KeyS') mark('inbox', [m], { saved: !m.saved });
      if (e.code === 'KeyX') setPicked((p) => flip(p, m));
    };
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, [keys]);

  const set = (patch) => setF({ ...f, ...patch });
  const filtered = f.accounts.length || f.kinds.length || f.tags.length || f.people.length;
  const kept = own && filtersOf(own), moved = own && (['accounts', 'kinds', 'tags', 'people'].some((k) => f[k].join() !== kept[k].join()) || Boolean(f.all) !== kept.all);
  const bar = html`<${AccountFilter} accounts=${sources} value=${f.accounts} onChange=${(v) => set({ accounts: v })}/>
    ${(id === 'all' || own || view.whole) && html`<${Choose} label="Είδος" options=${KINDS} value=${f.kinds} onChange=${(kinds) => set({ kinds })}/>`}
    ${id !== 'mine' && html`<${PeopleFilter} value=${f.people} onChange=${(v) => set({ people: v })}/>`}<${TagFilter} value=${f.tags} onChange=${(tags) => set({ tags })}/>${!own && html`<${Reset} on=${filtered} onClick=${() => setF(NONE)}/>`}
    ${may('needs') && (own ? moved && html`<${Btn} kind="slim main" onClick=${() => setEdit({ ...own, ...f, done: Boolean(f.all) })}>Αποθήκευση αλλαγών<//>` : html`<${Btn} kind="quiet slim" i="plus" onClick=${() => setEdit({ ...NONE, ...f, name: '', kinds: f.kinds.length ? f.kinds : id === 'comments' ? ['comment'] : id === 'mentions' ? ['mention'] : [], done: !hides })}>Νέα προβολή<//>`)}
    <span class="grow"></span>
    ${!view.whole && html`<${Switch} on=${hides} onChange=${(v) => (own ? set({ all: !v }) : setHide(v))}>Κρύψε τα ολοκληρωμένα<//>`}
    <select class="input slimsel" aria-label="Σειρά" value=${old ? 'old' : 'new'} onChange=${(e) => setOld(e.target.value === 'old')}><option value="new">Νεότερα πρώτα</option><option value="old">Παλιότερα πρώτα</option></select>`;
  const thread = item && html`<${Thread} key=${keyOf(item)} m=${item} account=${byId(item.account)} focus=${wide && Boolean(wanted) && !byKeys.current} onMark=${(done) => finish(item, done)} onGone=${() => show(split ? beside(item) : null)} onSent=${() => { if (!wanted) setHere(item.id); }} onBack=${() => show(null)}/>`;

  return html`<${Head} title=${view.name} bar=${bar}><${Fresh} at=${stamp} loading=${loading} onRefresh=${refresh}/>
      <${Menu} slim label="Επιλογές για το inbox">
        ${wide && html`<button type="button" onClick=${() => { setPanes(!panes); if (panes) show(null); }}><${Icon} i=${panes ? 'list' : 'panel'} s=${18}/>${panes ? 'Μία στήλη' : 'Δύο στήλες'}</button>`}
        ${may('needs') && html`<button type="button" onClick=${() => { setTicks(!ticks); setPicked(new Set()); }}><${Icon} i="ok" s=${18}/>${ticks ? 'Τέλος επιλογής' : 'Επιλογή πολλών'}</button>`}
        ${own && may('needs') && html`<button type="button" onClick=${() => setEdit(own)}><${Icon} i="edit" s=${18}/>Αλλαγή προβολής</button>
          <button type="button" class="danger" onClick=${async () => { if (await ask({ title: `Διαγραφή της προβολής «${own.name}»;`, text: 'Τα μηνύματα μένουν.', options: [[false, 'Άκυρο'], [true, 'Διαγραφή', 'danger']] })) drop('views', own.id).then(() => go('inbox'), (e) => toast(e.message)); }}><${Icon} i="trash" s=${18}/>Διαγραφή προβολής</button>`}<//><//>
    <div class="body fill"><${Failures} rows=${rows} accounts=${accounts}/>
      <${Bulk} kind="inbox" shown=${list} picked=${picked} onPick=${setPicked} onDone=${(l) => { if (hides && item && l.some((m) => keyOf(m) === keyOf(item))) show(null); }}/>
      ${!list.length && !item ? (loading ? html`<${Wait}>Ρωτάει τις πλατφόρμες…<//>` : filtered ? html`<${Empty} i="filter" title="Τίποτα με αυτά τα φίλτρα" action=${!own && html`<${Btn} onClick=${() => setF(NONE)}>Καθαρισμός φίλτρων<//>`}/>`
          : html`<${Empty} i=${view.none ? 'inbox' : 'check'} title=${view.none || 'Όλα απαντημένα'}>${view.text || 'Δεν υπάρχει ανοιχτό μήνυμα στους λογαριασμούς σου.'}<//>`)
        : html`<div class=${`split ${split ? '' : 'one'} ${item ? 'open' : ''}`}>
          <ul class=${`list ${ticks ? 'ticks' : ''}`} aria-label="Μηνύματα">${list.map((m) => html`<${Row} key=${keyOf(m)} m=${m} on=${item && keyOf(m) === keyOf(item)} picked=${picked.has(keyOf(m))} onPick=${() => setPicked(flip(picked, m))} onOpen=${() => show(m)} onDone=${(done) => finish(m, done)}/>`)}
            ${!list.length && html`<li class="muted small" style="padding:18px">Δεν έμεινε άλλο ανοιχτό.</li>`}</ul>
          ${split ? thread || html`<div class="read blank"><p class="muted">Διάλεξε ένα μήνυμα από τη λίστα.</p></div>` : wide ? item && html`<${Dialog} class="drawer talk" label="Συνομιλία" onClose=${() => show(null)}>${thread}<//>` : thread}</div>`}</div>
    ${edit && html`<${ViewWindow} view=${edit} accounts=${sources} onClose=${() => setEdit(null)} onKept=${(v) => { if (!own) go(`inbox/view-${v.id}`); else setF(filtersOf(v)); }}/>`}`;
}

function Row({ m, on, picked, onPick, onOpen, onDone }) {
  const { may, byId, nameOf } = useApp();
  return html`<li class=${`msg ${on ? 'on' : ''} ${picked ? 'picked' : ''}`}>
    <span class="face">${may('needs') && html`<${Tick} name=${m.author.name} on=${picked} onChange=${onPick}/>`}<${Bubble} a=${{ ...m.author, network: m.network }} s=${40}/></span>
    <div class="what"><button type="button" class="opener" aria-current=${on ? 'true' : undefined} onClick=${onOpen}>
        <span class="meta"><b class="clip">${m.author.name}</b><time datetime=${m.at}>${ago(m.at)}</time></span><span class="clamp2">${m.text || 'Χωρίς κείμενο'}</span>
        <span class="small muted clip">${kindName(m)} στο ${netName(m.network)}, ${byId(m.account)?.handle || byId(m.account)?.name}${m.replies?.length ? `, ${count(m.replies.length, 'απάντηση', 'απαντήσεις')}` : ''}</span></button>
      ${(m.tags.length > 0 || m.saved || m.done || m.task || m.hidden) && html`<span class="row wrap signs">${m.task && html`<span class="sign"><${Icon} i="person" s=${15}/>${nameOf(m.task.to)}</span>`}${m.hidden && html`<span class="sign"><${Icon} i="hide" s=${15}/>Κρυμμένο</span>`}${m.done && html`<span class="sign"><${Icon} i="ok" s=${15}/>Ολοκληρωμένο</span>`}${m.saved && html`<span class="sign"><${Icon} i="marked" s=${15}/>Αποθηκευμένο</span>`}<${Tags} ids=${m.tags}/></span>`}</div>
    <div class="quick">${m.canReply !== false && may('full') && html`<button type="button" class="ibtn slim" aria-label="Απάντηση" title="Απάντηση" onClick=${onOpen}><${Icon} i="reply" s=${19}/></button>`}<${MarkButtons} kind="inbox" x=${m} onDone=${onDone}/></div></li>`;
}

function Thread({ m, account, focus, onMark, onGone, onSent, onBack }) {
  const { may } = useApp();
  const [text, setText] = useKept(`answer:${keyOf(m)}`, ''); // half-written answers wait while another message is open
  const box = useRef(null), end = useRef(null);
  useEffect(() => { if (focus) box.current?.focus({ preventScroll: true }); }, []);
  const [reply, busy] = useAction(async () => {
    onSent();
    const r = await post('/live/reply', { account: m.account, id: m.id, target: m.target, text: text.trim() });
    amend('/live/inbox', (d) => ({ ...d, items: d.items.map((x) => (keyOf(x) === keyOf(m) ? { ...x, replies: [...(x.replies || []), r.reply], done: true } : x)) }));
    invalidate('/live/inbox');
    setText(''); toast('Η απάντηση στάλθηκε.');
    setTimeout(() => end.current?.scrollIntoView({ block: 'nearest' }), 50);
  });
  const insert = (what) => { const t = box.current; t.setRangeText(what, t.selectionStart, t.selectionEnd, 'end'); setText(t.value); };
  const Ctx = m.parent?.url ? 'a' : 'div', to = account?.name || netName(m.network);
  return html`<section class="read" aria-label=${`Μήνυμα από ${m.author.name}`}>
    <header><button type="button" class="ibtn back" aria-label="Πίσω στη λίστα" onClick=${onBack}><${Icon} i="left"/></button>
      <${Bubble} a=${{ ...m.author, network: m.network }} s=${40}/><div class="grow"><b class="clip" style="display:block">${m.author.name}</b><span class="small muted clip" style="display:block">${kindName(m)} προς ${to}, ${when(m.at)}</span></div>
      ${m.url && html`<a class="ibtn slim" href=${m.url} target="_blank" rel="noopener noreferrer" aria-label=${`Άνοιγμα στο ${netName(m.network)}`} title=${`Άνοιγμα στο ${netName(m.network)}`}><${Icon} i="out" s=${19}/></a>`}<${MarkButtons} kind="inbox" x=${m} onDone=${onMark}/></header>
    <div class="thread">
      <${Task} x=${m}/>${m.tags.length > 0 && html`<${Tags} ids=${m.tags}/>`}
      ${m.parent && html`<${Ctx} class="ctx" ...${m.parent.url ? { href: m.parent.url, target: '_blank', rel: 'noopener noreferrer' } : {}}><${Thumb} m=${m.parent.media}/><span class="clamp2"><span class="muted">Στην ανάρτηση: </span>${m.parent.text || 'χωρίς κείμενο'}</span><//>`}
      <div class="say"><${Bubble} a=${m.author} s=${36}/><div><div class="bubble pre">${m.text || 'Χωρίς κείμενο'}</div>${m.media?.length > 0 && html`<div style="margin-top:8px;width:160px"><${Thumb} m=${m.media[0]}/></div>`}<${Acts} m=${m} onGone=${onGone}/></div></div>
      ${(m.replies || []).map((r) => html`<div key=${r.id} class=${`say ${r.mine ? 'mine' : ''}`}><${Bubble} a=${r.mine ? { ...account, network: undefined } : r.author} s=${r.mine ? 28 : 36}/>
        <div><div class="bubble pre">${r.text}</div><span class="small muted">${r.mine ? account?.name : r.author?.name}, ${ago(r.at)}</span></div></div>`)}
      <span ref=${end}></span>
    </div>
    ${m.canReply === false ? html`<div class="answer"><p class="small muted">${m.noReply || 'Το δίκτυο δεν επιτρέπει απάντηση από εδώ.'}</p></div>`
      : !may('full') ? html`<div class="answer"><p class="small muted">Απαντά όποιος έχει πλήρη δικαιώματα.</p></div>`
      : html`<form class="answer" onSubmit=${(e) => { e.preventDefault(); if (text.trim()) reply(); }}>
        <textarea ref=${box} class="input" aria-label="Απάντηση" placeholder=${`Απάντησε ως ${to}`} value=${text} onInput=${(e) => setText(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim()) { e.preventDefault(); reply(); } else if (e.key === 'Escape') { e.stopPropagation(); e.target.blur(); } }}></textarea>
        <div class="row wrap"><${EmojiPick} onPick=${insert}/><${Ready} onPick=${insert} text=${text}/><span class="small muted grow">Δημόσια απάντηση στο ${netName(m.network)}</span><button type="submit" class="btn main" disabled=${busy || !text.trim()}>${busy ? 'Στέλνεται…' : 'Απάντηση'}</button></div></form>`}
  </section>`;
}

/** What the network lets the account do with somebody else's comment. */
function Acts({ m, onGone }) {
  const { may } = useApp(), net = netName(m.network);
  const [act, busy] = useAction(async (what, on) => {
    if (what === 'delete' && !(await ask({ title: 'Διαγραφή του σχολίου;', text: `Σβήνεται και από το ${net}, για όλους, και δεν γυρίζει πίσω.`, options: [[false, 'Άκυρο'], [true, 'Διαγραφή', 'danger']] }))) return;
    await post('/live/act', { account: m.account, id: m.id, act: what, on });
    if (what === 'delete') onGone();
    amend('/live/inbox', (d) => ({ ...d, items: what === 'delete' ? d.items.filter((x) => keyOf(x) !== keyOf(m)) : d.items.map((x) => (keyOf(x) === keyOf(m) ? { ...x, [what === 'like' ? 'liked' : 'hidden']: on } : x)) }));
    if (what !== 'like') toast(what === 'delete' ? 'Το σχόλιο διαγράφηκε.' : on ? `Το σχόλιο δεν φαίνεται πια στο ${net}.` : `Το σχόλιο φαίνεται ξανά στο ${net}.`);
  });
  if (!m.acts?.length || !may('full')) return null;
  return html`<div class="row wrap acts2" role="group" aria-label="Ενέργειες για το σχόλιο">
    ${m.acts.includes('like') && html`<button type="button" class="btn quiet slim" disabled=${busy} aria-pressed=${String(m.liked)} onClick=${() => act('like', !m.liked)}><${Icon} i="like" s=${17}/>Μου αρέσει</button>`}
    ${m.acts.includes('hide') && html`<button type="button" class="btn quiet slim" disabled=${busy} onClick=${() => act('hide', !m.hidden)}><${Icon} i=${m.hidden ? 'eye' : 'hide'} s=${17}/>${m.hidden ? 'Εμφάνιση' : 'Απόκρυψη'}</button>`}
    ${m.acts.includes('delete') && html`<button type="button" class="btn quiet slim" disabled=${busy} onClick=${() => act('delete')}><${Icon} i="trash" s=${17}/>Διαγραφή</button>`}
    ${m.hidden && html`<span class="small muted">Το έχεις κρύψει από το κοινό.</span>`}</div>`;
}

/** Answers written once and used again. They land in the box, where they can still be changed. */
export function Ready({ onPick, text = '' }) {
  const { board, keep, may } = useApp();
  const [name, setName] = useState(null);
  return html`<${Pop} label="Έτοιμες απαντήσεις" title="Έτοιμες απαντήσεις" cls="ibtn slim" panel="choose wide" button=${html`<${Icon} i="bubble"/>`}>${(close) => html`<${ReadyList} list=${board.replies} onPick=${(r) => { onPick(r.text); close(); }}/>
      ${may('full') && html`<div class="foot row wrap">${text.trim() && html`<button type="button" class="btn quiet slim" onClick=${() => { close(); setName(''); }}>Κράτα αυτό που έγραψα</button>`}<a class="btn quiet slim" href="#settings/replies">Όλες οι απαντήσεις</a></div>`}`}<//>
    ${name !== null && html`<${FormWindow} title="Νέα έτοιμη απάντηση" ready=${Boolean(name.trim())} save=${() => keep('replies', null, { name: name.trim(), text: text.trim() }).then(() => toast('Αποθηκεύτηκε.'))} onClose=${() => setName(null)}>
      <label class="field"><span>Τίτλος, για να τη βρίσκεις</span><input class="input" maxlength="80" autofocus value=${name} onInput=${(e) => setName(e.target.value)}/></label><p class="note pre">${text.trim()}</p><//>`}`;
}
function ReadyList({ list, onPick }) {
  const [find, setFind] = useState('');
  const shown = list.filter((r) => plain(`${r.name} ${r.text}`).includes(plain(find)));
  return html`${list.length > 4 && html`<div class="find"><${Icon} i="search" s=${17}/><input type="search" class="input" aria-label="Αναζήτηση" placeholder="Αναζήτηση" value=${find} onInput=${(e) => setFind(e.target.value)}/></div>`}
    <div class="opts-list">${shown.map((r) => html`<button type="button" key=${r.id} class="opt ready" onClick=${() => onPick(r)}><span><b>${r.name}</b><span class="clamp2 small muted">${r.text}</span></span></button>`)}
      ${!shown.length && html`<p class="small muted" style="padding:10px 12px">${list.length ? 'Δεν βρέθηκε κάτι.' : 'Δεν υπάρχουν έτοιμες απαντήσεις ακόμη.'}</p>`}</div>`;
}

function ViewWindow({ view, accounts, onClose, onKept }) {
  const { keep } = useApp();
  const [v, setV] = useState(view);
  return html`<${FormWindow} title=${view.id ? 'Αλλαγή προβολής' : 'Νέα προβολή'} text="Μια προβολή θυμάται τα φίλτρα και μένει στο μενού, για όλη την ομάδα." ready=${Boolean(v.name.trim())} onClose=${onClose}
      save=${async () => onKept(await keep('views', view.id, { name: v.name.trim(), accounts: v.accounts, kinds: v.kinds, tags: v.tags, people: v.people, done: Boolean(v.done) }))}>
    <label class="field"><span>Όνομα</span><input class="input" maxlength="60" autofocus value=${v.name} onInput=${(e) => setV({ ...v, name: e.target.value })}/></label>
    <div class="row wrap"><${AccountFilter} accounts=${accounts} value=${v.accounts} onChange=${(x) => setV({ ...v, accounts: x })}/><${Choose} label="Είδος" options=${KINDS} value=${v.kinds} onChange=${(kinds) => setV({ ...v, kinds })}/><${PeopleFilter} value=${v.people} onChange=${(people) => setV({ ...v, people })}/><${TagFilter} value=${v.tags} onChange=${(tags) => setV({ ...v, tags })}/></div>
    <${Switch} on=${v.done} onChange=${(done) => setV({ ...v, done })}>Και τα ολοκληρωμένα<//><//>`;
}
