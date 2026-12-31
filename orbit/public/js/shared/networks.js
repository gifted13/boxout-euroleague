// Names and rules of every network. The browser uses them to warn while you
// write; the functions use the same file to refuse what a network would reject.

export const NETWORKS = {
  facebook: {
    name: 'Facebook', color: '#0a62e4', app: 'meta',
    text: 63206, images: 10, video: true, fold: 480, periods: [7, 28],
  },
  instagram: {
    name: 'Instagram', color: '#cf2872', app: 'meta',
    text: 2200, images: 10, video: true, needsMedia: true, fold: 125, periods: [7, 28],
  },
  x: {
    name: 'X', color: '#14171a', app: 'x',
    text: 280, images: 4, video: true, periods: [],
  },
  tiktok: {
    name: 'TikTok', color: '#14171a', app: 'tiktok',
    text: 2200, images: 35, video: true, needsMedia: true, fold: 100, periods: [],
  },
  linkedin: {
    name: 'LinkedIn', color: '#0a5fb4', app: 'linkedin',
    text: 3000, images: 20, video: true, fold: 210, periods: [7, 28],
  },
  gbp: {
    name: 'Google Business Profile', short: 'Google Business', color: '#1967d2', app: 'google',
    text: 1500, images: 1, video: false, needsText: true, periods: [28, 90],
  },
  ga4: { name: 'Google Analytics', color: '#c25a00', app: 'google', periods: [7, 28, 90] },
  appstore: { name: 'App Store', color: '#0a72d8', app: 'appstore', periods: [] },
  play: { name: 'Google Play', color: '#0b7d5a', app: 'google', periods: [] },
};

export const ORDER = Object.keys(NETWORKS);
export const netName = (n) => NETWORKS[n]?.short || NETWORKS[n]?.name || n;

/** Largest files Orbit accepts. Images are turned into JPEG in the browser. */
export const LIMITS = { image: 4 * 1024 * 1024, video: 200 * 1024 * 1024, part: 4 * 1024 * 1024 };

/** Publishing times move in steps of five minutes, as often as the clock runs. */
export const STEP = 5 * 60 * 1000;

const URL_RE = /https?:\/\/[^\s]+|(?<![@\w.-])(?:[a-z0-9-]+\.)+(?:com|gr|net|org|io|eu|app|co|me|tv|info|ai|dev|shop|store|blog|news|cy)(?:\/[^\s]*)?(?![\w-])/giu;
const segments = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('el', { granularity: 'grapheme' }) : null;

/** X counts a link as 23, an emoji as 2, and Greek or Latin letters as 1. */
export function xLength(text) {
  let n = 0;
  const rest = text.normalize('NFC').replace(URL_RE, () => { n += 23; return ''; });
  const parts = segments ? Array.from(segments.segment(rest), (s) => s.segment) : Array.from(rest);
  for (const g of parts) {
    if (/\p{Extended_Pictographic}/u.test(g)) { n += 2; continue; }
    for (const ch of g) {
      const c = ch.codePointAt(0);
      n += c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247) ? 1 : 2;
    }
  }
  return n;
}

export const textLength = (network, text) => (network === 'x' ? xLength(text) : Array.from(text.normalize('NFC')).length);
export const firstUrl = (text) => (text.match(/https?:\/\/[^\s]+/i) || [null])[0]?.replace(/[)\].,;!»"']+$/, '') || null;
export const hasUrl = (text) => { URL_RE.lastIndex = 0; return URL_RE.test(text); };

/** The text one network gets: its own version if there is one, else the shared text. */
export const textFor = (post, network) => {
  const own = post.texts?.[network];
  return typeof own === 'string' ? own : post.text || '';
};

export const textLimit = (network, accounts = []) => {
  const own = accounts.filter((a) => a.network === network).map((a) => a.limits?.text).filter(Boolean);
  return own.length ? Math.min(...own) : NETWORKS[network].text;
};

/** The longest first comment, on the networks where one can follow the post at once. */
export const COMMENT = { facebook: 8000, instagram: 2200, linkedin: 1250 };
/** Instagram has none on stories, and LinkedIn lets an application comment only as a company page. */
export const takesComment = (account, options) => Boolean(COMMENT[account.network]) && !(account.network === 'instagram' && options?.instagram?.format === 'story') && !(account.network === 'linkedin' && account.kind !== 'organization');

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * Everything a network would refuse, found before it is sent.
 * Returns [{ level: 'error' | 'warn', network, text }].
 */
