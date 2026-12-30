// What Facebook and Instagram share: one app, one sign-in, the Graph API.

import { createHmac } from 'node:crypto';
import { Problem } from '../problem.mjs';
import { WHO, request } from '../http.mjs';

export const VERSION = 'v27.0';
const GRAPH = `https://graph.facebook.com/${VERSION}`;
const SCOPES = ['pages_show_list', 'pages_read_engagement', 'pages_read_user_content', 'pages_manage_posts', 'pages_manage_engagement', 'read_insights',
  'business_management', 'instagram_basic', 'instagram_content_publish', 'instagram_manage_comments', 'instagram_manage_insights'];

/* Refusals of the Instagram publishing API that have a cause a person can fix. */
const CAUSES = {
  2207003: 'Το Instagram άργησε να διαβάσει το αρχείο. Δοκίμασε ξανά.',
  2207004: 'Η εικόνα είναι πολύ μεγάλη για το Instagram.',
  2207005: 'Το Instagram δεν δέχεται αυτόν τον τύπο εικόνας.',
  2207009: 'Η αναλογία της εικόνας είναι έξω από τα όρια του Instagram, 4:5 έως 1.91:1.',
  2207010: 'Η λεζάντα ξεπερνά τα όρια του Instagram: 2.200 χαρακτήρες, 30 hashtags, 20 mentions.',
  2207026: 'Το Instagram δεν δέχεται αυτή τη μορφή βίντεο. Χρειάζεται MP4 ή MOV με H.264 και AAC.',
  2207042: 'Ο λογαριασμός έφτασε το ημερήσιο όριο δημοσιεύσεων του Instagram.',
  2207050: 'Ο λογαριασμός είναι περιορισμένος. Άνοιξε το Instagram και δες τι ζητάει.',
  2207051: 'Το Instagram εμπόδισε την ανάρτηση ως πιθανό spam.',
};

const explain = (who, unsafe) => (status, data) => {
  const e = data?.error;
  if (!e || typeof e !== 'object') return null;
  const code = Number(e.code), said = e.error_user_msg || e.message || '';
  const known = CAUSES[e.error_subcode];
  if (known) return new Problem(known, 424, { code, said });
  if (code === 190 || code === 102) return new Problem(`${who} δεν δέχεται πια τη σύνδεση. Σύνδεσε ξανά τον λογαριασμό.`, 424, { reconnect: true, dead: true, code, said });
  if ([4, 17, 32, 613].includes(code) || (code >= 80000 && code < 80100)) return new Problem(`${who} έβαλε προσωρινό όριο στις κλήσεις. Δοκίμασε ξανά σε λίγη ώρα.`, 429, { code, said });
  if (code === 10 || (code >= 200 && code < 300)) return new Problem(`Λείπει κάποιο δικαίωμα. ${who} απάντησε: ${said}`, 424, { reconnect: true, code, said });
  // Code 1 usually means "try later", but a wrong App Secret comes with it too.
  if (/client secret|client_id|application id/i.test(said)) return new Problem(`${who} απάντησε: ${said}`, 424, { code, said });
  if (code === 1 || code === 2 || e.is_transient || status >= 500) return new Problem(`${who} έχει πρόβλημα αυτή τη στιγμή. Δοκίμασε ξανά σε λίγο.`, 502, { retry: true, unsure: unsafe, code, said });
  return new Problem(`${who} απάντησε: ${said}`, 424, { code, said });
};

/** A Graph API call with the account's own token. */
export async function graph(ctx, path, { method = 'GET', query, form, multipart, timeout, base = GRAPH, token } = {}) {
  const access_token = token || await ctx.token();
  const auth = { access_token, appsecret_proof: createHmac('sha256', ctx.app.secret).update(access_token).digest('hex') };
  const who = WHO[ctx.account?.network] || WHO.meta;
  const opts = { method, timeout, explain: explain(who, method !== 'GET') };
  if (multipart) { for (const [k, v] of Object.entries(auth)) multipart.set(k, v); opts.body = multipart; opts.query = query; }
  else if (method === 'GET' || method === 'DELETE') opts.query = { ...query, ...auth };
  else opts.form = { ...form, ...auth };
  return (await request(who, path.startsWith('https:') ? path : `${base}${path}`, opts)).data;
}

/** The upload host takes the whole file in one request, straight from memory. */
export async function sendFile(ctx, url, blob) {
  const who = WHO[ctx.account.network];
  const { data } = await request(who, url, { method: 'POST', headers: { authorization: `OAuth ${await ctx.token()}`, offset: '0', file_size: String(blob.size) }, body: blob, timeout: 8 * 60_000, explain: explain(who, true) });
  if (data.success === false) throw new Problem(`${who} δεν δέχτηκε το αρχείο. ${data.debug_info?.message || ''}`.trim(), 424);
}

