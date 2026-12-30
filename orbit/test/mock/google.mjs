import { createHash } from 'node:crypto';
import { ago, art, json, next } from './world.mjs';

const LOC = '4455667788', ACC = 'accounts/1122';
const no = (code, message, status, reason, metadata) => json({ error: { code, message, status, ...(reason && { details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason, domain: 'googleapis.com', metadata }] }) } }, code);
let db;

export const google = {
  hosts: ['oauth2.googleapis.com', 'analyticsadmin.googleapis.com', 'analyticsdata.googleapis.com', 'mybusinessaccountmanagement.googleapis.com', 'mybusinessbusinessinformation.googleapis.com', 'businessprofileperformance.googleapis.com', 'businessprofilereviews.googleapis.com', 'mybusiness.googleapis.com', 'androidpublisher.googleapis.com'],
  reset() {
    db = { access: {}, refresh: {}, approved: true, newReviews: true, revoked: false, posts: [],
      reviews: [{ id: 'AbC-1', name: 'Αναστασία Γ.', stars: 5, text: 'Πήραμε τέσσερα ποδήλατα για όλη τη μέρα. Μας ρύθμισαν τις σέλες και μας έδωσαν χάρτη.', at: ago(7) }, { id: 'AbC-2', name: 'Κώστας Δ.', stars: 4, text: '', at: ago(120), reply: { comment: 'Ευχαριστούμε πολύ, Κώστα!', reviewReplyState: 'APPROVED', updateTime: ago(100).toISOString() } }],
      play: [{ id: 'gp:AOq1', name: 'Παναγιώτης Λ.', stars: 3, text: 'Αργεί ο χάρτης\tΚαλή εφαρμογή, αλλά ο χάρτης αργεί να φορτώσει με δεδομένα κινητού.', at: ago(30) }] };
    this.db = db;
  },
  answer({ method, host, path, url, q, body, headers }, world) {
    if (host === 'oauth2.googleapis.com') {
      if (body.client_secret.includes('wrong')) return json({ error: 'invalid_client', error_description: 'The provided client secret is invalid.' }, 401);
      const grant = body.grant_type === 'refresh_token' ? !db.revoked && db.refresh[body.refresh_token] : createHash('sha256').update(body.code_verifier || '').digest('base64url') === world.challenges[body.code.replace('code.', '')] && (world.unticked ? 'openid' : world.scope);
      if (!grant) return json({ error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }, 400);
      const access_token = next('ga-'); db.access[access_token] = grant;
      if (body.grant_type === 'refresh_token') return json({ access_token, expires_in: 3599, scope: grant, token_type: 'Bearer' });
      const refresh_token = next('gr-'); db.refresh[refresh_token] = grant;
      return json({ access_token, refresh_token, expires_in: 3599, scope: grant, token_type: 'Bearer' });
    }
    const scope = db.access[(headers.get('authorization') || '').replace('Bearer ', '')];
    if (!scope) return no(401, 'Request had invalid authentication credentials.', 'UNAUTHENTICATED', 'ACCESS_TOKEN_EXPIRED');
    const needs = host.startsWith('analytics') ? 'analytics.readonly' : host.startsWith('androidpublisher') ? 'androidpublisher' : 'business.manage';
    if (!scope.endsWith(needs)) return no(403, 'Request had insufficient authentication scopes.', 'PERMISSION_DENIED', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT');

    /* Analytics */
    if (host === 'analyticsadmin.googleapis.com') return json({ accountSummaries: [{ displayName: 'Πεταλιά', propertySummaries: [{ property: 'properties/321', displayName: 'petalia.example' }, { property: 'properties/322', displayName: 'Εφαρμογή Πεταλιά' }] }] });
    if (host === 'analyticsdata.googleapis.com') {
      const report = (r) => {
        const names = r.metrics.map((m) => m.name), dim = r.dimensions?.[0]?.name;
        const val = (n, k) => ({ value: n === 'engagementRate' ? '0.617' : n === 'averageSessionDuration' ? '128.4' : String(Math.round((14208 / (k + 1)) * (1 + (n.length % 4) / 10))) });
        const days = Number(r.dateRanges[0].startDate.replace('daysAgo', '')) || 1;
        const keys = { undefined: [null], date: Array.from({ length: days }, (_, k) => ago((days - k) * 24).toISOString().slice(0, 10).replaceAll('-', '')), sessionDefaultChannelGroup: ['Organic Search', 'Direct', 'Organic Social'], sessionSourceMedium: ['google / organic', '(direct) / (none)'], unifiedPagePathScreen: ['/', '/baseis', '/times'], country: ['Greece', 'Germany'] }[dim];
        return { dimensionHeaders: dim ? [{ name: dim }] : undefined, metricHeaders: names.map((name) => ({ name, type: 'TYPE_INTEGER' })), rows: keys.map((v, k) => ({ dimensionValues: v === null ? undefined : [{ value: v }], metricValues: names.map((n) => val(n, dim === 'date' ? 20 + (k % 5) : k)) })), rowCount: keys.length, metadata: { currencyCode: 'EUR', timeZone: 'Europe/Athens' }, kind: 'analyticsData#runReport' };
      };
      if (path.endsWith(':batchRunReports')) return body.requests.length > 5 ? no(400, 'Too many requests in the batch', 'INVALID_ARGUMENT') : json({ reports: body.requests.map(report) });
      return json(report(body));
    }

    /* Google Play */
    if (host === 'androidpublisher.googleapis.com') {
      const [, pkg, id] = path.match(/\/applications\/([^/]+)\/reviews(?:\/(.+):reply)?$/) || [];
      if (pkg !== 'com.example.petalia') return no(404, `No application was found for the given package name.`, 'NOT_FOUND');
      if (id) {
        if (body.replyText.length > 350) return no(400, 'Reply is too long', 'INVALID_ARGUMENT');
        const r = db.play.find((x) => x.id === decodeURIComponent(id));
        r.reply = body.replyText;
        return json({ result: { replyText: body.replyText, lastEdited: { seconds: String(Math.floor(Date.now() / 1000)), nanos: 0 } } });
      }
      return json({ reviews: db.play.map((r) => ({ reviewId: r.id, authorName: r.name, comments: [{ userComment: { text: r.text, lastModified: { seconds: String(Math.floor(r.at / 1000)) }, starRating: r.stars, appVersionName: '4.2.0', deviceMetadata: { productName: 'Pixel 9' } } }, ...(r.reply ? [{ developerComment: { text: r.reply, lastModified: { seconds: String(Math.floor(Date.now() / 1000)) } } }] : [])] })) });
    }

    /* Business Profile */
    if (!db.approved) return no(429, `Quota exceeded for quota metric 'Requests' and limit 'Requests per minute' of service '${host}'`, 'RESOURCE_EXHAUSTED', 'RATE_LIMIT_EXCEEDED', { quota_limit_value: '0' });
    if (path === '/v1/accounts') return json({ accounts: [{ name: ACC, accountName: 'Δανάη Ρήγα', type: 'PERSONAL', role: 'PRIMARY_OWNER' }] });
    const place = { name: `locations/${LOC}`, title: 'Πεταλιά, Παραλία', storefrontAddress: { addressLines: ['Λεωφ. Νίκης 200'], locality: 'Θεσσαλονίκη' }, metadata: { hasVoiceOfMerchant: true } };
    if (path === `/v1/${ACC}/locations`) return q.readMask ? json({ locations: [place, { ...place, name: 'locations/9', title: 'Πεταλιά, Αποθήκη', metadata: { hasVoiceOfMerchant: false } }] }) : no(400, 'Request contains an invalid argument.', 'INVALID_ARGUMENT');
    if (host === 'mybusinessbusinessinformation.googleapis.com') return json(place);
    if (host === 'businessprofileperformance.googleapis.com') {
      const d = (n) => Date.UTC(q[`dailyRange.${n}.year`], q[`dailyRange.${n}.month`] - 1, q[`dailyRange.${n}.day`]);
      const n = (d('endDate') - d('startDate')) / 864e5 + 1;
      if (!(n > 0) || path !== `/v1/locations/${LOC}:fetchMultiDailyMetricsTimeSeries`) return no(400, 'Request contains an invalid argument.', 'INVALID_ARGUMENT');
      return json({ multiDailyMetricTimeSeries: [{ dailyMetricTimeSeries: url.searchParams.getAll('dailyMetrics').map((dailyMetric, m) => ({ dailyMetric, timeSeries: { datedValues: Array.from({ length: n }, (_, k) => { const t = new Date(d('startDate') + k * 864e5); return { date: { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() }, ...(k < n - 3 && (k + m) % 9 && { value: String(20 + ((k * 13 + m * 7) % 40)) }) }; }) } })) }] });
    }
    const view = (r) => ({ name: `locations/${LOC}/reviews/${r.id}`, reviewId: r.id, reviewer: { displayName: r.name }, starRating: r.stars, comment: r.text || undefined, createTime: r.at.toISOString(), updateTime: r.at.toISOString(), reviewReply: r.reply });
    if (host === 'businessprofilereviews.googleapis.com') {
      if (!db.newReviews) return no(403, 'Business Profile Reviews API has not been used in project 1 before or it is disabled.', 'PERMISSION_DENIED', 'SERVICE_DISABLED', { service: host });
      if (path === `/v1alpha/locations/${LOC}/reviewSummary`) return json({ averageRating: 4.6, reviewCount: 318 });
      if (path === `/v1alpha/locations/${LOC}/reviews`) return json({ reviews: db.reviews.map(view), totalSize: 318 });
      const r = db.reviews.find((x) => path === `/v1alpha/locations/${LOC}/reviews/${x.id}/reply`);
      if (r && method === 'PATCH') { r.reply = { comment: body.comment, reviewReplyState: 'PENDING', updateTime: new Date().toISOString() }; return json({ comment: body.comment }); }
      if (r && method === 'DELETE') { r.reply = undefined; return json({}); }
    }
    if (host === 'mybusiness.googleapis.com') {
      const at = `/v4/${ACC}/locations/${LOC}`, words = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'];
      if (path === `${at}/reviews`) return json({ reviews: db.reviews.map((r) => ({ ...view(r), name: `${ACC}/${view(r).name}`, starRating: words[r.stars], reviewReply: r.reply && { comment: r.reply.comment, updateTime: r.reply.updateTime } })), averageRating: 4.6, totalReviewCount: 318 });
      const r = db.reviews.find((x) => path === `${at}/reviews/${x.id}/reply`);
      if (r && method === 'PUT') { r.reply = { comment: body.comment, updateTime: new Date().toISOString() }; return json({ comment: body.comment, updateTime: r.reply.updateTime }); }
      if (path === `${at}/localPosts` && method === 'POST') {
        if (!body.summary || body.summary.length > 1500 || (body.callToAction?.actionType === 'CALL' && body.callToAction.url)) return no(400, 'Request contains an invalid argument.', 'INVALID_ARGUMENT');
        const p = { ...body, name: `${ACC}/locations/${LOC}/localPosts/${next()}`, state: 'PROCESSING', createTime: new Date().toISOString(), searchUrl: 'https://local.google.com/place?id=1' };
        db.posts.unshift(p); return json(p);
      }
      if (path === `${at}/localPosts`) return json({ localPosts: db.posts.map((p) => ({ ...p, state: 'LIVE', media: p.media?.map((m) => ({ ...m, googleUrl: art('sale') })) })) });
    }
    return null;
  },
};
