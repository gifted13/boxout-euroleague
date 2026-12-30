import { html, useMemo, useRef, useState } from '../../vendor/preact-htm.js';
import { Bubble, Btn, Empty, Fresh, Note, Seg, Thumb, Wait, toast, useApp } from '../ui.js';
import { isDemo, useApi } from '../api.js';
import { NETWORKS, netName } from '../shared/networks.js';
import { metricName } from '../shared/metrics.js';
import { ago, dayShort, isoDay, num, pad, value } from '../format.js';
import { Tiles } from './metrics.js';
import { usePostSheet } from './post.js';

export function Reports() {
  const { accounts, lens } = useApp();
  const list = accounts.filter((a) => a.can.includes('insights'));
  const a = list.find((x) => x.id === lens) || list[0];
  if (!a) return html`<${Empty} i="chart" title="Δεν υπάρχουν αναφορές ακόμη" action=${html`<a class="btn main" href="#connect">Συνδέσεις</a>`}>Σύνδεσε Google Analytics, Business Profile ή ένα κοινωνικό δίκτυο. Εδώ θα δεις τους αριθμούς που δίνει το καθένα.<//>`;
  return html`<${Report} key=${a.id} a=${a}/>`;
}

function Report({ a }) {
  const periods = NETWORKS[a.network].periods;
  const [days, setDays] = useState(periods.includes(28) ? 28 : periods[0] || 0);
  const id = encodeURIComponent(a.id);
  const stats = useApi(`/live/insights?account=${id}${days ? `&days=${days}` : ''}`);
  const feed = useApi(a.can.includes('feed') ? `/live/feed?account=${id}` : null);
  const d = stats.data;
  const empty = d && !d.tiles?.length && !d.series?.length && !d.tables?.length;
  return html`<div class="head"><h1 class="row" style="gap:14px"><${Bubble} a=${a} s=${44}/><span>${a.name}</span></h1>
      ${periods.length > 1 && html`<${Seg} label="Διάστημα" value=${days} onChange=${setDays} options=${periods.map((n) => [n, `${n} ημέρες`])}/>`}
      ${d && !empty && html`<${Btn} i="save" onClick=${() => csv(a, d, feed.data?.items)}>CSV<//>`}
      <${Fresh} from=${`Από: ${netName(a.network)}`} at=${d?.fetchedAt} loading=${stats.loading} onRefresh=${() => { stats.refresh(); feed.refresh(); }}/></div>
    ${stats.error && html`<${Note} kind="warn">${stats.error.message}${stats.error.data?.reconnect && html` <a href=${`#connect-${a.network}`} style="color:inherit;font-weight:640">Σύνδεση ξανά</a>`}<//>`}
    ${!d && !stats.error && html`<${Wait}>Ρωτάει το ${netName(a.network)}…<//>`}
    ${d?.tiles?.length > 0 && html`<${Tiles} items=${d.tiles}/>`}
    ${d?.series?.length > 0 && html`<div class="plots block">${d.series.map((s) => html`<${Plot} key=${s.key} s=${s}/>`)}</div>`}
    ${d?.tables?.map((t) => html`<section class="block" key=${t.key}><div class="sect"><h2>${t.title}</h2></div><${Table} cols=${t.columns} rows=${t.rows}/></section>`)}
    ${a.can.includes('feed') && html`<${Posts} feed=${feed} a=${a}/>`}
    ${d?.notes?.length > 0 && html`<div class="stack block" style="gap:8px;max-width:760px">${d.notes.map((n) => html`<${Note} key=${n}>${n}<//>`)}</div>`}`;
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

function Posts({ feed, a }) {
  const [sort, setSort] = useState('at');
  const [sheet, open] = usePostSheet();
  const items = feed.data?.items || [];
  const keys = [...new Set(items.flatMap((p) => (p.metrics || []).map((m) => m.key)))].slice(0, 6);
  const val = (p, k) => p.metrics?.find((m) => m.key === k)?.value;
  const rows = [...items].sort((x, y) => (sort === 'at' ? new Date(y.at) - new Date(x.at) : (Number(val(y, sort)) || -1) - (Number(val(x, sort)) || -1)));
  const Th = ({ k, children }) => html`<th scope="col" aria-sort=${sort === k ? 'descending' : undefined}><button type="button" onClick=${() => setSort(k)} title=${k}>${children}</button></th>`;
  return html`<section class="block"><div class="sect"><h2>Αναρτήσεις</h2></div>
    ${feed.error ? html`<${Note} kind="warn">${feed.error.message}<//>` : !feed.data ? html`<${Wait}/>` : !items.length ? html`<p class="muted">Το ${netName(a.network)} δεν έδωσε αναρτήσεις.</p>` : html`<div class="scroll"><table><thead><tr><${Th} k="at">Πιο πρόσφατες<//>${keys.map((k) => html`<${Th} k=${k} key=${k}>${metricName(k)}<//>`)}</tr></thead>
      <tbody>${rows.map((p) => html`<tr key=${p.id}><td><button type="button" class="postcell" onClick=${() => open(p)}><${Thumb} m=${p.media[0]}/><span><span class="clamp2">${p.text || 'Χωρίς κείμενο'}</span><span class="small muted">${ago(p.at)}</span></span></button></td>
        ${keys.map((k) => html`<td key=${k}>${num(val(p, k))}</td>`)}</tr>`)}</tbody></table></div>`}${sheet}</section>`;
}

/** The same numbers in a file. The separator and the mark at the start suit a Greek Excel. */
function csv(a, d, posts = []) {
  if (isDemo()) { toast('Στο σχέδιο δεν κατεβαίνει αρχείο. Στην εφαρμογή παίρνεις CSV για το Excel.'); return; }
  const cell = (v) => { const s = v === null || v === undefined ? '' : String(v); const safe = /^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s; return /[";\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe; };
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
  const url = URL.createObjectURL(new Blob([`\ufeff${out.map((r) => r.map(cell).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
  const now = new Date();
  const link = Object.assign(document.createElement('a'), { href: url, download: `orbit-${a.network}-${isoDay(now)}-${pad(now.getHours())}${pad(now.getMinutes())}.csv` });
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
