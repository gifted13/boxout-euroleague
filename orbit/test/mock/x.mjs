import { createHash } from 'node:crypto';
import { ago, art, json, next } from './world.mjs';

const ME = '1500000001';
const user = { id: ME, name: 'Πεταλιά', username: 'petalia_bikes', profile_image_url: '', subscription_type: 'None', public_metrics: { followers_count: 3127, following_count: 214, tweet_count: 1986, listed_count: 41, like_count: 5120 } };
let db;

export const x = {
  hosts: ['api.x.com'],
  reset() {
    db = { access: new Set(), refresh: new Set(), media: {}, tweets: [{ id: '2001', text: 'Σε όποιον βρήκε ένα κίτρινο κράνος στην Τσιμισκή: σε περιμένει καφές στο κατάστημα. https://t.co/abc', created_at: ago(70).toISOString(), entities: { urls: [{ url: 'https://t.co/abc', expanded_url: 'https://petalia.example/' }] }, public_metrics: { impression_count: 3318, like_count: 146, reply_count: 19, retweet_count: 31, quote_count: 2, bookmark_count: 6 } }], replies: [], credits: true,
      mentions: [{ id: '3001', text: '@petalia_bikes το κίτρινο κράνος είναι δικό μου, έρχομαι για τον καφέ!', author_id: '77', created_at: ago(5).toISOString(), in_reply_to_user_id: ME, referenced_tweets: [{ type: 'replied_to', id: '2001' }] }] };
    this.db = db;
  },
  answer({ method, path, q, body, headers }, world) {
    const no = (status, title, detail) => json({ title, detail, status, type: 'about:blank' }, status);
    const p = path.replace('/2', '');
    if (p === '/oauth2/token') {
      const [id, secret] = Buffer.from((headers.get('authorization') || '').replace('Basic ', ''), 'base64').toString().split(':').map(decodeURIComponent);
      if (!id || id !== body.client_id || secret.includes('wrong')) return json({ error: 'unauthorized_client', error_description: 'Missing valid authorization header' }, 401);
      if (body.grant_type === 'authorization_code') {
        const state = body.code.replace('code.', '');
        if (createHash('sha256').update(body.code_verifier).digest('base64url') !== world.challenges[state]) return json({ error: 'invalid_request', error_description: 'Value passed for the code verifier did not match the code challenge.' }, 400);
      } else if (!db.refresh.delete(body.refresh_token)) return json({ error: 'invalid_request', error_description: 'Value passed for the token was invalid.' }, 400); // each one works once
      const t = { access_token: next('xa-'), refresh_token: next('xr-'), expires_in: db.life ?? 7200, token_type: 'bearer', scope: 'tweet.read tweet.write users.read media.write offline.access' };
      db.access.add(t.access_token); db.refresh.add(t.refresh_token);
      return json(t);
    }
    if (!db.access.has((headers.get('authorization') || '').replace('Bearer ', ''))) return no(401, 'Unauthorized', 'Unauthorized');
    if (!db.credits) return no(402, 'CreditsDepleted', 'Your enrolled account does not have any credits to fulfill this request.');
    if (p === '/users/me') return json({ data: user });
    if (p === '/media/upload' && method === 'POST') { if (!(body.media instanceof File) || body.media_category !== 'tweet_image') return no(400, 'Invalid Request', 'media'); const id = next(); db.media[id] = { size: body.media.size }; return json({ data: { id, media_key: `3_${id}` } }); }
    if (p === '/media/upload/initialize') { const id = next(); db.media[id] = { total: body.total_bytes, type: body.media_type, got: 0, next: 0 }; return json({ data: { id, expires_after_secs: 86400 } }); }
    if (p === '/media/upload' && q.command === 'STATUS') { const m = db.media[q.media_id]; m.asked = (m.asked || 0) + 1; return json({ data: { id: q.media_id, processing_info: m.asked > 1 ? { state: 'succeeded', progress_percent: 100 } : { state: 'in_progress', check_after_secs: 1 } } }); }
    if (p === '/media/metadata') { db.media[body.id].alt = body.metadata?.alt_text?.text; return json({ data: { id: body.id } }); }
    const part = p.match(/^\/media\/upload\/(\d+)\/(append|finalize)$/);
    if (part) {
      const m = db.media[part[1]];
      if (part[2] === 'append') { if (Number(body.segment_index) !== m.next || body.media.size > 5 * 1048576) return no(400, 'Invalid Request', 'segment'); m.next += 1; m.got += body.media.size; return json({ data: {} }); }
      return m.got === m.total ? json({ data: { id: part[1], processing_info: { state: 'pending', check_after_secs: 1 } } }) : no(400, 'Invalid Request', 'incomplete');
    }
    if (p === '/tweets' && method === 'POST') {
      if (!body.text && !body.media) return no(400, 'Invalid Request', 'text');
      if (body.media?.media_ids.some((m) => !db.media[m])) return no(400, 'Invalid Request', 'Your media IDs are invalid.');
      if (!body.reply && db.tweets.some((t) => t.raw && t.text === body.text)) return no(403, 'Forbidden', 'You are not allowed to create a Tweet with duplicate content.');
      const t = { id: next(), raw: true, text: body.text || '', created_at: new Date().toISOString(), media: body.media?.media_ids, reply: body.reply?.in_reply_to_tweet_id, public_metrics: { impression_count: 0, like_count: 0, reply_count: 0, retweet_count: 0, quote_count: 0, bookmark_count: 0 } };
      (t.reply ? db.replies : db.tweets).unshift(t);
      return json({ data: { id: t.id, text: t.text } }, 201);
    }
    if (p === `/users/${ME}/tweets`) return json({ data: db.tweets.map((t) => ({ ...t, author_id: ME, attachments: t.media ? { media_keys: t.media.map((m) => `3_${m}`) } : undefined })), includes: { media: db.tweets.flatMap((t) => t.media || []).map((m) => ({ media_key: `3_${m}`, type: db.media[m].total ? 'video' : 'photo', url: art('route'), preview_image_url: art('rain') })) } });
    if (p === `/users/${ME}/mentions`) return json({ data: db.mentions, includes: { users: [{ id: '77', name: 'Ορέστης', username: 'orestis' }, { id: '78', name: 'Χαρά Λ.', username: 'xara_l' }], tweets: [db.tweets.at(-1)] } });
    return null;
  },
};
