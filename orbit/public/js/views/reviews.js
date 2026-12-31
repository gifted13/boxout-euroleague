// Reviews from every source in one stream, newest first.

import { html, useState } from '../../vendor/preact-htm.js';
import { Btn, Bubble, Choose, Empty, Failures, Fresh, Head, Icon, Menu, NetMark, Pill, Switch, Verdict, Wait, ask, toast, useAction, useApp, useKept, useSaved } from '../ui.js';
import { amend, del, invalidate, isDemo, live, put, useMany } from '../api.js';
import { netName } from '../shared/networks.js';
import { addDays, ago, count, num, plain, when } from '../format.js';
import { AccountFilter, EmojiPick, NoAccounts, PeopleFilter, Reset, TagFilter, Tags, download, givenTo } from './parts.js';
import { Bulk, MarkButtons, Task, Tick, flip, keyOf } from './marks.js';
import { Ready } from './inbox.js';

const REPLY_MAX = { play: 350, appstore: 5970, gbp: 4000, facebook: 8000 };
const REPLY_STATE = {
  pending: { kind: 'warn', icon: 'clock', gbp: 'Ελέγχεται από την Google', appstore: 'Θα δημοσιευτεί από την Apple' },
  rejected: { kind: 'bad', icon: 'warn', gbp: 'Η Google την απέρριψε' },
};
const GRADES = [...[5, 4, 3, 2, 1].map((n) => ({ id: String(n), text: count(n, 'αστέρι', 'αστέρια') })), { id: 'yes', text: 'Συστήνει' }, { id: 'no', text: 'Δεν συστήνει' }];
const gradeOf = (r) => (r.stars ? String(r.stars) : r.recommends === true ? 'yes' : r.recommends === false ? 'no' : '');
const NONE = { accounts: [], grades: [], tags: [], people: [], days: 0 };

