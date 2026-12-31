// The first screen: what needs you, what goes out next, who is waiting.

import { html, useEffect, useState } from '../../vendor/preact-htm.js';
import { Bubble, Btn, Empty, Failures, Fresh, Head, Icon, Marks, NetMark, Pill, Thumb, Verdict, Wait, useApp, useSaved } from '../ui.js';
import { live, useApi, useMany } from '../api.js';
import { ORDER, netName } from '../shared/networks.js';
import { hasTimes } from '../shared/queue.js';
import { addDays, ago, cap, count, dayLong, dayName, isoDay, sameDay, startOfDay, time } from '../format.js';
import { POST_STATE, lineOf, useDue } from './post.js';
import { MetricsLine } from './metrics.js';

/** Moves on at midnight, for a window that stays open. */
function useToday() {
  const [day, set] = useState(() => startOfDay(new Date()));
  useEffect(() => { const t = setInterval(() => { if (!sameDay(day, new Date())) set(startOfDay(new Date())); }, 60_000); return () => clearInterval(t); }, [day]);
  return day;
}
const byTime = (a, b) => new Date(b.at) - new Date(a.at);
const Panel = ({ title, more, children }) => html`<section class="panel"><header class="row"><h2 class="grow">${title}</h2>${more}</header>${children}</section>`;

