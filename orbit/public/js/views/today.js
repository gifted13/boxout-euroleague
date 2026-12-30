import { html, useEffect, useMemo, useState } from '../../vendor/preact-htm.js';
import { Bubble, Btn, Empty, Failures, Fresh, Marks, NetMark, Pill, Thumb, Verdict, Wait, useApp } from '../ui.js';
import { useApi, useMany } from '../api.js';
import { ORDER, netName, textFor } from '../shared/networks.js';
import { addDays, ago, cap, count, dayLong, sameDay, startOfDay, time, until } from '../format.js';
import { POST_STATE, useDue, usePostSheet } from './post.js';
import { MetricsLine } from './metrics.js';

const useNow = () => {
  const [now, set] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => set(Date.now()), 20_000); return () => clearInterval(t); }, []);
  return now;
};

/* The day as the sun crosses it: noon at the top, midnight at the bottom,
   sunrise side on the left. Every circle on the ring is one publishing time.
   Posts that share a time, or meet the sun, move to an inner ring, and then a
   little to the side. */
const R = 186, INNER = 124, C = 230, APART = 60;
const angle = (d) => { const x = new Date(d); return ((x.getHours() + x.getMinutes() / 60 - 12) / 24) * 2 * Math.PI; };
const at = (a, r) => [C + r * Math.sin(a), C - r * Math.cos(a)];
const away = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

function Dial({ slots, now, onOpen }) {
  const { byId } = useApp();
  const t = angle(now), sun = at(t, R);
  const placed = useMemo(() => {
    const out = [];
    for (const s of slots) {
      const a = angle(s.at), way = new Date(s.at) < now ? -0.18 : 0.18; // what has passed steps back, what comes steps ahead
      const spots = [0, 1, -1, 2, -2, 3, -3, 4, -4].flatMap((k) => [R, INNER].map((r) => at(a + k * way, r)));
      const free = (p) => away(p, sun) > 44 && !out.some((o) => away(p, o.p) < APART);
      out.push({ s, p: spots.find(free) || spots[0] });
    }
    return out;
  }, [slots, sun[0]]);
  const start = at(-Math.PI, R);
  const swept = t + Math.PI;
  const next = slots.find((s) => new Date(s.at) > now && s.status !== 'draft');
  const pct = ([x, y]) => `left:${(x / 460) * 100}%;top:${(y / 460) * 100}%`;
  return html`<div class="dial">
    <svg class="ring" viewBox="0 0 460 460" aria-hidden="true">
      <circle cx=${C} cy=${C} r=${R} fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="10"/>
      <path d=${`M${start} A${R} ${R} 0 ${swept > Math.PI ? 1 : 0} 1 ${sun}`} fill="none" stroke="var(--ink)" stroke-width="10" stroke-linecap="round"/>
      ${Array.from({ length: 24 }, (_, h) => { const a = ((h - 12) / 24) * 2 * Math.PI; const [x, y] = at(a, 214); const [x2, y2] = at(a, h % 6 ? 208 : 0);
        return h % 6 ? html`<line x1=${x} y1=${y} x2=${x2} y2=${y2} stroke="var(--ink-3)" stroke-width="1.6" stroke-linecap="round"/>` : html`<text class="hr" x=${x} y=${y}>${String(h).padStart(2, '0')}</text>`; })}
      <circle cx=${sun[0]} cy=${sun[1]} r="17" fill="var(--sun)" stroke="var(--sky)" stroke-width="5"/>
    </svg>
    ${placed.map(({ s, p }) => { const accs = s.accounts.map(byId).filter(Boolean);
      return accs[0] && html`<button type="button" key=${s.id} class=${`sat ${new Date(s.at) < now ? 'past' : ''}`} style=${pct(p)} onClick=${() => onOpen(s)}
        aria-label=${`${time(s.at)}, ${accs.map((a) => netName(a.network)).join(', ')}`}><${NetMark} n=${accs[0].network} s=${44}/>${accs.length > 1 && html`<span class="more">${accs.length}</span>`}</button>`; })}
    <div class="mid">${next ? html`<strong class="display">${time(next.at)}</strong><span>η επόμενη, σε<br/>${until(next.at, now)}</span>`
      : html`<strong class="display">${time(now)}</strong><span>${slots.length ? 'τίποτα άλλο για σήμερα' : 'τίποτα στο πρόγραμμα'}</span>`}</div>
  </div>`;
}

