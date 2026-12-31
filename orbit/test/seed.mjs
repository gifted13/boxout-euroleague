// A few days in the life of the made-up brand: every account connected, a team,
// posts that went out, that wait for their hour, for their turn or for a yes,
// and a failure to look at. For `npm run demo` and for the browser tests.

import { readFile } from 'node:fs/promises';
import { x } from './mock/x.mjs';

const file = (name) => readFile(new URL(`../demo/media/${name}`, import.meta.url));
const at = (days, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d.toISOString(); };
/** Later today, or tomorrow morning when the day is almost over. */
const soon = () => { const d = new Date(Math.ceil((Date.now() + 80 * 6e4) / 3e5) * 3e5); return d.getDate() === new Date().getDate() ? d.toISOString() : at(1, 9, 30); };
const week = (days, ...minutes) => Object.fromEntries(days.map((d) => [d, minutes]));

export async function seed(me) {
  await me.call('PUT', '/settings', { name: 'Πεταλιά', contact: 'hello@petalia.example', owner: 'Δανάη Ρήγα' });
  const accounts = await me.connectAll();
  const id = (network) => accounts.find((a) => a.network === network && (network !== 'linkedin' || a.kind === 'person')).id;

  const ismini = await me.bring('Ισμήνη Καρρά', 'full', 'ismini@petalia.example');
  const nikos = await me.bring('Νίκος Βέργος', 'needs', 'nikos@petalia.example');
  await me.call('POST', '/team', { name: 'Πέτρος Λαδάς', email: 'petros@petalia.example', role: 'read' }); // has a link, has not used it

  const keep = async (kind, ...list) => { const ids = []; for (const one of list) ids.push((await me.call('POST', `/board/${kind}`, one)).id); return ids; };
  const [routes, offer, workshop, question, complaint] = await keep('tags', { name: 'Διαδρομές', color: 'violet' }, { name: 'Έκπτωση Τρίτης', color: 'amber' }, { name: 'Συνεργείο', color: 'teal' }, { name: 'Ερώτηση', color: 'blue' }, { name: 'Παράπονο', color: 'red' });
  await keep('replies', { name: 'Ώρες λειτουργίας', text: 'Οι βάσεις λειτουργούν κάθε μέρα, 07:00 με 23:00. Το κατάστημα στην παραλία ανοίγει στις 10:00.' }, { name: 'Ευχαριστώ για την κριτική', text: 'Σε ευχαριστούμε πολύ! Τα λέμε στην επόμενη βόλτα.' });
  await keep('views', { name: 'Ερωτήσεις πελατών', accounts: [], kinds: [], tags: [question], done: false });
  await keep('notes', { day: at(4, 12).slice(0, 10), text: 'Αγώνας δρόμου στην παραλία', color: 'blue' });
  await me.call('PUT', '/marks', { items: [{ account: id('facebook'), id: 'fb-901_1' }], tag: complaint, saved: true });
  await me.call('PUT', '/marks', { items: [{ account: id('instagram'), id: 'ig-1801_1' }], tag: question, task: { to: nikos.id } });
  await ismini.call('PUT', '/marks', { account: id('facebook'), id: 'fb-901_1', task: { to: 'owner', note: 'Τη Δευτέρα πάνε δεκαπέντε ποδήλατα. Απαντάς εσύ;' } });
  const zone = 'Europe/Athens';
  await me.call('PUT', `/queues/${id('instagram')}`, { times: { ...week([1, 2, 3, 4, 5], 570, 1140), 6: [660] }, zone });
  await me.call('PUT', `/queues/${id('facebook')}`, { times: week([1, 3, 5], 720), zone });
  await me.call('PUT', `/queues/${id('x')}`, { times: week([1, 2, 3, 4, 5, 6, 7], 615), zone, paused: true });

  const picture = async (name, h = 1080) => ({ id: (await me.upload(await file(`${name}.jpg`), 'image/jpeg', { w: 1080, h })).id });
  const [promenade, helmets, sale, basket, clip] = await Promise.all([picture('promenade'), picture('helmets'), picture('sale'), picture('basket', 1350),
    file('clip.mp4').then(async (f) => ({ id: (await me.upload(f, 'video/mp4', { w: 540, h: 960, duration: 3, poster: await file('basket.jpg') })).id }))]);
  const post = (action, when, networks, text, media = [], { by = me, ...more } = {}) => by.call('POST', '/posts', { action, at: when, accounts: networks.map(id), text, media, ...more });

  const out = await post('now', null, ['facebook', 'instagram', 'x'], 'Ηλιοβασίλεμα από τη σέλα. Ποια είναι η δική σου ώρα;', [promenade], { tags: [routes] });
  await me.settled(out.id);
  x.db.credits = false; // the X account has run out, so this one goes out only in part
  const half = await post('now', null, ['facebook', 'x'], 'Σήμερα το συνεργείο μένει ανοιχτό ως τις 21:00.', [], { tags: [workshop] });
  await me.settled(half.id);
  x.db.credits = true;

  await post('schedule', soon(), ['instagram', 'facebook', 'x', 'gbp'], 'Ήρθαν τα νέα κράνη, σε τρία μεγέθη. Δωρεάν με κάθε ενοικίαση.', [helmets], { by: ismini, comment: 'Οι βάσεις που τα έχουν είναι στην εφαρμογή.' });
  await post('schedule', at(1, 10), ['facebook', 'instagram', 'gbp'], 'Κάθε Τρίτη, όλες οι ενοικιάσεις με 20% έκπτωση. Ισχύει και για τα ηλεκτρικά.', [sale], { tags: [offer] });
  await post('schedule', at(1, 18, 30), ['linkedin'], 'Ένας χρόνος δουλειάς με τον δήμο: νέες βάσεις ποδηλάτων σε έξι σχολεία. Τι μάθαμε από τους μαθητές.');
  await post('schedule', at(2, 12), ['instagram', 'facebook'], 'Ψωμί από τον φούρνο, λουλούδια από την αγορά. Τα καλάθια γύρισαν.', [basket]);
  await post('schedule', at(3, 17, 15), ['x', 'facebook'], 'Αύριο κλείνει η παραλιακή για τον αγώνα δρόμου. Η βάση στον Λευκό Πύργο δεν θα λειτουργεί ως τις 14:00.');
  await post('schedule', at(4, 19), ['tiktok'], 'Βραδινή βόλτα με φώτα που φορτίζουν από το πετάλι.', [clip], { options: { tiktok: { mode: 'draft' } } });
  await post('draft', null, ['instagram', 'facebook'], 'Ιδέα: ποιο ποδήλατο ταιριάζει σε κάθε γειτονιά', [basket]);
  await post('draft', at(6, 11), ['linkedin'], 'Ψάχνουμε μηχανικό ποδηλάτων για το κατάστημα στην παραλία.', [], { by: ismini });

  await post('queue', null, ['instagram'], 'Τρεις στάσεις για καφέ πάνω στη διαδρομή της παραλίας. Ποια λείπει;', [promenade], { tags: [routes] });
  await post('queue', null, ['instagram'], 'Καλάθι, λουρί, κουδούνι. Τι άλλο βάζεις στο δικό σου;', [basket], { by: ismini });
  await post('queue', null, ['facebook'], 'Οικογενειακή Κυριακή: τα παιδικά καθίσματα είναι δωρεάν σε όλες τις βάσεις.', [helmets]);
  await post('queue', null, ['x'], 'Χαμένα και ευρεθέντα της εβδομάδας: δύο ομπρέλες, ένα γάντι, ένα βιβλίο με αφιέρωση.');

  await post('schedule', at(4, 13), ['instagram', 'facebook'], 'Από Δευτέρα η βάση της Καλαμαριάς έχει δεκαπέντε ποδήλατα αντί για οκτώ.', [promenade], { by: nikos, note: 'Δες αν ο αριθμός είναι σωστός πριν βγει.' });
  const bold = await post('schedule', at(2, 9), ['facebook'], 'Οι φθηνότερες ενοικιάσεις της πόλης.', [sale], { by: nikos });
  await me.call('POST', `/posts/${bold.id}/decide`, { ok: false, version: bold.version, note: 'Δεν το έχουμε μετρήσει, ας μην το λέμε. Γράψε για την έκπτωση της Τρίτης.' });
  return { accounts, ismini, nikos };
}
