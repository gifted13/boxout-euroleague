import { firstUrl } from '../../public/js/shared/networks.js';
import { Problem } from '../problem.mjs';
import { iso, metrics, poll } from '../http.mjs';
import { VERSION, graph, sendFile, authorizeUrl, candidates, check, exchange } from './meta.mjs';

const VIDEO = `https://graph-video.facebook.com/${VERSION}`;
const id = (ctx) => ctx.account.remote.id;
const person = (from) => ({ name: from?.name || 'Χρήστης του Facebook', avatar: from?.picture?.data?.url });

/* ---------- publishing ---------- */

async function publish(ctx, { text, media, options }, commit) {
  const video = media[0]?.type === 'video' ? media[0] : null;
  if (video) return options.format === 'reel' ? reel(ctx, text, video, commit) : film(ctx, text, video, commit);
  const photos = [];
  for (const m of media) {
    const f = new FormData();
    f.set('source', m.blob, 'photo.jpg');
    f.set('published', 'false');
    if (m.alt) f.set('alt_text_custom', m.alt);
    photos.push((await graph(ctx, `/${id(ctx)}/photos`, { method: 'POST', multipart: f, timeout: 90_000 })).id);
  }
  const form = photos.length ? { message: text || undefined, attached_media: JSON.stringify(photos.map((media_fbid) => ({ media_fbid }))) } : { message: text, link: firstUrl(text) || undefined };
  const post = await commit(() => graph(ctx, `/${id(ctx)}/feed`, { method: 'POST', form, timeout: 60_000 }));
  const seen = await graph(ctx, `/${post.id}`, { query: { fields: 'permalink_url' } }).catch(() => ({}));
  return { remoteId: post.id, url: seen.permalink_url || `https://www.facebook.com/${post.id}` };
}

async function film(ctx, text, video, commit) {
  const at = `/${id(ctx)}/videos`;
  const send = (form, multipart) => graph(ctx, at, { method: 'POST', form, multipart, base: VIDEO, timeout: 3 * 60_000 });
  const s = await send({ upload_phase: 'start', file_size: video.blob.size });
  let { start_offset: from, end_offset: to } = s;
  for (let k = 0; from !== to; k += 1) {
    if (k > 4000) throw new Problem('Το Facebook δεν ολοκλήρωσε την παραλαβή του βίντεο.', 502, { retry: true });
    const f = new FormData();
    f.set('upload_phase', 'transfer'); f.set('upload_session_id', s.upload_session_id); f.set('start_offset', from);
    f.set('video_file_chunk', video.blob.slice(Number(from), Number(to)), 'chunk');
    ({ start_offset: from, end_offset: to } = await send(null, f));
  }
  await commit(() => send({ upload_phase: 'finish', upload_session_id: s.upload_session_id, description: text || undefined }));
  return shown(ctx, s.video_id);
}

async function reel(ctx, text, video, commit) {
  const at = `/${id(ctx)}/video_reels`;
  const s = await graph(ctx, at, { method: 'POST', form: { upload_phase: 'start' } });
  await sendFile(ctx, s.upload_url, video.blob);
  await commit(() => graph(ctx, at, { method: 'POST', form: { upload_phase: 'finish', video_id: s.video_id, video_state: 'PUBLISHED', description: text || undefined }, timeout: 60_000 }));
  return shown(ctx, s.video_id);
}

/** Facebook accepts a video first and processes it after. */
async function shown(ctx, video) {
  const v = await poll(6000, 4 * 60_000, async () => {
    const r = await graph(ctx, `/${video}`, { query: { fields: 'status,permalink_url,post_id' } }).catch(() => null);
    const s = r?.status;
    if (s?.video_status === 'error') throw new Problem(`Το Facebook δεν μπόρεσε να επεξεργαστεί το βίντεο. ${[s.processing_phase, s.uploading_phase, s.publishing_phase].flatMap((p) => p?.errors || (p?.error ? [p.error] : []))[0]?.message || ''}`.trim(), 424);
    return r && (s?.video_status === 'ready' || s?.publishing_phase?.status === 'complete') ? r : null;
  });
  const link = v?.permalink_url;
  return { remoteId: v?.post_id ? (String(v.post_id).includes('_') ? v.post_id : `${id(ctx)}_${v.post_id}`) : `${id(ctx)}_${video}`, url: link ? new URL(link, 'https://www.facebook.com').href : `https://www.facebook.com/${id(ctx)}/videos/${video}`,
    note: v ? undefined : 'Το Facebook επεξεργάζεται ακόμη το βίντεο. Θα εμφανιστεί μόλις τελειώσει.' };
}

