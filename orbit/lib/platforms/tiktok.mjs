import { Problem } from '../problem.mjs';
import { WHO, iso, metrics, poll, request } from '../http.mjs';

const API = 'https://open.tiktokapis.com/v2';
const SCOPES = 'user.info.basic,user.info.profile,user.info.stats,video.list,video.upload,video.publish';
const MB = 1024 * 1024;

const CAUSES = {
  unaudited_client_can_only_post_to_private_accounts: 'Το TikTok δεν έχει ελέγξει ακόμη την εφαρμογή σου. Μέχρι τότε στείλε την ανάρτηση ως πρόχειρο, ή κάνε ιδιωτικό τον λογαριασμό και διάλεξε «Μόνο εγώ».',
  spam_risk_too_many_posts: 'Ο λογαριασμός έφτασε το ημερήσιο όριο αναρτήσεων του TikTok μέσα από εφαρμογές.',
  spam_risk_too_many_pending_share: 'Υπάρχουν ήδη πέντε πρόχειρα που περιμένουν στα εισερχόμενα του TikTok. Δημοσίευσε ή σβήσε κάποιο και δοκίμασε ξανά.',
  spam_risk_user_banned_from_posting: 'Το TikTok έχει κόψει προσωρινά τις αναρτήσεις αυτού του λογαριασμού.',
  spam_risk: 'Το TikTok εμπόδισε την ανάρτηση ως πιθανό spam.',
  reached_active_user_cap: 'Η εφαρμογή σου έφτασε το ημερήσιο όριο χρηστών που δίνει το TikTok πριν από τον έλεγχο.',
  url_ownership_unverified: 'Το TikTok διαβάζει τις φωτογραφίες από τη διεύθυνση του Orbit, που δεν έχει επαληθευτεί. Κάνε το βήμα 2 του οδηγού.',
  privacy_level_option_mismatch: 'Ο λογαριασμός δεν επιτρέπει πια αυτό το κοινό. Άνοιξε την ανάρτηση και διάλεξε ξανά ποιος θα τη βλέπει.',
  file_format_check_failed: 'Το TikTok δεν δέχεται αυτή τη μορφή βίντεο. Χρειάζεται MP4 με H.264.',
  duration_check_failed: 'Η διάρκεια του βίντεο είναι έξω από τα όρια του λογαριασμού.',
  frame_rate_check_failed: 'Το TikTok δέχεται βίντεο από 23 έως 60 καρέ το δευτερόλεπτο.',
  picture_size_check_failed: 'Το TikTok δεν δέχεται τις διαστάσεις του αρχείου.',
  video_pull_failed: 'Το TikTok δεν μπόρεσε να διαβάσει το αρχείο.',
  photo_pull_failed: 'Το TikTok δεν μπόρεσε να διαβάσει τις φωτογραφίες από τη διεύθυνση του Orbit.',
  publish_cancelled: 'Η δημοσίευση ακυρώθηκε στο TikTok.',
  auth_removed: 'Η πρόσβαση του Orbit αφαιρέθηκε από το TikTok. Σύνδεσε ξανά τον λογαριασμό.',
};

const explain = (unsafe) => (status, data) => {
  const e = typeof data?.error === 'object' ? data.error : { code: data?.error, message: data?.error_description };
  const code = e.code || '', said = e.message || '';
  if (CAUSES[code]) return new Problem(CAUSES[code], 424, { code, said });
  if (['access_token_invalid', 'access_token_expired', 'invalid_grant', 'auth_removed'].includes(code)) return new Problem('Το TikTok δεν δέχεται πια τη σύνδεση. Σύνδεσε ξανά τον λογαριασμό.', 424, { reconnect: true, dead: true, code, said });
  if (['scope_not_authorized', 'scope_permission_missed'].includes(code)) return new Problem('Λείπει κάποιο δικαίωμα του TikTok. Σύνδεσε ξανά και άφησε ανοιχτά όλα τα δικαιώματα.', 424, { reconnect: true, code, said });
  if (code === 'rate_limit_exceeded') return new Problem('Το TikTok έβαλε προσωρινό όριο στις κλήσεις. Δοκίμασε ξανά σε λίγο.', 429, { retry: true, after: 20_000, code, said });
  if (status >= 500 || code === 'internal_error') return new Problem('Το TikTok έχει πρόβλημα αυτή τη στιγμή. Δοκίμασε ξανά σε λίγο.', 502, { retry: true, unsure: unsafe, code, said });
  return code ? new Problem(`Το TikTok απάντησε: ${said || code}`, 424, { code, said }) : null;
};
const refused = (d) => Boolean(d?.error?.code && d.error.code !== 'ok') || typeof d?.error === 'string';

