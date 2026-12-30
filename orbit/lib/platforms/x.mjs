import { Problem } from '../problem.mjs';
import { WHO, iso, metrics, poll, request } from '../http.mjs';

const API = 'https://api.x.com/2';
const SCOPES = 'tweet.read tweet.write users.read media.write offline.access';
const PIECE = 4 * 1024 * 1024;
const id = (ctx) => ctx.account.remote.id;
const handle = (ctx) => (ctx.account.handle || '').replace(/^@/, '');

const explain = (unsafe) => (status, data) => {
  const said = data?.detail || data?.errors?.[0]?.message || data?.errors?.[0]?.detail || data?.error_description || data?.title || '';
  if (status === 402 || /credits/i.test(`${data?.title} ${data?.type}`)) return new Problem('Τελείωσαν οι μονάδες του λογαριασμού ή έφτασες το όριο δαπάνης. Δες το console.x.com και δοκίμασε ξανά.', 424, { said });
  if (status === 403 && /duplicate/i.test(said)) return new Problem('Το X δεν δέχεται δεύτερη ανάρτηση με το ίδιο κείμενο.', 424, { said });
  if (status === 403 && /not permitted|scope|oauth/i.test(said)) return new Problem(`Λείπει κάποιο δικαίωμα. Το X απάντησε: ${said}`, 424, { reconnect: true, said });
  if (status === 429) return new Problem('Το X έβαλε προσωρινό όριο στις κλήσεις. Δοκίμασε ξανά σε λίγη ώρα.', 429, { said });
  if (status === 400 && data?.error === 'invalid_request' && /token/i.test(said)) return new Problem('Το X δεν δέχεται πια τη σύνδεση. Σύνδεσε ξανά τον λογαριασμό.', 424, { reconnect: true, dead: true, said });
  if (status < 500 && status !== 401 && said) return new Problem(`Το X απάντησε: ${said}`, 424, { said });
  if (status >= 500) return new Problem('Το X έχει πρόβλημα αυτή τη στιγμή. Δοκίμασε ξανά σε λίγο.', 502, { retry: true, unsure: unsafe, said });
  return null;
};

async function call(ctx, path, { method = 'GET', headers, ...rest } = {}) {
  return (await request(WHO.x, `${API}${path}`, { method, ...rest, headers: { authorization: `Bearer ${await ctx.token()}`, ...headers }, explain: explain(method !== 'GET') })).data;
}

/* ---------- connecting ---------- */

const authorizeUrl = ({ app, redirect, state, challenge }) => `https://x.com/i/oauth2/authorize?${new URLSearchParams({ response_type: 'code', client_id: app.id, redirect_uri: redirect, scope: SCOPES, state, code_challenge: challenge, code_challenge_method: 'S256' })}`;

async function token(app, form) {
  const { data } = await request(WHO.x, `${API}/oauth2/token`, { method: 'POST', form: { ...form, client_id: app.id }, headers: { authorization: `Basic ${Buffer.from(`${encodeURIComponent(app.id)}:${encodeURIComponent(app.secret)}`).toString('base64')}` }, explain: explain(false) });
  return { access: data.access_token, refresh: data.refresh_token, expiresAt: Date.now() + (data.expires_in || 7200) * 1000 };
}
const exchange = ({ app, code, redirect, verifier }) => token(app, { grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier });
const refresh = (app, t) => token(app, { grant_type: 'refresh_token', refresh_token: t.refresh });

const me = (ctx) => call(ctx, '/users/me', { query: { 'user.fields': 'profile_image_url,public_metrics,subscription_type' } }).then((r) => r.data);
// Accounts with a subscription may write longer posts.
const limits = (u) => (u.subscription_type && u.subscription_type !== 'None' ? { text: 25000 } : undefined);
const face = (url) => url?.replace(/_normal(\.\w+)$/, '_200x200$1');

async function candidates({ app, tokens }) {
  const u = await me({ app, token: async () => tokens.access });
  return { list: [{ tokens, account: { network: 'x', kind: 'person', name: u.name, handle: `@${u.username}`, avatar: face(u.profile_image_url), remote: { id: u.id }, app: 'x', limits: limits(u), can: ['publish', 'inbox', 'feed', 'insights'] } }] };
}
const check = async (ctx) => ({ limits: limits(await me(ctx)) || null });

/* ---------- publishing ---------- */

