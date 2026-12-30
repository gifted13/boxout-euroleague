// Sample data for the design (demo/build.mjs). The brand, the people and every
// number are made up. `npm run demo` runs the real app on test/mock instead.

const at = (days, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d.toISOString(); };
const back = (hours) => new Date(Date.now() - hours * 36e5).toISOString();
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const art = (name, w = 1080, h = 1080) => ({ id: name, type: 'image', url: `demo/art/${name}.svg`, thumb: `demo/art/${name}.svg`, w, h, alt: '' });
const clip = (name, duration) => ({ id: `${name}-v`, type: 'video', poster: `demo/art/${name}.svg`, thumb: `demo/art/${name}.svg`, w: 1080, h: 1920, duration });
const logo = 'demo/art/logo.svg';

const ALL = ['publish', 'inbox', 'feed', 'insights'];
const accounts = [
  { id: 'fb1', network: 'facebook', kind: 'page', name: 'Πεταλιά', avatar: logo, can: [...ALL, 'reviews'], health: 'ok', detail: 'Σελίδα' },
  { id: 'ig1', network: 'instagram', kind: 'business', name: 'Πεταλιά', handle: '@petalia.bikes', avatar: logo, can: ALL, health: 'ok' },
  { id: 'x1', network: 'x', kind: 'person', name: 'Πεταλιά', handle: '@petalia_bikes', avatar: logo, can: ALL, health: 'ok' },
  { id: 'tt1', network: 'tiktok', kind: 'person', name: 'Πεταλιά', handle: '@petalia.bikes', avatar: logo, can: ['publish', 'feed', 'insights'], health: 'ok', limits: { seconds: 600 } },
  { id: 'li1', network: 'linkedin', kind: 'person', name: 'Δανάη Ρήγα', can: ['publish'], health: 'expiring', healthNote: 'Η σύνδεση λήγει σε 5 ημέρες.' },
  { id: 'gb1', network: 'gbp', kind: 'location', name: 'Πεταλιά, Παραλία', avatar: logo, can: ['publish', 'reviews', 'feed', 'insights'], health: 'ok', detail: 'Λεωφ. Νίκης 200' },
  { id: 'ga1', network: 'ga4', kind: 'property', name: 'petalia.example', can: ['insights'], health: 'ok', detail: 'GA4 property' },
  { id: 'as1', network: 'appstore', kind: 'app', name: 'Πεταλιά: ποδήλατα', avatar: logo, can: ['reviews'], health: 'ok', detail: 'iOS' },
  { id: 'gp1', network: 'play', kind: 'app', name: 'Πεταλιά: ποδήλατα', avatar: logo, can: ['reviews'], health: 'ok', detail: 'com.example.petalia' },
];
const ok = (...ids) => Object.fromEntries(ids.map((id) => [id, { status: 'published', url: 'https://example.com/', remoteId: `${id}-r` }]));
const remote = { p1: { x1: 'x1-1' }, p9: { ig1: 'ig1-1', fb1: 'fb1-1' }, p10: { ig1: 'ig1-2' }, p11: { fb1: 'fb1-2' }, p12: { ig1: 'ig1-3' }, p13: { ig1: 'ig1-4', tt1: 'tt1-1' }, p14: { ig1: 'ig1-5' } };
const P = (id, status, when, ids, text, media = [], extra = {}) => link(id, { id, version: '1', status, at: when, accounts: ids, text, texts: {}, media, options: {}, results: status === 'published' ? ok(...ids) : {}, ...extra });
function link(id, p) { for (const [a, r] of Object.entries(remote[id] || {})) if (p.results[a]) p.results[a].remoteId = r; return p; }

