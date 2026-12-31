// Lists of posts by where they stand: drafts, waiting for approval, sent back,
// and not published.

import { html } from '../../vendor/preact-htm.js';
import { Btn, Empty, Head, Wait, useApp, useKept } from '../ui.js';
import { useApi } from '../api.js';
import { PostCard } from './post.js';
import { AccountFilter, Reset, TagFilter } from './parts.js';

const NONE = { accounts: [], tags: [] };
const LISTS = {
  drafts: { status: 'draft', title: 'Πρόχειρα', icon: 'edit', none: 'Κανένα πρόχειρο', text: 'Ό,τι αποθηκεύεις ως πρόχειρο μένει εδώ μέχρι να το δημοσιεύσεις ή να του δώσεις ώρα.', write: true },
  approval: { status: 'pending', title: 'Προς έγκριση', icon: 'ok', none: 'Τίποτα δεν περιμένει έγκριση', text: 'Στη σύνθεση μια ανάρτηση μπορεί να ζητήσει έγκριση. Μένει εδώ και δεν βγαίνει πριν την εγκρίνει κάποιος.' },
  rejected: { status: 'rejected', title: 'Απορρίφθηκαν', icon: 'no', none: 'Καμία απόρριψη', text: 'Όσες δεν εγκρίθηκαν γυρίζουν εδώ με τη σημείωση, για διόρθωση και νέα υποβολή.' },
  failed: { status: 'failed', title: 'Δεν βγήκαν', icon: 'check', none: 'Όλες βγήκαν', text: 'Αν ένα δίκτυο αρνηθεί μια ανάρτηση, θα δεις εδώ τον λόγο και θα δοκιμάσεις ξανά.' },
};

export function Posts() {
  const { page, of, may, compose } = useApp();
  const l = LISTS[page], accounts = of('publish');
  const [f, setF] = useKept('posts', NONE);
  const { data, error, refresh } = useApi(`/posts?status=${l.status}`);
  const items = (data?.items || []).filter((p) => (!f.accounts.length || p.accounts.some((a) => f.accounts.includes(a))) && (!f.tags.length || p.tags.some((t) => f.tags.includes(t))));
  const write = l.write && may('needs') && accounts.length > 0 && html`<${Btn} kind="main" i="plus" onClick=${() => compose()}>Νέα ανάρτηση<//>`;
  return html`<${Head} title=${l.title} bar=${accounts.length > 0 && html`<${AccountFilter} accounts=${accounts} value=${f.accounts} onChange=${(v) => setF({ ...f, accounts: v })}/><${TagFilter} value=${f.tags} onChange=${(tags) => setF({ ...f, tags })}/><${Reset} on=${f.accounts.length || f.tags.length} onClick=${() => setF(NONE)}/>`}/>
    <div class="body">${error && !data ? html`<${Empty} i="warn" title="Η λίστα δεν φόρτωσε" action=${html`<${Btn} onClick=${refresh}>Δοκίμασε ξανά<//>`}>${error.message}<//>` : !data ? html`<${Wait}/>`
      : items.length ? html`<div class="cards">${items.map((p) => html`<${PostCard} key=${p.id} p=${p}/>`)}</div>`
      : data.items.length ? html`<${Empty} i="filter" title="Τίποτα με αυτά τα φίλτρα" action=${html`<${Btn} onClick=${() => setF(NONE)}>Καθαρισμός φίλτρων<//>`}/>`
      : html`<${Empty} i=${l.icon} title=${l.none} action=${write}>${l.text}<//>`}</div>`;
}
