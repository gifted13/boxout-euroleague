import { Problem } from '../problem.mjs';
import { iso } from '../http.mjs';
import { authorizeUrl, call, exchange, pages, refresh } from './google.mjs';

const ACCOUNTS = 'https://mybusinessaccountmanagement.googleapis.com/v1/accounts';
const INFO = 'https://mybusinessbusinessinformation.googleapis.com/v1';
const PERFORMANCE = 'https://businessprofileperformance.googleapis.com/v1';
const REVIEWS = 'https://businessprofilereviews.googleapis.com/v1alpha';
// Posts, and the reviews of projects that have not opened the new API yet.
const V4 = 'https://mybusiness.googleapis.com/v4';
const place = (ctx) => `locations/${ctx.account.remote.id}`;
const long = (ctx) => `${ctx.account.remote.account}/${place(ctx)}`;
const address = (a) => [a?.addressLines?.[0], a?.locality].filter(Boolean).join(', ');

async function candidates({ app, tokens }) {
  const ctx = { app, token: async () => tokens.access };
  const list = [], seen = new Set();
  for (const a of await pages(ctx, ACCOUNTS, { pageSize: 20 }, 'accounts')) {
    for (const l of await pages(ctx, `${INFO}/${a.name}/locations`, { readMask: 'name,title,storefrontAddress,metadata', pageSize: 100 }, 'locations')) {
      const id = l.name.split('/').pop();
      if (seen.has(id)) continue;
      seen.add(id);
      const off = l.metadata?.hasVoiceOfMerchant === false ? 'Δεν έχει επαληθευτεί στην Google' : undefined;
      list.push({ tokens, off, account: { network: 'gbp', kind: 'location', name: l.title, detail: address(l.storefrontAddress) || undefined, remote: { id, account: a.name }, app: 'google', can: ['publish', 'reviews', 'feed', 'insights'] } });
    }
  }
  return { list, note: list.length ? undefined : 'Αυτός ο λογαριασμός Google δεν διαχειρίζεται κάποιο Business Profile.' };
}
async function check(ctx) {
  const l = await call(ctx, `${INFO}/${place(ctx)}`, { query: { readMask: 'name,title,storefrontAddress' } });
  return { name: l.title, detail: address(l.storefrontAddress) || undefined };
}

/* ---------- posts ---------- */

async function publish(ctx, { text, media, options }, commit) {
  const button = options.button ? { callToAction: { actionType: options.button, ...(options.button !== 'CALL' && { url: options.link }) } } : {};
  const p = await commit(() => call(ctx, `${V4}/${long(ctx)}/localPosts`, { method: 'POST', timeout: 60_000, json: { languageCode: 'el', summary: text, topicType: 'STANDARD', ...button, ...(media.length && { media: media.slice(0, 1).map((m) => ({ mediaFormat: 'PHOTO', sourceUrl: m.url })) }) } }));
  if (p.state === 'REJECTED') throw new Problem('Η Google απέρριψε την ανάρτηση επειδή δεν ταιριάζει με τους κανόνες της.', 424);
  return { remoteId: p.name, url: p.searchUrl };
}

async function feed(ctx) {
  const r = await call(ctx, `${V4}/${long(ctx)}/localPosts`, { query: { pageSize: 20 } });
  return (r.localPosts || []).filter((p) => p.state !== 'REJECTED').map((p) => ({ remoteId: p.name, at: iso(p.createTime), text: p.summary || p.event?.title || '', url: p.searchUrl, metrics: [],
    media: (p.media || []).map((m) => (m.mediaFormat === 'VIDEO' ? { type: 'video', poster: m.thumbnailUrl, thumb: m.thumbnailUrl, url: m.googleUrl } : { type: 'image', url: m.googleUrl, thumb: m.thumbnailUrl || m.googleUrl })) }));
}

/* ---------- reviews ---------- */

