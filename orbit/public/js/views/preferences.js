import { html, useState } from '../../vendor/preact-htm.js';
import { Btn, Copy, toast, useAction, useApp } from '../ui.js';
import { put } from '../api.js';

export function Preferences() {
  const { state, reload } = useApp();
  const [v, setV] = useState({ name: state.settings.name || '', contact: state.settings.contact || '' });
  const [save, busy] = useAction(async () => { await put('/settings', v); toast('Αποθηκεύτηκε.'); await reload(); });
  return html`<div style="max-width:660px"><div class="head"><h1>Ρυθμίσεις</h1></div>
    <form class="stack" onSubmit=${(e) => { e.preventDefault(); save(); }}>
      <h2>Δημόσιες σελίδες</h2><p class="muted">Το Meta, το TikTok, το LinkedIn και η Google ζητούν σελίδα απορρήτου. Το Orbit τη φτιάχνει με αυτά τα στοιχεία. Τη βλέπει όποιος έχει τη διεύθυνση.</p>
      <label class="field"><span>Όνομα ή επιχείρηση</span><input class="input" maxlength="80" value=${v.name} onInput=${(e) => setV({ ...v, name: e.target.value })}/></label>
      <label class="field"><span>Email επικοινωνίας</span><input class="input" type="email" value=${v.contact} onInput=${(e) => setV({ ...v, contact: e.target.value })}/></label>
      <div><button type="submit" class="btn main" disabled=${busy}>Αποθήκευση</button></div>
      <${Copy} text=${`${state.origin}/privacy`}/><${Copy} text=${`${state.origin}/terms`}/>
    </form>
    <section class="block stack"><h2>Τι κρατάει το Orbit</h2><ul class="dots" style="display:grid;gap:7px;padding-left:20px;list-style:disc">
      <li>Τα κλειδιά και τις συνδέσεις σου, κρυπτογραφημένα.</li><li>Τις αναρτήσεις, τα πρόχειρα και τα αρχεία που ανεβάζεις εδώ.</li><li>Ποια μηνύματα έχεις σημειώσει ως ολοκληρωμένα.</li></ul>
      <p class="muted">Σχόλια, κριτικές και αριθμοί έρχονται από τις πλατφόρμες όταν ανοίγεις την οθόνη. Μένουν λίγα λεπτά για να μη ρωτά συνέχεια τα ίδια, και μία ώρα για το X που χρεώνει. Το Orbit δεν υπολογίζει δικούς του δείκτες.</p></section>
    <section class="block stack"><h2>Κωδικός εισόδου</h2><p class="muted">Αλλάζει στο Netlify, στο Site configuration, Environment variables, στη μεταβλητή <b>APP_PASSWORD</b>. Με την αλλαγή αποσυνδέονται όλες οι συσκευές.</p></section>
  </div>`;
}
