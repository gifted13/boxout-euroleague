// The queue: posts that take the next free hour of their account, in the order
// you give them.

import { html, useState } from '../../vendor/preact-htm.js';
import { Bubble, Btn, Empty, Head, Icon, Note, Pill, Wait, toast, useAction, useApp, useKept } from '../ui.js';
import { postsChanged, put, useApi } from '../api.js';
import { netName } from '../shared/networks.js';
import { QUEUE, hasTimes } from '../shared/queue.js';
import { count } from '../format.js';
import { PostCard, useDue } from './post.js';
import { AccountFilter, NoAccounts, Reset, TagFilter } from './parts.js';

const NONE = { accounts: [], tags: [] };

export function Queue() {
  const { of, board, may, compose, setQueues } = useApp();
  const accounts = of('publish');
  const [f, setF] = useKept('queue', NONE);
  const { data, error, refresh } = useApi('/posts?status=queued');
  useDue(data?.items);
  const items = data?.items || [];
  const { queues } = board;
  const ready = accounts.filter((a) => hasTimes(queues[a.id]));
  const asleep = ready.length > 0 && ready.every((a) => queues[a.id].paused);
  const [pause, busy] = useAction(async (id, paused) => {
    setQueues(await put(id ? `/queues/${id}` : '/queues', { paused })); postsChanged();
    toast(paused ? 'Σε παύση. Δεν βγαίνει τίποτα μέχρι να συνεχίσεις.' : 'Η ουρά συνεχίζει.');
  });
  const shown = accounts.filter((a) => (!f.accounts.length || f.accounts.includes(a.id)) && (f.accounts.length || queues[a.id] || items.some((p) => p.accounts.includes(a.id))));
  if (!accounts.length) return html`<${Head} title="Ουρά"/><div class="body"><${NoAccounts} i="stack" title="Η ουρά περιμένει">Σύνδεσε έναν λογαριασμό που δέχεται αναρτήσεις και όρισε τις ώρες του.<//></div>`;

  return html`<${Head} title="Ουρά" bar=${html`<${AccountFilter} accounts=${accounts} value=${f.accounts} onChange=${(v) => setF({ ...f, accounts: v })}/><${TagFilter} value=${f.tags} onChange=${(tags) => setF({ ...f, tags })}/><${Reset} on=${f.accounts.length || f.tags.length} onClick=${() => setF(NONE)}/>`}>
      ${may('full') && ready.length > 1 && html`<${Btn} kind="slim" i=${asleep ? 'play' : 'pause'} busy=${busy} onClick=${() => pause(null, !asleep)}>${asleep ? 'Συνέχιση σε όλες' : 'Παύση σε όλες'}<//>`}
      ${may('full') && html`<a class="btn slim" href="#settings/queue"><${Icon} i="clock" s=${17}/>Ώρες της ουράς</a>`}<//>
    <div class="body">${error && !data ? html`<${Empty} i="warn" title="Η ουρά δεν φόρτωσε" action=${html`<${Btn} onClick=${refresh}>Δοκίμασε ξανά<//>`}>${error.message}<//>` : !data ? html`<${Wait}/>`
      : !shown.length ? html`<${Empty} i="stack" title="Όρισε πρώτα τις ώρες" action=${may('full') && html`<a class="btn main" href="#settings/queue">Ώρες της ουράς</a>`}>Διαλέγεις σε ποιες ώρες της εβδομάδας βγαίνουν αναρτήσεις. Μετά ό,τι βάζεις στην ουρά παίρνει την επόμενη ελεύθερη ώρα.<//>`
      : shown.map((a) => html`<${Line} key=${a.id} a=${a} q=${queues[a.id]} posts=${items.filter((p) => p.accounts.includes(a.id))} tags=${f.tags} busy=${busy} refresh=${refresh} onPause=${(v) => pause(a.id, v)} onWrite=${may('needs') && (() => compose({ accounts: [a.id], want: { action: 'queue' } }))}/>`)}</div>`;
}

function Line({ a, q, posts, tags, busy, refresh, onPause, onWrite }) {
  const { may } = useApp();
  const [order, setOrder] = useState(null); // the new line, until the server's own arrives
  const [over, setOver] = useState(null);
  const list = order ? order.map((id) => posts.find((p) => p.id === id)).filter(Boolean) : posts;
  const shown = tags.length ? list.filter((p) => p.tags.some((t) => tags.includes(t))) : list;
  const sorts = may('full') && !tags.length && posts.length > 1;
  const shift = async (id, to) => {
    const ids = list.map((p) => p.id), from = ids.indexOf(id);
    setOver(null);
    if (from < 0 || to < 0 || to >= ids.length || from === to) return;
    ids.splice(to, 0, ...ids.splice(from, 1));
    setOrder(ids);
    try { await put(`/queues/${a.id}/order`, { ids }); } catch (e) { toast(e.message); }
    await refresh(); setOrder(null); postsChanged();
  };
  return html`<section class="qline" aria-label=${`${a.name}, ${netName(a.network)}`}>
    <header class="row wrap"><${Bubble} a=${a} s=${40}/><div class="grow"><h2 class="clip">${a.name}</h2><span class="small muted">${netName(a.network)}, ${posts.length ? `${count(posts.length, 'ανάρτηση', 'αναρτήσεις')} από ${QUEUE.posts} που χωράει` : 'άδεια'}</span></div>
      ${q?.paused && html`<${Pill} kind="warn" i="pause">Σε παύση<//>`}
      ${may('full') && hasTimes(q) && html`<${Btn} kind="slim" i=${q.paused ? 'play' : 'pause'} disabled=${busy} onClick=${() => onPause(!q.paused)}>${q.paused ? 'Συνέχιση' : 'Παύση'}<//>`}
      ${onWrite && hasTimes(q) && html`<${Btn} kind="slim" i="plus" onClick=${onWrite}>Νέα ανάρτηση<//>`}</header>
    ${!hasTimes(q) && html`<${Note} kind=${posts.length ? 'warn' : ''}>Δεν έχει ώρες${posts.length ? ', οπότε δεν βγαίνει τίποτα' : ''}. ${may('full') && html`<a href="#settings/queue" style="color:inherit;font-weight:640">Όρισε ώρες</a>`}<//>`}
    ${shown.map((p) => { const n = list.indexOf(p); return html`<${PostCard} key=${p.id} p=${p} place=${html`<b class="place" aria-label=${`Θέση ${n + 1}`}>${n + 1}</b>`}
      drag=${sorts ? { draggable: true, class: `pcard drag ${over === p.id ? 'over' : ''}`, onDragStart: (e) => { e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'move'; }, onDragOver: (e) => { e.preventDefault(); if (over !== p.id) setOver(p.id); }, onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); }, onDrop: (e) => { e.preventDefault(); shift(e.dataTransfer.getData('text/plain'), n); } } : undefined}>
      ${sorts && html`<button type="button" class="ibtn slim" aria-label="Μία θέση πάνω" title="Μία θέση πάνω" disabled=${n === 0 || Boolean(order)} onClick=${() => shift(p.id, n - 1)}><${Icon} i="up" s=${17}/></button>
        <button type="button" class="ibtn slim" aria-label="Μία θέση κάτω" title="Μία θέση κάτω" disabled=${n === list.length - 1 || Boolean(order)} onClick=${() => shift(p.id, n + 1)}><${Icon} i="down" s=${17}/></button>`}<//>`; })}
    ${!shown.length && hasTimes(q) && html`<p class="muted small">${tags.length && posts.length ? 'Καμία με αυτή την ετικέτα.' : 'Άδεια. Στη σύνθεση διάλεξε «Στην ουρά» και η ανάρτηση παίρνει την επόμενη ελεύθερη ώρα.'}</p>`}
  </section>`;
}
