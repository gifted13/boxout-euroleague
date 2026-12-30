// Dates and numbers, in Greek and in the browser's own time zone.

const L = 'el-GR';
const nf = new Intl.NumberFormat(L);
const nf1 = new Intl.NumberFormat(L, { maximumFractionDigits: 1 });
const F = (o) => { const f = new Intl.DateTimeFormat(L, o); return (d) => f.format(new Date(d)); };

export const time = F({ hour: '2-digit', minute: '2-digit', hour12: false });
export const dayLong = F({ weekday: 'long', day: 'numeric', month: 'long' });
export const dayShort = F({ day: 'numeric', month: 'short' });
export const weekday = F({ weekday: 'short' });
const monthName = F({ month: 'long', year: 'numeric' });

// In the nominative: "Δεκέμβριος 2026", not "Δεκεμβρίου 2026".
export const month = (d) => { const s = monthName(d); return s[0].toUpperCase() + s.slice(1); };
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export const num = (v) => (v === null || v === undefined || v === '' ? '–' : typeof v === 'number' || /^-?\d+(\.\d+)?$/.test(v) ? nf.format(Number(v)) : String(v));

/** Shown in the unit the platform names; nothing is worked out here. */
export function value(v, unit) {
  if (v === null || v === undefined || v === '') return '–';
  if (unit === 'percent') return `${nf1.format(Number(v) * 100)}%`;
  if (unit === 'seconds') {
    const s = Math.round(Number(v));
    return s < 60 ? `${s} δευτ.` : `${Math.floor(s / 60)} λ. ${s % 60 ? `${s % 60} δευτ.` : ''}`.trim();
  }
  return num(v);
}

export const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const sameDay = (a, b) => startOfDay(a).getTime() === startOfDay(b).getTime();
export const startOfWeek = (d) => { const x = startOfDay(d); return addDays(x, -((x.getDay() + 6) % 7)); };
export const pad = (n) => String(n).padStart(2, '0');
export const isoDay = (d) => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };

export function dayName(d, now = new Date()) {
  if (sameDay(d, now)) return 'Σήμερα';
  if (sameDay(d, addDays(now, 1))) return 'Αύριο';
  if (sameDay(d, addDays(now, -1))) return 'Χθες';
  return cap(dayLong(d));
}

export const when = (d, now = new Date()) => `${dayName(d, now)}, ${time(d)}`;

export function ago(d, now = Date.now()) {
  const m = Math.floor((now - new Date(d).getTime()) / 6e4);
  if (m < 1) return 'μόλις τώρα';
  if (m < 60) return `${m} λ.`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} ώ.`;
  if (sameDay(d, addDays(new Date(now), -1))) return 'χθες';
  const x = new Date(d);
  return x.getFullYear() === new Date(now).getFullYear() ? dayShort(x) : `${dayShort(x)} ${x.getFullYear()}`;
}

/** "1 ώρα και 20 λεπτά" until a moment. */
export function until(d, now = Date.now()) {
  const m = Math.max(0, Math.round((new Date(d).getTime() - now) / 6e4));
  const h = Math.floor(m / 60), r = m % 60;
  const hs = h ? `${h} ${h === 1 ? 'ώρα' : 'ώρες'}` : '';
  const ms = r || !h ? `${r} ${r === 1 ? 'λεπτό' : 'λεπτά'}` : '';
  return [hs, ms].filter(Boolean).join(' και ');
}

export const size = (b) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${nf1.format(b / 1024 / 1024)} MB`);
export const count = (n, one, many) => `${nf.format(n)} ${n === 1 ? one : many}`;
export const clock = (s) => `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}`;
