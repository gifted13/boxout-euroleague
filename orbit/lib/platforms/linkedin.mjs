// Two separate LinkedIn apps: one for a person's own profile, and one with the
// Community Management API for company pages.

import { Problem } from '../problem.mjs';
import { WHO, iso, metrics, poll, request } from '../http.mjs';

const REST = 'https://api.linkedin.com/rest';
/**
 * LinkedIn brings out a version of its API every month and retires it after a
 * year. When this one goes, Orbit moves on by itself to one of later months.
 */
const KNOWN = '202611';
let version = KNOWN;
const monthsAgo = (n) => { const d = new Date(Date.now()); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 1)).toISOString().slice(0, 7).replace('-', ''); };
export const versions = () => [...new Set([version, KNOWN, monthsAgo(2), monthsAgo(5), monthsAgo(8)])];

const SCOPES = {
  linkedin: 'openid profile w_member_social',
  linkedinorg: 'rw_organization_admin r_organization_social w_organization_social r_organization_social_feed w_organization_social_feed',
};
const urn = (ctx) => ctx.account.remote.urn;
const org = (ctx) => ctx.account.kind === 'organization';
const enc = encodeURIComponent;

const explain = (unsafe) => (status, data) => {
  const said = data?.message || data?.error_description || '';
  const codes = status < 500 ? JSON.stringify(data || {}) : '';
  if (/ASSET_WAITING_UPLOAD|ASSET_PROCESSING\b|still (being )?process|not (yet )?ready/i.test(codes)) return new Problem('Το LinkedIn επεξεργάζεται ακόμη το αρχείο.', 424, { early: true, said });
  if (/ASSET_PROCESSING_FAILED/.test(codes)) return new Problem('Το LinkedIn δεν μπόρεσε να επεξεργαστεί το αρχείο.', 424, { said });
  if (status === 426 || /version .* is not active/i.test(said)) return new Problem('Το LinkedIn απέσυρε την έκδοση του API που ζητήθηκε.', 424, { outdated: true, said });
  if (status === 401 || data?.error === 'invalid_grant') return new Problem('Η σύνδεση με το LinkedIn έληξε. Σύνδεσε ξανά τον λογαριασμό.', 424, { reconnect: true, dead: true, said });
  if (status === 403) return new Problem(`Λείπει κάποιο δικαίωμα. Το LinkedIn απάντησε: ${said}`, 424, { reconnect: true, denied: true, said });
  if (status === 422 && /duplicate/i.test(said)) return new Problem('Το LinkedIn λέει ότι η ίδια ανάρτηση υπάρχει ήδη.', 424, { said });
  if (status === 429) return new Problem('Το LinkedIn έφτασε το ημερήσιο όριο κλήσεων της εφαρμογής σου. Δοκίμασε ξανά αύριο.', 429, { said });
  if (status >= 500) return new Problem('Το LinkedIn έχει πρόβλημα αυτή τη στιγμή. Δοκίμασε ξανά σε λίγο.', 502, { retry: true, unsure: unsafe, said });
  return null;
};

async function call(ctx, path, { method = 'GET', headers, ...rest } = {}) {
  const auth = { authorization: `Bearer ${await ctx.token()}`, 'x-restli-protocol-version': '2.0.0' };
  for (const v of versions()) {
    try {
      const r = await request(WHO.linkedin, `${REST}${path}`, { method, ...rest, headers: { ...auth, 'linkedin-version': v, ...headers }, explain: explain(method !== 'GET') });
      version = v;
      return r;
    } catch (e) { if (!e.outdated) throw e; }
  }
  throw new Problem('Το LinkedIn δεν δέχτηκε καμία έκδοση του API που ξέρει το Orbit. Το Orbit χρειάζεται αναβάθμιση.', 424);
}
const read = async (ctx, path, rest) => (await call(ctx, path, rest)).data;

/* ---------- connecting ---------- */

const authorizeUrl = ({ app, redirect, state, network }) => `https://www.linkedin.com/oauth/v2/authorization?${new URLSearchParams({ response_type: 'code', client_id: app.id, redirect_uri: redirect, state, scope: SCOPES[network] })}`;

