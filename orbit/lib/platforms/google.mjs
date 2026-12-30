// What Google Analytics, Business Profile and Google Play share: one client and one sign-in.

import { Problem } from '../problem.mjs';
import { WHO, request } from '../http.mjs';

const SCOPES = {
  gbp: 'https://www.googleapis.com/auth/business.manage',
  ga4: 'https://www.googleapis.com/auth/analytics.readonly',
  play: 'https://www.googleapis.com/auth/androidpublisher',
};

const explain = (unsafe) => (status, data) => {
  if (typeof data?.error === 'string') {
    const said = data.error_description || data.error;
    if (data.error === 'invalid_grant') return new Problem('Η Google δεν δέχεται πια τη σύνδεση. Σύνδεσε ξανά τον λογαριασμό.', 424, { reconnect: true, dead: true, said });
    return status >= 500 ? null : new Problem(`Η Google απάντησε: ${said}`, 424, { said });
  }
  const e = data?.error;
  if (!e) return null;
  const said = e.message || '';
  const info = (e.details || []).find((d) => d.reason) || {};
  if (info.reason === 'SERVICE_DISABLED' || /has not been used in project|it is disabled/i.test(said)) return new Problem('Το API δεν έχει ενεργοποιηθεί στο project σου. Άνοιξέ το από τον οδηγό και περίμενε λίγα λεπτά.', 424, { off: true, said });
  if (info.reason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT') return new Problem('Λείπει το δικαίωμα της Google. Σύνδεσε ξανά και άφησε τικαρισμένα όλα τα δικαιώματα.', 424, { reconnect: true, said });
  if (status === 401) return new Problem('Η Google δεν δέχεται πια τη σύνδεση. Σύνδεσε ξανά τον λογαριασμό.', 424, { reconnect: true, dead: true, said });
  if (status === 429) {
    if (String(info.metadata?.quota_limit_value) === '0') return new Problem('Η Google δεν έχει ανοίξει ακόμη αυτό το API για το project σου. Το όριο μένει 0 κλήσεις μέχρι να εγκριθεί η αίτησή σου.', 424, { off: true, said });
    return new Problem('Η Google έβαλε προσωρινό όριο στις κλήσεις. Δοκίμασε ξανά σε λίγο.', 429, { said });
  }
  if (status === 403) return new Problem(`Ο λογαριασμός Google δεν έχει πρόσβαση εδώ. Η Google απάντησε: ${said}`, 424, { off: true, said });
  if (status >= 500) return new Problem('Η Google έχει πρόβλημα αυτή τη στιγμή. Δοκίμασε ξανά σε λίγο.', 502, { retry: true, unsure: unsafe, said });
  return new Problem(`Η Google απάντησε: ${said}`, 424, { missing: status === 404, said });
};

export const call = async (ctx, url, { method = 'GET', ...rest } = {}) => (await request(WHO.google, url, { method, ...rest, headers: { authorization: `Bearer ${await ctx.token()}` }, explain: explain(method !== 'GET') })).data;

export const authorizeUrl = ({ app, redirect, state, challenge, network }) => `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: app.id, redirect_uri: redirect, response_type: 'code', scope: SCOPES[network], access_type: 'offline', prompt: 'consent select_account', state, code_challenge: challenge, code_challenge_method: 'S256' })}`;

const token = async (app, form) => (await request(WHO.google, 'https://oauth2.googleapis.com/token', { method: 'POST', form: { ...form, client_id: app.id, client_secret: app.secret }, explain: explain(false) })).data;

export async function exchange({ app, code, redirect, verifier, network }) {
  const t = await token(app, { grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier });
  if (t.scope && !t.scope.split(' ').includes(SCOPES[network])) throw new Problem('Το δικαίωμα έμεινε χωρίς τικ στο παράθυρο της Google. Σύνδεσε ξανά και τίκαρέ το.', 424);
  return { access: t.access_token, refresh: t.refresh_token, expiresAt: Date.now() + (t.expires_in || 3600) * 1000 };
}
export async function refresh(app, old) {
  const t = await token(app, { grant_type: 'refresh_token', refresh_token: old.refresh });
  return { access: t.access_token, refresh: t.refresh_token || old.refresh, expiresAt: Date.now() + (t.expires_in || 3600) * 1000 };
}

/** Every page of a list, up to a sensible end. */
export async function pages(ctx, url, query, field, max = 5) {
  const out = [];
  let pageToken;
  for (let k = 0; k < max; k += 1) {
    const r = await call(ctx, url, { query: { ...query, pageToken } });
    out.push(...(r[field] || []));
    pageToken = r.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}
