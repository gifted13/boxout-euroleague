import { html, useEffect, useRef, useState } from '../../vendor/preact-htm.js';
import { Bubble, Btn, Empty, Failures, Fresh, Icon, Pill, Seg, Thumb, Wait, toast, useAction, useApp } from '../ui.js';
import { invalidate, post, put, useMany } from '../api.js';
import { netName } from '../shared/networks.js';
import { ago, count, when } from '../format.js';

export function Inbox() {
  const { accounts, lens, byId, route, go } = useApp();
  const [show, setShow] = useState('open');
  const [local, setLocal] = useState({});
  const typed = useRef({}); // half-written answers, while another message is open
  const sources = accounts.filter((a) => a.can.includes('inbox') && (!lens || a.id === lens));
  const live = useMany(sources.map((a) => `/live/inbox?account=${encodeURIComponent(a.id)}`));
  const all = live.rows.flatMap((r) => r.data?.items || []).map((m) => ({ ...m, ...local[m.id] })).sort((a, b) => new Date(b.at) - new Date(a.at));
  const list = all.filter((m) => (show === 'open' ? !m.done : m.done));
  const wanted = route.startsWith('inbox-') ? route.slice(6) : null;
  const wide = !window.matchMedia('(max-width: 980px)').matches;
  const item = all.find((m) => m.id === wanted) || (wide && !wanted && list[0]) || null;
  const stamp = live.rows.map((r) => r.data?.fetchedAt).filter(Boolean).sort()[0];

  if (!sources.length) return html`<${Empty} i="inbox" title="Το inbox είναι άδειο" action=${html`<a class="btn main" href="#connect">Συνδέσεις</a>`}>Σύνδεσε Facebook, Instagram ή X για να έρχονται εδώ τα σχόλια και οι αναφορές.<//>`;

  const patch = (id, v) => setLocal((l) => ({ ...l, [id]: { ...l[id], ...v } }));
  const mark = async (m, done) => {
    patch(m.id, { done });
    try { await put('/marks', { account: m.account, id: m.id, done }); invalidate('/live/inbox'); } catch (e) { patch(m.id, { done: !done }); toast(e.message); return; }
    if (done) toast('Ολοκληρώθηκε.', { label: 'Αναίρεση', run: () => mark(m, false) });
  };
  const next = (m) => { const k = list.findIndex((x) => x.id === m.id); const n = list[k + 1] || list[k - 1]; go(n && wide ? `inbox-${n.id}` : 'inbox'); };

  return html`<div class="head"><h1>Inbox</h1>
      <${Seg} label="Κατάσταση" value=${show} onChange=${(v) => { setShow(v); go('inbox'); }} options=${[['open', `Ανοιχτά${live.loading && !all.length ? '' : ` ${all.filter((m) => !m.done).length}`}`], ['done', 'Ολοκληρωμένα']]}/>
      <${Fresh} at=${stamp} loading=${live.loading} onRefresh=${live.refresh}/></div>
    <${Failures} rows=${live.rows} accounts=${accounts}/>
    ${!list.length && !item ? live.loading ? html`<${Wait}>Ρωτάει τις πλατφόρμες…<//>` : html`<${Empty} i="check" title=${show === 'open' ? 'Όλα απαντημένα' : 'Τίποτα ακόμη εδώ'}>${show === 'open' ? 'Δεν υπάρχει ανοιχτό σχόλιο ή αναφορά στους λογαριασμούς σου.' : 'Ό,τι ολοκληρώνεις μεταφέρεται εδώ.'}<//>`
      : html`<div class=${`split ${item ? 'open' : ''}`}>
      <div class="list">${list.map((m) => html`<button type="button" key=${m.id} class="msg" aria-current=${String(m.id === item?.id)} onClick=${() => go(`inbox-${m.id}`)}>
        <${Bubble} a=${{ ...m.author, network: m.network }} s=${40}/>
        <span><span class="meta"><b class="clip">${m.author.name}</b><time datetime=${m.at}>${ago(m.at)}</time></span>
          <span class="clamp2">${m.text}</span><span class="small muted clip" style="display:block;margin-top:2px">${m.kind === 'mention' ? 'Αναφορά' : 'Σχόλιο'} στο ${netName(m.network)}${m.replies?.length ? `, ${count(m.replies.length, 'απάντηση', 'απαντήσεις')}` : ''}</span></span></button>`)}</div>
      ${item ? html`<${Thread} key=${item.id} m=${item} account=${byId(item.account)} patch=${patch} typed=${typed.current}
          onMark=${(done) => { mark(item, done); if (done === (show === 'open')) next(item); }} onBack=${() => go('inbox')}/>`
        : wide && html`<div class="read" style="place-content:center;padding:30px"><p class="muted">Διάλεξε ένα μήνυμα από τη λίστα.</p></div>`}
    </div>`}`;
}

function Thread({ m, account, patch, typed, onMark, onBack }) {
  const [text, setText] = useState(typed[m.id] || '');
  const write = (v) => { typed[m.id] = v; setText(v); };
  const end = useRef(null);
  const box = useRef(null);
  useEffect(() => { if (!window.matchMedia('(max-width: 980px)').matches) box.current?.focus(); }, []);
  const [reply, busy] = useAction(async () => {
    const r = await post('/live/reply', { account: m.account, id: m.id, target: m.target, text: text.trim() });
    patch(m.id, { replies: [...(m.replies || []), r.reply], done: true });
    invalidate('/live/inbox');
    write(''); toast('Η απάντηση στάλθηκε.');
    setTimeout(() => end.current?.scrollIntoView({ block: 'nearest' }), 50);
  });
  const Ctx = m.parent?.url ? 'a' : 'div';
  return html`<section class="read" aria-label=${`Μήνυμα από ${m.author.name}`}>
    <header><button type="button" class="ibtn back" aria-label="Πίσω στη λίστα" onClick=${onBack}><${Icon} i="left"/></button>
      <${Bubble} a=${{ ...m.author, network: m.network }} s=${40}/><div class="grow"><b class="clip" style="display:block">${m.author.name}</b><span class="small muted clip" style="display:block">${m.kind === 'mention' ? 'Αναφορά' : 'Σχόλιο'} προς ${account?.name || netName(m.network)}, ${when(m.at)}</span></div>
      ${m.url && html`<a class="ibtn" href=${m.url} target="_blank" rel="noopener noreferrer" aria-label=${`Άνοιγμα στο ${netName(m.network)}`}><${Icon} i="out"/></a>`}
      <${Btn} kind="slim tick" i=${m.done ? 'reply' : 'check'} aria-label=${m.done ? 'Άνοιξέ το ξανά' : 'Ολοκλήρωση'} onClick=${() => onMark(!m.done)}>${m.done ? 'Άνοιξέ το ξανά' : 'Ολοκλήρωση'}<//></header>
    <div class="thread">
      ${m.parent && html`<${Ctx} class="ctx" ...${m.parent.url ? { href: m.parent.url, target: '_blank', rel: 'noopener noreferrer' } : {}}><${Thumb} m=${m.parent.media}/><span class="clamp2"><span class="muted">Στην ανάρτηση: </span>${m.parent.text || 'χωρίς κείμενο'}</span><//>`}
      <div class="say"><${Bubble} a=${m.author} s=${36}/><div><div class="bubble pre">${m.text}</div>${m.media?.length > 0 && html`<div style="margin-top:8px;width:160px"><${Thumb} m=${m.media[0]}/></div>`}</div></div>
      ${(m.replies || []).map((r) => html`<div key=${r.id} class=${`say ${r.mine ? 'mine' : ''}`}><${Bubble} a=${r.mine ? { ...account, network: undefined } : r.author} s=${r.mine ? 28 : 36}/>
        <div><div class="bubble pre">${r.text}</div><span class="small muted">${r.mine ? account?.name : r.author?.name}, ${ago(r.at)}</span></div></div>`)}
      <span ref=${end}></span>
    </div>
    ${m.canReply === false ? html`<div class="answer"><p class="small muted">${m.noReply || 'Το δίκτυο δεν επιτρέπει απάντηση από εδώ.'}</p></div>`
      : html`<form class="answer" onSubmit=${(e) => { e.preventDefault(); if (text.trim()) reply(); }}>
        <textarea ref=${box} class="input" aria-label="Απάντηση" placeholder=${`Απάντησε ως ${account?.name || ''}`} value=${text} onInput=${(e) => write(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim()) reply(); }}></textarea>
        <div class="row"><span class="small muted grow">Δημόσια απάντηση στο ${netName(m.network)}</span><button type="submit" class="btn main" disabled=${busy || !text.trim()}>${busy ? 'Στέλνεται…' : 'Απάντηση'}</button></div></form>`}
  </section>`;
}
