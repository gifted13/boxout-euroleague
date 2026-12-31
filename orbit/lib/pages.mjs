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
<p>Orbit is a private tool that ${who} uses at ${home} to manage their own social media accounts, app reviews and analytics. It has no public sign-up and no other users.</p>
<h2>What Orbit receives</h2>
<p>When ${who} connects an account, the platform sends Orbit an access token and that account's basic details. With that permission Orbit reads the account's posts, comments, mentions, reviews and statistics, and publishes the posts and replies that ${who} writes. This covers Facebook, Instagram, X, TikTok, LinkedIn, Google Business Profile, Google Analytics, Google Play and the App Store, as far as each is connected.</p>
<h2>What Orbit keeps</h2>
<ul><li>Access tokens and app keys, encrypted.</li><li>Posts, drafts and media files that ${who} creates in Orbit.</li><li>Which messages have been marked as done, for up to 90 days.</li><li>Answers of the platforms, such as comments and statistics, for up to one hour of use, and deleted within about a day.</li></ul>
<h2>What Orbit does not do</h2>
<p>It does not sell or share data, show ads, build profiles of people, or train AI models. Data goes only to the platform it concerns, when ${who} publishes or replies there. The service runs on Netlify, which hosts it and stores the data above.</p>
<h2>Google user data</h2>
<p>Orbit's use and transfer of information received from Google APIs follows the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
<h2 id="delete">Deleting data</h2>
<p>Disconnecting an account in Orbit deletes its tokens at once. Access can also be removed from the settings of each platform, such as Facebook's Business Integrations or your <a href="https://myaccount.google.com/connections">Google Account</a>. If you commented on or reviewed one of the connected accounts and want what Orbit holds about it deleted, write to ${mail}.</p>`, `
<p>Το Orbit είναι ιδιωτικό εργαλείο. Το χρησιμοποιεί ${whoEl} στη διεύθυνση ${home} για να διαχειρίζεται τους δικούς του λογαριασμούς σε κοινωνικά δίκτυα, κριτικές εφαρμογών και στατιστικά. Δεν δέχεται εγγραφές από άλλους.</p>
<h2>Τι λαμβάνει</h2>
<p>Όταν συνδέεται ένας λογαριασμός, η πλατφόρμα δίνει στο Orbit ένα κλειδί πρόσβασης και τα βασικά στοιχεία του λογαριασμού. Με αυτό το Orbit διαβάζει αναρτήσεις, σχόλια, αναφορές, κριτικές και στατιστικά του λογαριασμού, και δημοσιεύει όσα γράφει ο ιδιοκτήτης του.</p>
<h2>Τι κρατάει</h2>
<ul><li>Τα κλειδιά πρόσβασης, κρυπτογραφημένα.</li><li>Αναρτήσεις, πρόχειρα και αρχεία που φτιάχνονται στο Orbit.</li><li>Ποια μηνύματα έχουν σημειωθεί ως ολοκληρωμένα, έως 90 ημέρες.</li><li>Απαντήσεις των πλατφορμών, όπως σχόλια και στατιστικά, για έως μία ώρα χρήσης. Σβήνονται μέσα σε μία ημέρα περίπου.</li></ul>
<h2>Τι δεν κάνει</h2>
<p>Δεν πουλά και δεν μοιράζεται δεδομένα, δεν δείχνει διαφημίσεις, δεν φτιάχνει προφίλ ανθρώπων. Φιλοξενείται στο Netlify, όπου αποθηκεύονται και τα παραπάνω.</p>
<h2>Διαγραφή</h2>
<p>Με την αποσύνδεση ενός λογαριασμού το Orbit σβήνει αμέσως τα κλειδιά του. Αν έχεις γράψει σχόλιο ή κριτική σε έναν από αυτούς τους λογαριασμούς και θέλεις να σβηστεί ό,τι κρατά το Orbit, γράψε ${mailEl}.</p>`];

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