const soon = () => { const d = new Date(Math.ceil((Date.now() + 80 * 6e4) / 3e5) * 3e5); return d.getDate() === new Date().getDate() ? d.toISOString() : at(1, 9, 30); };
let posts = [
  P('p1', 'published', at(0, 0, 30), ['x1'], 'Το βραδινό δρομολόγιο τελείωσε. Όλα τα ποδήλατα γύρισαν στις βάσεις τους.', [art('night', 1080, 1350)]),
  P('p2', 'scheduled', soon(), ['ig1', 'fb1', 'x1', 'gb1'], 'Η διαδρομή της εβδομάδας: από τον Πύργο ως το Μέγαρο, 4,8 χιλιόμετρα δίπλα στη θάλασσα. Τη βρίσκεις έτοιμη στην εφαρμογή.', [art('route')]),
  P('p3', 'scheduled', at(0, 23, 0), ['tt1', 'ig1'], 'Τρία πράγματα που ελέγχουμε πριν βγει ένα ποδήλατο από το συνεργείο.', [clip('rain', 34)], { options: { tiktok: { mode: 'draft' } } }),
  P('p4', 'scheduled', at(1, 10, 0), ['fb1', 'ig1', 'gb1'], 'Κάθε Τρίτη, όλες οι ενοικιάσεις με 20% έκπτωση. Ισχύει και για τα ηλεκτρικά.', [art('sale')]),
  P('p5', 'scheduled', at(1, 18, 30), ['li1'], 'Ένας χρόνος δουλειάς με τον δήμο: νέες βάσεις ποδηλάτων σε έξι σχολεία. Τι μάθαμε από τους μαθητές.', []),
  P('p6', 'scheduled', at(2, 12, 0), ['ig1', 'fb1'], 'Ψωμί από τον φούρνο, λουλούδια από την αγορά. Τα καλάθια γύρισαν.', [art('basket', 1080, 1350)]),
  P('p7', 'scheduled', at(3, 17, 15), ['x1', 'fb1'], 'Αύριο κλείνει η παραλιακή για τον αγώνα δρόμου. Η βάση στον Λευκό Πύργο δεν θα λειτουργεί ως τις 14:00.', []),
  P('p8', 'scheduled', at(5, 11, 0), ['ig1', 'fb1', 'x1', 'tt1', 'gb1'], 'Ήρθαν τα νέα κράνη, σε τρία μεγέθη. Δωρεάν με κάθε ενοικίαση.', [art('helmets')]),
  P('p9', 'published', at(-1, 19, 0), ['ig1', 'fb1'], 'Ηλιοβασίλεμα από τη σέλα. Ποια είναι η δική σου ώρα;', [art('promenade')]),
  P('p10', 'partial', at(-2, 13, 0), ['ig1', 'x1', 'fb1'], 'Η νέα έκδοση της εφαρμογής ξεκλειδώνει το ποδήλατο χωρίς να ανοίξεις κάμερα.', [art('app', 1080, 1350)], { results: { ...ok('ig1', 'fb1'), x1: { status: 'failed', error: 'Το X γράφει ότι τελείωσαν οι μονάδες του λογαριασμού. Αγόρασε μονάδες στο console.x.com και δοκίμασε ξανά.' } } }),
  P('p11', 'published', at(-4, 10, 30), ['fb1', 'gb1'], 'Το συνεργείο μένει ανοιχτό και το Σάββατο, 10:00 με 15:00.', [art('workshop')]),
  P('p12', 'published', at(-6, 9, 0), ['ig1', 'fb1', 'x1'], 'Βρέχει; Τα λάστιχα με τακάκια βροχής είναι στη βάση της Αριστοτέλους.', [art('rain', 1080, 1350)]),
  P('p13', 'published', at(-9, 18, 0), ['tt1', 'ig1'], 'Από το συνεργείο στη βάση σε 30 δευτερόλεπτα.', [clip('workshop', 30)]),
  P('p14', 'published', at(-12, 12, 30), ['ig1'], 'Βραδινή βόλτα με φώτα που φορτίζουν από το πετάλι.', [art('night', 1080, 1350)]),
  P('d1', 'draft', null, ['ig1', 'fb1'], 'Ιδέα: ποιο ποδήλατο ταιριάζει σε κάθε γειτονιά', [art('basket', 1080, 1350)]),
  P('d2', 'draft', null, ['li1'], 'Ψάχνουμε μηχανικό ποδηλάτων για το κατάστημα στην παραλία.', []),
];