function Slot({ s, now, onOpen }) {
  const { byId } = useApp();
  const accs = s.accounts.map(byId).filter(Boolean);
  const st = POST_STATE[s.status];
  return html`<button type="button" class=${`slot ${new Date(s.at) < now ? 'past' : ''}`} onClick=${() => onOpen(s)}>
    <time datetime=${s.at}>${time(s.at)}</time><${Thumb} m=${s.media[0]}/>
    <span class="clamp2">${s.text || (accs[0] && textFor(s, accs[0].network)) || 'Χωρίς κείμενο'}</span>
    <span class="side"><${Marks} accounts=${accs}/>${st && s.status !== 'scheduled' && html`<${Pill} kind=${st.kind} i=${st.icon}>${st.label}<//>`}</span>
  </button>`;
}

export function Today() {
  const { accounts, compose, go } = useApp();
  const now = useNow();
  const day = startOfDay(now);
  const posts = useApi(accounts.length ? `/posts?from=${day.toISOString()}&to=${addDays(day, 1).toISOString()}` : null);
  const pub = accounts.filter((a) => a.can.includes('feed'));
  const feed = useMany(pub.map((a) => `/live/feed?account=${encodeURIComponent(a.id)}`));
  const inbox = useMany(accounts.filter((a) => a.can.includes('inbox')).map((a) => `/live/inbox?account=${encodeURIComponent(a.id)}`));
  const reviews = useMany(accounts.filter((a) => a.can.includes('reviews')).map((a) => `/live/reviews?account=${encodeURIComponent(a.id)}`));
  const [sheet, openPost] = usePostSheet();
  useDue(posts.data?.items);

  if (!accounts.length) return html`<${Welcome}/>`;

  const slots = (posts.data?.items || []).filter((p) => p.at && p.status !== 'draft').sort((a, b) => new Date(a.at) - new Date(b.at));
  const left = slots.filter((s) => s.status === 'scheduled' && new Date(s.at) > now);
  const messages = inbox.rows.flatMap((r) => r.data?.items || []).filter((m) => !m.done).sort((a, b) => new Date(b.at) - new Date(a.at));
  const waiting = reviews.rows.flatMap((r) => r.data?.items || []).filter((r) => !r.reply).sort((a, b) => new Date(b.at) - new Date(a.at));
  const latest = feed.rows.flatMap((r) => r.data?.items || []).sort((a, b) => new Date(b.at) - new Date(a.at));
  const broken = accounts.filter((a) => a.health !== 'ok');
  const who = (x) => accounts.find((a) => a.id === x.account);
  const stamps = feed.rows.map((r) => r.data?.fetchedAt).filter(Boolean).sort();

  return html`<section class="sky"><div class="sky-in">
    <div>
      <h1>${cap(dayLong(now))}</h1>
      <p class="lead">${posts.loading && !posts.data ? 'Φορτώνει το πρόγραμμα…' : left.length ? `${count(left.length, 'ανάρτηση περιμένει', 'αναρτήσεις περιμένουν')} την ώρα ${left.length === 1 ? 'της' : 'τους'}.` : slots.length ? 'Όλες οι σημερινές αναρτήσεις βγήκαν.' : 'Δεν έχεις κάτι στο πρόγραμμα για σήμερα.'}</p>
      <div class="agenda">${slots.map((s) => html`<${Slot} key=${s.id} s=${s} now=${now} onOpen=${openPost}/>`)}</div>
      ${!slots.length && posts.data && html`<${Btn} kind="main" i="plus" onClick=${() => compose()}>Γράψε μια ανάρτηση<//>`}
    </div>
    <${Dial} slots=${slots} now=${now} onOpen=${openPost}/>
  </div></section>
  ${broken.length > 0 && html`<div class="stack" style="gap:8px;margin-bottom:30px">${broken.map((a) => html`<a key=${a.id} class="ctx" href=${`#connect-${a.network}`} style="background:var(--warn-soft);color:var(--warn)">
    <${Bubble} a=${a} s=${34}/><span class="grow"><b>${a.name}, ${netName(a.network)}.</b> ${a.healthNote}</span><b>Σύνδεση ξανά</b></a>`)}</div>`}
  <div class="cols">
    <div class="stack" style="gap:38px">
      <section><div class="sect"><h2>Περιμένουν απάντηση</h2>${messages.length > 0 && html`<a href="#inbox">Όλα τα μηνύματα</a>`}</div>
        ${inbox.loading && !messages.length ? html`<${Wait}/>` : messages.length ? html`<ul class="lines">${messages.slice(0, 5).map((m) => html`<li key=${m.id}><button type="button" class="line" onClick=${() => go(`inbox-${m.id}`)}>
          <${Bubble} a=${{ ...m.author, network: m.network }} s=${40}/>
          <span><b>${m.author.name}</b> <span class="muted small">${m.kind === 'mention' ? 'σε ανέφερε' : 'σχολίασε'} στο ${netName(m.network)}</span><span class="clamp2">${m.text}</span></span>
          <time class="muted small" datetime=${m.at}>${ago(m.at)}</time></button></li>`)}</ul>` : html`<p class="muted">Δεν υπάρχει ανοιχτό σχόλιο ή αναφορά.</p>`}
      </section>
      <section><div class="sect"><h2>Κριτικές χωρίς απάντηση</h2>${waiting.length > 0 && html`<a href="#reviews">Όλες οι κριτικές</a>`}</div>
        ${reviews.loading && !waiting.length ? html`<${Wait}/>` : waiting.length ? html`<ul class="lines">${waiting.slice(0, 3).map((r) => html`<li key=${r.id}><a class="line" href="#reviews">
          <${NetMark} n=${r.network} s=${40}/><span><${Verdict} r=${r}/><span class="clamp2">${r.title ? html`<b>${r.title}.</b> ` : ''}${r.text}</span></span>
          <time class="muted small" datetime=${r.at}>${ago(r.at)}</time></a></li>`)}</ul>` : html`<p class="muted">Έχεις απαντήσει σε όλες.</p>`}
      </section>
    </div>
    <section><div class="sect"><h2>Τελευταία από τα δίκτυα</h2>${pub.length > 0 && html`<${Fresh} at=${stamps[0]} loading=${feed.loading} onRefresh=${feed.refresh}/>`}</div>
      <${Failures} rows=${feed.rows} accounts=${accounts}/>
      ${latest.length ? html`<ul class="lines">${latest.slice(0, 7).map((p) => html`<li key=${p.id}><button type="button" class="line" onClick=${() => openPost(p)}>
        <${Thumb} m=${p.media[0]}/>
        <span><span class="clamp2">${p.text || 'Χωρίς κείμενο'}</span><${MetricsLine} items=${p.metrics}/></span>
        <span style="display:grid;justify-items:end;gap:8px"><time class="muted small" datetime=${p.at}>${sameDay(p.at, now) ? time(p.at) : ago(p.at)}</time><${Marks} accounts=${[who(p)]}/></span></button></li>`)}</ul>`
        : feed.loading ? html`<${Wait}/>` : html`<p class="muted">Οι συνδεδεμένοι λογαριασμοί δεν έδωσαν αναρτήσεις.</p>`}
    </section>
  </div>${sheet}`;
}

function Welcome() {
  const { go } = useApp();
  return html`<section class="sky"><div class="sky-in">
    <div><h1>Φέρε τους λογαριασμούς σου σε τροχιά</h1>
      <p class="lead">Διάλεξε ένα δίκτυο και ο οδηγός θα σε πάει βήμα βήμα, από την εφαρμογή στο portal μέχρι τη σύνδεση.</p>
      <div style="display:grid;gap:8px;max-width:440px">${ORDER.map((n) => html`<button type="button" key=${n} class="slot" style="grid-template-columns:40px minmax(0,1fr) auto" onClick=${() => go(`connect-${n}`)}>
        <${NetMark} n=${n} s=${36}/><b>${netName(n)}</b><span class="small muted">Οδηγός</span></button>`)}</div></div>
    <div class="dial" aria-hidden="true"><svg class="ring" viewBox="0 0 460 460"><circle cx="230" cy="230" r="186" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="10"/><circle cx="230" cy="230" r="58" fill="var(--sun)"/></svg>
      ${ORDER.map((n, k) => { const [x, y] = at((k / ORDER.length) * 2 * Math.PI, R); return html`<span class="sat" key=${n} style=${`left:${x / 4.6}%;top:${y / 4.6}%`}><${NetMark} n=${n} s=${50}/></span>`; })}</div>
  </div></section>`;
}
