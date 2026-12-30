import { html, useState } from '../../vendor/preact-htm.js';
import { Btn, Logo, Note } from '../ui.js';
import { post } from '../api.js';

export function Login({ onDone }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await post('/login', { password }); await onDone(); } catch (err) { setError(err.message); setBusy(false); }
  };
  return html`<div class="door"><form onSubmit=${submit}>
    <a class="brand" href="#today" style="font-size:44px"><span style="display:contents"><${Logo}/></span>Orbit</a>
    <label class="field"><span>Κωδικός</span>
      <input class="input" type="password" autocomplete="current-password" autofocus required value=${password} onInput=${(e) => setPassword(e.target.value)}/></label>
    ${error && html`<${Note} kind="bad">${error}<//>`}
    <button type="submit" class="btn main" disabled=${busy || !password}>${busy ? 'Έλεγχος…' : 'Είσοδος'}</button>
    <p class="small muted">Ο κωδικός είναι η τιμή <b>APP_PASSWORD</b> που έβαλες στο Netlify.</p>
  </form></div>`;
}
