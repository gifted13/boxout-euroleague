import { ago, art, json, next } from './world.mjs';

const ORG = 'urn:li:organization:5555', ME = 'urn:li:person:Dn4-aB';
let db;
const no = (status, message, code = 'ERROR') => json({ status, message, code }, status);

export const linkedin = {
  hosts: ['www.linkedin.com', 'api.linkedin.com', 'www.linkedin-upload.example'],
  reset() {
    db = { version: '202611', files: {}, access: {}, posts: [{ id: 'urn:li:share:8001', author: ORG, commentary: 'Νέες βάσεις ποδηλάτων σε έξι σχολεία\\. Μαζί με τον δήμο {hashtag|\\#|Θεσσαλονίκη}', publishedAt: ago(90).getTime(), lifecycleState: 'PUBLISHED', content: { media: { id: 'urn:li:image:A1' } } }],
      comments: [{ id: '6001', object: 'urn:li:activity:8001', commentUrn: 'urn:li:comment:(urn:li:activity:8001,6001)', actor: 'urn:li:person:zz', created: { time: ago(9).getTime() }, message: { text: 'Πότε θα έρθετε και στα δυτικά;' } }] };
    this.db = db;
  },
  answer({ method, host, path, url, q, body, headers }, world) {
    if (path === '/oauth/v2/accessToken') {
      if (body.client_secret.includes('wrong')) return json({ error: 'invalid_client', error_description: 'Client authentication failed' }, 401);
      if (!body.code?.startsWith('code.')) return json({ error: 'invalid_grant', error_description: 'The provided authorization grant is invalid' }, 400);
      const org = body.redirect_uri.endsWith('/linkedinorg');
      const access_token = next('la-'); db.access[access_token] = org;
      return json({ access_token, expires_in: db.life ?? 5184000, scope: world.scope });
    }
    if (host === 'www.linkedin-upload.example') { const f = db.files[q.f]; f.got = (f.got || 0) + body.length; return new Response(null, { status: 201, headers: { etag: `"e-${q.n || 0}"` } }); }
    const token = (headers.get('authorization') || '').replace('Bearer ', '');
    if (!(token in db.access)) return no(401, 'The token used in the request has expired', 'EXPIRED_ACCESS_TOKEN');
    if (path === '/v2/userinfo') return json({ sub: 'Dn4-aB', name: 'Δανάη Ρήγα', given_name: 'Δανάη', family_name: 'Ρήγα', picture: '' });
    if (headers.get('linkedin-version') !== db.version) return no(426, `Requested version ${headers.get('linkedin-version')} is not active`, 'NONEXISTENT_VERSION');
    if (headers.get('x-restli-protocol-version') !== '2.0.0') return no(400, 'Syntax exception in path variables');
    const p = path.replace('/rest', ''), isOrg = db.access[token];

    if (p === '/images' && q.action === 'initializeUpload') { const image = `urn:li:image:${next('C')}`; db.files[image] = {}; return json({ value: { image, uploadUrl: `https://www.linkedin-upload.example/up?f=${encodeURIComponent(image)}` } }); }
    if (p === '/videos' && q.action === 'initializeUpload') {
      const video = `urn:li:video:${next('D')}`, size = body.initializeUploadRequest.fileSizeBytes, part = 4 * 1048576;
      db.files[video] = { size, parts: Math.ceil(size / part) };
      return json({ value: { video, uploadToken: '', uploadInstructions: Array.from({ length: Math.ceil(size / part) }, (_, n) => ({ firstByte: n * part, lastByte: Math.min(size, (n + 1) * part) - 1, uploadUrl: `https://www.linkedin-upload.example/up?n=${n}&f=${encodeURIComponent(video)}` })) } });
    }
    if (p === '/videos' && q.action === 'finalizeUpload') { const r = body.finalizeUploadRequest, f = db.files[r.video]; if (f.got !== f.size || r.uploadedPartIds.join() !== Array.from({ length: f.parts }, (_, n) => `e-${n}`).join()) return no(400, 'Parts do not match'); f.final = true; return json({}); }
    const asset = decodeURIComponent(p).match(/^\/(images|videos)\/(.+)$/);
    // The permission of a personal profile only writes: it may send a file, not ask how it is doing.
    if (asset && !isOrg) return no(403, `Not enough permissions to access: ${p}`, 'ACCESS_DENIED');
    if (asset) { const f = db.files[asset[2]]; f.asked = (f.asked || 0) + 1; return json({ id: asset[2], status: f.asked > 1 ? 'AVAILABLE' : 'PROCESSING' }); }
    if (p === '/images' && q.ids) return json({ results: { 'urn:li:image:A1': { downloadUrl: art('basket') } } });

    if (p === '/posts' && method === 'POST') {
      if (body.author !== (isOrg ? ORG : ME)) return no(403, 'Not enough permissions to access: partnerApiPosts.CREATE');
      if (/(?<!\\)[(){}[\]<>@|*_~]/.test(body.commentary)) return no(400, 'Unescaped reserved character');
      const ids = [body.content?.media?.id, ...(body.content?.multiImage?.images || []).map((i) => i.id)].filter(Boolean);
      if (ids.some((i) => !db.files[i]?.got)) return no(400, 'Media not found');
      // A page can see when a file is ready. A profile finds out by being turned down.
      const early = ids.filter((i) => { const f = db.files[i]; f.posted = (f.posted || 0) + 1; return isOrg ? !(f.asked > 1) : i.includes(':video:') && f.posted <= (db.slow ?? 2); });
      if (early.length) return json({ message: `Media asset ${early[0]} is waiting upload`, status: 400, code: 'MEDIA_ASSET_WAITING_UPLOAD' }, 400);
      const id = `urn:li:share:${next()}`;
      db.posts.unshift({ ...body, id, publishedAt: Date.now() });
      return new Response(null, { status: 201, headers: { 'x-restli-id': id } });
    }
    if (!isOrg) return no(403, `Not enough permissions to access: ${p}`);
    if (p === '/organizationAcls') return json({ elements: [{ role: 'ADMINISTRATOR', state: 'APPROVED', organization: ORG, roleAssignee: ME }] });
    if (p === '/organizations/5555') return json({ id: 5555, localizedName: 'Πεταλιά', vanityName: 'petalia' });
    if (p === '/posts') return url.search.includes(encodeURIComponent(ORG)) ? json({ elements: db.posts.filter((x) => x.author === ORG) }) : no(400, 'author');
    if (p === '/organizationalEntityShareStatistics') {
      const totals = { impressionCount: 9120, uniqueImpressionsCount: 5230, clickCount: 311, likeCount: 188, commentCount: 24, shareCount: 17, engagement: 0.0592 };
      if (q.shares) return url.search.includes(`List(${encodeURIComponent('urn:li:share:')}`) ? json({ elements: [{ share: 'urn:li:share:8001', totalShareStatistics: totals }] }) : no(400, 'shares');
      const range = q.timeIntervals?.match(/^\(timeRange:\(start:(\d+),end:(\d+)\),timeGranularityType:DAY\)$/);
      if (q.timeIntervals && !range) return no(400, 'timeIntervals');
      if (range) return json({ elements: Array.from({ length: (range[2] - range[1]) / 864e5 }, (_, k) => ({ timeRange: { start: Number(range[1]) + k * 864e5, end: Number(range[1]) + (k + 1) * 864e5 }, totalShareStatistics: { impressionCount: 300 + ((k * 31) % 17) * 12, clickCount: 9 + ((k * 7) % 5) } })) });
      return json({ elements: [{ organizationalEntity: ORG, totalShareStatistics: totals }] });
    }
    if (p.startsWith('/networkSizes/')) return q.edgeType === 'COMPANY_FOLLOWED_BY_MEMBER' ? json({ firstDegreeSize: 4312 }) : no(400, 'edgeType');
    const talk = decodeURIComponent(p).match(/^\/socialActions\/(.+)\/comments$/);
    if (talk && method === 'GET') return json({ elements: db.comments.filter((c) => c.object === talk[1] || (talk[1] === 'urn:li:share:8001' && c.object === 'urn:li:activity:8001')) });
    // The first comment under a post of the page itself.
    if (talk && !body.parentComment) {
      if (!db.posts.some((x) => x.id === talk[1] && x.author === ORG) || body.object !== talk[1] || body.actor !== ORG) return no(400, 'Invalid post');
      const id = next(); db.comments.push({ id, object: talk[1], commentUrn: `urn:li:comment:(${talk[1]},${id})`, actor: ORG, created: { time: Date.now() }, message: body.message });
      return json({ id }, 201, { 'x-restli-id': id });
    }
    if (talk) {
      const c = db.comments.find((x) => x.commentUrn === talk[1]);
      if (!c || body.actor !== ORG || body.parentComment !== talk[1] || body.object !== c.object) return no(400, 'Invalid comment');
      const id = next(); (c.answers ||= []).push(body.message.text);
      return json({ id }, 201, { 'x-restli-id': id });
    }
    return null;
  },
};
