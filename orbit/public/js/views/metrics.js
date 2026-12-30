import { html } from '../../vendor/preact-htm.js';
import { metricName } from '../shared/metrics.js';
import { value } from '../format.js';

/** Numbers exactly as the platform sent them, each with its own name. */
export const MetricsLine = ({ items = [], max = 4 }) => (items.length ? html`<span class="row wrap small muted" style="gap:2px 14px;margin-top:3px">
  ${items.slice(0, max).map((m) => html`<span key=${m.key} title=${m.key}><b class="num" style="color:var(--ink)">${value(m.value, m.unit)}</b> ${metricName(m.key).toLowerCase()}</span>`)}</span>` : null);

export const Tiles = ({ items }) => html`<dl class="tiles">${items.map((m) => html`<div class="tile" key=${m.key} title=${m.key}><dt>${m.label || metricName(m.key)}</dt><dd>${value(m.value, m.unit)}</dd>${m.note && html`<small>${m.note}</small>`}</div>`)}</dl>`;