export function checkPost(post, accounts, { now = Date.now(), publishing = true } = {}) {
  const out = [];
  const add = (level, network, text) => out.push({ level, network, text });
  const chosen = post.accounts.map((id) => accounts.find((a) => a.id === id)).filter(Boolean);
  const media = post.media || [];
  const videos = media.filter((m) => m.type === 'video');
  const images = media.filter((m) => m.type === 'image');

  if (!chosen.length) add('error', null, 'Διάλεξε τουλάχιστον έναν λογαριασμό.');
  else if (post.comment && !chosen.some((a) => takesComment(a, post.options))) add('warn', null, 'Κανένας από τους λογαριασμούς που διάλεξες δεν παίρνει πρώτο σχόλιο.');
  if (publishing && post.at && new Date(post.at).getTime() < now - STEP) add('error', null, 'Η ώρα που διάλεξες έχει περάσει.');
  if (media.some((m) => m.pending)) add('error', null, 'Περίμενε να ανέβουν τα αρχεία.');

  for (const network of new Set(chosen.map((a) => a.network))) {
    const net = NETWORKS[network];
    const text = textFor(post, network).trim();
    const opts = post.options?.[network] || {};
    const limit = textLimit(network, chosen);
    const len = textLength(network, text);
    const story = network === 'instagram' && opts.format === 'story';
    const extra = post.comment && chosen.some((a) => a.network === network && takesComment(a, post.options)) ? textLength(network, post.comment) - COMMENT[network] : 0;

    if (!net.text) { add('error', network, `Το ${net.name} δεν δέχεται αναρτήσεις.`); continue; }
    if (!text && !media.length) { add('error', network, 'Γράψε κείμενο ή πρόσθεσε εικόνα ή βίντεο.'); continue; }
    if (net.needsText && !text) add('error', network, 'Χρειάζεται κείμενο.');
    if (net.needsMedia && !media.length) add('error', network, 'Χρειάζεται εικόνα ή βίντεο.');
    if (len > limit) add('error', network, `Το κείμενο ξεπερνά το όριο κατά ${plural(len - limit, 'χαρακτήρα', 'χαρακτήρες')}.`);
    if (extra > 0) add('error', network, `Το πρώτο σχόλιο ξεπερνά το όριο κατά ${plural(extra, 'χαρακτήρα', 'χαρακτήρες')}.`);
    if (videos.length && !net.video) add('error', network, 'Δέχεται μόνο εικόνα, όχι βίντεο.');
    if (videos.length > 1) add('error', network, 'Δέχεται ένα βίντεο ανά ανάρτηση.');
    if (videos.length && images.length) add('error', network, 'Βάλε είτε εικόνες είτε ένα βίντεο, όχι και τα δύο.');
    if (images.length > net.images) add('error', network, `Δέχεται έως ${plural(net.images, 'εικόνα', 'εικόνες')}.`);

    if (network === 'instagram') {
      if (story && media.length > 1) add('error', network, 'Το story παίρνει ένα αρχείο.');
      if (story && text) add('warn', network, 'Το κείμενο δεν εμφανίζεται στα stories.');
      if ((text.match(/#[\p{L}\p{N}_]+/gu) || []).length > 30) add('error', network, 'Δέχεται έως 30 hashtags.');
      const odd = !story && images.find((m) => m.w && m.h && (m.w / m.h < 0.799 || m.w / m.h > 1.92));
      if (odd) add('warn', network, 'Μια εικόνα είναι έξω από το 4:5 έως 1.91:1 και μπορεί να απορριφθεί.');
    }
    if (network === 'x' && hasUrl(text)) add('warn', network, 'Οι αναρτήσεις με σύνδεσμο χρεώνονται ακριβότερα από το X.');
    if (network === 'tiktok') {
      if (opts.mode !== 'draft') {
        if (!opts.privacy) add('error', network, 'Διάλεξε ποιος θα βλέπει την ανάρτηση.');
        if (opts.disclose && !opts.ownBrand && !opts.paid) add('error', network, 'Διάλεξε τι είδους προώθηση περιέχει.');
        if (opts.paid && opts.privacy === 'SELF_ONLY') add('error', network, 'Η πληρωμένη συνεργασία δεν μπορεί να είναι ορατή μόνο σε εσένα.');
        if (!opts.consent) add('error', network, 'Αποδέξου τη δήλωση μουσικής του TikTok.');
      }
      const max = chosen.find((a) => a.network === 'tiktok')?.limits?.seconds;
      if (max && videos[0]?.duration > max) add('error', network, `Ο λογαριασμός δέχεται βίντεο έως ${max} δευτερόλεπτα.`);
    }
    if (network === 'gbp' && opts.button && opts.button !== 'CALL' && !/^https?:\/\/\S+\.\S+/.test(opts.link || '')) {
      add('error', network, 'Το κουμπί χρειάζεται σύνδεσμο που αρχίζει με https://');
    }
  }
  return out;
}
