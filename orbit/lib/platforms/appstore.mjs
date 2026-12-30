// The App Store Connect API has no sign-in window: the key itself makes the tokens.

import { createPrivateKey, sign } from 'node:crypto';
import { Problem } from '../problem.mjs';
import { WHO, iso, request } from '../http.mjs';

const API = 'https://api.appstoreconnect.apple.com';

const explain = (unsafe) => (status, data) => {
  const e = data?.errors?.[0];
  const said = e?.detail || e?.title || '';
  if (status === 401) return new Problem('Η Apple δεν δέχτηκε το κλειδί. Έλεγξε ότι το Key ID ταιριάζει με το αρχείο .p8 και ότι δεν έχει ανακληθεί.', 424, { reconnect: true, dead: true, said });
  if (status === 403) return new Problem(`Ο ρόλος του κλειδιού δεν το επιτρέπει. Η Apple απάντησε: ${said}`, 424, { reconnect: true, said });
  if (status === 429) return new Problem('Η Apple έβαλε προσωρινό όριο στις κλήσεις. Δοκίμασε ξανά σε λίγη ώρα.', 429, { said });
  if (status >= 500) return new Problem('Η Apple έχει πρόβλημα αυτή τη στιγμή. Δοκίμασε ξανά σε λίγο.', 502, { retry: true, unsure: unsafe, said });
  return said ? new Problem(`Η Apple απάντησε: ${said}`, 424, { said }) : null;
};

