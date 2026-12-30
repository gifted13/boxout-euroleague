import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { ago, art, json, next } from './world.mjs';

// The key the "portal" hands out, made afresh so that no key sits in the repository.
const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
export const p8 = pair.privateKey.export({ type: 'pkcs8', format: 'pem' });
export const issuer = '57246542-96fe-1a63-e053-0824d011072a', key = '2X9R4HXF34';
const no = (status, code, title, detail) => json({ errors: [{ id: '1', status: String(status), code, title, detail }] }, status);
let db;

export const apple = {
  hosts: ['api.appstoreconnect.apple.com', 'itunes.apple.com'],
  reset() { db = { reviews: [{ id: '0001', rating: 2, title: 'Με βγάζει συνέχεια', body: 'Μετά την ενημέρωση ξαναζητάει σύνδεση κάθε φορά που την ανοίγω.', reviewerNickname: 'mariosk_', createdDate: ago(11).toISOString(), territory: 'GRC' }], replies: {} }; this.db = db; },
  answer({ method, host, path, q, body, headers }) {
    if (host === 'itunes.apple.com') return json(q.country === 'gr' ? { resultCount: 1, results: [{ artworkUrl100: art('logo'), averageUserRating: 4.4, userRatingCount: 902 }] } : { resultCount: 0, results: [] });
    const [h, c, s] = (headers.get('authorization') || '').replace('Bearer ', '').split('.');
    const read = (x) => JSON.parse(Buffer.from(x || 'e30', 'base64url'));
    const good = s && read(h).alg === 'ES256' && read(h).kid === key && read(c).iss === issuer && read(c).aud === 'appstoreconnect-v1' && read(c).exp - read(c).iat <= 1200 && verify('sha256', Buffer.from(`${h}.${c}`), { key: createPublicKey(pair.publicKey.export({ type: 'spki', format: 'pem' })), dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'));
    if (!good) return no(401, 'NOT_AUTHORIZED', 'Authentication credentials are missing or invalid.', 'Provide a properly configured and signed bearer token.');
    const app = { type: 'apps', id: '6400000001', attributes: { name: 'Πεταλιά: ποδήλατα', bundleId: 'com.example.petalia' } };
    if (path === '/v1/apps') return json({ data: [app] });
    if (path === `/v1/apps/${app.id}`) return json({ data: app });
    if (path === `/v1/apps/${app.id}/customerReviews`) return json({ data: db.reviews.map(({ id, ...attributes }) => ({ type: 'customerReviews', id, attributes, relationships: { response: db.replies[id] ? { data: { type: 'customerReviewResponses', id: db.replies[id].id } } : {} } })), included: Object.values(db.replies) });
    if (path === '/v1/customerReviewResponses' && method === 'POST') { const review = body.data.relationships.review.data.id; db.replies[review] = { type: 'customerReviewResponses', id: next('r'), attributes: { responseBody: body.data.attributes.responseBody, lastModifiedDate: new Date().toISOString(), state: 'PENDING_PUBLISH' } }; return json({ data: db.replies[review] }, 201); }
    const gone = Object.entries(db.replies).find(([, r]) => path === `/v1/customerReviewResponses/${r.id}`);
    if (gone && method === 'DELETE') { delete db.replies[gone[0]]; return new Response(null, { status: 204 }); }
    return no(404, 'NOT_FOUND', 'The specified resource does not exist', path);
  },
};
