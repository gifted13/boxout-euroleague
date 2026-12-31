// Pieces that several screens share: filters by account and by tag, the tags
// themselves, small windows with one field.

import { html, useState } from '../../vendor/preact-htm.js';
import { Btn, Bubble, Choose, Dialog, Empty, Icon, Pop, toast, useAction, useApp } from '../ui.js';
import { netName } from '../shared/networks.js';
import { COLORS } from '../shared/board.js';
import { plain } from '../format.js';

export const accountOption = (a) => ({ id: a.id, text: a.handle || a.name, sub: netName(a.network), node: html`<${Bubble} a=${a} s=${28}/>` });
export const AccountFilter = ({ accounts, value, onChange }) => (accounts.length > 1 ? html`<${Choose} label="Λογαριασμοί" options=${accounts.map(accountOption)} value=${value} onChange=${onChange}/>` : null);

export const Dot = ({ c }) => html`<i class=${`cdot c-${c}`} aria-hidden="true"></i>`;
export function TagFilter({ value, onChange }) {
  const { board } = useApp();
  return board.tags.length ? html`<${Choose} label="Ετικέτες" options=${board.tags.map((t) => ({ id: t.id, text: t.name, node: html`<${Dot} c=${t.color}/>` }))} value=${value} onChange=${onChange}/>` : null;
}
/** Who has been given a message. There is nobody to choose from before there is a team. */
export function PeopleFilter({ value = [], onChange }) {
  const { people } = useApp();
  return people.length > 1 ? html`<${Choose} label="Ανάθεση" options=${[{ id: 'none', text: 'Χωρίς ανάθεση' }, ...people.map((p) => ({ id: p.id, text: p.name, node: html`<${Bubble} a=${p} s=${28}/>` }))]} value=${value} onChange=${onChange}/>` : null;
}
/** What somebody had before leaving is nobody's now. */
export const givenTo = (x, list, people) => !list.length || list.includes(people.some((p) => p.id === x.task?.to) ? x.task.to : 'none');
/** At the end of a row of filters, once one of them is set. */
export const Reset = ({ on, onClick }) => (on ? html`<button type="button" class="btn quiet slim" onClick=${onClick}>Καθαρισμός φίλτρων</button>` : null);

export function Tags({ ids = [] }) {
  const { board } = useApp();
  const list = board.tags.filter((t) => ids.includes(t.id));
  return list.length ? html`<span class="tags" role="group" aria-label="Ετικέτες">${list.map((t) => html`<span key=${t.id} class="tag"><${Dot} c=${t.color}/>${t.name}</span>`)}</span>` : null;
}

function TagList({ has, onToggle }) {
  const { board, keep, may } = useApp();
  const [text, setText] = useState('');
  const find = plain(text), list = board.tags.filter((t) => plain(t.name).includes(find));
  const [add, busy] = useAction(async () => {
    const t = await keep('tags', null, { name: text.trim(), color: Object.keys(COLORS)[board.tags.length % 8] });
    setText(''); onToggle(t.id, true);
  });
  const fresh = find && may('full') && !board.tags.some((t) => plain(t.name) === find);
  return html`<form class="find" onSubmit=${(e) => { e.preventDefault(); if (fresh) add(); else if (find && list.length === 1) onToggle(list[0].id, !has(list[0].id)); }}><${Icon} i="tag" s=${17}/>
      <input class="input" maxlength="40" aria-label=${may('full') ? 'Βρες ή φτιάξε ετικέτα' : 'Βρες ετικέτα'} placeholder=${may('full') ? 'Βρες ή φτιάξε ετικέτα' : 'Βρες ετικέτα'} value=${text} onInput=${(e) => setText(e.target.value)}/></form>
    <div class="opts-list">${list.map((t) => html`<label class="opt" key=${t.id}><input type="checkbox" checked=${has(t.id)} onChange=${() => onToggle(t.id, !has(t.id))}/><${Dot} c=${t.color}/><span class="grow clip">${t.name}</span></label>`)}
      ${fresh && html`<button type="button" class="opt" disabled=${busy} onClick=${add}><${Icon} i="plus" s=${18}/><span class="grow clip">Νέα ετικέτα «${text.trim()}»</span></button>`}
      ${!list.length && !fresh && html`<p class="small muted" style="padding:10px 12px">${board.tags.length ? 'Δεν βρέθηκε κάτι.' : may('full') ? 'Γράψε ένα όνομα για την πρώτη σου ετικέτα.' : 'Δεν υπάρχουν ετικέτες ακόμη.'}</p>`}</div>`;
}
/** Puts tags on something. `has` says whether it wears one already. */
export const TagPick = ({ has, onToggle, label = 'Ετικέτες', cls = 'ibtn slim', button, end }) => html`<${Pop} label=${label} title=${label} cls=${cls} end=${end} panel="choose" button=${button || html`<${Icon} i="tag" s=${19}/>`}>${() => html`<${TagList} has=${has} onToggle=${onToggle}/>`}<//>`;

