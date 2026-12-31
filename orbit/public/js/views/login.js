// The way in: the owner's password, a member's email and password, and the
// page that a link for somebody's first time opens.

import { html, useState } from '../../vendor/preact-htm.js';
import { Logo, Note, useSaved } from '../ui.js';
import { post } from '../api.js';

function Door({ send, onDone, ready, action, children, foot }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await post('/login', send()); await onDone(); } catch (err) { setError(err.message); setBusy(false); }
  };
  return html`<main class="door"><form onSubmit=${submit}><h1 class="brand"><${Logo}/>Orbit</h1>${children}${error && html`<${Note} kind="bad">${error}<//>`}
    <button type="submit" class="btn main" disabled=${busy || !ready}>${busy ? 'Έλεγχος…' : action}</button>${foot}</form></main>`;
}
const Field = ({ label, note, ...rest }) => html`<label class="field"><span>${label}</span><input class="input" required ...${rest}/>${note && html`<span class="small muted" style="font-weight:400">${note}</span>`}</label>`;

export const forOwner = (invite) => invite.startsWith('owner.');
/** Which of the two forms this browser needs the next time. */
export const remember = (owner) => { try { localStorage.setItem('orbit:team', JSON.stringify(!owner)); } catch { /* a private window */ } };

export function Login({ onDone, spent }) {
  const [team, setTeam] = useSaved('orbit:team', false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  return html`<${Door} key=${team} onDone=${onDone} action="Είσοδος" ready=${password && (!team || email)} send=${() => (team ? { email: email.trim(), password } : { password })}
      foot=${html`<button type="button" class="btn quiet slim" onClick=${() => { setPassword(''); setTeam(!team); }}>${team ? 'Είσοδος ως ιδιοκτήτης' : 'Είσοδος ως μέλος της ομάδας'}</button>`}>
    ${spent && html`<${Note}>Ο σύνδεσμος έχει ήδη χρησιμοποιηθεί ή έληξε. Αν έχεις διαλέξει κωδικό, μπες με αυτόν.<//>`}
    ${team && html`<${Field} label="Email" type="email" autocomplete="username" autofocus value=${email} onInput=${(e) => setEmail(e.target.value)}/>`}
    <${Field} label="Κωδικός" type="password" autocomplete="current-password" autofocus=${!team} value=${password} onInput=${(e) => setPassword(e.target.value)} note=${team ? 'Αν τον ξέχασες, ζήτησε από τον ιδιοκτήτη νέο σύνδεσμο.' : 'Αν τον ξέχασες, βάλε νέο στο Netlify, στη μεταβλητή APP_PASSWORD, και κάνε νέο deploy.'}/><//>`;
}

export function Join({ invite, onDone }) {
  const [one, setOne] = useState('');
  const [two, setTwo] = useState('');
  const wrong = two && one !== two, owner = forOwner(invite);
  return html`<${Door} onDone=${() => { remember(owner); return onDone(); }} action="Μπες στο Orbit" ready=${one.length >= 12 && one === two} send=${() => ({ invite, password: one })}>
    <p>${owner ? 'Αυτό το Orbit είναι δικό σου. Διάλεξε τον κωδικό με τον οποίο θα μπαίνεις.' : 'Σε κάλεσαν στην ομάδα. Διάλεξε έναν κωδικό, και από εδώ και πέρα θα μπαίνεις με το email σου.'}</p>
    <${Field} label="Νέος κωδικός" type="password" autocomplete="new-password" minlength="12" autofocus value=${one} onInput=${(e) => setOne(e.target.value)} note="Τουλάχιστον 12 χαρακτήρες."/>
    <${Field} label="Ξανά ο κωδικός" type="password" autocomplete="new-password" aria-invalid=${String(Boolean(wrong))} value=${two} onInput=${(e) => setTwo(e.target.value)} note=${wrong ? 'Δεν είναι ίδιοι.' : ''}/><//>`;
}