const M = (o) => Object.entries(o).map(([key, value]) => ({ key, value }));
const F = (id, account, network, when, text, media, metrics) => ({ id: `${account}-${id}`, remoteId: `${account}-${id}`, account, network, at: when, text, media, url: 'https://example.com/', metrics: M(metrics) });
const feeds = {
  ig1: [F('1', 'ig1', 'instagram', at(-1, 19, 0), 'Ηλιοβασίλεμα από τη σέλα. Ποια είναι η δική σου ώρα;', [art('promenade')], { views: 8412, reach: 6120, likes: 734, comments: 41, saved: 96, shares: 58 }),
    F('2', 'ig1', 'instagram', at(-2, 13, 0), 'Η νέα έκδοση της εφαρμογής ξεκλειδώνει το ποδήλατο χωρίς να ανοίξεις κάμερα.', [art('app', 1080, 1350)], { views: 5230, reach: 4015, likes: 312, comments: 22, saved: 140, shares: 31 }),
    F('3', 'ig1', 'instagram', at(-6, 9, 0), 'Βρέχει; Τα λάστιχα με τακάκια βροχής είναι στη βάση της Αριστοτέλους.', [art('rain', 1080, 1350)], { views: 3904, reach: 2877, likes: 205, comments: 9, saved: 33, shares: 12 }),
    F('4', 'ig1', 'instagram', at(-9, 18, 0), 'Από το συνεργείο στη βάση σε 30 δευτερόλεπτα.', [clip('workshop', 30)], { views: 21870, reach: 17340, likes: 1408, comments: 87, saved: 402, shares: 365 }),
    F('5', 'ig1', 'instagram', at(-12, 12, 30), 'Βραδινή βόλτα με φώτα που φορτίζουν από το πετάλι.', [art('night', 1080, 1350)], { views: 6688, reach: 5102, likes: 511, comments: 27, saved: 71, shares: 40 })],
  fb1: [F('1', 'fb1', 'facebook', at(-1, 19, 0), 'Ηλιοβασίλεμα από τη σέλα. Ποια είναι η δική σου ώρα;', [art('promenade')], { post_media_view: 3120, reactions: 184, comments: 23, shares: 17 }),
    F('2', 'fb1', 'facebook', at(-4, 10, 30), 'Το συνεργείο μένει ανοιχτό και το Σάββατο, 10:00 με 15:00.', [art('workshop')], { post_media_view: 1904, reactions: 62, comments: 8, shares: 5 })],
  x1: [F('1', 'x1', 'x', at(0, 0, 30), 'Το βραδινό δρομολόγιο τελείωσε. Όλα τα ποδήλατα γύρισαν στις βάσεις τους.', [art('night', 1080, 1350)], { impression_count: 942, like_count: 27, reply_count: 3, retweet_count: 4, bookmark_count: 2 }),
    F('2', 'x1', 'x', at(-3, 16, 20), 'Σε όποιον βρήκε ένα κίτρινο κράνος στην Τσιμισκή: σε περιμένει καφές στο κατάστημα.', [], { impression_count: 3318, like_count: 146, reply_count: 19, retweet_count: 31, bookmark_count: 6 })],
  tt1: [F('1', 'tt1', 'tiktok', at(-9, 18, 0), 'Από το συνεργείο στη βάση σε 30 δευτερόλεπτα.', [clip('workshop', 30)], { view_count: 48210, like_count: 3921, comment_count: 144, share_count: 287 })],
  gb1: [],
};

