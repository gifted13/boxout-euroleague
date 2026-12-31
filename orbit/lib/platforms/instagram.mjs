import { Problem } from '../problem.mjs';
import { iso, metrics, poll } from '../http.mjs';
import { VERSION, authorizeUrl, candidates, check, exchange, graph, sendFile } from './meta.mjs';

const id = (ctx) => ctx.account.remote.id;
const name = (ctx) => (ctx.account.handle || '').replace(/^@/, '');

/* ---------- publishing ----------
   Instagram takes a post in two steps: a container that it prepares, and then
   the order to publish it. Only the second one makes something visible. */

const container = (ctx, form) => graph(ctx, `/${id(ctx)}/media`, { method: 'POST', form, timeout: 60_000 });

async function ready(ctx, box, video) {
  const s = await poll(video ? 6000 : 2500, video ? 10 * 60_000 : 90_000, async () => {
    const r = await graph(ctx, `/${box}`, { query: { fields: 'status_code,status' } });
    if (r.status_code === 'ERROR' || r.status_code === 'EXPIRED') throw new Problem(`Το Instagram δεν δέχτηκε το αρχείο. ${String(r.status || '').replace(/^Error:\s*/i, '')}`.trim(), 424);
    return r.status_code === 'FINISHED' || r.status_code === 'PUBLISHED' ? r : null;
  });
  if (!s) throw new Problem('Το Instagram άργησε να επεξεργαστεί το αρχείο. Δοκίμασε ξανά.', 504);
}

async function publish(ctx, { text, media, options }, commit) {
  const story = options.format === 'story';
  const [first] = media;
  const video = first.type === 'video';
  let box;
  if (video) {
    const made = await container(ctx, { media_type: story ? 'STORIES' : 'REELS', upload_type: 'resumable', ...(!story && { caption: text || undefined, share_to_feed: options.feed !== false }) });
    await sendFile(ctx, made.uri || `https://rupload.facebook.com/ig-api-upload/${VERSION}/${made.id}`, first.blob);
    box = made.id;
  } else if (story) {
    box = (await container(ctx, { media_type: 'STORIES', image_url: first.url })).id;
  } else if (media.length === 1) {
    box = (await container(ctx, { image_url: first.url, caption: text || undefined, alt_text: first.alt || undefined })).id;
  } else {
    const children = [];
    for (const m of media) children.push((await container(ctx, { image_url: m.url, is_carousel_item: true, alt_text: m.alt || undefined })).id);
    for (const c of children) await ready(ctx, c, false);
    box = (await container(ctx, { media_type: 'CAROUSEL', children: children.join(','), caption: text || undefined })).id;
  }
  await ready(ctx, box, video);
  let post;
  try {
    post = await commit(() => graph(ctx, `/${id(ctx)}/media_publish`, { method: 'POST', form: { creation_id: box }, timeout: 60_000 }));
  } catch (e) {
    // No clear answer: the container itself knows whether it went up.
    if (!e.unsure) throw e;
    const s = await poll(4000, 30_000, async () => { const r = await graph(ctx, `/${box}`, { query: { fields: 'status_code' } }).catch(() => null); return r?.status_code === 'PUBLISHED' ? r : null; });
    if (!s) throw e;
    const latest = story ? null : (await graph(ctx, `/${id(ctx)}/media`, { query: { fields: 'id,permalink', limit: 1 } }).catch(() => null))?.data?.[0];
    return { remoteId: latest?.id, url: latest?.permalink };
  }
  const seen = await graph(ctx, `/${post.id}`, { query: { fields: 'permalink' } }).catch(() => ({}));
  return { remoteId: post.id, url: seen.permalink };
}

/** The first comment under a post of the account itself. */
const comment = (ctx, { remoteId, text }) => graph(ctx, `/${remoteId}/comments`, { method: 'POST', form: { message: text } });

/* ---------- reading ---------- */

const picture = (m) => (m.media_type === 'VIDEO' ? { type: 'video', poster: m.thumbnail_url, thumb: m.thumbnail_url, url: m.media_url } : { type: 'image', url: m.media_url, thumb: m.media_url });

