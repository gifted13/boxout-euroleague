// The queue of an account: the hours of the week at which it posts, and which
// post takes which hour. The browser and the functions read the same file.

export const QUEUE = { times: 10, posts: 50 };

const DAY = 864e5;
const clocks = new Map();
const clock = (zone) => {
  if (!clocks.has(zone)) clocks.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  return clocks.get(zone);
};
export const isZone = (zone) => { try { clock(zone); return true; } catch { return false; } };

/** What a clock on the wall shows there at that moment, written as if it were UTC. */
export function wall(zone, ms) {
  const p = Object.fromEntries(clock(zone).formatToParts(ms).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
/** The moment at which the clock there shows this. An hour that the summer change skips moves one hour later. */
export function moment(zone, shown) {
  let ms = shown - (wall(zone, shown) - shown);
  ms = shown - (wall(zone, ms) - ms);
  return ms;
}
export const weekdayOf = (shown) => new Date(shown).getUTCDay() || 7; // Monday is 1

export const hasTimes = (q) => Object.values(q?.times || {}).some((t) => t.length);

/** The next hours of a queue after a moment, as many as asked. */
export function slots(q, after, count) {
  const out = [];
  if (!hasTimes(q) || count < 1) return out;
  const today = Math.floor(wall(q.zone, after) / DAY) * DAY;
  for (let d = 0; out.length < count && d < 7 * 60; d += 1) {
    const day = today + d * DAY;
    for (const minutes of q.times[weekdayOf(day)] || []) {
      const ms = moment(q.zone, day + minutes * 60_000);
      if (ms > after && ms !== out.at(-1) && out.length < count) out.push(ms);
    }
  }
  return out;
}