const who = (name, tint) => ({ name, tint });
const I = (id, account, network, h, author, text, parent, extra = {}) => ({ id, target: id, account, network, kind: 'comment', at: back(h), author, text, url: 'https://example.com/', parent, replies: [], canReply: true, done: false, ...extra });
const sunset = { text: 'Ηλιοβασίλεμα από τη σέλα. Ποια είναι η δική σου ώρα;', media: art('promenade'), url: 'https://example.com/' };
const inbox = {
  ig1: [I('m1', 'ig1', 'instagram', 0.4, who('niki.pap', '#ffd7c2'), 'Γίνεται να κρατήσω δύο ποδήλατα με παιδικό κάθισμα για την Κυριακή το πρωί;', sunset),
    I('m2', 'ig1', 'instagram', 3, who('thanos_walks', '#c9ecd9'), 'Τι ώρα τη βγάλατε; Θέλω να πάω να τη δω κι εγώ 😍', sunset),
    I('m3', 'ig1', 'instagram', 26, who('elena.kom', '#d5e4ff'), 'Τα κράνη τα απολυμαίνετε;', { text: 'Η νέα έκδοση της εφαρμογής ξεκλειδώνει το ποδήλατο χωρίς να ανοίξεις κάμερα.', media: art('app', 1080, 1350) }, { done: true, replies: [{ id: 'r1', text: 'Ναι, μετά από κάθε χρήση. Και αν θες, σου δίνουμε κάλυμμα μιας χρήσης.', at: back(25), mine: true }] })],
  fb1: [I('m4', 'fb1', 'facebook', 1.7, who('Στέλιος Μάνος', '#ffe3a3'), 'Η βάση στην Καλαμαριά είναι άδεια εδώ και δύο μέρες. Θα φέρετε ποδήλατα;', { text: 'Το συνεργείο μένει ανοιχτό και το Σάββατο, 10:00 με 15:00.', media: art('workshop') }),
    I('m5', 'fb1', 'facebook', 20, who('Βάσω Τερζή', '#f4d1ea'), 'Πολύ ευγενικά παιδιά, μου έφτιαξαν το φρένο επιτόπου.', { text: 'Το συνεργείο μένει ανοιχτό και το Σάββατο, 10:00 με 15:00.', media: art('workshop') })],
  x1: [I('m6', 'x1', 'x', 5, who('Ορέστης', '#cfe8ee'), '@petalia_bikes το κίτρινο κράνος είναι δικό μου, έρχομαι για τον καφέ!', null, { kind: 'mention' })],
};

const V = (id, account, network, h, author, stars, text, extra = {}) => ({ id, account, network, at: back(h), author, stars, text, reply: null, ...extra });
const reviews = {
  gb1: { summary: { average: 4.6, count: 318 }, items: [V('v1', 'gb1', 'gbp', 7, 'Αναστασία Γ.', 5, 'Πήραμε τέσσερα ποδήλατα για όλη τη μέρα. Μας ρύθμισαν τις σέλες, μας έδωσαν χάρτη και μας περίμεναν δέκα λεπτά παραπάνω στο κλείσιμο.'),
    V('v2', 'gb1', 'gbp', 52, 'Marco B.', 4, 'Great bikes and friendly people. The base near the port was hard to find.', { reply: { text: 'Thank you Marco! We are putting up a bigger sign at the port this month.', at: back(40), state: 'pending' } }),
    V('v3', 'gb1', 'gbp', 120, 'Κώστας Δ.', 5, '', { reply: { text: 'Ευχαριστούμε πολύ, Κώστα!', at: back(100), state: 'published' } })] },
  as1: { summary: { average: 4.4, count: 902 }, items: [V('v4', 'as1', 'appstore', 11, 'mariosk_', 2, 'Μετά την ενημέρωση ξαναζητάει σύνδεση κάθε φορά που την ανοίγω. Πριν δούλευε τέλεια.', { title: 'Με βγάζει συνέχεια', territory: 'Ελλάδα' }),
    V('v5', 'as1', 'appstore', 75, 'Lina-Sk', 5, 'Ξεκλειδώνει αμέσως και βλέπεις πόσα ποδήλατα έχει κάθε βάση.', { title: 'Απλή και γρήγορη', territory: 'Ελλάδα' })] },
  gp1: { summary: { note: 'Το Google Play δίνει μόνο τις κριτικές της τελευταίας εβδομάδας, χωρίς μέσο όρο.' }, items: [V('v6', 'gp1', 'play', 30, 'Παναγιώτης Λ.', 3, 'Καλή εφαρμογή, αλλά ο χάρτης αργεί να φορτώσει με δεδομένα κινητού.', { version: '4.2.0', device: 'Pixel 9' })] },
  fb1: { summary: { average: null, note: 'Το Facebook δίνει συστάσεις, όχι αστέρια.' }, items: [] },
};

