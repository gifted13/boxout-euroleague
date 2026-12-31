import { createHmac } from 'node:crypto';
import { ago, art, json, next } from './world.mjs';

const PAGE = '104400110022', IG = '17841400000000001';
const refuse = (message, code = 100, more = {}, status = 400) => json({ error: { message, type: 'OAuthException', code, ...more } }, status);
let db;

const day = (n, hour = 8) => { const d = ago(n * 24); d.setUTCHours(hour, 0, 0, 0); return d.toISOString().replace('.000Z', '+0000'); };
const from = (id, name) => ({ id, name, picture: { data: { url: '' } } });
const wave = (n, base) => Array.from({ length: n }, (_, k) => ({ value: base + ((k * 37) % 23) * 9, end_time: day(n - k) }));

export const meta = {
  hosts: ['graph.facebook.com', 'graph-video.facebook.com', 'rupload.facebook.com'],
  reset() {
    db = {
      posts: [
        { id: `${PAGE}_901`, message: 'Το συνεργείο μένει ανοιχτό και το Σάββατο, 10:00 με 15:00.', created_time: day(3), image: 'workshop', views: 1904, reactions: 62, shares: 5,
          comments: [{ id: '901_1', message: 'Η βάση στην Καλαμαριά είναι άδεια εδώ και δύο μέρες. Θα φέρετε ποδήλατα;', created_time: ago(2).toISOString(), from: from('u1', 'Στέλιος Μάνος'), can_comment: true, can_like: true, can_hide: true, can_remove: true, user_likes: false, is_hidden: false, replies: [] },
            { id: '901_2', message: 'Ευχαριστούμε όλους που ήρθατε!', created_time: ago(20).toISOString(), from: from(PAGE, 'Πεταλιά'), can_comment: true, replies: [] }] },
        { id: `${PAGE}_902`, message: 'Ηλιοβασίλεμα από τη σέλα. Ποια είναι η δική σου ώρα;', created_time: day(6), image: 'promenade', views: 3120, reactions: 184, shares: 17, comments: [] },
      ],
      ratings: [{ created_time: ago(50).toISOString(), recommendation_type: 'positive', has_rating: false, has_review: true, review_text: 'Μου έφτιαξαν το φρένο επιτόπου.', reviewer: from('u2', 'Βάσω Τερζή'), open_graph_story: { id: '555001' } }],
      ig: [{ id: '1801', caption: 'Βρέχει; Τα λάστιχα με τακάκια βροχής είναι στη βάση της Αριστοτέλους.', media_type: 'IMAGE', image: 'rain', timestamp: day(5), like_count: 205, views: 3904, reach: 2877, saved: 33, shares: 12,
        comments: [{ id: '1801_1', text: 'Τα κράνη τα απολυμαίνετε;', timestamp: ago(4).toISOString(), username: 'elena.kom', hidden: false, from: { id: 'g1', username: 'elena.kom' }, replies: [] }] }],
      boxes: {}, photos: {}, videos: {}, replies: {}, dead: false, days: 80,
    };
    this.db = db;
  },
  answer({ method, host, path, q, body, headers }, world) {
    const p = path.replace(/^\/v27\.0/, '');
    const all = { ...q, ...body };
    if (p === '/oauth/access_token') {
      if (q.client_secret.includes('wrong')) return refuse('Error validating client secret.', 1);
      if (q.grant_type === 'fb_exchange_token') return json({ access_token: 'user-long', expires_in: 5184000 });
      return q.code?.startsWith('code.') && q.redirect_uri === `${world.origin}/api/connect/callback/meta` ? json({ access_token: 'user-short', expires_in: 3600 }) : refuse('Error validating verification code.', 100, { error_subcode: 36008 });
    }
    if (p === '/debug_token') return json({ data: { is_valid: !db.dead, expires_at: 0, data_access_expires_at: Math.floor(Date.now() / 1000) + db.days * 86400 } });
    if (host === 'rupload.facebook.com') {
      if (!headers.get('authorization')?.startsWith('OAuth page-') || headers.get('offset') !== '0' || Number(headers.get('file_size')) !== body.length) return json({ debug_info: { message: 'Bad upload', retriable: false } }, 400);
      const v = db.videos[p.split('/').pop()] || db.boxes[p.split('/').pop()];
      v.size = body.length;
      return json({ success: true });
    }
    // Every call carries the token and the proof that the app itself is calling.
    if (db.dead) return refuse('Error validating access token: the session has been invalidated.', 190, { error_subcode: 460 }, 400);
    if (!all.access_token || all.appsecret_proof !== createHmac('sha256', world.metaSecret || 'secret-meta').update(all.access_token).digest('hex')) return refuse('Invalid appsecret_proof provided in the API argument', 100, { type: 'GraphMethodException' });

    if (p === '/me/accounts') return json({ data: [{ id: PAGE, name: 'Πεταλιά', username: 'petalia', access_token: `page-${PAGE}`, tasks: ['MANAGE'], picture: { data: { url: art('logo') } }, instagram_business_account: { id: IG, username: 'petalia.bikes', name: 'Πεταλιά', profile_picture_url: art('logo') } }], paging: { cursors: {} } });
    if (p === '/me/permissions') return json({ data: [{ permission: 'read_insights', status: db.declined ? 'declined' : 'granted' }] });
    if (all.access_token !== `page-${PAGE}`) return refuse('A page access token is required to request this resource.', 210);

    /* Facebook */
    if (p === `/${PAGE}` && method === 'GET') return json({ id: PAGE, name: 'Πεταλιά', username: 'petalia', picture: { data: { url: art('logo') } }, followers_count: 8206, fan_count: 8010, rating_count: 41 });
    if (p === `/${PAGE}/published_posts`) {
      if (q.fields.includes('post_impressions')) return refuse('(#100) The value must be a valid insights metric');
      return json({ data: db.posts.map((x) => ({ id: x.id, message: x.message, created_time: x.created_time, permalink_url: `https://www.facebook.com/${x.id}`, full_picture: x.image && (x.image.startsWith('http') ? x.image : art(x.image)),
        shares: x.shares ? { count: x.shares } : undefined, reactions: { data: [], summary: { total_count: x.reactions || 0 } },
        comments: q.fields.includes('can_comment') ? { data: x.comments.map(({ replies, ...c }) => ({ ...c, comments: replies.length ? { data: replies } : undefined })) } : { data: [], summary: { total_count: x.comments.length } },
        insights: { data: [{ name: 'post_media_view', values: [{ value: x.views || 0 }] }, { name: 'post_total_media_view_unique', values: [{ value: Math.round((x.views || 0) * 0.7) }] }] } })) });
    }
    if (p === `/${PAGE}/photos`) { if (body.published !== 'false' || !(body.source instanceof File) || !body.source.size) return refuse('(#324) Requires upload file'); const id = next(); db.photos[id] = { alt: body.alt_text_custom, size: body.source.size }; return json({ id }); }
    if (p === `/${PAGE}/feed`) {
      const media = body.attached_media ? JSON.parse(body.attached_media).map((m) => m.media_fbid) : [];
      if (!body.message && !media.length) return refuse('(#100) The parameter message is required');
      if (media.some((m) => !db.photos[m])) return refuse('(#100) Invalid photo');
      const id = `${PAGE}_${next()}`;
      db.posts.unshift({ id, message: body.message, link: body.link, photos: media, image: media.length ? 'route' : undefined, created_time: new Date().toISOString(), comments: [] });
      return json({ id });
    }
    if (host === 'graph-video.facebook.com' && p === `/${PAGE}/videos`) {
      if (body.upload_phase === 'start') { const video_id = next(), upload_session_id = next(); db.videos[video_id] = { session: upload_session_id, size: Number(body.file_size), got: 0 }; return json({ upload_session_id, video_id, start_offset: '0', end_offset: String(Math.min(5 * 1048576, Number(body.file_size))) }); }
      const [id, v] = Object.entries(db.videos).find(([, x]) => x.session === body.upload_session_id) || [];
      if (!v) return refuse('Invalid upload session', 6000);
      if (body.upload_phase === 'transfer') { if (Number(body.start_offset) !== v.got) return refuse('Bad offset', 6001); v.got += body.video_file_chunk.size; return json({ start_offset: String(v.got), end_offset: String(Math.min(v.size, v.got + 5 * 1048576)) }); }
      if (v.got !== v.size) return refuse('Upload is not complete', 6000);
      Object.assign(v, { ready: true, post: next() });
      db.posts.unshift({ id: `${PAGE}_${v.post}`, video: id, message: body.description, image: 'rain', created_time: new Date().toISOString(), comments: [] });
      return json({ success: true });
    }
    if (p === `/${PAGE}/video_reels`) {
      if (body.upload_phase === 'start') { const video_id = next(); db.videos[video_id] = {}; return json({ video_id, upload_url: `https://rupload.facebook.com/video-upload/v27.0/${video_id}` }); }
      const v = db.videos[body.video_id];
      if (!v?.size || body.video_state !== 'PUBLISHED') return refuse('The video was not uploaded', 6000);
      Object.assign(v, { ready: true, post: next() });
      db.posts.unshift({ id: `${PAGE}_${v.post}`, reel: true, message: body.description, image: 'rain', created_time: new Date().toISOString(), comments: [] });
      return json({ success: true, post_id: v.post });
    }
    if (p === `/${PAGE}/ratings`) return json({ data: db.ratings });
    if (p === `/${PAGE}/insights`) {
      const base = { page_media_view: 1300, page_total_media_view_unique: 640, page_post_engagements: 80, page_views_total: 44, page_follows: 8180 }[q.metric];
      if (!base) return refuse(`(#100) The value must be a valid insights metric`);
      return json({ data: [{ name: q.metric, period: q.period, values: q.period === 'day' ? wave(Math.round((q.until - q.since) / 86400), base) : [{ value: base * 6, end_time: day(1) }, { value: base * 7, end_time: day(0) }] }] });
    }

    /* Instagram */
    if (p === `/${IG}` && method === 'GET') return json({ id: IG, username: 'petalia.bikes', name: 'Πεταλιά', profile_picture_url: art('logo'), followers_count: 12840, follows_count: 210, media_count: db.ig.length });
    if (p === `/${IG}/media` && method === 'GET') {
      if (q.fields.includes('insights') && db.ig.some((m) => m.old)) return refuse('(#10) The media was posted before the most recent time that the user\'s account was converted to a business account.', 100, { error_subcode: 2108006 });
      return json({ data: db.ig.map((m) => ({ id: m.id, caption: m.caption, media_type: m.media_type, permalink: `https://www.instagram.com/p/${m.id}/`, timestamp: m.timestamp, media_url: m.url || art(m.image), thumbnail_url: m.media_type === 'VIDEO' ? art('rain') : undefined, like_count: m.like_count || 0, comments_count: m.comments.length,
        comments: { data: m.comments.map(({ replies, ...c }) => ({ ...c, replies: replies.length ? { data: replies } : undefined })) },
        insights: q.fields.includes('insights') ? { data: ['views', 'reach', 'saved', 'shares'].map((name) => ({ name, values: [{ value: m[name] || 0 }] })) } : undefined })) });
    }
    if (p === `/${IG}/media` && method === 'POST') {
      const id = next();
      if (body.image_url && !/^https?:\/\/.+\.jpg$/.test(body.image_url)) return refuse('Only photo or video can be accepted as media type.', 9004, { error_subcode: 2207052 });
      if (body.children && !(body.children.split(',').length > 1 && body.children.split(',').every((c) => db.boxes[c]?.item))) return refuse('Invalid children', 100);
      if (!body.image_url && !body.children && body.upload_type !== 'resumable') return refuse('The media could not be fetched', 9004);
      db.boxes[id] = { ...body, item: body.is_carousel_item === 'true', asked: 0 };
      return json({ id, ...(body.upload_type && { uri: `https://rupload.facebook.com/ig-api-upload/v27.0/${id}` }) });
    }
    if (p === `/${IG}/media_publish`) {
      const b = db.boxes[body.creation_id];
      if (!b || b.item) return refuse('Invalid container', 100);
      if (b.asked < 1 || (b.upload_type && !b.size)) return refuse('Media ID is not available', 9007, { error_subcode: 2207027 });
      if (b.published) return refuse('Already published', 9);
      b.published = next();
      db.ig.unshift({ id: b.published, caption: b.caption, kind: b.media_type || 'IMAGE', alt: b.alt_text, children: b.children, share: b.share_to_feed, media_type: b.children ? 'CAROUSEL_ALBUM' : b.upload_type ? 'VIDEO' : 'IMAGE', url: b.image_url || art('route'), timestamp: new Date().toISOString(), comments: [] });
      return json({ id: b.published });
    }
    if (p === `/${IG}/insights`) {
      if (q.metric_type === 'total_value') return ['views', 'reach', 'accounts_engaged', 'total_interactions', 'likes', 'comments', 'saves', 'shares', 'profile_links_taps'].includes(q.metric) ? json({ data: [{ name: q.metric, period: 'day', total_value: { value: q.metric.length * 1000 + 7 } }] }) : refuse('(#100) metric');
      return ['reach', 'follower_count'].includes(q.metric) ? json({ data: [{ name: q.metric, period: 'day', values: wave(Math.round((q.until - q.since) / 86400), q.metric === 'reach' ? 1900 : 24) }] }) : refuse('(#100) metric');
    }

    /* one thing by its id */
    const [, id, edge] = p.split('/');
    if (db.boxes[id] && method === 'GET') { const b = db.boxes[id]; b.asked += 1; return json({ id, status_code: b.published ? 'PUBLISHED' : b.asked < (db.slow || 1) ? 'IN_PROGRESS' : db.badVideo ? 'ERROR' : 'FINISHED', status: db.badVideo ? 'Error: Media upload has failed with error code 2207026' : undefined }); }
    if (db.videos[id] && method === 'GET') { const v = db.videos[id]; return json({ id, status: { video_status: v.ready ? 'ready' : 'processing' }, permalink_url: `/petalia/videos/${id}/`, post_id: v.post }); }
    const media = db.ig.find((m) => m.id === id);
    if (media && method === 'GET') return json({ id, permalink: `https://www.instagram.com/p/${id}/` });
    if (edge === 'comments' || edge === 'replies') {
      const made = { id: next(), message: body.message, text: body.message, created_time: new Date().toISOString(), timestamp: new Date().toISOString(), from: edge === 'replies' ? { id: IG, username: 'petalia.bikes' } : from(PAGE, 'Πεταλιά'), username: 'petalia.bikes' };
      const parent = [...db.posts, ...db.ig].flatMap((x) => x.comments).find((c) => c.id === id);
      if (parent) parent.replies.push(made);
      const story = db.ratings.find((r) => r.open_graph_story.id === id);
      if (story) (story.open_graph_story.comments ||= { data: [] }).data.push(made);
      // The first comment under a post of the account itself.
      const under = edge === 'comments' && [...db.posts, ...db.ig].find((x) => x.id === id);
      if (under) under.comments.unshift({ ...made, ...(db.ig.includes(under) && { from: { id: IG, username: 'petalia.bikes' } }), replies: [] });
      if (!parent && !story && !under) return refuse('Unsupported post request. Object does not exist', 100, { error_subcode: 33 });
      return json({ id: made.id });
    }
    const place = [...db.posts, ...db.ig].find((x) => x.comments.some((c) => c.id === id)), comment = place?.comments.find((c) => c.id === id);
    if (comment && edge === 'likes') { comment.user_likes = method === 'POST'; return json({ success: true }); }
    if (comment && method === 'DELETE') { place.comments = place.comments.filter((c) => c !== comment); return json({ success: true }); }
    if (comment && method === 'POST') { if (body.is_hidden) comment.is_hidden = body.is_hidden === 'true'; else if (body.hide) comment.hidden = body.hide === 'true'; else return refuse('(#100) hide'); return json({ success: true }); }
    const said = db.ratings.flatMap((r) => (r.open_graph_story.comments?.data || []).map((c) => [r, c])).find(([, c]) => c.id === id);
    if (said && method === 'DELETE') { said[0].open_graph_story.comments.data = said[0].open_graph_story.comments.data.filter((c) => c !== said[1]); return json({ success: true }); }
    if (said && method === 'POST') { said[1].message = body.message; return json({ success: true }); }
    const post = db.posts.find((x) => x.id === id);
    if (post) return json({ id, permalink_url: `https://www.facebook.com/petalia/posts/${id.split('_')[1]}` });
    return null;
  },
};