const call = async (ctx, path, { method = 'POST', ...rest } = {}) => (await request(WHO.tiktok, `${API}${path}`, { method, ...rest, headers: { authorization: `Bearer ${await ctx.token()}`, ...(method === 'POST' && { 'content-type': 'application/json; charset=UTF-8' }) }, explain: explain(method === 'POST'), refused })).data.data;

/* ---------- connecting ---------- */

const authorizeUrl = ({ app, redirect, state }) => `https://www.tiktok.com/v2/auth/authorize/?${new URLSearchParams({ client_key: app.id, scope: SCOPES, response_type: 'code', redirect_uri: redirect, state })}`;

async function token(app, form) {
  const { data } = await request(WHO.tiktok, `${API}/oauth/token/`, { method: 'POST', form: { client_key: app.id, client_secret: app.secret, ...form }, explain: explain(false), refused });
  return { access: data.access_token, refresh: data.refresh_token, expiresAt: Date.now() + (data.expires_in || 86400) * 1000, scope: data.scope };
}
const exchange = ({ app, code, redirect }) => token(app, { grant_type: 'authorization_code', code, redirect_uri: redirect });
const refresh = (app, t) => token(app, { grant_type: 'refresh_token', refresh_token: t.refresh });

const user = async (ctx, fields) => (await call(ctx, '/user/info/', { method: 'GET', query: { fields } })).user;
const creator = async (ctx) => {
  const c = await call(ctx, '/post/publish/creator_info/query/', { json: {} });
  return { username: c.creator_username, privacy: c.privacy_level_options || [], seconds: c.max_video_post_duration_sec, commentOff: Boolean(c.comment_disabled), duetOff: Boolean(c.duet_disabled), stitchOff: Boolean(c.stitch_disabled) };
};

async function candidates({ app, tokens }) {
  const ctx = { app, token: async () => tokens.access };
  const u = await user(ctx, 'open_id,avatar_url,display_name,username').catch((e) => { if (!e.reconnect || e.dead) throw e; return user(ctx, 'open_id,avatar_url,display_name'); });
  const seconds = await creator(ctx).then((c) => c.seconds, () => undefined);
  const missing = SCOPES.split(',').filter((s) => !String(tokens.scope || '').split(',').includes(s));
  return { note: missing.length ? `Δεν έδωσες αυτά τα δικαιώματα, οπότε ό,τι τα χρειάζεται δεν θα δουλεύει: ${missing.join(', ')}.` : undefined,
    list: [{ tokens, account: { network: 'tiktok', kind: 'person', name: u.display_name || u.username, handle: u.username ? `@${u.username}` : undefined, avatar: u.avatar_url, remote: { id: u.open_id }, app: 'tiktok', limits: seconds ? { seconds } : undefined, can: ['publish', 'feed', 'insights'] } }] };
}
async function check(ctx) {
  const c = await creator(ctx);
  return { limits: c.seconds ? { seconds: c.seconds } : null };
}

/* ---------- publishing ---------- */

/** TikTok wants equal pieces of 5 to 64 MB, with whatever is left joined to the last one. */
export function pieces(size) {
  if (size <= 64 * MB) return { chunk: size, count: 1 };
  const chunk = 32 * MB;
  return { chunk, count: Math.floor(size / chunk) };
}

async function finished(ctx, publish_id, draft) {
  const s = await poll((k) => (k < 6 ? 5000 : 15_000), 10 * 60_000, async () => {
    // Not being able to ask says nothing about the post itself.
    const r = await call(ctx, '/post/publish/status/fetch/', { json: { publish_id } }).catch((e) => { if (e.retry) return null; throw Object.assign(e, { unsure: true }); });
    if (r?.status === 'FAILED') throw new Problem(CAUSES[r.fail_reason] || `Το TikTok δεν δέχτηκε την ανάρτηση. ${r.fail_reason || ''}`.trim(), 424);
    return r && (r.status === 'PUBLISH_COMPLETE' || (draft && r.status === 'SEND_TO_USER_INBOX')) ? r : null;
  });
  // Uploaded and accepted, but still being processed.
  if (!s) throw new Problem('Το TikTok επεξεργάζεται ακόμη το αρχείο. Κοίτα τον λογαριασμό σε λίγα λεπτά.', 504, { unsure: true });
  const post = (s.publicaly_available_post_id || s.publicly_available_post_id || [])[0];
  return { handed: draft, remoteId: post ? String(post) : undefined, post };
}

