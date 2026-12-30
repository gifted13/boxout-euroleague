import { ago, art, json, next } from './world.mjs';

const MB = 1048576;
let db;
const ok = (data) => json({ data, error: { code: 'ok', message: '', log_id: 'x' } });
const no = (code, message = '', status = 400) => json({ data: {}, error: { code, message, log_id: 'x' } }, status);

export const tiktok = {
  hosts: ['open.tiktokapis.com', 'open-upload.tiktokapis.com'],
  reset() {
    db = { access: new Set(), refresh: new Set(), jobs: {}, audited: true, asks: 2, privacy: ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'SELF_ONLY'],
      videos: [{ id: '7300000000000000001', title: 'Από το συνεργείο στη βάση σε 30 δευτερόλεπτα.', video_description: 'Από το συνεργείο στη βάση σε 30 δευτερόλεπτα.', create_time: Math.floor(ago(210).getTime() / 1000), cover: 'workshop', share_url: 'https://www.tiktok.com/@petalia.bikes/video/7300000000000000001', duration: 30, view_count: 48210, like_count: 3921, comment_count: 144, share_count: 287 }] };
    this.db = db;
  },
  answer({ method, host, path, q, body, headers }, world) {
    if (path === '/v2/oauth/token/') {
      if (body.client_secret.includes('wrong')) return json({ error: 'invalid_client', error_description: 'Client secret is wrong', log_id: 'x' });
      if (body.grant_type === 'refresh_token' ? !db.refresh.delete(body.refresh_token) : body.redirect_uri !== `${world.origin}/api/connect/callback/tiktok`) return json({ error: 'invalid_grant', error_description: 'Refresh token is invalid or expired.', log_id: 'x' });
      const t = { access_token: next('ta-'), refresh_token: next('tr-'), expires_in: 86400, refresh_expires_in: 31536000, open_id: '-000petalia', scope: 'user.info.basic,user.info.profile,user.info.stats,video.list,video.upload,video.publish' };
      db.access.add(t.access_token); db.refresh.add(t.refresh_token);
      return json(t);
    }
    if (host === 'open-upload.tiktokapis.com') {
      const job = db.jobs[q.upload_id];
      const [, from, to, size] = (headers.get('content-range') || '').match(/^bytes (\d+)-(\d+)\/(\d+)$/)?.map(Number) || [];
      if (!job || from !== job.got || size !== job.size || to - from + 1 !== body.length) return json({ error: 'range' }, 416);
      job.got = to + 1;
      return new Response(null, { status: job.got === job.size ? 201 : 206 });
    }
    if (!db.access.has((headers.get('authorization') || '').replace('Bearer ', ''))) return no('access_token_invalid', 'The access token is invalid or not found in the request.', 401);
    if (path === '/v2/user/info/') return ok({ user: { open_id: '-000petalia', display_name: 'Πεταλιά', username: 'petalia.bikes', avatar_url: art('logo'), follower_count: 21450, following_count: 88, likes_count: 318200, video_count: 96 } });
    if (path === '/v2/video/list/') return ok({ videos: db.videos.map((v) => ({ ...v, cover_image_url: art(v.cover) })), has_more: false });
    if (path === '/v2/post/publish/creator_info/query/') return ok({ creator_username: 'petalia.bikes', creator_nickname: 'Πεταλιά', privacy_level_options: db.privacy, comment_disabled: false, duet_disabled: false, stitch_disabled: false, max_video_post_duration_sec: 600 });
    if (path === '/v2/post/publish/status/fetch/') {
      const job = db.jobs[body.publish_id];
      if (!job) return no('invalid_publish_id');
      job.asked = (job.asked || 0) + 1;
      if (job.asked < db.asks) return ok({ status: job.photos ? 'PROCESSING_DOWNLOAD' : 'PROCESSING_UPLOAD' });
      if (db.reject) return ok({ status: 'FAILED', fail_reason: db.reject });
      if (job.draft) return ok({ status: 'SEND_TO_USER_INBOX' });
      if (!job.post) { job.post = next('73'); db.videos.unshift({ id: job.post, title: job.info.title, video_description: job.info.title, create_time: Math.floor(Date.now() / 1000), cover: 'route', share_url: `https://www.tiktok.com/@petalia.bikes/video/${job.post}`, view_count: 0, like_count: 0, comment_count: 0, share_count: 0 }); }
      return ok({ status: 'PUBLISH_COMPLETE', publicaly_available_post_id: job.info.privacy_level === 'PUBLIC_TO_EVERYONE' ? [job.post] : [] });
    }
    const id = next('v_pub~');
    const direct = path === '/v2/post/publish/video/init/', draft = path === '/v2/post/publish/inbox/video/init/', photos = path === '/v2/post/publish/content/init/';
    if (!direct && !draft && !photos) return null;
    const info = body.post_info;
    if ((direct || body.post_mode === 'DIRECT_POST') && !db.audited && info.privacy_level !== 'SELF_ONLY') return no('unaudited_client_can_only_post_to_private_accounts', 'Please review our integration guidelines', 403);
    if (direct && !db.privacy.includes(info?.privacy_level)) return no('privacy_level_option_mismatch');
    const s = body.source_info;
    if (photos) {
      if (s.source !== 'PULL_FROM_URL' || !s.photo_images.every((u) => u.startsWith(world.origin))) return no('url_ownership_unverified', '', 403);
      db.jobs[id] = { photos: s.photo_images, info, draft: body.post_mode === 'MEDIA_UPLOAD' };
      return ok({ publish_id: id });
    }
    // The documented rule: whole when small, else equal chunks with the rest in the last one.
    const { video_size: size, chunk_size: chunk, total_chunk_count: count } = s;
    const right = size < 5 * MB ? chunk === size && count === 1 : chunk >= 5 * MB && chunk <= 64 * MB && count === Math.floor(size / chunk) && size - chunk * (count - 1) <= 128 * MB;
    if (!right) return no('invalid_params', 'The total chunk count is invalid');
    db.jobs[id] = { size, got: 0, info, draft };
    return ok({ publish_id: id, upload_url: `https://open-upload.tiktokapis.com/video/?upload_id=${encodeURIComponent(id)}&upload_token=x` });
  },
};