async function token(app, form) {
  const { data } = await request(WHO.linkedin, 'https://www.linkedin.com/oauth/v2/accessToken', { method: 'POST', form: { ...form, client_id: app.id, client_secret: app.secret }, explain: explain(false) });
  return { access: data.access_token, refresh: data.refresh_token || null, expiresAt: Date.now() + (data.expires_in || 5184000) * 1000, refreshEnds: data.refresh_token_expires_in ? Date.now() + data.refresh_token_expires_in * 1000 : null };
}
const exchange = ({ app, code, redirect }) => token(app, { grant_type: 'authorization_code', code, redirect_uri: redirect });
/** Only apps with a partner programme get a refresh token. The others ask again every 60 days. */
const refresh = async (app, t) => { const n = await token(app, { grant_type: 'refresh_token', refresh_token: t.refresh }); return { ...n, refresh: n.refresh || t.refresh, refreshEnds: n.refreshEnds || t.refreshEnds }; };
const ends = (t) => (t.refresh ? t.refreshEnds : t.expiresAt);

async function candidates({ app, tokens, network }) {
  const ctx = { app, token: async () => tokens.access };
  if (network === 'linkedin') {
    const { data: u } = await request(WHO.linkedin, 'https://api.linkedin.com/v2/userinfo', { headers: { authorization: `Bearer ${tokens.access}` }, explain: explain(false) });
    return { list: [{ tokens, account: { network: 'linkedin', kind: 'person', name: u.name || [u.given_name, u.family_name].filter(Boolean).join(' '), avatar: u.picture, detail: 'Προσωπικό προφίλ', remote: { id: u.sub, urn: `urn:li:person:${u.sub}` }, app: 'linkedin', expiresAt: ends(tokens), can: ['publish'] } }] };
  }
  const roles = await read(ctx, '/organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED&count=100');
  const ids = [...new Set((roles.elements || []).map((r) => String(r.organization || r.organizationalTarget || '').match(/^urn:li:organization:(\d+)$/)?.[1]).filter(Boolean))];
  const list = [];
  for (const id of ids.slice(0, 50)) {
    const o = await read(ctx, `/organizations/${id}`).catch(() => null);
    list.push({ tokens, account: { network: 'linkedin', kind: 'organization', name: o?.localizedName || `Σελίδα ${id}`, detail: 'Εταιρική σελίδα', remote: { id, urn: `urn:li:organization:${id}`, vanity: o?.vanityName }, app: 'linkedinorg', expiresAt: ends(tokens), can: ['publish', 'inbox', 'feed', 'insights'] } });
  }
  return { list, note: list.length ? undefined : 'Το LinkedIn δεν έδωσε σελίδα όπου να είσαι διαχειριστής (Super admin).' };
}
async function check(ctx) {
  if (org(ctx)) await read(ctx, `/organizations/${ctx.account.remote.id}`);
  else await request(WHO.linkedin, 'https://api.linkedin.com/v2/userinfo', { headers: { authorization: `Bearer ${await ctx.token()}` }, explain: explain(false) });
  return {};
}

/* ---------- publishing ---------- */

/** LinkedIn reads these characters as formatting unless they are escaped. Hashtags stay as they are. */
export const littleText = (s) => s.replace(/[|{}@[\]()<>\\*_~]/g, '\\$&').replace(/#(?![\p{L}\p{N}_])/gu, '\\#');

const slow = () => new Problem('Το LinkedIn άργησε να επεξεργαστεί το αρχείο. Δοκίμασε ξανά.', 504);

/**
 * Waits until LinkedIn has finished with a file. The permission of a personal
 * profile is only for writing, so there it may not say. Then the post itself is
 * the question: LinkedIn turns it down for as long as the file is not ready.
 */
async function settled(ctx, path, video) {
  const r = await poll(video ? 5000 : 2000, video ? 8 * 60_000 : 60_000, async () => {
    const s = await read(ctx, path).catch((e) => { if (e.denied) return { status: 'AVAILABLE' }; throw e; });
    if (/FAILED/.test(s.status || '')) throw new Problem(`Το LinkedIn δεν μπόρεσε να επεξεργαστεί το αρχείο. ${s.processingFailureReason || ''}`.trim(), 424);
    return s.status === 'AVAILABLE' ? s : null;
  });
  if (!r) throw slow();
}

async function upload(ctx, m) {
  if (m.type === 'image') {
    const { value } = await read(ctx, '/images?action=initializeUpload', { method: 'POST', json: { initializeUploadRequest: { owner: urn(ctx) } } });
    await request(WHO.linkedin, value.uploadUrl, { method: 'PUT', headers: { authorization: `Bearer ${await ctx.token()}`, 'content-type': 'image/jpeg' }, body: m.blob, timeout: 90_000, explain: explain(true) });
    if (org(ctx)) await settled(ctx, `/images/${enc(value.image)}`, false);
    return value.image;
  }
  const { value } = await read(ctx, '/videos?action=initializeUpload', { method: 'POST', json: { initializeUploadRequest: { owner: urn(ctx), fileSizeBytes: m.blob.size, uploadCaptions: false, uploadThumbnail: false } } });
  const tags = [];
  for (const part of value.uploadInstructions) {
    const r = await request(WHO.linkedin, part.uploadUrl, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: m.blob.slice(part.firstByte, part.lastByte + 1), timeout: 3 * 60_000, explain: explain(true) });
    tags.push((r.headers.get('etag') || '').replace(/^"|"$/g, ''));
  }
  await call(ctx, '/videos?action=finalizeUpload', { method: 'POST', json: { finalizeUploadRequest: { video: value.video, uploadToken: value.uploadToken || '', uploadedPartIds: tags } } });
  await settled(ctx, `/videos/${enc(value.video)}`, true);
  return value.video;
}