async function upload(ctx, m) {
  let done;
  if (m.type === 'image') {
    const f = new FormData();
    f.set('media', m.blob, 'image.jpg'); f.set('media_category', 'tweet_image'); f.set('media_type', 'image/jpeg');
    done = (await call(ctx, '/media/upload', { method: 'POST', body: f, timeout: 60_000 })).data;
  } else {
    const start = (await call(ctx, '/media/upload/initialize', { method: 'POST', json: { media_type: m.mime, total_bytes: m.blob.size, media_category: 'tweet_video' } })).data;
    for (let k = 0; k * PIECE < m.blob.size; k += 1) {
      const f = new FormData();
      f.set('segment_index', String(k)); f.set('media', m.blob.slice(k * PIECE, (k + 1) * PIECE), 'part');
      await call(ctx, `/media/upload/${start.id}/append`, { method: 'POST', body: f, timeout: 90_000 });
    }
    done = (await call(ctx, `/media/upload/${start.id}/finalize`, { method: 'POST', timeout: 60_000 })).data;
    let info = done.processing_info;
    if (info && info.state !== 'succeeded') {
      info = await poll(() => Math.max(1, info?.check_after_secs || 3) * 1000, 8 * 60_000, async (k) => {
        if (k) info = (await call(ctx, '/media/upload', { query: { command: 'STATUS', media_id: start.id } })).data?.processing_info;
        if (info?.state === 'failed') throw new Problem(`Το X δεν δέχτηκε το βίντεο. ${info.error?.message || ''}`.trim(), 424);
        return !info || info.state === 'succeeded' ? { ok: true } : null;
      });
      if (!info) throw new Problem('Το X άργησε να επεξεργαστεί το βίντεο. Δοκίμασε ξανά.', 504);
    }
    done = { ...done, id: done.id || start.id };
  }
  if (m.alt) await call(ctx, '/media/metadata', { method: 'POST', json: { id: done.id, metadata: { alt_text: { text: m.alt } } } }).catch(() => {});
  return done.id;
}

const link = (ctx, tweet) => `https://x.com/${handle(ctx) || 'i'}/status/${tweet}`;

async function publish(ctx, { text, media }, commit) {
  const ids = [];
  for (const m of media) ids.push(await upload(ctx, m));
  const r = await commit(() => call(ctx, '/tweets', { method: 'POST', json: { ...(text && { text }), ...(ids.length && { media: { media_ids: ids } }) } }));
  return { remoteId: r.data.id, url: link(ctx, r.data.id) };
}

const reply = async (ctx, { target, text }) => ({ id: (await call(ctx, '/tweets', { method: 'POST', json: { text, reply: { in_reply_to_tweet_id: target } } })).data.id });

/* ---------- reading ---------- */

const TWEET = 'created_at,public_metrics,entities,attachments,note_tweet,referenced_tweets,in_reply_to_user_id,author_id';
const MEDIA = 'type,url,preview_image_url,width,height,duration_ms';
const plain = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** The text as people see it: real links instead of t.co, and none for the pictures. */
function words(t) {
  let s = t.note_tweet?.text || t.text || '';
  for (const u of (t.note_tweet?.entities || t.entities)?.urls || []) s = s.replaceAll(u.url, u.media_key ? '' : u.expanded_url || u.url);
  return plain(s).trim();
}
const pictures = (t, media = []) => (t.attachments?.media_keys || []).map((k) => media.find((m) => m.media_key === k)).filter(Boolean)
  .map((m) => (m.type === 'photo' ? { type: 'image', url: m.url, thumb: m.url, w: m.width, h: m.height } : { type: 'video', poster: m.preview_image_url, thumb: m.preview_image_url, w: m.width, h: m.height, duration: m.duration_ms ? m.duration_ms / 1000 : undefined }));

async function feed(ctx) {
  const r = await call(ctx, `/users/${id(ctx)}/tweets`, { query: { max_results: 20, exclude: 'retweets,replies', 'tweet.fields': TWEET, expansions: 'attachments.media_keys', 'media.fields': MEDIA } });
  return (r.data || []).map((t) => { const n = t.public_metrics || {};
    return { remoteId: t.id, at: iso(t.created_at), text: words(t), media: pictures(t, r.includes?.media), url: link(ctx, t.id),
      metrics: metrics({ impression_count: n.impression_count, like_count: n.like_count, reply_count: n.reply_count, retweet_count: n.retweet_count, quote_count: n.quote_count, bookmark_count: n.bookmark_count }) }; });
}

async function inbox(ctx) {
  const r = await call(ctx, `/users/${id(ctx)}/mentions`, { query: { max_results: 20, 'tweet.fields': TWEET, expansions: 'author_id,referenced_tweets.id,attachments.media_keys', 'user.fields': 'name,username,profile_image_url', 'media.fields': MEDIA } });
  return (r.data || []).filter((t) => t.author_id !== id(ctx)).map((t) => {
    const u = r.includes?.users?.find((x) => x.id === t.author_id);
    const ref = t.referenced_tweets?.find((x) => x.type === 'replied_to');
    const up = ref && r.includes?.tweets?.find((x) => x.id === ref.id);
    return { id: `x-${t.id}`, target: t.id, kind: t.in_reply_to_user_id === id(ctx) ? 'comment' : 'mention', at: iso(t.created_at), author: { name: u?.name || 'Χρήστης του X', avatar: face(u?.profile_image_url) }, text: words(t),
      url: `https://x.com/${u?.username || 'i'}/status/${t.id}`, media: pictures(t, r.includes?.media), parent: up ? { text: words(up), url: `https://x.com/i/status/${up.id}`, media: null } : null, replies: [], canReply: true };
  });
}

async function insights(ctx) {
  const n = (await me(ctx)).public_metrics || {};
  return { tiles: metrics({ followers_count: n.followers_count, following_count: n.following_count, tweet_count: n.tweet_count, listed_count: n.listed_count, like_count: n.like_count }), series: [], notes: ['Το X δίνει αριθμούς ανά ανάρτηση και το σύνολο του λογαριασμού, όχι ημερήσια πορεία.'] };
}

export default { app: 'x', pkce: true, authorizeUrl, exchange, refresh, candidates, check, publish, feed, inbox, reply, insights };