/** The first comment under a post of the page itself. */
const comment = (ctx, { remoteId, text }) => graph(ctx, `/${remoteId}/comments`, { method: 'POST', form: { message: text } });

/* ---------- reading ---------- */

const pictures = (p) => {
  const a = p.attachments?.data?.[0];
  const all = a?.subattachments?.data?.length ? a.subattachments.data : a ? [a] : [];
  const list = all.map((x) => { const i = x.media?.image, video = /video/.test(`${x.media_type || ''} ${x.type || ''}`); return i && { type: video ? 'video' : 'image', thumb: i.src, ...(!video && { url: i.src }), w: i.width, h: i.height }; }).filter(Boolean);
  return list.length ? list : p.full_picture ? [{ type: 'image', thumb: p.full_picture, url: p.full_picture }] : [];
};

async function feed(ctx) {
  const base = 'id,message,story,created_time,permalink_url,full_picture,shares,attachments{media_type,type,media,subattachments{media_type,type,media}},comments.limit(0).summary(total_count),reactions.limit(0).summary(total_count)';
  const ask = (fields) => graph(ctx, `/${id(ctx)}/published_posts`, { query: { fields, limit: 25 } });
  // If one of the insight names is ever retired, the posts still come.
  const r = await ask(`${base},insights.metric(post_media_view,post_total_media_view_unique)`).catch((e) => { if (e.dead || e.status === 429 || e.status >= 500) throw e; return ask(base); });
  return (r.data || []).map((p) => {
    const seen = Object.fromEntries((p.insights?.data || []).map((m) => [m.name, m.values?.[0]?.value]));
    return { remoteId: p.id, at: iso(p.created_time), text: p.message || p.story || '', media: pictures(p), url: p.permalink_url,
      metrics: metrics({ ...seen, reactions: p.reactions?.summary?.total_count, comments: p.comments?.summary?.total_count, shares: p.shares?.count }) };
  });
}

async function inbox(ctx) {
  const who = 'from{id,name,picture{url}}';
  const fields = `id,message,permalink_url,full_picture,comments.order(reverse_chronological).limit(25){id,message,created_time,permalink_url,can_comment,can_like,can_hide,can_remove,user_likes,is_hidden,attachment{media,type},${who},comments.order(chronological).limit(15){id,message,created_time,${who}}}`;
  const ask = (limit) => graph(ctx, `/${id(ctx)}/published_posts`, { query: { limit, fields } });
  // A busy page can be more than Facebook sends at once.
  const r = await ask(20).catch((e) => { if (e.code !== 1) throw e; return ask(6); });
  return (r.data || []).flatMap((p) => (p.comments?.data || []).filter((c) => c.from?.id !== id(ctx)).map((c) => ({
    id: `fb-${c.id}`, target: c.id, kind: 'comment', at: iso(c.created_time), author: person(c.from), text: c.message || '', url: c.permalink_url || p.permalink_url,
    media: c.attachment?.media?.image ? [{ type: 'image', thumb: c.attachment.media.image.src }] : [],
    parent: { text: p.message || '', url: p.permalink_url, media: p.full_picture ? { type: 'image', thumb: p.full_picture } : null },
    replies: (c.comments?.data || []).map((x) => ({ id: x.id, text: x.message || '', at: iso(x.created_time), mine: x.from?.id === id(ctx), author: person(x.from) })),
    canReply: c.can_comment !== false, ...(c.can_comment === false && { noReply: 'Το Facebook δεν επιτρέπει απάντηση σε αυτό το σχόλιο.' }),
    acts: [c.can_like !== false && 'like', c.can_hide && 'hide', c.can_remove && 'delete'].filter(Boolean), liked: Boolean(c.user_likes), hidden: Boolean(c.is_hidden),
  })));
}

const reply = async (ctx, { target, text }) => ({ id: (await graph(ctx, `/${target}/comments`, { method: 'POST', form: { message: text } })).id });
const act = (ctx, { target, act: what, on }) => (what === 'delete' ? graph(ctx, `/${target}`, { method: 'DELETE' })
  : what === 'like' ? graph(ctx, `/${target}/likes`, { method: on ? 'POST' : 'DELETE' }) : graph(ctx, `/${target}`, { method: 'POST', form: { is_hidden: on } }));