const link = (id) => `https://www.linkedin.com/feed/update/${id}/`;

async function publish(ctx, { text, media, options }, commit) {
  const ids = [];
  for (const m of media) ids.push(await upload(ctx, m));
  const alt = (m) => (m.alt ? { altText: m.alt } : {});
  const content = !ids.length ? undefined : ids.length > 1 ? { multiImage: { images: ids.map((id, k) => ({ id, ...alt(media[k]) })) } } : { media: { id: ids[0], ...(media[0].type === 'image' ? alt(media[0]) : { title: text.slice(0, 80) || undefined }) } };
  const json = { author: urn(ctx), commentary: littleText(text), visibility: org(ctx) ? 'PUBLIC' : options.visibility || 'PUBLIC',
    distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] }, ...(content && { content }), lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false };
  const r = await commit(async () => {
    // Turned down as too early, nothing is public yet, so it is safe to ask again.
    const made = await poll(10_000, 4 * 60_000, () => call(ctx, '/posts', { method: 'POST', timeout: 60_000, json }).catch((e) => { if (e.early) return null; throw e; }));
    if (!made) throw slow();
    return made;
  });
  const id = r.headers.get('x-restli-id') || r.headers.get('x-linkedin-id');
  return { remoteId: id, url: id ? link(id) : undefined };
}

/** The first comment under a post of the company page. */
const comment = (ctx, { remoteId, text }) => call(ctx, `/socialActions/${enc(remoteId)}/comments`, { method: 'POST', json: { actor: urn(ctx), object: remoteId, message: { text } } });

/* ---------- reading, company pages only ---------- */

