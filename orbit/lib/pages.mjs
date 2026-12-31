// The pages the platforms ask for before they let an app in: who runs it,
// what it keeps, and how to have it deleted. In English for their reviewers,
// and in Greek for everybody else.

import { Problem } from './problem.mjs';
import { get, update } from './store.mjs';
import { originOf } from './env.mjs';

const VERIFY = /^[A-Za-z0-9_-]{1,80}\.txt$/;
export const settings = async () => { const s = await get('settings'); return { name: s?.name || '', contact: s?.contact || '', owner: s?.owner || '', verifyFile: s?.verify?.name || null }; };

export async function saveSettings(body) {
  const patch = {};
  if (body?.verifyFile) {
    const { name, text } = body.verifyFile;
    if (!VERIFY.test(name || '') || typeof text !== 'string' || text.length > 2048 || !text.trim()) throw new Problem('Αυτό δεν μοιάζει με αρχείο υπογραφής. Είναι ένα μικρό .txt από το TikTok.', 422);
    patch.verify = { name, text };
  }
  if (typeof body?.name === 'string') patch.name = body.name.trim().slice(0, 80);
  if (typeof body?.owner === 'string') patch.owner = body.owner.replace(/\s+/g, ' ').trim().slice(0, 60);
  if (typeof body?.contact === 'string') {
    patch.contact = body.contact.trim().slice(0, 200);
    if (patch.contact && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(patch.contact)) throw new Problem('Το email δεν είναι σωστό.', 422);
  }
  await update('settings', (d) => ({ ...d, ...patch }));
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const PRIVACY = ({ who, mail, home, whoEl, mailEl }) => ['Privacy policy', 'Πολιτική απορρήτου', `
<p>Orbit is a private tool that ${who} uses at ${home} to manage their own social media accounts, app reviews and analytics. It has no public sign-up. Only ${who} and the people they invite can use it.</p>
<h2>What Orbit receives</h2>
<p>When ${who} connects an account, the platform sends Orbit an access token and that account's basic details. With that permission Orbit reads the account's posts, comments, mentions, reviews and statistics, publishes the posts and replies written in Orbit, and likes, hides or deletes comments under the account's own posts when somebody who works in Orbit asks for it. This covers Facebook, Instagram, X, TikTok, LinkedIn, Google Business Profile, Google Analytics, Google Play and the App Store, as far as each is connected.</p>
<h2>What Orbit keeps</h2>
<ul><li>Access tokens and app keys, encrypted.</li><li>Posts, drafts and media files made in Orbit, with the name of whoever wrote, approved or commented on them.</li><li>The name, email address and role of each invited person.</li><li>A hash of each person's password, never the password itself.</li><li>Tags, saved replies, inbox views, calendar notes and publishing hours.</li><li>Which messages and reviews have been completed, saved, tagged or assigned to somebody, for as long as the account stays connected.</li><li>Answers of the platforms, such as comments and statistics. They are used for up to one hour and deleted within two days.</li><li>One cookie in the browser of whoever signs in, for up to 30 days. There is no tracking.</li></ul>
<h2>What Orbit does not do</h2>
<p>It does not sell or share data, show ads, build profiles of people, or train AI models. Data goes only to the platform it concerns, when somebody publishes, replies or acts on a comment there. The service runs on Netlify, which hosts it and stores the data above.</p>
<h2>Google user data</h2>
<p>Orbit's use and transfer of information received from Google APIs follows the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
<h2 id="delete">Deleting data</h2>
<p>Disconnecting an account in Orbit deletes at once its tokens and the record of which messages were completed, saved, tagged or assigned. Removing a person from Orbit deletes their details, and the posts they wrote keep their name. Access can also be removed from the settings of each platform, such as Facebook's Business Integrations or your <a href="https://myaccount.google.com/connections">Google Account</a>. If you commented on or reviewed one of the connected accounts and want what Orbit holds about it deleted, write to ${mail}.</p>`, `
<p>Το Orbit είναι ιδιωτικό εργαλείο. Το χρησιμοποιεί ${whoEl} στη διεύθυνση ${home} για να διαχειρίζεται τους δικούς του λογαριασμούς σε κοινωνικά δίκτυα, κριτικές εφαρμογών και στατιστικά. Δεν έχει δημόσιες εγγραφές: μπαίνουν μόνο ο ιδιοκτήτης και όσοι προσκαλεί.</p>
<h2>Τι λαμβάνει</h2>
<p>Όταν συνδέεται ένας λογαριασμός, η πλατφόρμα δίνει στο Orbit ένα κλειδί πρόσβασης και τα βασικά στοιχεία του λογαριασμού. Με αυτό το Orbit διαβάζει αναρτήσεις, σχόλια, αναφορές, κριτικές και στατιστικά του λογαριασμού, δημοσιεύει τις αναρτήσεις και τις απαντήσεις που γράφονται στο Orbit και, όταν το ζητήσει κάποιος που δουλεύει εκεί, δηλώνει «μου αρέσει», κρύβει ή διαγράφει σχόλια κάτω από τις αναρτήσεις του λογαριασμού.</p>
<h2>Τι κρατάει</h2>
<ul><li>Τα κλειδιά πρόσβασης, κρυπτογραφημένα.</li><li>Αναρτήσεις, πρόχειρα και αρχεία που φτιάχνονται στο Orbit, με το όνομα όποιου τα έγραψε, τα ενέκρινε ή τα σχολίασε.</li><li>Το όνομα, το email και τα δικαιώματα κάθε ατόμου που έχει προσκληθεί.</li><li>Ένα αποτύπωμα από τον κωδικό του καθενός, ποτέ τον ίδιο τον κωδικό.</li><li>Ετικέτες, έτοιμες απαντήσεις, προβολές του inbox, σημειώσεις του ημερολογίου και ώρες δημοσίευσης.</li><li>Ποια μηνύματα και ποιες κριτικές έχουν ολοκληρωθεί, αποθηκευτεί, πάρει ετικέτα ή ανατεθεί σε κάποιον, όσο ο λογαριασμός μένει συνδεδεμένος.</li><li>Απαντήσεις των πλατφορμών, όπως σχόλια και στατιστικά. Χρησιμοποιούνται για έως μία ώρα και σβήνονται μέσα σε δύο ημέρες.</li><li>Ένα cookie στον browser όποιου μπαίνει, για έως 30 ημέρες. Δεν υπάρχει παρακολούθηση.</li></ul>
<h2>Τι δεν κάνει</h2>
<p>Δεν πουλά και δεν μοιράζεται δεδομένα, δεν δείχνει διαφημίσεις, δεν φτιάχνει προφίλ ανθρώπων. Φιλοξενείται στο Netlify, όπου αποθηκεύονται και τα παραπάνω.</p>
<h2>Διαγραφή</h2>
<p>Με την αποσύνδεση ενός λογαριασμού το Orbit σβήνει αμέσως τα κλειδιά του και ό,τι έχει σημειωθεί στα μηνύματά του. Με την αφαίρεση ενός ατόμου σβήνονται τα στοιχεία του. Οι αναρτήσεις που έγραψε κρατούν το όνομά του. Αν έχεις γράψει σχόλιο ή κριτική σε έναν από αυτούς τους λογαριασμούς και θέλεις να σβηστεί ό,τι κρατά το Orbit, γράψε ${mailEl}.</p>`];

const TERMS = ({ who, mail, home, whoEl, mailEl }) => ['Terms of service', 'Όροι χρήσης', `
<p>Orbit, at ${home}, is a private tool that ${who} runs for their own accounts. Only people that ${who} gives access to may use it.</p>
<p>Whoever uses it follows the terms of every connected platform, including the Meta Platform Terms, the X Developer Agreement, the TikTok Developer Terms, the LinkedIn API Terms and the <a href="https://developers.google.com/terms">Google APIs Terms of Service</a>, and is responsible for what they publish.</p>
<p>The tool is provided as it is, without a guarantee that a platform will accept a post or that its data is complete. Access can be withdrawn at any time.</p>
<p>Questions: ${mail}.</p>`, `
<p>Το Orbit, στη διεύθυνση ${home}, είναι ιδιωτικό εργαλείο που λειτουργεί ${whoEl} για τους δικούς του λογαριασμούς. Το χρησιμοποιούν μόνο όσοι έχουν πάρει πρόσβαση.</p>
<p>Όποιος το χρησιμοποιεί ακολουθεί τους όρους κάθε συνδεδεμένης πλατφόρμας και ευθύνεται για ό,τι δημοσιεύει.</p>
<p>Παρέχεται ως έχει, χωρίς εγγύηση ότι μια πλατφόρμα θα δεχτεί μια ανάρτηση ή ότι τα δεδομένα της είναι πλήρη. Η πρόσβαση μπορεί να ανακληθεί οποτεδήποτε.</p>
<p>Για ερωτήσεις γράψε ${mailEl}.</p>`];

const page = ([en, el, english, greek]) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${en} | Orbit</title><link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/css/orbit.css">
<style>body{overflow:auto}main{max-width:720px;margin:0 auto;padding:56px 24px 90px;line-height:1.6}main h1{margin:0 0 20px}main h2{margin:30px 0 8px;font-size:20px}main p,main li{margin:0 0 12px;max-width:66ch}main ul{padding-left:22px;list-style:disc}section+section{margin-top:64px;padding-top:44px;border-top:1px solid var(--line)}</style></head>
<body><main><section><h1>${en}</h1>${english}</section><section lang="el"><h1>${el}</h1>${greek}</section></main></body></html>`;

const PAGES = { '/privacy': PRIVACY, '/terms': TERMS };
const GUARD = { 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', 'content-security-policy': "default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'" };
const answer = (body, type, status = 200) => new Response(body, { status, headers: { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'public, max-age=60', ...GUARD } });

export async function pages(req) {
  const path = new URL(req.url).pathname.replace(/\/+$/, '');
  const make = PAGES[path];
  if (make) {
    const s = await settings();
    const link = s.contact && `<a href="mailto:${esc(s.contact)}">${esc(s.contact)}</a>`;
    return answer(page(make({ who: esc(s.name || 'its owner'), mail: link || 'the owner of this website', whoEl: esc(s.name || 'ο ιδιοκτήτης του'), mailEl: link ? `στο ${link}` : 'στον ιδιοκτήτη του ιστότοπου', home: `<b>${esc(originOf(req))}</b>` })), 'text/html');
  }
  const file = path.slice(1);
  if (VERIFY.test(file)) { const v = (await get('settings'))?.verify; if (v?.name === file) return answer(v.text, 'text/plain'); }
  return answer('Not found', 'text/plain', 404);
}