/** Facebook has recommendations, positive or negative. Old ones may also carry stars. */
async function reviews(ctx) {
  const [page, r] = await Promise.all([
    graph(ctx, `/${id(ctx)}`, { query: { fields: 'overall_star_rating,rating_count' } }).catch(() => ({})),
    graph(ctx, `/${id(ctx)}/ratings`, { query: { limit: 50, fields: 'created_time,recommendation_type,has_rating,rating,has_review,review_text,reviewer{id,name,picture{url}},open_graph_story{id,comments.limit(10){id,message,created_time,from{id}}}' } }),
  ]);
  return {
    summary: page.overall_star_rating ? { average: page.overall_star_rating, count: page.rating_count } : { average: null, note: 'Το Facebook δίνει συστάσεις, όχι αστέρια.' },
    items: (r.data || []).map((x) => {
      const story = x.open_graph_story?.id;
      const mine = (x.open_graph_story?.comments?.data || []).find((c) => c.from?.id === id(ctx));
      return { id: `fb-${story || Date.parse(x.created_time)}`, target: story, at: iso(x.created_time), author: x.reviewer?.name || 'Χρήστης του Facebook', avatar: x.reviewer?.picture?.data?.url,
        ...(x.has_rating && x.rating ? { stars: x.rating } : { recommends: x.recommendation_type === 'positive' }), text: x.review_text || '',
        reply: mine ? { id: mine.id, text: mine.message, at: iso(mine.created_time), state: 'published' } : null };
    }),
  };
}
async function answer(ctx, { target, reply: old, text }) {
  if (old) { await graph(ctx, `/${old}`, { method: 'POST', form: { message: text } }); return { id: old, state: 'published' }; }
  if (!target) throw new Problem('Το Facebook δεν επιτρέπει απάντηση σε αυτή τη σύσταση.', 422);
  return { id: (await graph(ctx, `/${target}/comments`, { method: 'POST', form: { message: text } })).id, state: 'published' };
}
const unanswer = (ctx, { reply: id }) => graph(ctx, `/${id}`, { method: 'DELETE' });

const NAMES = ['page_media_view', 'page_total_media_view_unique', 'page_post_engagements', 'page_views_total', 'page_video_views'];

async function insights(ctx, { days }) {
  const period = days === 7 ? 'week' : 'days_28';
  const now = Math.floor(Date.now() / 1000);
  // Each number is asked for on its own: one retired name must not hide the rest.
  const ask = (metric, query) => graph(ctx, `/${id(ctx)}/insights`, { query: { metric, ...query } }).then((r) => r.data?.[0]?.values || [], (e) => { if (e.dead || e.status === 429) throw e; return null; });
  const [page, totals, daily, follows] = await Promise.all([
    graph(ctx, `/${id(ctx)}`, { query: { fields: 'followers_count,fan_count' } }),
    Promise.all(NAMES.map((m) => ask(m, { period }))),
    Promise.all(NAMES.slice(0, 3).map((m) => ask(m, { period: 'day', since: now - days * 86400, until: now }))),
    ask('page_follows', { period: 'day', since: now - days * 86400, until: now }),
  ]);
  // A day's value is stamped with the moment the day ended.
  const points = (values) => values.map((v) => [new Date(Date.parse(iso(v.end_time)) - 12 * 36e5).toISOString().slice(0, 10), v.value]);
  return {
    tiles: metrics({ followers_count: page.followers_count, ...Object.fromEntries(NAMES.map((m, k) => [m, totals[k]?.at(-1)?.value])) }),
    series: [...NAMES.slice(0, 3).map((key, k) => ({ key, points: points(daily[k] || []) })), { key: 'page_follows', points: points(follows || []) }].filter((s) => s.points.length),
    notes: totals.every((t) => !t?.length) ? ['Το Facebook δεν έδωσε στατιστικά. Τα δίνει σε σελίδες με τουλάχιστον 100 «Μου αρέσει».'] : [],
  };
}

export default { app: 'meta', authorizeUrl, exchange, candidates, check, publish, comment, feed, inbox, reply, act, reviews, answer, unanswer, insights };