const STARS = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
const STATE = { PENDING: 'pending', REJECTED: 'rejected' };
const review = (r) => ({
  id: `gb-${r.reviewId || r.name.split('/').pop()}`, target: r.name, at: iso(r.updateTime || r.createTime), author: r.reviewer?.displayName || 'Χρήστης της Google', avatar: r.reviewer?.profilePhotoUri || r.reviewer?.profilePhotoUrl,
  stars: STARS[r.starRating] || r.starRating, text: r.comment || '',
  reply: r.reviewReply?.comment ? { text: r.reviewReply.comment, at: iso(r.reviewReply.updateTime), state: STATE[r.reviewReply.reviewReplyState] || 'published' } : null,
});

async function reviews(ctx) {
  try {
    const [sum, r] = await Promise.all([call(ctx, `${REVIEWS}/${place(ctx)}/reviewSummary`), call(ctx, `${REVIEWS}/${place(ctx)}/reviews`, { query: { pageSize: 50 } })]);
    return { summary: { average: sum.averageRating ?? null, count: sum.reviewCount }, items: (r.reviews || []).map(review) };
  } catch (e) {
    if (!e.off && !e.missing) throw e;
    const r = await call(ctx, `${V4}/${long(ctx)}/reviews`, { query: { pageSize: 50, orderBy: 'updateTime desc' } }).catch(() => { throw e; });
    return { summary: { average: r.averageRating ?? null, count: r.totalReviewCount }, items: (r.reviews || []).map(review) };
  }
}
async function answer(ctx, { target, text }) {
  const old = target.startsWith('accounts/');
  const r = await call(ctx, `${old ? V4 : REVIEWS}/${target}/reply`, { method: old ? 'PUT' : 'PATCH', json: { comment: text } });
  // Google reads every reply before it shows it, and says what it decided later.
  return { text: r.comment, state: STATE[r.reviewReplyState] || (old ? 'published' : 'pending') };
}
const unanswer = (ctx, { target }) => call(ctx, `${target.startsWith('accounts/') ? V4 : REVIEWS}/${target}/reply`, { method: 'DELETE' });

/* ---------- numbers ---------- */

const DAILY = ['BUSINESS_IMPRESSIONS_MOBILE_MAPS', 'BUSINESS_IMPRESSIONS_MOBILE_SEARCH', 'BUSINESS_IMPRESSIONS_DESKTOP_MAPS', 'BUSINESS_IMPRESSIONS_DESKTOP_SEARCH', 'BUSINESS_DIRECTION_REQUESTS', 'CALL_CLICKS', 'WEBSITE_CLICKS'];

async function insights(ctx, { days }) {
  const from = new Date(Date.now() - days * 864e5), to = new Date(Date.now() - 864e5);
  const part = (name, d) => ({ [`dailyRange.${name}.year`]: d.getUTCFullYear(), [`dailyRange.${name}.month`]: d.getUTCMonth() + 1, [`dailyRange.${name}.day`]: d.getUTCDate() });
  const r = await call(ctx, `${PERFORMANCE}/${place(ctx)}:fetchMultiDailyMetricsTimeSeries`, { query: { dailyMetrics: DAILY, ...part('startDate', from), ...part('endDate', to) } });
  const all = (r.multiDailyMetricTimeSeries || []).flatMap((m) => m.dailyMetricTimeSeries || []);
  const pad = (n) => String(n).padStart(2, '0');
  // Google leaves a zero out, and it also leaves out the last days until they are ready.
  const last = Math.max(-1, ...all.map((s) => (s.timeSeries?.datedValues || []).findLastIndex((v) => v.value !== undefined)));
  return {
    tiles: [], notes: ['Το Business Profile δίνει ημερήσιες τιμές, χωρίς σύνολο περιόδου. Οι τελευταίες ημέρες συμπληρώνονται αργότερα.'],
    series: last < 0 ? [] : all.map((s) => ({ key: s.dailyMetric, points: (s.timeSeries?.datedValues || []).slice(0, last + 1).map((v) => [`${v.date.year}-${pad(v.date.month)}-${pad(v.date.day)}`, Number(v.value || 0)]) })),
  };
}

export default { app: 'google', pkce: true, authorizeUrl, exchange, refresh, candidates, check, publish, feed, reviews, answer, unanswer, insights };
