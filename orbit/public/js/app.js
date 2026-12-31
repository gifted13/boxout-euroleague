// The app: who is signed in, which screen is open, and what every screen shares.

import { html, render, useCallback, useEffect, useMemo, useRef, useState } from '../vendor/preact-htm.js';
import { App, Btn, Dialog, Empty, Toasts, Wait, covered, forget, toast, useSaved } from './ui.js';
import { clearCache, del, get, isDemo, live, post, put, touch, useApi, useMany, whenSignedOut } from './api.js';
import { Dock, Help, Notices, Side } from './shell.js';
import { ROLES, can } from './shared/board.js';
import { ORDER } from './shared/networks.js';
import { Home } from './views/home.js';
import { Inbox } from './views/inbox.js';
import { Calendar } from './views/calendar.js';
import { Queue } from './views/queue.js';
import { Posts } from './views/posts.js';
import { Composer } from './views/composer.js';
import { PostWindow } from './views/post.js';
import { Reviews } from './views/reviews.js';
import { Reports } from './views/reports.js';
import { Settings } from './views/settings.js';
import { Guide, Pick } from './views/connect.js';
import { Join, Login, forOwner, remember } from './views/login.js';

const PAGES = { home: Home, inbox: Inbox, calendar: Calendar, queue: Queue, drafts: Posts, approval: Posts, rejected: Posts, failed: Posts, reviews: Reviews, reports: Reports, settings: Settings, guide: Guide, pick: Pick };
const ALSO = { today: 'home', schedule: 'calendar', preferences: 'settings', connect: 'settings/accounts' };

const readRoute = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
/** `inbox/saved` is a page and what follows it. The platforms send people back to `pick-…` and `connect`. */
function parse(route) {
  const [, kind, id] = route.match(/^(connect|pick|join)-(.+)$/) || [];
  if (kind) return { page: kind === 'connect' ? 'guide' : kind, rest: [id] };
  const [page, ...rest] = (ALSO[route] || route).split('/');
  return Object.hasOwn(PAGES, page) && !['guide', 'pick'].includes(page) ? { page, rest } : { page: 'home', rest: [] };
}
const JUMP = { KeyH: 'home', KeyI: 'inbox', KeyC: 'calendar', KeyQ: 'queue', KeyD: 'drafts', KeyR: 'reviews', KeyA: 'reports', KeyS: 'settings' };
const waits = (rows) => rows.flatMap((r) => r.data?.items || []).filter((x) => !x.done);