export function Home() {
  const { accounts, of, byId, compose, go, openPost, counts, may, open, waiting } = useApp();
  const day = useToday(), now = new Date();
  const posts = useApi(accounts.length ? `/posts?from=${day.toISOString()}&to=${addDays(day, 7).toISOString()}` : null);
  const inbox = useMany(live.inbox(of('inbox'))), reviews = useMany(live.reviews(of('reviews'))), feed = useMany(live.feed(of('feed')));
  useDue(posts.data?.items);
  if (!accounts.length) return html`<${Welcome}/>`;

  const next = (posts.data?.items || []).filter((p) => p.at && p.status !== 'draft' && (sameDay(p.at, now) || new Date(p.at) > now));
  const days = [...Map.groupBy(next.slice(0, 8), (p) => isoDay(p.at)).values()];
  const items = (m) => m.rows.flatMap((r) => r.data?.items || []).sort(byTime);
  const messages = items(inbox).filter((m) => !m.done), rated = items(reviews).filter((r) => !r.done), latest = items(feed);
  const sick = accounts.filter((a) => a.health !== 'ok');
  const alerts = [
    counts?.failed > 0 && { to: 'failed', kind: 'bad', icon: 'warn', text: count(counts.failed, 'ανάρτηση δεν βγήκε', 'αναρτήσεις δεν βγήκαν') },
    may('full') && counts?.pending > 0 && { to: 'approval', kind: 'go', icon: 'clock', text: count(counts.pending, 'ανάρτηση περιμένει έγκριση', 'αναρτήσεις περιμένουν έγκριση') },
    !may('full') && counts?.rejected > 0 && { to: 'rejected', kind: 'warn', icon: 'no', text: count(counts.rejected, 'ανάρτηση γύρισε για διόρθωση', 'αναρτήσεις γύρισαν για διόρθωση') },
    ...sick.map((a) => ({ to: `connect-${a.network}`, kind: 'warn', icon: 'link', text: `${a.name}, ${netName(a.network)}: ${a.healthNote}` })),
  ].filter(Boolean);

  return html`<${Head} title=${cap(dayLong(now))}>${may('needs') && of('publish').length > 0 && html`<${Btn} kind="slim hide-s" i="edit" onClick=${() => go('drafts')}>Πρόχειρα${counts?.draft ? ` ${counts.draft}` : ''}<//>`}<//>
    <div class="body homes">
      ${alerts.length > 0 && html`<ul class="alerts" aria-label="Χρειάζονται προσοχή">${alerts.map((x) => html`<li key=${x.text}><a class=${`alert ${x.kind}`} href=${`#${x.to}`}><${Icon} i=${x.icon} s=${19}/><span class="grow">${x.text}</span><${Icon} i="right" s=${16}/></a></li>`)}</ul>`}
      ${may('owner') && html`<${Start}/>`}
      <div class="cols"><div class="stack">
        <${Panel} title="Στο πρόγραμμα" more=${html`<a href="#calendar">Ημερολόγιο</a>`}>
          ${posts.error ? html`<p class="muted">${posts.error.message}</p>` : !posts.data ? html`<${Wait}/>` : days.length ? days.map((list) => html`<div key=${isoDay(list[0].at)}><h3 class="dayline">${dayName(list[0].at)}</h3><ul class="lines">${list.map((p) => { const nets = p.accounts.map(byId).filter(Boolean), st = POST_STATE[p.status];
              return html`<li key=${p.id}><button type="button" class="line sched" onClick=${() => openPost(p)}><time datetime=${p.at}>${time(p.at)}</time><${Thumb} m=${p.media[0]}/><span><span class="clamp2">${lineOf(p, nets[0])}</span>${p.status !== 'scheduled' && html`<${Pill} kind=${st.kind} i=${st.icon}>${st.label}<//>`}</span><${Marks} accounts=${nets} s=${22} max=${4}/></button></li>`; })}</ul></div>`)
            : html`<div class="stack" style="justify-items:start"><p class="muted">Τίποτα για τις επόμενες 7 ημέρες.</p>${may('needs') && of('publish').length > 0 && html`<${Btn} i="plus" onClick=${() => compose()}>Νέα ανάρτηση<//>`}</div>`}<//>
        <${Panel} title="Τελευταία από τα δίκτυα" more=${of('feed').length > 0 && html`<${Fresh} from="Από τα δίκτυα" at=${feed.rows.map((r) => r.data?.fetchedAt).filter(Boolean).sort()[0]} loading=${feed.loading} onRefresh=${feed.refresh}/>`}>
          <${Failures} rows=${feed.rows} accounts=${accounts}/>
          ${latest.length ? html`<ul class="lines">${latest.slice(0, 6).map((p) => html`<li key=${p.id}><button type="button" class="line" onClick=${() => openPost(p)}><${Thumb} m=${p.media[0]}/><span><span class="clamp2">${p.text || 'Χωρίς κείμενο'}</span><${MetricsLine} items=${p.metrics}/></span>
              <span class="ends"><time class="muted small" datetime=${p.at}>${sameDay(p.at, now) ? time(p.at) : ago(p.at)}</time><${Marks} accounts=${[byId(p.account)].filter(Boolean)} s=${22}/></span></button></li>`)}</ul>`
            : feed.loading ? html`<${Wait}/>` : html`<p class="muted">Οι συνδεδεμένοι λογαριασμοί δεν έδωσαν αναρτήσεις.</p>`}<//>
      </div><div class="stack">
        <${Panel} title="Περιμένουν απάντηση" more=${html`<a href="#inbox">Inbox${open ? ` ${open}` : ''}</a>`}>
          ${messages.length ? html`<ul class="lines">${messages.slice(0, 5).map((m) => html`<li key=${`${m.account}${m.id}`}><button type="button" class="line" onClick=${() => go(`inbox/all/${m.id}`)}><${Bubble} a=${{ ...m.author, network: m.network }} s=${38}/>
              <span><b>${m.author.name}</b><span class="clamp2">${m.text}</span></span><time class="muted small" datetime=${m.at}>${ago(m.at)}</time></button></li>`)}</ul>` : inbox.loading ? html`<${Wait}/>` : html`<p class="muted">Κανένα ανοιχτό μήνυμα.</p>`}<//>
        <${Panel} title="Ανοιχτές κριτικές" more=${html`<a href="#reviews">Κριτικές${waiting ? ` ${waiting}` : ''}</a>`}>
          ${rated.length ? html`<ul class="lines">${rated.slice(0, 3).map((r) => html`<li key=${r.id}><a class="line" href="#reviews"><${NetMark} n=${r.network} s=${36}/><span><${Verdict} r=${r}/><span class="clamp2">${r.title ? html`<b>${r.title}.</b> ` : ''}${r.text}</span></span><time class="muted small" datetime=${r.at}>${ago(r.at)}</time></a></li>`)}</ul>`
            : reviews.loading ? html`<${Wait}/>` : html`<p class="muted">Καμία ανοιχτή κριτική.</p>`}<//>
        <${Panel} title="Λογαριασμοί" more=${may('owner') && html`<a href="#settings/accounts">Συνδέσεις</a>`}>
          <ul class="accs">${accounts.map((a) => html`<li key=${a.id}><a href=${a.can.includes('insights') ? `#reports/${a.id}` : a.can.includes('reviews') ? '#reviews' : '#calendar'}><${Bubble} a=${a} s=${34}/><span class="grow"><b class="clip" style="display:block">${a.handle || a.name}</b><span class="small muted">${netName(a.network)}</span></span>${a.health !== 'ok' && html`<${Icon} i="warn" s=${18} label="Θέλει προσοχή"/>`}</a></li>`)}</ul><//>
      </div></div></div>`;
}

/** The first steps, until they are done or put away. */
function Start() {
  const { board, team, state } = useApp();
  const [away, setAway] = useSaved('orbit:start', false);
  const steps = [
    [true, 'Σύνδεσε έναν λογαριασμό', 'settings/accounts'],
    [Object.values(board.queues).some(hasTimes), 'Όρισε ώρες για την ουρά', 'settings/queue'],
    [board.tags.length > 0, 'Φτιάξε ετικέτες', 'settings/tags'],
    [board.replies.length > 0, 'Γράψε έτοιμες απαντήσεις', 'settings/replies'],
    [team.length > 0, 'Κάλεσε την ομάδα σου', 'settings/team'],
    [Boolean(state.settings.name && state.settings.contact), 'Συμπλήρωσε τις δημόσιες σελίδες', 'settings/pages'],
  ];
  const done = steps.filter(([ok]) => ok).length;
  if (away || done === steps.length) return null;
  return html`<section class="panel start"><header class="row"><h2 class="grow">Τα πρώτα βήματα</h2><span class="small muted">${done} από ${steps.length}</span><button type="button" class="ibtn slim" aria-label="Απόκρυψη" title="Απόκρυψη" onClick=${() => setAway(true)}><${Icon} i="x" s=${17}/></button></header>
    <ul>${steps.map(([ok, text, to]) => html`<li key=${to}>${ok ? html`<span class="did"><${Icon} i="ok" s=${19} label="Έγινε"/>${text}</span>` : html`<a href=${`#${to}`}><i aria-hidden="true"></i>${text}</a>`}</li>`)}</ul></section>`;
}

function Welcome() {
  const { may } = useApp();
  if (!may('owner')) return html`<${Head} title="Αρχική"/><div class="body"><${Empty} i="link" title="Κανένας λογαριασμός ακόμη">Μόλις ο ιδιοκτήτης συνδέσει λογαριασμούς, θα δεις εδώ τι βγαίνει και ποιος περιμένει απάντηση.<//></div>`;
  return html`<${Head} title="Αρχική"/><div class="body welcome">
    <h2 class="display">Φέρε τους λογαριασμούς σου σε τροχιά</h2><p class="muted">Διάλεξε ένα δίκτυο. Ο οδηγός του σε πάει βήμα βήμα, από την εφαρμογή στο portal μέχρι τη σύνδεση.</p>
    <ul class="nets">${ORDER.map((n) => html`<li key=${n}><a href=${`#connect-${n}`}><${NetMark} n=${n} s=${44}/><b>${netName(n)}</b><span class="small muted">Οδηγός σύνδεσης</span></a></li>`)}</ul></div>`;
}