async function publish(ctx, { text, media, options }, commit) {
  const draft = options.mode === 'draft';
  const video = media[0].type === 'video' ? media[0] : null;
  const handle = (ctx.account.handle || '').replace(/^@/, '');
  if (!draft) {
    // What the account allows can change between writing and publishing.
    const c = await creator(ctx);
    if (!c.privacy.includes(options.privacy)) throw new Problem(CAUSES.privacy_level_option_mismatch, 422);
    if (video && c.seconds && video.duration > c.seconds) throw new Problem(`Ο λογαριασμός δέχεται βίντεο έως ${c.seconds} δευτερόλεπτα.`, 422);
  }
  const brand = { brand_content_toggle: Boolean(options.disclose && options.paid), brand_organic_toggle: Boolean(options.disclose && options.ownBrand) };
  let id;
  if (video) {
    const size = video.blob.size, { chunk, count } = pieces(size);
    const source_info = { source: 'FILE_UPLOAD', video_size: size, chunk_size: chunk, total_chunk_count: count };
    const start = draft ? await call(ctx, '/post/publish/inbox/video/init/', { json: { source_info } })
      : await call(ctx, '/post/publish/video/init/', { json: { post_info: { title: text, privacy_level: options.privacy, disable_comment: !options.comment, disable_duet: !options.duet, disable_stitch: !options.stitch, ...brand, is_aigc: Boolean(options.ai) }, source_info } });
    id = start.publish_id;
    const send = (k) => {
      const from = k * chunk, to = k === count - 1 ? size : from + chunk;
      return request(WHO.tiktok, start.upload_url, { method: 'PUT', body: video.blob.slice(from, to), timeout: 5 * 60_000, headers: { 'content-type': video.mime, 'content-range': `bytes ${from}-${to - 1}/${size}` } });
    };
    for (let k = 0; k < count - 1; k += 1) await send(k);
    // With the last piece TikTok has everything it needs and goes on by itself.
    return commit(async () => { await send(count - 1).catch((e) => { if (!e.unsure) throw e; }); return done(await finished(ctx, id, draft)); });
  }
  const source_info = { source: 'PULL_FROM_URL', photo_images: media.map((m) => m.url), photo_cover_index: 0 };
  const chars = Array.from(text);
  const post_info = { title: chars.slice(0, 90).join(''), description: text, ...(!draft && { privacy_level: options.privacy, disable_comment: !options.comment, auto_add_music: true, ...brand }) };
  return commit(async () => {
    id = (await call(ctx, '/post/publish/content/init/', { json: { media_type: 'PHOTO', post_mode: draft ? 'MEDIA_UPLOAD' : 'DIRECT_POST', post_info, source_info } })).publish_id;
    return done(await finished(ctx, id, draft));
  });

  function done(r) { return { handed: r.handed, remoteId: r.remoteId, url: r.post && handle ? `https://www.tiktok.com/@${handle}/${video ? 'video' : 'photo'}/${r.post}` : undefined }; }
}

/* ---------- reading ---------- */

async function feed(ctx) {
  const r = await call(ctx, '/video/list/', { query: { fields: 'id,title,video_description,create_time,cover_image_url,share_url,duration,width,height,view_count,like_count,comment_count,share_count' }, json: { max_count: 20 } });
  return (r.videos || []).map((v) => ({ remoteId: String(v.id), at: iso(v.create_time), text: v.video_description || v.title || '', url: v.share_url,
    media: [{ type: 'video', poster: v.cover_image_url, thumb: v.cover_image_url, w: v.width, h: v.height, duration: v.duration }],
    metrics: metrics({ view_count: v.view_count, like_count: v.like_count, comment_count: v.comment_count, share_count: v.share_count }) }));
}

async function insights(ctx) {
  const u = await user(ctx, 'follower_count,following_count,likes_count,video_count');
  return { tiles: metrics({ follower_count: u.follower_count, likes_count: u.likes_count, video_count: u.video_count, following_count: u.following_count }), series: [], notes: ['Το TikTok δίνει το σημερινό σύνολο του λογαριασμού και αριθμούς ανά βίντεο, όχι ημερήσια πορεία.'] };
}

export default { app: 'tiktok', authorizeUrl, exchange, refresh, candidates, check, publish, feed, insights, creator };