/** A token that lasts fifteen minutes. Apple allows twenty. */
export function access({ issuer, key, p8 }) {
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const head = `${part({ alg: 'ES256', kid: key, typ: 'JWT' })}.${part({ iss: issuer, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' })}`;
  let pem;
  try { pem = createPrivateKey(p8); } catch { throw new Problem('Το αρχείο .p8 δεν διαβάζεται. Κατέβασέ το ξανά από το App Store Connect, ή φτιάξε νέο κλειδί.', 422); }
  if (pem.asymmetricKeyType !== 'ec') throw new Problem('Το αρχείο δεν είναι κλειδί του App Store Connect.', 422);
  return `${head}.${sign('sha256', Buffer.from(head), { key: pem, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

const call = async (ctx, path, { method = 'GET', ...rest } = {}) => (await request(WHO.appstore, `${API}${path}`, { method, ...rest, headers: { authorization: `Bearer ${await ctx.token()}` }, explain: explain(method !== 'GET') })).data;

/** The public store page: the icon, and the stars of one country's store. */
async function store(id) {
  for (const [country, name] of [['gr', 'Ελλάδας'], ['us', 'ΗΠΑ']]) {
    const r = await request(WHO.appstore, 'https://itunes.apple.com/lookup', { query: { id, country }, timeout: 8000 }).catch(() => null);
    const a = r?.data?.results?.[0];
    if (a) return { icon: a.artworkUrl100 || a.artworkUrl60, average: a.averageUserRating, count: a.userRatingCount, name };
  }
  return null;
}

async function candidates({ app }) {
  const ctx = { app, token: async () => access(app) };
  const r = await call(ctx, '/v1/apps', { query: { limit: 100, 'fields[apps]': 'name,bundleId' } });
  const list = await Promise.all((r.data || []).map(async (a) => ({ account: { network: 'appstore', kind: 'app', name: a.attributes?.name || a.id, detail: a.attributes?.bundleId, avatar: (await store(a.id))?.icon, remote: { id: a.id }, app: 'appstore', can: ['reviews'] } })));
  return { list, note: list.length ? undefined : 'Το κλειδί δεν βλέπει καμία εφαρμογή στο App Store Connect.' };
}
async function check(ctx) {
  const a = await call(ctx, `/v1/apps/${ctx.account.remote.id}`, { query: { 'fields[apps]': 'name,bundleId' } });
  return { name: a.data?.attributes?.name, avatar: (await store(ctx.account.remote.id))?.icon };
}

/* ---------- reviews ---------- */

// Apple writes countries with three letters, the browser names them from two.
const CODES = 'AFGAFALBALDZADZASMASANDADAGOAOAIAAIATGAGARGARARMAMABWAWAUSAUAUTATAZEAZBHSBSBHRBHBGDBDBRBBBBLRBYBELBEBLZBZBENBJBMUBMBTNBTBOLBOBIHBABWABWBVTBVBRABRIOTIOBRNBNBGRBGBFABFBDIBIKHMKHCMRCMCANCACPVCVCYMKYCAFCFTCDTDCHLCLCHNCNCXRCXCCKCCCOLCOCOMKMCOGCGCODCDCOKCKCRICRCIVCIHRVHRCUBCUCYPCYCZECZDNKDKDJIDJDMADMDOMDOECUECEGYEGSLVSVGNQGQERIERESTEEETHETFLKFKFROFOFJIFJFINFIFRAFRGUFGFPYFPFATFTFGABGAGMBGMGEOGEDEUDEGHAGHGIBGIGRCGRGRLGLGRDGDGLPGPGUMGUGTMGTGINGNGNBGWGUYGYHTIHTHMDHMVATVAHNDHNHKGHKHUNHUISLISINDINIDNIDIRNIRIRQIQIRLIEISRILITAITJAMJMJPNJPJORJOKAZKZKENKEKIRKIPRKKPKORKRKWTKWKGZKGLAOLALVALVLBNLBLSOLSLBRLRLBYLYLIELILTULTLUXLUMACMOMDGMGMWIMWMYSMYMDVMVMLIMLMLTMTMHLMHMTQMQMRTMRMUSMUMYTYTMEXMXFSMFMMDAMDMCOMCMNGMNMSRMSMARMAMOZMZMMRMMNAMNANRUNRNPLNPNLDNLNCLNCNZLNZNICNINERNENGANGNIUNUNFKNFMNPMPMKDMKNORNOOMNOMPAKPKPLWPWPSEPSPANPAPNGPGPRYPYPERPEPHLPHPCNPNPOLPLPRTPTPRIPRQATQAREUREROURORUSRURWARWSHNSHKNAKNLCALCSPMPMVCTVCWSMWSSMRSMSTPSTSAUSASENSNSYCSCSLESLSGPSGSVKSKSVNSISLBSBSOMSOZAFZASGSGSESPESLKALKSDNSDSURSRSJMSJSWZSZSWESECHECHSYRSYTWNTWTJKTJTZATZTHATHTLSTLTGOTGTKLTKTONTOTTOTTTUNTNTURTRTKMTMTCATCTUVTVUGAUGUKRUAAREAEGBRGBUSAUSUMIUMURYUYUZBUZVUTVUVENVEVNMVNVGBVGVIRVIWLFWFESHEHYEMYEZMBZMZWEZWALAAXBESBQCUWCWGGYGGIMNIMJEYJEMNEMEBLMBLMAFMFSRBRSSXMSXSSDSSXKKXK'.match(/.{5}/g);
const names = new Intl.DisplayNames(['el'], { type: 'region' });
const country = (code) => { const two = code === 'XKS' ? 'XK' : CODES.find((c) => c.startsWith(code))?.slice(3); return two ? names.of(two) : code; };
const reply = (d) => ({ id: d.id, text: d.attributes?.responseBody || '', at: iso(d.attributes?.lastModifiedDate), state: d.attributes?.state === 'PENDING_PUBLISH' ? 'pending' : 'published' });

async function reviews(ctx) {
  const [r, s] = await Promise.all([call(ctx, `/v1/apps/${ctx.account.remote.id}/customerReviews`, { query: { limit: 100, sort: '-createdDate', include: 'response' } }), store(ctx.account.remote.id)]);
  const replies = new Map((r.included || []).filter((x) => x.type === 'customerReviewResponses').map((x) => [x.id, x]));
  return {
    summary: s?.average ? { average: s.average, count: s.count, ratings: true, note: `Στο App Store ${s.name}` } : { average: null, note: 'Η Apple δεν έδωσε μέσο όρο βαθμολογίας.' },
    items: (r.data || []).map((x) => { const a = x.attributes || {}, d = replies.get(x.relationships?.response?.data?.id);
      return { id: `as-${x.id}`, target: x.id, at: iso(a.createdDate), author: a.reviewerNickname || 'Χρήστης του App Store', stars: a.rating, title: a.title, text: a.body || '', territory: a.territory && country(a.territory), reply: d ? reply(d) : null }; }),
  };
}
async function answer(ctx, { target, text }) {
  const r = await call(ctx, '/v1/customerReviewResponses', { method: 'POST', json: { data: { type: 'customerReviewResponses', attributes: { responseBody: text }, relationships: { review: { data: { type: 'customerReviews', id: target } } } } } });
  return reply(r.data);
}
const unanswer = (ctx, { reply: id }) => call(ctx, `/v1/customerReviewResponses/${encodeURIComponent(id)}`, { method: 'DELETE' });

export default { app: 'appstore', access, candidates, check, reviews, answer, unanswer };
