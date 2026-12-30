import { html, useState } from '../../vendor/preact-htm.js';
import { Bubble, Btn, Empty, Failures, Fresh, Icon, NetMark, Pill, Seg, Verdict, Wait, ask, toast, useAction, useApp } from '../ui.js';
import { del, invalidate, put, useMany } from '../api.js';
import { netName } from '../shared/networks.js';
import { ago, count, num, when } from '../format.js';

const REPLY_MAX = { play: 350, appstore: 5970, gbp: 4000, facebook: 8000 };
const REPLY_STATE = {
  pending: { kind: 'warn', icon: 'clock', gbp: 'Ελέγχεται από την Google', appstore: 'Θα δημοσιευτεί από την Apple' },
  rejected: { kind: 'bad', icon: 'warn', gbp: 'Η Google την απέρριψε' },
};

export function Reviews() {
  const { accounts } = useApp();
  const [lens, setLens] = useState(null);
  const [show, setShow] = useState('open');
  const [stars, setStars] = useState(0);
  const [local, setLocal] = useState({});
  const sources = accounts.filter((a) => a.can.includes('reviews'));
  const live = useMany(sources.map((a) => `/live/reviews?account=${encodeURIComponent(a.id)}`));
  const row = (a) => live.rows[sources.indexOf(a)];
  const used = sources.filter((a) => !lens || a.id === lens);
  const all = used.flatMap((a) => row(a)?.data?.items || []).map((r) => (r.id in local ? { ...r, reply: local[r.id] } : r)).sort((a, b) => new Date(b.at) - new Date(a.at));
  const list = all.filter((r) => (show === 'all' || !r.reply) && (!stars || r.stars === stars));
  const stamp = live.rows.map((r) => r.data?.fetchedAt).filter(Boolean).sort()[0];

  if (!sources.length) return html`<${Empty} i="star" title="Καμία πηγή κριτικών" action=${html`<a class="btn main" href="#connect">Συνδέσεις</a>`}>Σύνδεσε Google Business Profile, App Store ή Google Play για να διαβάζεις και να απαντάς κριτικές.<//>`;

  return html`<div class="head"><h1>Κριτικές</h1>
      <${Seg} label="Ποιες" value=${show} onChange=${setShow} options=${[['open', 'Χωρίς απάντηση'], ['all', 'Όλες']]}/>
      <select class="input" style="width:auto" aria-label="Αστέρια" value=${stars} onChange=${(e) => setStars(Number(e.target.value))}><option value="0">Όλα τα αστέρια</option>${[5, 4, 3, 2, 1].map((n) => html`<option value=${n}>${count(n, 'αστέρι', 'αστέρια')}</option>`)}</select>
      <${Fresh} at=${stamp} loading=${live.loading} onRefresh=${live.refresh}/></div>
    <${Failures} rows=${live.rows} accounts=${accounts}/>
    <div class="revs">
      <div class="srcs" role="group" aria-label="Πηγές">${sources.map((a) => { const s = row(a)?.data?.summary; return html`<button type="button" key=${a.id} class="src" aria-pressed=${String(lens === a.id)} onClick=${() => setLens(lens === a.id ? null : a.id)}>
        <${NetMark} n=${a.network} s=${38}/><span><b class="clip" style="display:block">${a.name}</b><span class="small muted">${netName(a.network)}</span></span>
        ${s?.average ? html`<span class="big num" style="grid-column:1/3;margin-top:8px">${num(s.average)} <span class="small muted" style="font-weight:460;letter-spacing:0">${s.count ? `από ${s.ratings ? count(s.count, 'βαθμολογία', 'βαθμολογίες') : count(s.count, 'κριτική', 'κριτικές')}` : 'μέσος όρος'}</span></span>${s.note && html`<span class="small muted" style="grid-column:1/3">${s.note}</span>`}`
          : s?.note && html`<span class="small muted" style="grid-column:1/3;margin-top:6px;max-width:30ch;white-space:normal">${s.note}</span>`}</button>`; })}</div>
      <div>${!list.length ? live.loading ? html`<${Wait}>Ρωτάει τις πλατφόρμες…<//>` : html`<${Empty} i="check" title=${show === 'open' && !stars ? 'Έχεις απαντήσει σε όλες' : 'Καμία κριτική με αυτά τα φίλτρα'} action=${show === 'open' && all.length > 0 && html`<${Btn} onClick=${() => { setShow('all'); setStars(0); }}>Δες όλες τις κριτικές<//>`}/>`
        : list.map((r) => html`<${Review} key=${r.id} r=${r} account=${accounts.find((a) => a.id === r.account)} onReply=${(v) => setLocal((l) => ({ ...l, [r.id]: v }))}/>`)}</div>
    </div>`;
}

function Review({ r, account, onReply }) {
  const [text, setText] = useState(null);
  const max = REPLY_MAX[r.network];
  const [send, busy] = useAction(async () => {
    const res = await put('/live/review', { account: r.account, id: r.id, target: r.target, reply: r.reply?.id, text: text.trim() });
    onReply(res.reply); setText(null); invalidate('/live/reviews'); toast('Η απάντηση στάλθηκε.');
  });
  const [remove, removing] = useAction(async () => {
    if (!(await ask({ title: 'Διαγραφή της απάντησης;', options: [[false, 'Άκυρο'], [true, 'Διαγραφή', 'danger']] }))) return;
    await del(`/live/review?account=${encodeURIComponent(r.account)}&id=${encodeURIComponent(r.id)}&target=${encodeURIComponent(r.target || '')}&reply=${encodeURIComponent(r.reply.id || '')}`);
    onReply(null); invalidate('/live/reviews'); toast('Η απάντηση διαγράφηκε.');
  });
  const st = r.reply && REPLY_STATE[r.reply.state];
  const facts = [r.version && `έκδοση ${r.version}`, r.device, r.territory].filter(Boolean).join(', ');
  return html`<article class="rev">
    <div class="row"><${Bubble} a=${{ name: r.author, avatar: r.avatar, network: r.network }} s=${42}/><div class="grow"><b class="clip" style="display:block">${r.author}</b><span class="row small muted" style="gap:8px"><${Verdict} r=${r}/><span class="clip">${account?.name}</span></span></div>
      <time class="small muted" datetime=${r.at} title=${when(r.at)}>${ago(r.at)}</time></div>
    ${r.title && html`<h3>${r.title}</h3>`}
    ${r.text ? html`<p class="pre">${r.text}</p>` : html`<p class="muted">Μόνο βαθμολογία, χωρίς κείμενο.</p>`}
    ${facts && html`<p class="small muted">${facts}</p>`}
    ${r.reply && text === null && html`<div class="reply"><p class="pre">${r.reply.text}</p><p class="small muted">Η απάντησή σου${r.reply.at ? `, ${ago(r.reply.at)}` : ''}</p>${st && html`<div style="margin-top:6px"><${Pill} kind=${st.kind} i=${st.icon}>${st[r.network] || 'Σε αναμονή'}<//></div>`}</div>`}
    ${text === null ? html`<div class="row"><${Btn} kind="slim" i=${r.reply ? 'edit' : 'reply'} onClick=${() => setText(r.reply?.text || '')}>${r.reply ? 'Άλλαξε την απάντηση' : 'Απάντηση'}<//>${r.reply && r.network !== 'play' && html`<${Btn} kind="slim quiet danger" busy=${removing} onClick=${remove}>Διαγραφή<//>`}</div>`
      : html`<form class="stack" style="gap:10px" onSubmit=${(e) => { e.preventDefault(); if (text.trim()) send(); }}><textarea class="input" rows="4" autofocus maxlength=${max} aria-label="Απάντηση στην κριτική" value=${text} onInput=${(e) => setText(e.target.value)}></textarea>
        <div class="row wrap"><span class="small muted grow num">${text.length}/${max}</span><${Btn} onClick=${() => setText(null)}>Άκυρο<//><button type="submit" class="btn main" disabled=${busy || !text.trim()}>${busy ? 'Στέλνεται…' : 'Δημοσίευση απάντησης'}</button></div></form>`}
  </article>`;
}