const unescape = (s) => String(s || '').replace(/\\([\p{P}\p{S}])/gu, '$1').replace(/\{hashtag\|\\?#\|([^}]+)\}/g, '#$1').replace(/@\[([^\]]+)\]\([^)]*\)/g, '$1');

async function posts(ctx, count = 12) {
  const r = await read(ctx, `/posts?author=${enc(urn(ctx))}&q=author&count=${count}&sortBy=LAST_MODIFIED`, { headers: { 'x-restli-method': 'FINDER' } });
  return (r.elements || []).filter((p) => p.lifecycleState === 'PUBLISHED');
}
const assets = (p) => [p.content?.media?.id, ...(p.content?.multiImage?.images || []).map((i) => i.id)].filter(Boolean);

/** Addresses of the pictures, which LinkedIn gives apart from the posts. */
async function pictures(ctx, list) {
  const ids = [...new Set(list.flatMap(assets).filter((i) => i.startsWith('urn:li:image:')))].slice(0, 50);
  if (!ids.length) return {};
  const r = await read(ctx, `/images?ids=List(${ids.map(enc).join(',')})`, { headers: { 'x-restli-method': 'BATCH_GET' } }).catch(() => ({}));
  return Object.fromEntries(Object.entries(r.results || {}).map(([k, v]) => [k, v.downloadUrl]));
}

async function feed(ctx) {
  const list = await posts(ctx);
  const of = (kind) => list.map((p) => p.id).filter((i) => i.startsWith(`urn:li:${kind}:`));
  const stats = async (param, ids) => (ids.length ? (await read(ctx, `/organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=${enc(urn(ctx))}&${param}=List(${ids.map(enc).join(',')})`).catch((e) => { if (e.dead) throw e; return {}; })).elements || [] : []);
  const [images, shares, ugc] = await Promise.all([pictures(ctx, list), stats('shares', of('share')), stats('ugcPosts', of('ugcPost'))]);
  const by = Object.fromEntries([...shares, ...ugc].map((s) => [s.share || s.ugcPost, s.totalShareStatistics]));
  return list.map((p) => { const n = by[p.id] || {};
    return { remoteId: p.id, at: iso(p.publishedAt || p.createdAt), text: unescape(p.commentary), url: link(p.id),
      media: assets(p).map((i) => (i.startsWith('urn:li:video:') ? { type: 'video' } : { type: 'image', url: images[i], thumb: images[i] })),
      metrics: metrics({ impressionCount: n.impressionCount, uniqueImpressionsCount: n.uniqueImpressionsCount, clickCount: n.clickCount, likeCount: n.likeCount, commentCount: n.commentCount, shareCount: n.shareCount }) }; });
}

async function inbox(ctx) {
  const list = (await posts(ctx)).slice(0, 10);
  const out = await Promise.all(list.map(async (p) => {
    const r = await read(ctx, `/socialActions/${enc(p.id)}/comments?count=30`).catch((e) => { if (e.dead || e.status === 429 || e.reconnect) throw e; return {}; });
    return (r.elements || []).filter((c) => c.actor !== urn(ctx)).map((c) => ({
      id: `li-${c.id || c.commentUrn?.match(/,(\d+)\)/)?.[1]}`, target: JSON.stringify([c.object, c.commentUrn]), kind: 'comment', at: iso(c.created?.time), author: { name: String(c.actor).startsWith('urn:li:organization:') ? 'Σελίδα στο LinkedIn' : 'Μέλος του LinkedIn' },
      text: (c.message?.text || '').trim(), url: `${link(p.id)}?commentUrn=${enc(c.commentUrn || '')}`, media: [], parent: { text: unescape(p.commentary), url: link(p.id), media: null }, replies: [], canReply: true }));
  }));
  return out.flat();
}

async function reply(ctx, { target, text }) {
  const [object, parentComment] = JSON.parse(target);
  const r = await call(ctx, `/socialActions/${enc(parentComment)}/comments`, { method: 'POST', json: { actor: urn(ctx), object, parentComment, message: { text } } });
  return { id: r.data.id || r.headers.get('x-restli-id') };
}

async function insights(ctx, { days }) {
  const day = 864e5, end = Math.floor(Date.now() / day) * day, start = end - days * day;
  const range = `timeIntervals=(timeRange:(start:${start},end:${end}),timeGranularityType:DAY)`;
  const base = `q=organizationalEntity&organizationalEntity=${enc(urn(ctx))}`;
  const soft = (p) => p.catch((e) => { if (e.dead || e.status === 429) throw e; return null; });
  const [size, life, daily] = await Promise.all([
    soft(read(ctx, `/networkSizes/${enc(urn(ctx))}?edgeType=COMPANY_FOLLOWED_BY_MEMBER`)),
    soft(read(ctx, `/organizationalEntityShareStatistics?${base}`)),
    soft(read(ctx, `/organizationalEntityShareStatistics?${base}&${range}`)),
  ]);
  const n = life?.elements?.[0]?.totalShareStatistics || {};
  const rows = (daily?.elements || []).filter((e) => e.timeRange?.start).sort((a, b) => a.timeRange.start - b.timeRange.start);
  const line = (key) => ({ key, points: rows.map((e) => [new Date(e.timeRange.start).toISOString().slice(0, 10), e.totalShareStatistics?.[key] ?? 0]) });
  return {
    tiles: [...metrics({ companyFollowers: size?.firstDegreeSize, impressionCount: n.impressionCount, uniqueImpressionsCount: n.uniqueImpressionsCount, clickCount: n.clickCount, likeCount: n.likeCount, commentCount: n.commentCount, shareCount: n.shareCount }), ...(n.engagement !== undefined ? [{ key: 'engagement', value: n.engagement, unit: 'percent' }] : [])],
    series: rows.length ? ['impressionCount', 'clickCount'].map(line) : [],
    notes: ['Τα σύνολα του LinkedIn αφορούν όλες τις αναρτήσεις του τελευταίου χρόνου. Τα γραφήματα δείχνουν το διάστημα που διάλεξες.'],
  };
}

export default { app: 'linkedin', authorizeUrl, exchange, refresh, candidates, check, ends, publish, comment, feed, inbox, reply, insights };
