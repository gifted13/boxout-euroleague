// Reports: every number as the platform sent it, under its own name. Orbit puts
// them next to each other and sorts them, and never adds or compares them.

import { html, useMemo, useRef, useState } from '../../vendor/preact-htm.js';
import { Bubble, Btn, Choose, Empty, Failures, Fresh, Head, Icon, Marks, Note, Seg, Spin, Thumb, Wait, useApp, useKept, useSaved } from '../ui.js';
import { isDemo, live, useApi, useMany } from '../api.js';
import { NETWORKS, netName } from '../shared/networks.js';
import { metricName } from '../shared/metrics.js';
import { addDays, ago, cap, count, dayLong, dayShort, time, value, when } from '../format.js';
import { Tiles } from './metrics.js';
import { AccountFilter, NoAccounts, Reset, download } from './parts.js';

export function Reports() {
  const { rest, of, byId } = useApp();
  const a = byId(rest[0]);
  if (rest[0] === 'posts') return html`<${AllPosts}/>`;
  if (a?.can.includes('insights')) return html`<${Report} key=${a.id} a=${a}/>`;
  if (!of('insights').length) return html`<${Head} title="Αναφορές"/><div class="body"><${NoAccounts} i="chart" title="Δεν υπάρχουν αναφορές ακόμη">Σύνδεσε ένα κοινωνικό δίκτυο, το Google Analytics ή το Business Profile. Εδώ θα δεις τους αριθμούς που δίνει το καθένα.<//></div>`;
  return html`<${Together}/>`;
}

/** Not every platform answers for every period. The nearest it knows is written next to its numbers. */
const daysFor = (a, days) => { const p = NETWORKS[a.network].periods; return !p.length ? 0 : p.includes(days) ? days : p.includes(28) ? 28 : p[0]; };
const statsOf = (a, days) => `/live/insights?account=${encodeURIComponent(a.id)}${daysFor(a, days) ? `&days=${daysFor(a, days)}` : ''}`;
const period = (a, days) => (daysFor(a, days) ? `τελευταίες ${daysFor(a, days)} ημέρες` : 'έως τώρα');
const Print = () => html`<button type="button" class="ibtn slim hide-s" aria-label="Εκτύπωση ή PDF" title="Εκτύπωση ή PDF" onClick=${() => window.print()}><${Icon} i="print"/></button>`;
/** Only on paper, where the buttons that say it are gone: which days, and when the platforms gave the numbers. */
const Paper = ({ about, at }) => (at ? html`<p class="paper">${[about, `${cap(dayLong(at))}, ${time(at)}`].filter(Boolean).join('. ')}</p>` : null);