async function feed(ctx) {
  const base = 'id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count,children{media_type,media_url,thumbnail_url}';
  const ask = (fields) => graph(ctx, `/${id(ctx)}/media`, { query: { fields, limit: 25 } });
  // One post from before the account became professional is enough for Instagram
  // to refuse the insights of all of them, so without them the posts still come.
  const r = await ask(`${base},insights.metric(views,reach,saved,shares)`).catch((e) => { if (e.dead || e.status === 429) throw e; return ask(base); });
  return (r.data || []).map((p) => {
    const n = Object.fromEntries((p.insights?.data || []).map((m) => [m.name, m.values?.[0]?.value ?? m.total_value?.value]));
    return { remoteId: p.id, at: iso(p.timestamp), text: p.caption || '', url: p.permalink, media: p.children?.data?.length ? p.children.data.map(picture) : [picture(p)],
      metrics: metrics({ views: n.views, reach: n.reach, likes: p.like_count, comments: p.comments_count, saved: n.saved, shares: n.shares }) };
  });
}

async function inbox(ctx) {
  const who = 'id,text,timestamp,username,hidden,from{id,username}';
  const r = await graph(ctx, `/${id(ctx)}/media`, { query: { limit: 25, fields: `id,caption,permalink,media_type,media_url,thumbnail_url,comments_count,comments.limit(30){${who},replies.limit(15){${who}}}` } });
  const mine = (c) => (c.from?.username || c.username) === name(ctx) || c.from?.id === id(ctx);
  const person = (c) => ({ name: c.from?.username || c.username || 'Χρήστης του Instagram' });
  return (r.data || []).flatMap((p) => (p.comments?.data || []).filter((c) => !mine(c)).map((c) => ({
    id: `ig-${c.id}`, target: c.id, kind: 'comment', at: iso(c.timestamp), author: person(c), text: c.text || '', url: p.permalink, media: [],
    parent: { text: p.caption || '', url: p.permalink, media: picture(p) },
    replies: (c.replies?.data || []).map((x) => ({ id: x.id, text: x.text || '', at: iso(x.timestamp), mine: mine(x), author: person(x) })).sort((a, b) => new Date(a.at) - new Date(b.at)),
    canReply: true, acts: ['hide', 'delete'], hidden: Boolean(c.hidden),
  })));
}

const reply = async (ctx, { target, text }) => ({ id: (await graph(ctx, `/${target}/replies`, { method: 'POST', form: { message: text } })).id });
const act = (ctx, { target, act: what, on }) => graph(ctx, `/${target}`, what === 'delete' ? { method: 'DELETE' } : { method: 'POST', form: { hide: on } });

const TOTALS = ['views', 'reach', 'accounts_engaged', 'total_interactions', 'likes', 'comments', 'saves', 'shares', 'profile_links_taps'];

async function insights(ctx, { days }) {
  const until = Math.floor(Date.now() / 1000), since = until - days * 86400;
  const ask = (metric, query) => graph(ctx, `/${id(ctx)}/insights`, { query: { metric, period: 'day', since, until, ...query } }).then((r) => r.data?.[0] || null, (e) => { if (e.dead || e.status === 429) throw e; return null; });
  const [me, totals, reach, follows] = await Promise.all([
    graph(ctx, `/${id(ctx)}`, { query: { fields: 'followers_count,follows_count,media_count' } }),
    Promise.all(TOTALS.map((m) => ask(m, { metric_type: 'total_value' }))),
    ask('reach'), ask('follower_count'),
  ]);
  const points = (m) => (m?.values || []).map((v) => [new Date(Date.parse(iso(v.end_time)) - 12 * 36e5).toISOString().slice(0, 10), v.value]);
  const notes = [];
  if (totals.every((t) => !t)) notes.push('Το Instagram δεν έδωσε στατιστικά για αυτή την περίοδο.');
  if (!points(follows).length) notes.push('Τους νέους ακολούθους ανά ημέρα το Instagram τους δίνει από 100 ακολούθους και πάνω.');
  return {
    tiles: metrics({ followers_count: me.followers_count, ...Object.fromEntries(TOTALS.map((m, k) => [m, totals[k]?.total_value?.value])), media_count: me.media_count }),
    series: [{ key: 'reach', points: points(reach) }, { key: 'follower_count', label: 'Νέοι ακόλουθοι', points: points(follows) }].filter((s) => s.points.length),
    notes,
  };
}

export default { app: 'meta', authorizeUrl, exchange, candidates, check, publish, comment, feed, inbox, reply, act, insights };