/** Meta's newer apps can keep the permissions in a configuration of their own, and then its number takes the place of the list. */
export const authorizeUrl = ({ app, redirect, state }) => `https://www.facebook.com/${VERSION}/dialog/oauth?${new URLSearchParams({ client_id: app.id, redirect_uri: redirect, state, response_type: 'code',
  ...(app.config ? { config_id: app.config, override_default_response_type: 'true' } : { scope: SCOPES.join(','), auth_type: 'rerequest' }) })}`;

export async function exchange({ app, code, redirect }) {
  const token = (query) => request(WHO.meta, `${GRAPH}/oauth/access_token`, { query: { client_id: app.id, client_secret: app.secret, ...query }, explain: explain(WHO.meta) }).then((r) => r.data);
  const short = await token({ redirect_uri: redirect, code });
  // The long-lived one is what makes the page tokens last.
  const long = await token({ grant_type: 'fb_exchange_token', fb_exchange_token: short.access_token });
  return { access: long.access_token };
}

/** When the person has to agree again, as Facebook itself reports it. */
async function until({ app, token }) {
  const { data } = await request(WHO.meta, `${GRAPH}/debug_token`, { query: { input_token: token, access_token: `${app.id}|${app.secret}` }, explain: explain(WHO.meta) });
  const d = data.data || {};
  if (d.is_valid === false) throw new Problem('Το Facebook δεν δέχεται πια τη σύνδεση. Σύνδεσε ξανά τον λογαριασμό.', 424, { reconnect: true, dead: true });
  const ends = [d.expires_at, d.data_access_expires_at].filter((t) => t > 0);
  return ends.length ? Math.min(...ends) * 1000 : null;
}
export const check = async (ctx) => ({ expiresAt: await until({ app: ctx.app, token: await ctx.token() }) });

const IG = 'instagram_business_account{id,username,name,profile_picture_url}';

export async function candidates({ app, tokens, network }) {
  const ctx = { app, account: { network: 'facebook' }, token: async () => tokens.access };
  const pages = [];
  let next = await graph(ctx, '/me/accounts', { query: { fields: `id,name,username,access_token,tasks,picture{url},${IG}`, limit: 100 } });
  for (let k = 0; k < 5; k += 1) {
    pages.push(...(next.data || []));
    if (!next.paging?.next) break;
    next = await graph(ctx, '/me/accounts', { query: { fields: `id,name,username,access_token,tasks,picture{url},${IG}`, limit: 100, after: next.paging.cursors?.after } });
  }
  const perms = await graph(ctx, '/me/permissions').catch(() => ({ data: [] }));
  const refused = (perms.data || []).filter((p) => p.status === 'declined' && SCOPES.includes(p.permission)).map((p) => p.permission);
  const list = [];
  for (const p of pages) {
    if (!p.access_token) continue;
    const secret = { access: p.access_token };
    const expiresAt = await until({ app, token: p.access_token }).catch(() => null);
    if (network !== 'instagram') {
      list.push({ tokens: secret, account: { network: 'facebook', kind: 'page', name: p.name, handle: p.username ? `@${p.username}` : undefined, avatar: p.picture?.data?.url, detail: 'Σελίδα', remote: { id: p.id }, app: 'meta', expiresAt, can: ['publish', 'inbox', 'feed', 'insights', 'reviews'] } });
    }
    const ig = p.instagram_business_account;
    if (ig) list.push({ tokens: secret, account: { network: 'instagram', kind: 'business', name: ig.name || ig.username, handle: `@${ig.username}`, avatar: ig.profile_picture_url, remote: { id: ig.id, page: p.id }, app: 'meta', expiresAt, can: ['publish', 'inbox', 'feed', 'insights'] } });
  }
  const none = !pages.length ? 'Το Facebook δεν έδωσε καμία σελίδα. Πάτα πάλι Σύνδεση, μετά Edit settings στο παράθυρο του Facebook, και διάλεξε τη σελίδα σου.'
    : 'Καμία από τις σελίδες σου δεν έχει συνδεδεμένο επαγγελματικό λογαριασμό Instagram. Δες το πρώτο βήμα του οδηγού.';
  return { list, note: !list.length ? none : refused.length ? `Δεν έδωσες αυτά τα δικαιώματα, οπότε ό,τι τα χρειάζεται δεν θα δουλεύει: ${refused.join(', ')}.` : undefined };
}