/** All accounts next to each other. */
function Together() {
  const { of, accounts } = useApp();
  const [days, setDays] = useKept('reports:days', 28);
  const [only, setOnly] = useKept('reports:accounts', []);
  const list = of('insights'), shown = list.filter((a) => !only.length || only.includes(a.id));
  const { rows, loading, refresh } = useMany(shown.map((a) => statsOf(a, days)));
  const stamp = rows.map((r) => r.data?.fetchedAt).filter(Boolean).sort()[0];
  const save = () => download('accounts', [['Λογαριασμός', 'Πλατφόρμα', 'Διάστημα', 'Μέγεθος', 'Τιμή'], ...shown.flatMap((a, k) => (rows[k].data?.tiles || []).map((t) => [a.name, netName(a.network), period(a, days), t.label || metricName(t.key), t.value]))], isDemo());
  return html`<${Head} title="Όλοι οι λογαριασμοί" bar=${list.length > 1 && html`<${AccountFilter} accounts=${list} value=${only} onChange=${setOnly}/><${Reset} on=${only.length} onClick=${() => setOnly([])}/>`}>
      <${Fresh} at=${stamp} loading=${loading} onRefresh=${refresh}/><${Seg} label="Διάστημα" value=${days} onChange=${setDays} options=${[7, 28, 90].map((n) => [n, `${n} ημέρες`])}/>
      <${Btn} kind="slim hide-s" i="save" disabled=${!rows.some((r) => r.data)} onClick=${save}>CSV<//><${Print}/><//>
    <div class="body"><${Paper} at=${stamp}/><${Failures} rows=${rows} accounts=${accounts}/><div class="rcards">${shown.map((a, k) => { const d = rows[k].data; return html`<section class="panel" key=${a.id}><header class="row"><${Bubble} a=${a} s=${40}/><div class="grow"><h2 class="clip" style="font-size:18px"><a class="plain" href=${`#reports/${a.id}`}>${a.name}</a></h2><span class="small muted">${netName(a.network)}, ${period(a, days)}</span></div><a class="btn slim" href=${`#reports/${a.id}`}>Αναφορά</a></header>
      ${d ? d.tiles?.length ? html`<dl class="mini">${d.tiles.slice(0, 6).map((t) => html`<div key=${t.key} title=${t.key}><dt>${t.label || metricName(t.key)}</dt><dd class="num">${value(t.value, t.unit)}</dd></div>`)}</dl>` : html`<p class="muted small">${d.series?.length ? `Δίνει ημερήσιες τιμές, χωρίς σύνολα. Είναι στην αναφορά του.` : d.notes?.[0] || 'Δεν έδωσε αριθμούς.'}</p>` : !rows[k].error && html`<${Spin}/>`}</section>`; })}</div>
      <p class="small muted" style="margin-top:22px;max-width:70ch">Κάθε πλατφόρμα μετράει με τον δικό της τρόπο, γι' αυτό οι αριθμοί δεν προστίθενται μεταξύ τους.</p></div>`;
}

const GROUPS = [
  ['audience', 'Κοινό', ['page_follows', 'page_daily_follows_unique', 'follower_count', 'companyFollowers']],
  ['views', 'Προβολές', ['page_media_view', 'page_total_media_view_unique', 'page_views_total', 'page_video_views', 'views', 'reach', 'impressionCount', 'uniqueImpressionsCount', 'screenPageViews', 'BUSINESS_IMPRESSIONS_MOBILE_SEARCH', 'BUSINESS_IMPRESSIONS_DESKTOP_SEARCH', 'BUSINESS_IMPRESSIONS_MOBILE_MAPS', 'BUSINESS_IMPRESSIONS_DESKTOP_MAPS']],
  ['actions', 'Αλληλεπίδραση', ['page_post_engagements', 'total_interactions', 'accounts_engaged', 'clickCount', 'CALL_CLICKS', 'WEBSITE_CLICKS', 'BUSINESS_DIRECTION_REQUESTS', 'keyEvents', 'eventCount']],
];

const Plots = ({ title, list }) => html`<section class="block"><h2>${title}</h2><div class="plots">${list.map((s) => html`<${Plot} key=${s.key} s=${s}/>`)}</div></section>`;

