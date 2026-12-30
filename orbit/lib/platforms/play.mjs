import { Problem } from '../problem.mjs';
import { iso } from '../http.mjs';
import { authorizeUrl, call, exchange, refresh } from './google.mjs';

const url = (pkg) => `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(pkg)}/reviews`;
const NAME = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;

// Google Play has no list of apps, so the person names theirs.
const candidates = async () => ({ list: [], ask: 'package' });
async function byName({ app, tokens }, pkg) {
  if (!NAME.test(pkg || '')) throw new Problem('Το όνομα πακέτου μοιάζει με com.example.app.', 422);
  await call({ app, token: async () => tokens.access }, url(pkg), { query: { maxResults: 1 } }).catch((e) => {
    if (e.missing) throw new Problem(`Η Google δεν βρήκε εφαρμογή με όνομα ${pkg}.`, 422);
    if (e.off && /permission/i.test(e.said || '')) throw new Problem('Αυτός ο λογαριασμός Google δεν έχει δικαίωμα στην εφαρμογή. Δες το Users and permissions στο Play Console.', 422);
    throw e;
  });
  return { tokens, account: { network: 'play', kind: 'app', name: pkg, detail: 'Android', remote: { id: pkg }, app: 'google', can: ['reviews'] } };
}
const check = async (ctx) => { await call(ctx, url(ctx.account.remote.id), { query: { maxResults: 1 } }); return {}; };

async function reviews(ctx) {
  const r = await call(ctx, url(ctx.account.remote.id), { query: { maxResults: 100 } });
  return {
    summary: { average: null, note: 'Το Google Play δίνει μόνο τις κριτικές της τελευταίας εβδομάδας, χωρίς μέσο όρο.' },
    items: (r.reviews || []).map((x) => {
      const u = x.comments?.find((c) => c.userComment)?.userComment || {}, d = x.comments?.findLast((c) => c.developerComment)?.developerComment;
      // An old review may carry a title, set apart with a tab.
      const [title, body] = (u.text || '').includes('\t') ? u.text.split(/\t(.*)/s) : ['', u.text || ''];
      return { id: `gp-${x.reviewId}`, target: x.reviewId, at: iso(Number(u.lastModified?.seconds)), author: x.authorName || 'Χρήστης του Google Play', stars: u.starRating, title: title.trim() || undefined, text: body.trim(),
        version: u.appVersionName, device: u.deviceMetadata?.productName, reply: d?.text ? { text: d.text, at: iso(Number(d.lastModified?.seconds)), state: 'published' } : null };
    }),
  };
}
async function answer(ctx, { target, text }) {
  const { result } = await call(ctx, `${url(ctx.account.remote.id)}/${encodeURIComponent(target)}:reply`, { method: 'POST', json: { replyText: text } });
  return { text: result?.replyText, at: result?.lastEdited ? iso(Number(result.lastEdited.seconds)) : undefined, state: 'published' };
}

export default { app: 'google', pkce: true, authorizeUrl, exchange, refresh, candidates, byName, check, reviews, answer };