export function Reviews() {
  const { of, accounts, byId, may, people } = useApp();
  const sources = of('reviews');
  const [f, setF] = useKept('reviews', NONE);
  const [find, setFind] = useKept('reviews:find', '');
  const [hide, setHide] = useSaved('orbit:hide-reviews', true);
  const [picked, setPicked] = useState(() => new Set());
  const [ticks, setTicks] = useState(false);
  const { rows, loading, refresh } = useMany(live.reviews(sources));
  if (!sources.length) return html`<${Head} title="Κριτικές"/><div class="body"><${NoAccounts} i="star" title="Καμία πηγή κριτικών">Σύνδεσε Google Business Profile, σελίδα Facebook, App Store ή Google Play για να διαβάζεις και να απαντάς κριτικές.<//></div>`;

  const summary = (a) => rows[sources.indexOf(a)]?.data?.summary;
  const since = f.days ? addDays(new Date(), -f.days) : null;
  const all = rows.flatMap((r) => r.data?.items || []).sort((a, b) => new Date(b.at) - new Date(a.at));
  const list = all.filter((r) => !(hide && r.done) && (!f.accounts.length || f.accounts.includes(r.account)) && (!f.grades.length || f.grades.includes(gradeOf(r))) && (!f.tags.length || r.tags.some((t) => f.tags.includes(t)))
    && givenTo(r, f.people, people) && (!since || new Date(r.at) >= since) && (!find || plain(`${r.title} ${r.text} ${r.author} ${r.reply?.text || ''}`).includes(plain(find))));
  const stamp = rows.map((r) => r.data?.fetchedAt).filter(Boolean).sort()[0];
  const set = (patch) => setF({ ...f, ...patch });
  const filtered = f.accounts.length || f.grades.length || f.tags.length || f.people.length || f.days || find;
  const clear = () => { setF(NONE); setFind(''); };
  const save = () => download('reviews', [['Ημερομηνία', 'Πλατφόρμα', 'Λογαριασμός', 'Από', 'Αστέρια', 'Συστήνει', 'Τίτλος', 'Κείμενο', 'Έκδοση', 'Απάντηση'],
    ...list.map((r) => [when(r.at), netName(r.network), byId(r.account)?.name, r.author, r.stars, r.recommends === undefined ? '' : r.recommends ? 'Ναι' : 'Όχι', r.title, r.text, r.version, r.reply?.text])], isDemo());
  const bar = html`<div class="find slimfind"><${Icon} i="search" s=${17}/><input type="search" class="input" data-find aria-label="Αναζήτηση στις κριτικές" placeholder="Αναζήτηση" value=${find} onInput=${(e) => setFind(e.target.value)}/></div>
    <${AccountFilter} accounts=${sources} value=${f.accounts} onChange=${(v) => set({ accounts: v })}/>
    <${Choose} label="Βαθμός" options=${GRADES.filter((g) => !['yes', 'no'].includes(g.id) || sources.some((a) => a.network === 'facebook'))} value=${f.grades} onChange=${(grades) => set({ grades })}/>
    <select class="input slimsel" aria-label="Διάστημα" value=${f.days} onChange=${(e) => set({ days: Number(e.target.value) })}><option value="0">Όλες οι ημέρες</option>${[7, 30, 90].map((n) => html`<option key=${n} value=${n}>Τελευταίες ${n} ημέρες</option>`)}</select>
    <${PeopleFilter} value=${f.people} onChange=${(v) => set({ people: v })}/><${TagFilter} value=${f.tags} onChange=${(tags) => set({ tags })}/><${Reset} on=${filtered} onClick=${clear}/>
    <div class="row tail"><${Switch} on=${hide} onChange=${setHide}>Κρύψε τις ολοκληρωμένες<//></div>`;

  return html`<${Head} title="Κριτικές" bar=${bar}><${Fresh} at=${stamp} loading=${loading} onRefresh=${refresh}/>
      <${Btn} kind="slim hide-s" i="save" disabled=${!list.length} onClick=${save}>CSV<//>
      ${may('needs') && html`<${Menu} slim label="Επιλογές για τις κριτικές"><button type="button" onClick=${() => { setTicks(!ticks); setPicked(new Set()); }}><${Icon} i="ok" s=${18}/>${ticks ? 'Τέλος επιλογής' : 'Επιλογή πολλών'}</button><//>`}<//>
    <div class="body"><${Failures} rows=${rows} accounts=${accounts}/>
      <ul class="srcs" aria-label="Μέσος όρος, όπως τον δίνει κάθε πλατφόρμα">${sources.map((a) => { const s = summary(a); return html`<li key=${a.id} class="src"><${NetMark} n=${a.network} s=${36}/><div><b class="clip" style="display:block">${a.name}</b>
        ${s?.average ? html`<span><b class="big num">${num(s.average)}</b> <span class="small muted">${s.count ? (s.ratings ? count(s.count, 'βαθμολογία', 'βαθμολογίες') : count(s.count, 'κριτική', 'κριτικές')) : 'μέσος όρος'}</span></span>` : html`<span class="small muted">${netName(a.network)}</span>`}
        ${s?.note && html`<span class="small muted" style="display:block">${s.note}</span>`}</div></li>`; })}</ul>
      <${Bulk} kind="reviews" shown=${list} picked=${picked} onPick=${setPicked} saves=${false}/>
      ${!list.length ? (loading ? html`<${Wait}>Ρωτάει τις πλατφόρμες…<//>` : html`<${Empty} i=${filtered ? 'filter' : 'check'} title=${filtered ? 'Καμία κριτική με αυτά τα φίλτρα' : 'Καμία ανοιχτή κριτική'} action=${filtered ? html`<${Btn} onClick=${clear}>Καθαρισμός φίλτρων<//>` : all.length > 0 && html`<${Btn} onClick=${() => setHide(false)}>Δες και τις ολοκληρωμένες<//>`}/>`)
        : html`<ul class=${`revs ${ticks ? 'ticks' : ''}`}>${list.map((r) => html`<${Review} key=${keyOf(r)} r=${r} account=${byId(r.account)} picked=${picked.has(keyOf(r))} onPick=${() => setPicked(flip(picked, r))}/>`)}</ul>`}</div>`;
}

function Review({ r, account, picked, onPick }) {
  const { may } = useApp();
  const [text, setText] = useKept(`review:${keyOf(r)}`, null);
  const max = REPLY_MAX[r.network];
  const settle = (reply) => { amend('/live/reviews', (d) => ({ ...d, items: d.items.map((x) => (keyOf(x) === keyOf(r) ? { ...x, reply, done: Boolean(reply) } : x)) })); invalidate('/live/reviews'); };
  const [send, busy] = useAction(async () => {
    const res = await put('/live/review', { account: r.account, id: r.id, target: r.target, reply: r.reply?.id, text: text.trim() });
    setText(null); settle(res.reply); toast('Η απάντηση στάλθηκε.');
  });
  const [remove, removing] = useAction(async () => {
    if (!(await ask({ title: 'Διαγραφή της απάντησης;', options: [[false, 'Άκυρο'], [true, 'Διαγραφή', 'danger']] }))) return;
    await del(`/live/review?account=${encodeURIComponent(r.account)}&id=${encodeURIComponent(r.id)}&target=${encodeURIComponent(r.target || '')}&reply=${encodeURIComponent(r.reply.id || '')}`);
    settle(null); toast('Η απάντηση διαγράφηκε.');
  });
  const st = r.reply && REPLY_STATE[r.reply.state];
  const facts = [r.version && `έκδοση ${r.version}`, r.device, r.territory].filter(Boolean).join(', ');
  return html`<li class=${`rev ${picked ? 'picked' : ''}`}><span class="face">${may('needs') && html`<${Tick} name=${r.author} on=${picked} onChange=${onPick}/>`}<${Bubble} a=${{ name: r.author, avatar: r.avatar, network: r.network }} s=${42}/></span>
    <div class="stack" style="gap:9px"><div class="row"><div class="grow"><b class="clip" style="display:block">${r.author}</b><span class="row small muted" style="gap:8px"><${Verdict} r=${r}/><span class="clip">${account?.name}</span></span></div>
        <time class="small muted" datetime=${r.at} title=${when(r.at)}>${ago(r.at)}</time><span class="row" style="gap:0"><${MarkButtons} kind="reviews" x=${r} saves=${false}/></span></div>
      ${r.title && html`<h3>${r.title}</h3>`}
      ${r.text ? html`<p class="pre">${r.text}</p>` : html`<p class="muted">Μόνο βαθμολογία, χωρίς κείμενο.</p>`}
      ${facts && html`<p class="small muted">${facts}</p>`}${r.tags.length > 0 && html`<${Tags} ids=${r.tags}/>`}<${Task} x=${r}/>
      ${r.reply && text === null && html`<div class="reply"><p class="pre">${r.reply.text}</p><p class="small muted">Η απάντησή σου${r.reply.at ? `, ${ago(r.reply.at)}` : ''}</p>${st && html`<div style="margin-top:6px"><${Pill} kind=${st.kind} i=${st.icon}>${st[r.network] || 'Σε αναμονή'}<//></div>`}</div>`}
      ${may('full') && (text === null ? html`<div class="row"><${Btn} kind="slim" i=${r.reply ? 'edit' : 'reply'} onClick=${() => setText(r.reply?.text || '')}>${r.reply ? 'Άλλαξε την απάντηση' : 'Απάντηση'}<//>${r.reply && r.network !== 'play' && html`<${Btn} kind="slim quiet danger" busy=${removing} onClick=${remove}>Διαγραφή<//>`}</div>`
        : html`<form class="stack" style="gap:10px" onSubmit=${(e) => { e.preventDefault(); if (text.trim()) send(); }}><textarea class="input" rows="4" autofocus maxlength=${max} aria-label="Απάντηση στην κριτική" value=${text} onInput=${(e) => setText(e.target.value)}></textarea>
          <div class="row wrap"><${EmojiPick} onPick=${(e) => setText(`${text}${e}`.slice(0, max))}/><${Ready} text=${text} onPick=${(t) => setText(`${text}${text ? '\n' : ''}${t}`.slice(0, max))}/><span class="small muted grow num">${text.length}/${max}</span><${Btn} onClick=${() => setText(null)}>Άκυρο<//><button type="submit" class="btn main" disabled=${busy || !text.trim()}>${busy ? 'Στέλνεται…' : 'Δημοσίευση απάντησης'}</button></div></form>`)}
    </div></li>`;
}
