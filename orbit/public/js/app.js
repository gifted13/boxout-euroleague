import { html, render, useCallback, useEffect, useMemo, useState } from '../vendor/preact-htm.js';
import { App, Bubble, Icon, Logo, Menu, Toasts, Wait, Btn, Empty, toast } from './ui.js';
import { get, post, whenSignedOut, clearCache, useMany, isDemo } from './api.js';
import { ORDER } from './shared/networks.js';
import { Today } from './views/today.js';
import { Schedule } from './views/schedule.js';
import { Composer } from './views/composer.js';
import { Inbox } from './views/inbox.js';
import { Reviews } from './views/reviews.js';
import { Reports } from './views/reports.js';
import { Connections, Guide, Pick } from './views/connect.js';
import { Preferences } from './views/preferences.js';
import { Login } from './views/login.js';

const TABS = [
  ['today', 'Σήμερα', 'sun', Today],
  ['schedule', 'Πρόγραμμα', 'calendar', Schedule],
  ['inbox', 'Inbox', 'inbox', Inbox],
  ['reviews', 'Κριτικές', 'star', Reviews],
  ['reports', 'Αναφορές', 'chart', Reports],
  ['connect', 'Συνδέσεις', 'link', Connections],
];
// Which accounts each screen can show, for the row under the tabs.
const LENS = { today: null, schedule: 'publish', inbox: 'inbox', reports: 'insights' };

const readRoute = () => { try { return decodeURIComponent(location.hash.slice(1)) || 'today'; } catch { return 'today'; } };

/** Accounts of the open screen, narrowed by the row under the tabs. */
export const seen = (accounts, can, lens) => accounts.filter((a) => (!can || a.can.includes(can)) && (!lens || a.id === lens));

function Shell({ state, reload, leave }) {
  const [route, setRoute] = useState(readRoute);
  const [lens, setLens] = useState(null);
  const [draft, setDraft] = useState(null);
  const go = useCallback((r) => { if (readRoute() !== r) location.hash = r; else setRoute(r); }, []);
  useEffect(() => {
    const f = () => { setRoute(readRoute()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);

  const accounts = useMemo(() => [...state.accounts].sort((a, b) => ORDER.indexOf(a.network) - ORDER.indexOf(b.network) || a.name.localeCompare(b.name, 'el')), [state]);
  const tab = route.split('-')[0];
  const can = LENS[tab];
  const strip = tab in LENS && can ? seen(accounts, can) : [];
  const active = strip.some((a) => a.id === lens) ? lens : null;

  // How many conversations are still open, for the number next to Inbox.
  const inbox = useMany(seen(accounts, 'inbox').map((a) => `/live/inbox?account=${encodeURIComponent(a.id)}`));
  const open = inbox.rows.reduce((n, r) => n + (r.data?.items || []).filter((x) => !x.done).length, 0);

  const app = { state, reload, accounts, route, go, lens: active, setLens, compose: (d) => setDraft(d || {}), byId: (id) => accounts.find((a) => a.id === id) };
  const guide = route.match(/^connect-([a-z0-9]+)$/)?.[1];
  const pick = route.match(/^pick-(.+)$/)?.[1];
  const View = pick ? Pick : guide ? Guide : route === 'preferences' ? Preferences : (TABS.find((t) => t[0] === tab) || TABS[0])[3];
  const current = TABS.some((t) => t[0] === tab) ? tab : null;
  const link = ([id, label, icon], dock) => html`<a key=${id} href=${`#${id}`} aria-current=${current === id ? 'page' : undefined}>
    ${dock && html`<${Icon} i=${icon} s=${22}/>`}${label}${id === 'inbox' && open > 0 && html`<span class="pip" aria-label=${`${open} ανοιχτά`}>${open}</span>`}</a>`;

  const signOut = async () => { if (isDemo()) { toast('Στο σχέδιο δεν υπάρχει είσοδος με κωδικό.'); return; } await post('/logout'); leave(); };

  return html`<${App.Provider} value=${app}>
    ${isDemo() && html`<div class="demo">Σχέδιο με δείγμα δεδομένων. Τίποτα εδώ δεν προέρχεται από πραγματικό λογαριασμό.</div>`}
    <div class="top">
      <header class="bar">
        <a class="brand" href="#today" aria-label="Orbit, αρχική"><${Logo}/>Orbit</a>
        <nav class="tabs" aria-label="Κύρια πλοήγηση">${TABS.map((t) => link(t))}</nav>
        ${accounts.some((a) => a.can.includes('publish')) && html`<${Btn} kind="main compose" i="plus" aria-label="Νέα ανάρτηση" onClick=${() => setDraft({})}>Νέα ανάρτηση<//>`}
        <${Menu} label="Μενού" i="gear">
          <a href="#connect"><${Icon} i="link" s=${18}/>Συνδέσεις</a>
          <a href="#preferences"><${Icon} i="gear" s=${18}/>Ρυθμίσεις</a>
          <button type="button" onClick=${signOut}><${Icon} i="exit" s=${18}/>Έξοδος</button>
        <//>
      </header>
      ${strip.length > 1 && html`<div class="lens" role="group" aria-label="Φίλτρο λογαριασμού">
        ${tab !== 'reports' && html`<button type="button" class="chip plain" aria-pressed=${String(!active)} onClick=${() => setLens(null)}>Όλοι</button>`}
        ${strip.map((a, k) => html`<button type="button" key=${a.id} class=${`chip ${a.health === 'broken' ? 'off' : ''}`} aria-pressed=${String(active === a.id || (tab === 'reports' && !active && k === 0))} onClick=${() => setLens(active === a.id && tab !== 'reports' ? null : a.id)}>
          <${Bubble} a=${a} s=${32}/><span class="clip">${a.handle || a.name}</span></button>`)}
      </div>`}
    </div>
    <main id="main"><${View} key=${guide || pick ? route : tab} network=${guide} pending=${pick}/></main>
    <nav class="dock" aria-label="Κύρια πλοήγηση">${TABS.slice(0, 5).map((t) => link(t, true))}</nav>
    ${draft && html`<${Composer} key=${draft.id || 'new'} start=${draft} onClose=${() => setDraft(null)}/>`}
    <${Toasts}/>
  <//>`;
}

function Root() {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [out, setOut] = useState(false);
  const leave = () => { clearCache(); setState(null); setOut(true); };
  const load = useCallback(async () => {
    try { const s = await get('/state');
      // One address only: the platforms send people back to it, and the sign-in lives there.
      if (!isDemo() && s.origin && new URL(s.origin).host !== location.host) { location.replace(`${s.origin}/${location.hash}`); return; }
      setState(s); setOut(false); setError(null); } catch (e) { if (e.status === 401) leave(); else setError(e); }
  }, []);
  useEffect(() => { whenSignedOut(leave); load(); }, []);
  if (out) return html`<${Login} onDone=${load}/>`;
  if (error && !state) return html`<${Empty} i="warn" title="Το Orbit δεν άνοιξε" action=${html`<${Btn} kind="main" onClick=${load}>Δοκίμασε ξανά<//>`}>${error.message}<//>`;
  if (!state) return html`<div style="padding:40px"><${Wait}/></div>`;
  return html`<${Shell} state=${state} reload=${load} leave=${leave}/>`;
}

window.addEventListener('unhandledrejection', (e) => { if (e.reason?.message) toast(e.reason.message); });
export const start = () => render(html`<${Root}/>`, document.getElementById('orbit'));
if (!document.documentElement.dataset.hold) start();