function Shell({ state, patch, reload, leave }) {
  const [route, setRoute] = useState(readRoute);
  const [draft, setDraft] = useState(null);
  const [shown, openPost] = useState(null);
  const [panel, setPanel] = useState(null); // menu, notices or help
  const [slim, setSlim] = useSaved('orbit:slim', false);
  const [keys, setKeys] = useSaved('orbit:keys', true);
  const main = useRef(null);
  const { page, rest } = parse(route);
  const go = useCallback((r) => { if (readRoute() !== r) location.hash = r; else setRoute(r); }, []);

  const accounts = useMemo(() => [...state.accounts].sort((a, b) => ORDER.indexOf(a.network) - ORDER.indexOf(b.network) || a.name.localeCompare(b.name, 'el')), [state.accounts]);
  const of = (what) => accounts.filter((a) => a.can.includes(what));
  const may = (role) => can(state.me, role);
  const counts = useApi('/counts').data;
  const messages = waits(useMany(live.inbox(of('inbox'))).rows), reviews = waits(useMany(live.reviews(of('reviews')), { asks: false }).rows);
  /* Whoever can take care of a message, and what each of us has been given. */
  const people = [{ id: 'owner', name: state.settings.owner || ROLES.owner.name, role: 'owner' }, ...state.team].filter((p) => can(p, 'needs'));
  const mine = [...messages.map((x) => ({ ...x, to: `inbox/mine/${x.id}` })), ...reviews.map((x) => ({ ...x, to: 'reviews' }))].filter((x) => x.task?.to === state.me.id);
  const news = mine.filter((x) => x.task.by !== state.me.id);
  const sick = accounts.filter((a) => a.health !== 'ok').length;
  const notices = sick + news.length + (counts?.failed || 0) + (may('full') ? counts?.pending || 0 : counts?.rejected || 0);

  const app = {
    state, reload, accounts, of, me: state.me, may, board: state.board, team: state.team, people, mine, news, counts, open: messages.length, waiting: reviews.length, notices,
    nameOf: (id) => people.find((p) => p.id === id)?.name || state.team.find((p) => p.id === id)?.name || 'πρώην μέλος',
    route, page, rest, keys, path: page === 'inbox' ? ['inbox', ...rest.slice(0, 1).filter((v) => v !== 'all')].join('/') : [page, ...rest].join('/'), go,
    byId: (id) => accounts.find((a) => a.id === id),
    compose: (d) => setDraft({ ...d, n: Date.now() }), openPost,
    keep: async (kind, id, body) => {
      const item = await (id ? put(`/board/${kind}/${id}`, body) : post(`/board/${kind}`, body));
      patch((s) => ({ board: { ...s.board, [kind]: id ? s.board[kind].map((x) => (x.id === id ? item : x)) : [...s.board[kind], item] } }));
      return item;
    },
    drop: async (kind, id) => { await del(`/board/${kind}/${id}`); patch((s) => ({ board: { ...s.board, [kind]: s.board[kind].filter((x) => x.id !== id) } })); },
    setQueues: (queues) => patch((s) => ({ board: { ...s.board, queues } })),
    setTeam: (team) => patch(() => ({ team })),
  };
  const latest = useRef(app);
  latest.current = app;

  useEffect(() => {
    const moved = () => { setRoute(readRoute()); setPanel(null); touch('/counts'); };
    window.addEventListener('hashchange', moved);
    return () => window.removeEventListener('hashchange', moved);
  }, []);
  const first = useRef(true);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (first.current) first.current = false; else main.current?.focus({ preventScroll: true });
  }, [app.path]);

  useEffect(() => {
    if (!keys) return undefined;
    let g = 0;
    const on = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select') || covered()) return;
      const { of: find, may: allowed, compose, go: to } = latest.current;
      const after = Date.now() - g < 1500;
      g = e.code === 'KeyG' && !after ? Date.now() : 0;
      if (after && JUMP[e.code]) { e.preventDefault(); e.stopImmediatePropagation(); to(JUMP[e.code]); } else if (e.key === '?') setPanel('help');
      else if (e.code === 'KeyC' && allowed('needs') && find('publish').length) { e.preventDefault(); compose(); }
    };
    document.addEventListener('keydown', on, true); // before the screen's own keys
    return () => document.removeEventListener('keydown', on, true);
  }, [keys]);

  const signOut = async () => { if (isDemo()) { toast('Στο σχέδιο δεν υπάρχει είσοδος με κωδικό.'); return; } await post('/logout'); leave(); };
  const side = (more) => html`<${Side} onPanel=${setPanel} onLeave=${signOut} ...${more}/>`;
  return html`<${App.Provider} value=${app}>
    ${isDemo() && html`<div class="demo">Σχέδιο με δείγμα δεδομένων. Τίποτα εδώ δεν προέρχεται από πραγματικό λογαριασμό.</div>`}
    <div class=${`app ${slim ? 'slim' : ''} ${isDemo() ? 'over' : ''}`}>
      <button type="button" class="skip" onClick=${() => main.current.focus()}>Στο περιεχόμενο</button>
      <aside class="column">${side({ slim, onSlim: setSlim })}</aside>
      <main id="main" class=${`page-${page}`} tabindex="-1" ref=${main}><${PAGES[page]} key=${['guide', 'pick'].includes(page) ? route : page}/></main>
      <${Dock} onMenu=${() => setPanel('menu')}/>
    </div>
    ${panel === 'menu' && html`<${Dialog} class="drawer menu-drawer" label="Μενού" onClose=${() => setPanel(null)}>${side()}<//>`}
    ${panel === 'notices' && html`<${Notices} onClose=${() => setPanel(null)}/>`}
    ${panel === 'help' && html`<${Help} keys=${keys} onKeys=${setKeys} onClose=${() => setPanel(null)}/>`}
    ${shown && html`<${PostWindow} key=${shown.id} item=${shown} onClose=${() => openPost(null)}/>`}
    ${draft && html`<${Composer} key=${draft.n} start=${draft} onClose=${() => setDraft(null)}/>`}
    <${Toasts}/>
  <//>`;
}

function Root() {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [out, setOut] = useState(false);
  const [invite, setInvite] = useState(() => readRoute().match(/^join-(.+)$/)?.[1]);
  const [link, setLink] = useState(null); // 'open' or 'spent', once Orbit has looked at it
  const leave = () => { clearCache(); forget(); setState(null); setOut(true); };
  const load = useCallback(async () => {
    try {
      const s = await get('/state');
      // One address only: the platforms send people back to it, and the sign-in lives there.
      if (!isDemo() && s.origin && new URL(s.origin).host !== location.host) { location.replace(`${s.origin}/${location.hash}`); return; }
      setState(s); setOut(false); setError(null);
    } catch (e) { if (e.status === 401) leave(); else setError(e); }
  }, []);
  // A link opens once. From then on it is one more way to the front door.
  const look = async () => {
    const open = await post('/login', { invite, look: true }).then((r) => r.open, () => true);
    if (open) { setLink('open'); return; }
    remember(forOwner(invite)); history.replaceState(null, '', '#home');
    await load(); setLink('spent'); setInvite(null);
  };
  useEffect(() => { whenSignedOut(leave); if (invite) look(); else load(); }, []);
  if (invite && link === 'open') return html`<${Join} invite=${invite} onDone=${async () => { clearCache(); history.replaceState(null, '', '#home'); await load(); setInvite(null); }}/>`;
  if (out && !invite) return html`<${Login} onDone=${load} spent=${link === 'spent'}/>`;
  if (error && !state) return html`<${Empty} i=${error.data?.first ? 'key' : 'warn'} title=${error.data?.first ? 'Μένει η πρώτη είσοδος' : 'Το Orbit δεν άνοιξε'} action=${html`<${Btn} kind="main" onClick=${load}>Δοκίμασε ξανά<//>`}>${error.message}<//>`;
  if (!state) return html`<div style="padding:40px"><${Wait}/></div>`;
  return html`<${Shell} state=${state} patch=${(f) => setState((s) => ({ ...s, ...f(s) }))} reload=${load} leave=${leave}/>`;
}

window.addEventListener('unhandledrejection', (e) => { if (e.reason?.message) toast(e.reason.message); });
export const start = () => render(html`<${Root}/>`, document.getElementById('orbit'));
if (!document.documentElement.dataset.hold) start();
