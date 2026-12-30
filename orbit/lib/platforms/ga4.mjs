import { authorizeUrl, call, exchange, pages, refresh } from './google.mjs';

const ADMIN = 'https://analyticsadmin.googleapis.com/v1beta/accountSummaries';
const DATA = 'https://analyticsdata.googleapis.com/v1beta/properties';

async function candidates({ app, tokens }) {
  const ctx = { app, token: async () => tokens.access };
  const list = (await pages(ctx, ADMIN, { pageSize: 200 }, 'accountSummaries')).flatMap((a) => (a.propertySummaries || []).map((p) => {
    const id = p.property.split('/').pop();
    return { tokens, account: { network: 'ga4', kind: 'property', name: p.displayName, detail: `${a.displayName}, ID ${id}`, remote: { id }, app: 'google', can: ['insights'] } };
  }));
  return { list, note: list.length ? undefined : 'Αυτός ο λογαριασμός Google δεν έχει πρόσβαση σε κάποιο Google Analytics 4.' };
}
const check = async (ctx) => { await call(ctx, `${DATA}/${ctx.account.remote.id}:runReport`, { method: 'POST', json: { metrics: [{ name: 'activeUsers' }], dateRanges: [{ startDate: 'yesterday', endDate: 'yesterday' }], limit: 1 } }); return {}; };

const UNIT = { averageSessionDuration: 'seconds', engagementRate: 'percent' };
const LABEL = { sessionDefaultChannelGroup: 'Κανάλι', sessionSourceMedium: 'Πηγή / μέσο', unifiedPagePathScreen: 'Σελίδα ή οθόνη', country: 'Χώρα' };
const TOTALS = ['activeUsers', 'newUsers', 'sessions', 'screenPageViews', 'averageSessionDuration', 'engagementRate', 'keyEvents'];

/** Google Analytics makes every total itself. Orbit only asks and shows. */
async function insights(ctx, { days }) {
  const dateRanges = [{ startDate: `${days}daysAgo`, endDate: 'yesterday' }];
  const report = (metrics, dimension, more) => ({ dateRanges, metrics: metrics.map((name) => ({ name })), ...(dimension && { dimensions: [{ name: dimension }] }), ...more });
  const top = (metrics, dimension) => report(metrics, dimension, { limit: 10, orderBys: [{ desc: true, metric: { metricName: metrics[0] } }] });
  const url = `${DATA}/${ctx.account.remote.id}`;
  const [batch, sources] = await Promise.all([
    call(ctx, `${url}:batchRunReports`, { method: 'POST', json: { requests: [
      report(TOTALS),
      report(['activeUsers', 'sessions', 'screenPageViews'], 'date', { keepEmptyRows: true, orderBys: [{ dimension: { dimensionName: 'date' } }] }),
      top(['sessions', 'activeUsers', 'keyEvents'], 'sessionDefaultChannelGroup'),
      top(['screenPageViews', 'activeUsers'], 'unifiedPagePathScreen'),
      top(['activeUsers', 'sessions'], 'country'),
    ] } }),
    call(ctx, `${url}:runReport`, { method: 'POST', json: top(['sessions', 'activeUsers', 'keyEvents'], 'sessionSourceMedium') }),
  ]);
  const [totals, daily, channels, screens, countries] = batch.reports || [];
  const names = (r) => (r?.metricHeaders || []).map((h) => h.name);
  const cells = (row) => (row.metricValues || []).map((v) => Number(v.value));
  const table = (key, title, r) => ({ key, title, columns: [{ key: r?.dimensionHeaders?.[0]?.name, label: LABEL[r?.dimensionHeaders?.[0]?.name] }, ...names(r).map((k) => ({ key: k, ...(UNIT[k] && { unit: UNIT[k] }) }))], rows: (r?.rows || []).map((row) => [row.dimensionValues[0].value, ...cells(row)]) });
  const line = (row) => row.dimensionValues[0].value.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
  const all = [totals, daily, channels, screens, countries, sources].map((r) => r?.metadata || {});
  const zone = all.map((m) => m.timeZone).find(Boolean);
  return {
    tiles: totals?.rows?.[0] ? names(totals).map((key, k) => ({ key, value: cells(totals.rows[0])[k], ...(UNIT[key] && { unit: UNIT[key] }) })) : [],
    series: daily?.rows?.length ? names(daily).map((key, k) => ({ key, points: daily.rows.map((row) => [line(row), cells(row)[k]]) })) : [],
    tables: [table('channels', 'Κανάλια', channels), table('sources', 'Πηγές', sources), table('pages', 'Σελίδες και οθόνες', screens), table('countries', 'Χώρες', countries)].filter((t) => t.rows.length),
    notes: [`Έως και χθες${zone ? `, σε ώρα ${zone}` : ''}, όπως τα έχει το Google Analytics αυτή τη στιγμή. Τις τελευταίες 48 ώρες μπορεί να τις διορθώσει.`,
      ...(all.some((m) => m.subjectToThresholding) ? ['Η Google έκρυψε κάποιες γραμμές με λίγους χρήστες, για λόγους απορρήτου.'] : []),
      ...(all.some((m) => m.samplingMetadatas?.length) ? ['Η Google υπολόγισε κάποιους από αυτούς τους αριθμούς με δείγμα.'] : [])],
  };
}

export default { app: 'google', pkce: true, authorizeUrl, exchange, refresh, candidates, check, insights };