/** One account: summary, audience, best posts, views, engagement, then everything else it gave. */
function Report({ a }) {
  const { periods } = NETWORKS[a.network];
  const [want, setDays] = useKept('reports:days', 28), days = daysFor(a, want);
  const stats = useApi(statsOf(a, days));
  const feed = useApi(a.can.includes('feed') ? live.feed([a])[0] : null);
  const d = stats.data, posts = feed.data?.items || [];
  const taken = new Set(GROUPS.flatMap(([, , keys]) => keys));
  const series = (keys) => (d?.series || []).filter((s) => (keys ? keys.includes(s.key) : !taken.has(s.key)));
  const [audience, views, actions] = GROUPS.map(([key, title, keys]) => { const list = series(keys); return list.length ? html`<${Plots} key=${key} title=${title} list=${list}/>` : null; });
  return html`<${Head} title=${html`<span class="row" style="gap:12px"><${Bubble} a=${a} s=${40}/><span class="clip">${a.name}</span></span>`}>
      <${Fresh} from=${`Από: ${netName(a.network)}`} at=${d?.fetchedAt} loading=${stats.loading} onRefresh=${() => { stats.refresh(); feed.refresh(); }}/>
      ${periods.length > 1 && html`<${Seg} label="Διάστημα" value=${days} onChange=${setDays} options=${periods.map((n) => [n, `${n} ημέρες`])}/>`}
      ${d && html`<${Btn} kind="slim hide-s" i="save" onClick=${() => csv(a, d, posts)}>CSV<//>`}<${Print}/><//>
    <div class="body"><${Paper} about=${`${netName(a.network)}, ${period(a, days)}`} at=${d?.fetchedAt}/>
      ${stats.error && html`<${Note} kind="warn">${stats.error.message}${stats.error.data?.reconnect && html` <a href=${`#connect-${a.network}`} style="color:inherit;font-weight:640">Σύνδεση ξανά</a>`}<//>`}
      ${!d && !stats.error && html`<${Wait}>Ρωτάει το ${netName(a.network)}…<//>`}
      ${d?.tiles?.length > 0 && html`<section><h2 class="sr">Σύνοψη</h2><${Tiles} items=${d.tiles}/></section>`}
      ${audience}${posts.length > 0 && html`<${Best} posts=${posts}/>`}${views}${actions}${series().length > 0 && html`<${Plots} title=${audience || views ? 'Ακόμη' : 'Ανά ημέρα'} list=${series()}/>`}
      ${d?.tables?.map((t) => html`<section class="block" key=${t.key}><h2>${t.title}</h2><${Table} cols=${t.columns} rows=${t.rows}/></section>`)}
      ${a.can.includes('feed') && html`<section class="block"><h2>Αναρτήσεις</h2>${feed.error ? html`<${Note} kind="warn">${feed.error.message}<//>` : !feed.data ? html`<${Wait}/>` : !posts.length ? html`<p class="muted">Το ${netName(a.network)} δεν έδωσε αναρτήσεις.</p>` : html`<${PostTable} posts=${posts}/>`}</section>`}
      ${d?.notes?.length > 0 && html`<div class="stack block" style="gap:8px;max-width:760px">${d.notes.map((n) => html`<${Note} key=${n}>${n}<//>`)}</div>`}</div>`;
}

/* ---------- posts and their numbers ---------- */

/* Two platforms may call the same thing by another key. They share a column
   when they share a name, and every post keeps the number its platform gave. */
const named = (posts) => { const n = new Map(); for (const p of posts) for (const m of p.metrics || []) n.set(metricName(m.key), (n.get(metricName(m.key)) || 0) + 1); return [...n].sort((x, y) => y[1] - x[1]).map(([name]) => name); };
const metric = (p, name) => p.metrics?.find((m) => metricName(m.key) === name);
const sorted = (posts, by) => [...posts].sort((x, y) => (by === 'at' ? 0 : Number(metric(y, by)?.value ?? -1) - Number(metric(x, by)?.value ?? -1)) || new Date(y.at) - new Date(x.at));

function Best({ posts }) {
  const { openPost } = useApp();
  const names = named(posts);
  const [by, setBy] = useState(() => ['Προβολές', 'Εμφανίσεις', 'Αλληλεπιδράσεις', 'Μου αρέσει'].find((n) => names.includes(n)) || names[0]);
  if (!names.length) return null;
  return html`<section class="block"><div class="row wrap" style="margin-bottom:14px"><h2 class="grow" style="margin:0">Κορυφαίες αναρτήσεις</h2><select class="input slimsel" aria-label="Κατά ποιον αριθμό" value=${by} onChange=${(e) => setBy(e.target.value)}>${names.map((n) => html`<option key=${n} value=${n}>${n}</option>`)}</select></div>
    <div class="pgrid three">${sorted(posts, by).slice(0, 3).map((p) => html`<${Card} key=${p.id} p=${p} onOpen=${() => openPost(p)}/>`)}</div></section>`;
}

const Card = ({ p, a, onOpen }) => html`<article class="ppost"><button type="button" class="opener" onClick=${onOpen}><${Thumb} m=${p.media[0]}/><span class="small muted row" style="gap:7px">${a && html`<${Marks} accounts=${[a]} s=${18}/><span class="clip">${a.handle || a.name}</span>`}<span>${ago(p.at)}</span></span><span class="clamp3">${p.text || 'Χωρίς κείμενο'}</span></button>
  <dl class="mini">${(p.metrics || []).slice(0, 6).map((m) => html`<div key=${m.key} title=${m.key}><dt>${metricName(m.key)}</dt><dd class="num">${value(m.value, m.unit)}</dd></div>`)}</dl></article>`;

function PostTable({ posts, columns, by: chosen, onBy, withAccount }) {
  const { openPost, byId } = useApp();
  const [own, setOwn] = useState('at');
  const by = chosen || own, setBy = onBy || setOwn;
  const cols = columns || named(posts).slice(0, 6);
  const head = (k, text) => html`<th scope="col" key=${k} aria-sort=${by === k ? 'descending' : undefined}><button type="button" onClick=${() => setBy(k)}>${text}</button></th>`;
  return html`<div class="scroll"><table><thead><tr>${head('at', 'Πιο πρόσφατες')}${cols.map((k) => head(k, k))}</tr></thead>
    <tbody>${sorted(posts, by).map((p) => html`<tr key=${p.id}><td><button type="button" class="postcell" onClick=${() => openPost(p)}><${Thumb} m=${p.media[0]}/><span><span class="clamp2">${p.text || 'Χωρίς κείμενο'}</span><span class="small muted row" style="gap:6px">${withAccount && html`<${Marks} accounts=${[byId(p.account)].filter(Boolean)} s=${17}/>`}${ago(p.at)}</span></span></button></td>
      ${cols.map((k) => { const m = metric(p, k); return html`<td key=${k} title=${m?.key}>${m ? value(m.value, m.unit) : '–'}</td>`; })}</tr>`)}</tbody></table></div>`;
}

/** Every post of every account, by date or by one of the numbers. */
function AllPosts() {
  const { of, accounts, byId, openPost } = useApp();
  const list = of('feed');
  const [f, setF] = useKept('reports:posts', { accounts: [], days: 0, by: 'at', columns: [] });
  const [look, setLook] = useSaved('orbit:posts', 'table');
  const { rows, loading, refresh } = useMany(live.feed(list.filter((a) => !f.accounts.length || f.accounts.includes(a.id))));
  const set = (patch) => setF({ ...f, ...patch });
  const since = f.days ? addDays(new Date(), -f.days) : null;
  const posts = rows.flatMap((r) => r.data?.items || []).filter((p) => !since || new Date(p.at) >= since);
  const names = named(posts), columns = f.columns.length ? names.filter((n) => f.columns.includes(n)) : names.slice(0, 5);
  const by = names.includes(f.by) ? f.by : 'at';
  const stamp = rows.map((r) => r.data?.fetchedAt).filter(Boolean).sort()[0];
  const save = () => download('posts', [['Ημερομηνία', 'Πλατφόρμα', 'Λογαριασμός', 'Κείμενο', 'Σύνδεσμος', ...names], ...sorted(posts, by).map((p) => [when(p.at), netName(p.network), byId(p.account)?.name, p.text, p.url, ...names.map((n) => metric(p, n)?.value)])], isDemo());
  if (!list.length) return html`<${Head} title="Αναρτήσεις"/><div class="body"><${NoAccounts} i="chart" title="Καμία ανάρτηση ακόμη">Σύνδεσε ένα κοινωνικό δίκτυο και θα δεις τις αναρτήσεις του με τους αριθμούς τους.<//></div>`;
  return html`<${Head} title="Αναρτήσεις" bar=${html`<${AccountFilter} accounts=${list} value=${f.accounts} onChange=${(v) => set({ accounts: v })}/>
        <select class="input slimsel" aria-label="Διάστημα" value=${f.days} onChange=${(e) => set({ days: Number(e.target.value) })}><option value="0">Όλες οι ημέρες</option>${[7, 30, 90].map((n) => html`<option key=${n} value=${n}>Τελευταίες ${n} ημέρες</option>`)}</select>
        <select class="input slimsel" aria-label="Σειρά" value=${by} onChange=${(e) => set({ by: e.target.value })}><option value="at">Πιο πρόσφατες πρώτα</option>${names.map((n) => html`<option key=${n} value=${n}>Κατά: ${n}</option>`)}</select>
        ${look === 'table' && html`<${Choose} label="Αριθμοί" options=${names.map((n) => ({ id: n, text: n }))} value=${f.columns} onChange=${(v) => set({ columns: v })}/>`}
        <${Reset} on=${f.accounts.length || f.days || f.columns.length} onClick=${() => set({ accounts: [], days: 0, columns: [] })}/><span class="grow"></span><span class="small muted">${loading ? '' : count(posts.length, 'ανάρτηση', 'αναρτήσεις')}</span>`}>
      <${Fresh} at=${stamp} loading=${loading} onRefresh=${refresh}/><${Seg} label="Εμφάνιση" value=${look} onChange=${setLook} options=${[['table', 'Λίστα'], ['cards', 'Κάρτες']]}/>
      <${Btn} kind="slim hide-s" i="save" disabled=${!posts.length} onClick=${save}>CSV<//><${Print}/><//>
    <div class="body"><${Paper} about=${f.days ? `Τελευταίες ${f.days} ημέρες` : 'Όλες οι ημέρες'} at=${stamp}/><${Failures} rows=${rows} accounts=${accounts}/>
      ${!posts.length ? loading ? html`<${Wait}>Ρωτάει τις πλατφόρμες…<//>` : html`<${Empty} i="chart" title="Καμία ανάρτηση εδώ">Οι λογαριασμοί που διάλεξες δεν έδωσαν αναρτήσεις για αυτό το διάστημα.<//>`
        : look === 'table' ? html`<${PostTable} posts=${posts} columns=${columns} by=${by} onBy=${(v) => set({ by: v })} withAccount/>` : html`<div class="pgrid">${sorted(posts, by).map((p) => html`<${Card} key=${p.id} p=${p} a=${byId(p.account)} onOpen=${() => openPost(p)}/>`)}</div>`}</div>`;
}

/* One measure, one line. The points are the platform's own daily values. */
function Plot({ s }) {
  const [k, setK] = useState(null);
  const [table, setTable] = useState(false);
  const box = useRef(null);
  const W = 1000, H = 196, B = 26, T = 8;
  const pts = s.points;
  const g = useMemo(() => {
    const max = Math.max(...pts.map((p) => Number(p[1]) || 0), 1);
    const raw = max / 3, mag = 10 ** Math.floor(Math.log10(raw));
    const step = Math.max(s.unit ? 0 : 1, [1, 2, 2.5, 5, 10].map((m) => m * mag).find((v) => v >= raw && (s.unit || v % 1 === 0 || v >= 1)) || mag * 10);
    const top = Math.ceil(max / step) * step;
    const x = (i) => (pts.length < 2 ? W / 2 : (i / (pts.length - 1)) * W);
    const y = (v) => T + (1 - (Number(v) || 0) / top) * (H - B - T);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[1]).toFixed(1)}`).join('');
    return { x, y, line, ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step), area: `${line}L${x(pts.length - 1).toFixed(1)} ${H - B}L${x(0).toFixed(1)} ${H - B}Z` };
  }, [s]);
  const side = Math.max(5.5, ...g.ticks.map((t) => value(t, s.unit).length)); // room for the numbers on the left, in digits
  const move = (e) => { const r = box.current.getBoundingClientRect(); setK(Math.max(0, Math.min(pts.length - 1, Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1))))); };
  const marks = pts.length < 3 ? pts.map((_, i) => i) : [0, Math.round((pts.length - 1) / 2), pts.length - 1];
  const name = s.label || metricName(s.key);
  return html`<figure class="plot"><figcaption class="row"><h3 class="grow" title=${s.key} style="margin:0">${name}</h3><button type="button" class="btn quiet slim" aria-pressed=${String(table)} onClick=${() => setTable(!table)}>${table ? 'Γράφημα' : 'Πίνακας'}</button></figcaption>
    ${table ? html`<div class="scroll" style="max-height:230px;overflow-y:auto"><table><thead><tr><th scope="col">Ημέρα</th><th scope="col">${name}</th></tr></thead><tbody>${[...pts].reverse().map((p) => html`<tr key=${p[0]}><td>${dayShort(p[0])}</td><td>${value(p[1], s.unit)}</td></tr>`)}</tbody></table></div>`
      : html`<div class="area" style=${`margin-left:${side}ch`}><svg ref=${box} viewBox=${`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" tabindex="0" aria-label=${`${name}, ${pts.length} ημέρες. Με τα βελάκια διαβάζεις κάθε ημέρα.`}
        onPointerMove=${move} onPointerDown=${move} onPointerLeave=${() => setK(null)} onBlur=${() => setK(null)}
        onKeyDown=${(e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); setK((v) => Math.max(0, Math.min(pts.length - 1, (v ?? (d > 0 ? -1 : pts.length)) + d))); } }}>
        ${g.ticks.map((t) => html`<g key=${t}><line class=${t ? 'grid' : 'base'} x1="0" x2=${W} y1=${g.y(t)} y2=${g.y(t)} vector-effect="non-scaling-stroke"/></g>`)}
        <path class="ar" d=${g.area}/><path class="ln" d=${g.line} vector-effect="non-scaling-stroke"/>
        ${k !== null && html`<line class="hair" x1=${g.x(k)} x2=${g.x(k)} y1=${T} y2=${H - B} vector-effect="non-scaling-stroke"/>`}</svg>
        ${g.ticks.map((t) => html`<span key=${t} class="ax num" style=${`right:calc(100% + 9px);top:${g.y(t)}px;transform:translateY(-50%)`}>${value(t, s.unit)}</span>`)}
        ${marks.map((i) => html`<span key=${i} class="ax num" style=${`left:${(g.x(i) / W) * 100}%;top:${H - B + 5}px;transform:translateX(${pts.length < 2 ? '-50%' : i === 0 ? '0' : i === pts.length - 1 ? '-100%' : '-50%'})`}>${dayShort(pts[i][0])}</span>`)}
        ${k !== null && html`<span class="dotp" style=${`left:${(g.x(k) / W) * 100}%;top:${g.y(pts[k][1])}px`}></span>
          <span class="tip" role="status" style=${`left:${(g.x(k) / W) * 100}%;transform:translateX(${k > pts.length * 0.7 ? 'calc(-100% - 12px)' : '12px'})`}><b class="num">${value(pts[k][1], s.unit)}</b>${dayShort(pts[k][0])}</span>`}</div>`}
  </figure>`;
}

const Table = ({ cols, rows }) => html`<div class="scroll"><table><thead><tr>${cols.map((c) => html`<th scope="col" key=${c.key} title=${c.key}>${c.label || metricName(c.key)}</th>`)}</tr></thead>
  <tbody>${rows.map((r, i) => html`<tr key=${i}>${cols.map((c, j) => html`<td key=${c.key}>${j ? value(r[j], c.unit) : html`<span class="clip" style="display:block;max-width:44ch">${r[j]}</span>`}</td>`)}</tr>`)}</tbody></table></div>`;

/** The same report in a file. */
function csv(a, d, posts = []) {
  const out = [[a.name, netName(a.network)], ['Από την πλατφόρμα στις', d.fetchedAt], []];
  for (const t of d.tiles || []) out.push([t.label || metricName(t.key), t.key, t.value]);
  if (d.series?.length) {
    const dates = [...new Set(d.series.flatMap((s) => s.points.map((p) => p[0])))].sort();
    out.push([], ['Ημέρα', ...d.series.map((s) => s.label || metricName(s.key))]);
    for (const x of dates) out.push([x, ...d.series.map((s) => s.points.find((p) => p[0] === x)?.[1])]);
  }
  for (const t of d.tables || []) { out.push([], [t.title], t.columns.map((c) => c.label || metricName(c.key))); for (const r of t.rows) out.push(r); }
  if (posts.length) {
    const keys = [...new Set(posts.flatMap((p) => (p.metrics || []).map((m) => m.key)))];
    out.push([], ['Αναρτήσεις'], ['Ημερομηνία', 'Κείμενο', 'Σύνδεσμος', ...keys.map(metricName)]);
    for (const p of posts) out.push([p.at, p.text, p.url, ...keys.map((k) => p.metrics?.find((m) => m.key === k)?.value)]);
  }
  download(a.network, out, isDemo());
}