// A fixed wave, so that the sample looks the same on every visit.
const wave = (n, base, swing, seed) => Array.from({ length: n }, (_, k) => [day(k - n), Math.max(0, Math.round(base + swing * Math.sin((k + seed) * 0.9) + swing * 0.7 * Math.sin((k + seed) * 0.37 + 1) + ((k * 7919 + seed * 104729) % 97) / 97 * swing * 0.6 + (k % 7 > 4 ? swing * 0.7 : 0)))]);
const insights = (id, n) => ({
  ig1: { tiles: M({ followers_count: 12840, views: 96310, reach: 41275, accounts_engaged: 3902, total_interactions: 6118, saves: 742 }), series: [{ key: 'reach', points: wave(n, 1900, 620, 2) }, { key: 'follower_count', label: 'Νέοι ακόλουθοι', points: wave(n, 24, 11, 5) }] },
  fb1: { tiles: M({ followers_count: 8206, page_media_view: 38120, page_total_media_view_unique: 19044, page_post_engagements: 2371 }), series: [{ key: 'page_media_view', points: wave(n, 1320, 420, 3) }, { key: 'page_post_engagements', points: wave(n, 82, 34, 8) }] },
  x1: { tiles: M({ followers_count: 3127, following_count: 214, tweet_count: 1986, listed_count: 41 }), notes: ['Το X δίνει αριθμούς ανά ανάρτηση και το σύνολο του λογαριασμού, όχι ημερήσια πορεία.'] },
  tt1: { tiles: M({ follower_count: 21450, likes_count: 318200, video_count: 96 }), notes: ['Το TikTok δίνει το σημερινό σύνολο του λογαριασμού και αριθμούς ανά βίντεο, όχι ημερήσια πορεία.'] },
  gb1: { series: [{ key: 'BUSINESS_IMPRESSIONS_MOBILE_MAPS', points: wave(n, 210, 60, 1) }, { key: 'BUSINESS_IMPRESSIONS_MOBILE_SEARCH', points: wave(n, 145, 48, 4) }, { key: 'BUSINESS_DIRECTION_REQUESTS', points: wave(n, 31, 12, 6) }, { key: 'CALL_CLICKS', points: wave(n, 9, 5, 9) }], notes: ['Το Business Profile δίνει ημερήσιες τιμές, χωρίς σύνολο περιόδου. Οι τελευταίες ημέρες έρχονται με καθυστέρηση.'] },
  ga1: { tiles: [...M({ activeUsers: 14208, newUsers: 9931, sessions: 19874, screenPageViews: 52306 }), { key: 'averageSessionDuration', value: 128, unit: 'seconds' }, { key: 'engagementRate', value: 0.617, unit: 'percent' }], series: [{ key: 'activeUsers', points: wave(n, 610, 170, 7) }, { key: 'sessions', points: wave(n, 840, 230, 3) }],
    tables: [{ key: 'channels', title: 'Κανάλια', columns: [{ key: 'channel', label: 'Κανάλι' }, { key: 'sessions' }, { key: 'activeUsers' }, { key: 'keyEvents' }], rows: [['Organic Search', 8120, 5904, 611], ['Direct', 4633, 3518, 402], ['Organic Social', 3987, 3102, 288], ['Referral', 1840, 1207, 96], ['Email', 1294, 477, 131]] },
      { key: 'pages', title: 'Σελίδες', columns: [{ key: 'page', label: 'Σελίδα' }, { key: 'screenPageViews' }, { key: 'activeUsers' }], rows: [['/', 14820, 8233], ['/baseis', 9764, 5120], ['/diadromes/paralia', 7315, 4408], ['/times', 5902, 3377], ['/syxnes-erotiseis', 2240, 1561]] }] },
}[id]);

