// A few days in the life of the made-up brand: every account connected, posts
// that went out, posts that wait, a failure to look at. For `npm run demo` and
// for the browser tests.

import { readFile } from 'node:fs/promises';
import { x } from './mock/x.mjs';

const file = (name) => readFile(new URL(`../demo/media/${name}`, import.meta.url));
const at = (days, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d.toISOString(); };
/** Later today, or tomorrow morning when the day is almost over. */
const soon = () => { const d = new Date(Math.ceil((Date.now() + 80 * 6e4) / 3e5) * 3e5); return d.getDate() === new Date().getDate() ? d.toISOString() : at(1, 9, 30); };

export async function seed(me) {
  await me.call('PUT', '/settings', { name: 'Πεταλιά', contact: 'hello@petalia.example' });
  const accounts = await me.connectAll();
  const ids = (...networks) => networks.map((n) => accounts.find((a) => a.network === n && (n !== 'linkedin' || a.kind === 'person')).id);
  const picture = async (name, h = 1080) => ({ id: (await me.upload(await file(`${name}.jpg`), 'image/jpeg', { w: 1080, h })).id });
  const [promenade, helmets, sale, basket, clip] = await Promise.all([picture('promenade'), picture('helmets'), picture('sale'), picture('basket', 1350),
    file('clip.mp4').then(async (f) => ({ id: (await me.upload(f, 'video/mp4', { w: 540, h: 960, duration: 3, poster: await file('basket.jpg') })).id }))]);
  const post = (action, when, networks, text, media = [], more = {}) => me.call('POST', '/posts', { action, at: when, accounts: ids(...networks), text, media, ...more });

  const out = await post('now', null, ['facebook', 'instagram', 'x'], 'Ηλιοβασίλεμα από τη σέλα. Ποια είναι η δική σου ώρα;', [promenade]);
  await me.settled(out.id);
  x.db.credits = false; // the X account has run out, so this one goes out only in part
  const half = await post('now', null, ['facebook', 'x'], 'Σήμερα το συνεργείο μένει ανοιχτό ως τις 21:00.');
  await me.settled(half.id);
  x.db.credits = true;

  await post('schedule', soon(), ['instagram', 'facebook', 'x', 'gbp'], 'Ήρθαν τα νέα κράνη, σε τρία μεγέθη. Δωρεάν με κάθε ενοικίαση.', [helmets]);
  await post('schedule', at(1, 10), ['facebook', 'instagram', 'gbp'], 'Κάθε Τρίτη, όλες οι ενοικιάσεις με 20% έκπτωση. Ισχύει και για τα ηλεκτρικά.', [sale]);
  await post('schedule', at(1, 18, 30), ['linkedin'], 'Ένας χρόνος δουλειάς με τον δήμο: νέες βάσεις ποδηλάτων σε έξι σχολεία. Τι μάθαμε από τους μαθητές.');
  await post('schedule', at(2, 12), ['instagram', 'facebook'], 'Ψωμί από τον φούρνο, λουλούδια από την αγορά. Τα καλάθια γύρισαν.', [basket]);
  await post('schedule', at(3, 17, 15), ['x', 'facebook'], 'Αύριο κλείνει η παραλιακή για τον αγώνα δρόμου. Η βάση στον Λευκό Πύργο δεν θα λειτουργεί ως τις 14:00.');
  await post('schedule', at(4, 19), ['tiktok'], 'Βραδινή βόλτα με φώτα που φορτίζουν από το πετάλι.', [clip], { options: { tiktok: { mode: 'draft' } } });
  await post('draft', null, ['instagram', 'facebook'], 'Ιδέα: ποιο ποδήλατο ταιριάζει σε κάθε γειτονιά', [basket]);
  await post('draft', at(6, 11), ['linkedin'], 'Ψάχνουμε μηχανικό ποδηλάτων για το κατάστημα στην παραλία.');
  return accounts;
}