const EMOJI = '😀 😂 🙂 😉 😍 🥰 😘 😎 🤩 🥳 🤔 🙃 😅 😇 🤗 😋 😮 😢 😭 😡 👍 👎 👏 🙌 🙏 💪 👋 🤝 ✌️ 👌 👉 👇 👀 ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 💯 ✨ ⭐ 🌟 🔥 ⚡ 💥 🎉 🎊 🎁 🎈 🏆 🥇 🎯 📣 📢 💡 ✅ ❌ ❗ ❓ ⚠️ 🆕 🔝 ➡️ ⬇️ 📍 📅 ⏰ ⏳ 📞 📧 💌 📸 🎥 🎬 🎵 🎧 📱 💻 🛒 🛍️ 💳 💰 💶 🚚 📦 🔑 🏠 ☀️ 🌙 🌈 🌊 🌸 🌿 🍀 🌳 ❄️ ☕ 🍷 🍽️ 🍕 🥗 🍰 🚗 ⚽ 🏀 ✈️ 🏖️ 🐶 🐱'.split(' ');
export const EmojiPick = ({ onPick }) => html`<${Pop} label="Emoji" title="Emoji" cls="ibtn slim" panel="emoji" button=${html`<${Icon} i="smile"/>`}>${() => html`<div class="faces">${EMOJI.map((e) => html`<button type="button" key=${e} onClick=${() => onPick(e)}>${e}</button>`)}</div>`}<//>`;

export const ColorPick = ({ value, onChange }) => html`<div class="colors" role="radiogroup" aria-label="Χρώμα">${Object.entries(COLORS).map(([c, name]) => html`<label key=${c} title=${name}><input type="radio" name="color" class="sr" checked=${c === value} onChange=${() => onChange(c)}/><i class=${`c-${c}`}></i><span class="sr">${name}</span></label>`)}</div>`;

/** A screen that has nothing to show before an account is connected. Only the owner can connect one. */
export function NoAccounts({ i, title, children }) {
  const { may, go } = useApp();
  return html`<${Empty} i=${i} title=${title} action=${may('owner') && html`<${Btn} kind="main" i="link" onClick=${() => go('settings/accounts')}>Σύνδεση λογαριασμού<//>`}>${children}<//>`;
}

/** A small window with a form. `save` gets what was typed, and closes it if nothing went wrong. */
export function FormWindow({ title, text, save, onClose, action = 'Αποθήκευση', ready = true, danger, children }) {
  const [run, busy] = useAction(async () => { await save(); onClose(); });
  return html`<${Dialog} label=${title} onClose=${onClose}><form onSubmit=${(e) => { e.preventDefault(); if (ready) run(); }}><h2>${title}</h2>${text && html`<p class="muted">${text}</p>`}
    ${children}
    <div class="acts">${danger}<${Btn} onClick=${onClose}>Άκυρο<//><button type="submit" class="btn main" disabled=${busy || !ready}>${busy ? 'Στέλνεται…' : action}</button></div></form><//>`;
}

/** The same rows in a file. The separator and the mark at the start suit a Greek Excel. */
export function download(name, rows, demo) {
  if (demo) { toast('Στο σχέδιο δεν κατεβαίνει αρχείο. Στην εφαρμογή παίρνεις CSV για το Excel.'); return; }
  const cell = (v) => { const s = v === null || v === undefined ? '' : String(v); const safe = /^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s; return /[";\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe; };
  const url = URL.createObjectURL(new Blob([`\ufeff${rows.map((r) => r.map(cell).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
  const d = new Date(), two = (n) => String(n).padStart(2, '0');
  const link = Object.assign(document.createElement('a'), { href: url, download: `orbit-${name}-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.csv` });
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