const app = { ready: true, hint: '••••4821' };
const state = { origin: 'https://orbit.example', settings: { name: 'Πεταλιά', contact: 'hello@petalia.example', verifyFile: null }, accounts, apps: { meta: app, x: app, tiktok: app, linkedin: app, google: app, appstore: app } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const copy = (x) => JSON.parse(JSON.stringify(x));

export async function backend(method, path, body) {
  const u = new URL(path, 'https://orbit.example');
  const q = (k) => u.searchParams.get(k);
  const parts = u.pathname.split('/').filter(Boolean);
  const account = q('account');
  const stamp = { fetchedAt: new Date().toISOString() };
  await wait(parts[0] === 'live' ? 260 : 60);
  if (parts[0] === 'state') return copy(state);
  if (parts[0] === 'live') {
    if (parts[1] === 'feed') return copy({ items: feeds[account] || [], ...stamp });
    if (parts[1] === 'inbox') return copy({ items: inbox[account] || [], ...stamp });
    if (parts[1] === 'reviews') return copy({ ...(reviews[account] || { items: [] }), ...stamp });
    if (parts[1] === 'insights') return copy({ ...insights(account, Number(q('days')) || 28), ...stamp });
    if (parts[1] === 'creator') return { username: 'petalia.bikes', privacy: ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'SELF_ONLY'], seconds: 600, duetOff: false, stitchOff: false, commentOff: false };
    if (parts[1] === 'reply') { const m = inbox[body.account].find((x) => x.id === body.id); const reply = { id: `n${Date.now()}`, text: body.text, at: new Date().toISOString(), mine: true }; m.replies.push(reply); m.done = true; return { reply }; }
    if (parts[1] === 'review') { const r = reviews[body?.account || account].items.find((x) => x.id === (body?.id || q('id'))); r.reply = method === 'DELETE' ? null : { text: body.text, at: new Date().toISOString(), state: r.network === 'play' ? 'published' : 'pending' }; return { reply: r.reply }; }
  }
  if (parts[0] === 'marks') { for (const l of Object.values(inbox)) for (const m of l) if (m.id === body.id) m.done = body.done; return {}; }
  if (parts[0] === 'posts') {
    if (method === 'GET' && parts[1]) return copy(posts.find((p) => p.id === parts[1]));
    if (method === 'GET') return copy({ items: q('status') ? posts.filter((p) => p.status === q('status')) : posts.filter((p) => p.at && p.at >= q('from') && p.at < q('to')) });
    if (method === 'DELETE') { posts = posts.filter((p) => p.id !== parts[1]); return {}; }
    if (parts[2]) { const p = posts.find((x) => x.id === parts[1]); p.results[body.account] = { status: 'published', url: 'https://example.com/' }; p.status = 'published'; return copy(p); }
    const old = posts.find((p) => p.id === parts[1]);
    const known = [...posts.flatMap((p) => p.media)];
    const media = body.media.map((m) => ({ ...(m.id ? known.find((k) => k.id === m.id) : m), ...m })).filter((m) => m.thumb || m.url || m.poster);
    const now = body.action === 'now';
    const p = { ...P(old?.id || `n${Date.now()}`, body.action === 'draft' ? 'draft' : now ? 'published' : 'scheduled', now ? new Date().toISOString() : body.at, body.accounts, body.text, media), texts: body.texts, options: body.options, version: String(Date.now()) };
    if (!body.action) p.status = 'scheduled';
    posts = [...posts.filter((x) => x.id !== p.id), p];
    return copy(p);
  }
  if (parts[0] === 'accounts') return { health: 'ok' };
  if (parts[0] === 'pending') return { network: 'facebook', candidates: accounts.slice(0, 2).map((a) => ({ ...a })) };
  return {};
}
