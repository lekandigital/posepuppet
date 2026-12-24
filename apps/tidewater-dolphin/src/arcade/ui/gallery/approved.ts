// The approved interface on fixtures (07 Glass): every page of ui/approved, drawn by the real pages, controls and
// compositor, with no engine behind it. For looking closely, for the side-by-sides with the design's own pictures
// (the same viewport, on the same machine and so in the same typeface), and for filming the lenses.
//
//   /src/arcade/ui/gallery/approved.html?page=<name>&glass=original|astra|enhanced|reference&theme=light|dark
//       &bg=surf|coast|dark|temple|sun|<url>   the backdrop (one canvas that every style reads)
//       &large=1          larger text
//       &input=0|1|2      full body, seated, keyboard
//       &attempt=example|missing|first    the leap panel's three states (example is the DESIGN'S picture of a leap:
//                         its samples and its 79 / 55 / 86 per cent. A fixture here and nowhere else.)
//       &sound=0          as a build without 06 (no narrator row)
//
//   page: today | planning | switch | picker | settings | bay | sound | data | setup | flight | help | breach | trial |
//         stand | roster | craft | log | places | play | pause | finish | summary | controls | controls-gull | notice
//
// Everything a page shows comes through the same `Providers` the game fills (approved/model.ts); here they are filled
// from gallery/fixtures.ts. Nothing here is loaded by the game.

import '../tokens.css';
import '../glass.css';
import '../play.css';
import '../cards.css';
import '../vendor.css';
import '../styles/astra.css';
import './gallery.css';

import { Hud } from '../../kernel/hud';
import { h } from '../dom';
import { CardHost } from '../cards';
import { GlassStyleHost, isGlassStyle, type GlassStyle } from '../styles/style';
import { bodyChoices, endingModel, logModel, tideModel, todayModel, type EndingDataLike } from '../logic/models';
import { helpPages } from '../logic/help';
import { gearSections } from '../logic/gear';
import { ApprovedApp } from '../approved/app';
import { PlayHud } from '../approved/play';
import type { Providers, Attempt } from '../approved/model';
import * as FX from './fixtures';

const qs = new URLSearchParams(location.search);
const html = document.documentElement;
let theme: 'light' | 'dark' = qs.get('theme') === 'dark' ? 'dark' : 'light';
html.setAttribute('data-ba-theme', theme);
html.setAttribute('data-ba-ui', 'approved');
const bg = qs.get('bg') ?? 'surf';

// ---- the backdrop: one canvas for every style
const scene = document.getElementById('scene') as HTMLCanvasElement;
const g2 = scene.getContext('2d', { alpha: false })!;
const img = new Image();
function drawScene(): void {
  const dpr = window.devicePixelRatio || 1;
  const W = Math.round(window.innerWidth * dpr), H = Math.round(window.innerHeight * dpr);
  if (scene.width !== W || scene.height !== H) { scene.width = W; scene.height = H; }
  if (!img.naturalWidth) { g2.fillStyle = '#14587a'; g2.fillRect(0, 0, W, H); return; }
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const w = img.naturalWidth * s, hh = img.naturalHeight * s;
  g2.drawImage(img, (W - w) / 2, (H - hh) / 2, w, hh);
}
img.onload = drawScene;
img.src = ['surf', 'dark', 'coast', 'ruins', 'temple', 'sun'].includes(bg) ? new URL(`./backdrops/${bg}.jpg`, import.meta.url).href : bg;
window.addEventListener('resize', drawScene);
drawScene();

// ---- the layer, the card slot, the glass
const root = h('div', 'ba-layer');
document.body.appendChild(root);
const hud = new Hud();
const cards = new CardHost(root, hud, () => arms);
let arms: { raised: number; confidence: number } | null = null;
const flag = qs.get('glass') ?? 'reference';
let chosen: GlassStyle | null = null;
const glass = new GlassStyleHost({ root, flag: isGlassStyle(flag) ? flag : null, choice: () => chosen, engine: () => null, scene: () => scene, debug: qs.has('glassDebug') });

// ---- the game, as fixtures
const prefs: Record<string, unknown> = {};
let input = Math.min(2, Math.max(0, Number(qs.get('input') ?? '1'))) as 0 | 1 | 2;
let whoId = 'dolphin';
const session = { playSec: 0, activeSec: 0, kicks: 0, leaps: 0, bestLeapM: 0 };
let playing = false;
let standing: { phase: string; progress: number; calibrations: number } = { phase: 'ready', progress: 0, calibrations: 1 };
const gear: ReturnType<typeof FX.gearFixture> = FX.gearFixture(
  (key) => {
    if (key === 'liquid') glass.setLiquid(gear.prefs.liquid !== false);
    if (key === 'theme') { theme = gear.prefs.theme === 'dark' ? 'dark' : gear.prefs.theme === 'light' ? 'light' : (qs.get('theme') === 'dark' ? 'dark' : 'light'); html.setAttribute('data-ba-theme', theme); }
  },
  () => glass.current, (s) => { chosen = s; glass.override(s); }, () => glass.available('astra'));
if (qs.get('large') === '1') gear.prefs.size = 'large';
if (qs.get('sound') === '0') { gear.hasSound = () => false; }
if (qs.get('voice') === '1') (gear.sectionOrMake('sound', {}) as Record<string, unknown>).voiceOn = true;
gear.openCredits = () => app.go('Credits');
const settings = gear.settings();
const bodies = (): ReturnType<Providers['bodies']> => bodyChoices({ craft: FX.CRAFT, present: () => true, open: (c) => (c.chapter ?? 1) <= 3 || !!settings.openBay, activeId: whoId === 'dolphin' ? null : whoId }).map((c) => ({ id: c.id, name: c.name, kind: c.kind, line: c.line }));
const model = (): ReturnType<Providers['today']> => todayModel({ data: FX.TODAY, now: FX.NOW, dayKey: '2026-12-16', length: typeof settings.length === 'string' ? settings.length : null, mood: typeof settings.mood === 'string' ? settings.mood : null });
const PLACES = [
  ['The pier', 'Where the boats tie up.'], ['The wreck', 'A fishing boat on her side, twelve metres down.'], ['The kelp wall', 'A curtain of kelp where the bay floor drops away.'],
  ['The drowned temple', 'A colonnade on the basin floor.'], ['The far buoy', 'The last thing before open sea.'], ['The stone head', ''], ['The moorings', ''], ['The stack', ''],
].map(([name, text], i) => ({ name, text, found: i < 5 }));
const ATTEMPTS: Record<string, Attempt | null> = {
  // tidewater-design 087e3e8 src/model.ts `example`: the design's own picture of a leap. A fixture.
  example: { samples: [0, -0.01, -0.07, -0.17, -0.29, -0.41, -0.48, -0.48, -0.36, -0.16, 0.05, 0.19, 0.25, 0.27], meters: [0.79, 0.55, 0.86], tier: 'Swell' },
  missing: { samples: null, meters: [], tier: 'Ripple' },
  first: null,
};
const attempt = ATTEMPTS[qs.get('attempt') ?? 'example'] ?? null;
const ending = (): EndingDataLike => FX.endingData(null);

const providers: Providers = {
  bodies,
  who: () => bodies().find((b) => b.id === whoId) ?? bodies()[0],
  become: (id) => { whoId = id; },
  today: model,
  tide: () => tideModel({ view: FX.TIDE_VIEW, now: FX.NOW }),
  setLength: (id) => { settings.length = id; },
  setMood: (id) => { settings.mood = id; },
  conditions: () => ({ night: theme === 'dark', title: theme === 'dark' ? 'Moonlit bay' : 'Gold afternoon', line: ['Quiet water along the shore', 'A long swell running', 'A lively current off the reef'][Math.max(0, model().moods.indexOf(model().mood))] }),
  places: () => PLACES,
  stories: () => {
    const m = logModel({ view: FX.LOG_VIEW });
    const out: ReturnType<Providers['stories']> = [];
    for (const c of m.chapters) {
      if (!c.open) { out.push({ name: c.name, text: c.brings ? `Brings ${c.brings}.` : 'Still ahead.', more: '', found: false }); continue; }
      for (const e of c.entries) if (e.kind !== 'place') out.push({ name: e.name ?? e.shape, text: e.text ?? 'Not found yet.', more: e.when ? `Found ${e.when}.` : '', found: !!e.name });
    }
    return out;
  },
  log: () => logModel({ view: FX.LOG_VIEW }),
  breach: () => ({ active: false, bestM: 4.3, canStart: whoId === 'dolphin' }),
  actions: () => FX.ACTIONS,
  begin: () => { playing = true; },
  finish: () => { playing = false; window.setTimeout(() => hud.card.show({ kind: 'ending', pauses: true, data: ending(), plain: { title: 'Session' }, actions: [{ id: 'keep', label: 'Keep going' }, { id: 'done', label: 'Done for now', primary: true }], onAction: () => { session.playSec = 0; session.kicks = 0; session.leaps = 0; } }), 0); },
  timed: () => true,
  session: () => session,
  input: () => input,
  setInput: (i) => { input = i; },
  camera: { allowed: true, on: () => input !== 2, want: () => { if (input === 2) input = 0; } },
  verb: () => qs.get('verb') !== '0',
  leap: () => attempt,
  assist: () => { const ids = ['full', 'standard', 'expert']; return { options: ['Full', 'Standard', 'Expert'], get: () => Math.max(0, ids.indexOf(gear.assist() ?? 'standard')), set: (i) => gear.setAssist(ids[i]) }; },
  standTall: () => (input === 2 ? null : { start: () => { standing = { phase: 'finding', progress: 0, calibrations: standing.calibrations }; }, ...standing }),
  seaTrial: () => ({ start: () => {}, active: false }),
  mouseAim: () => { const b = gear.section('bird'); return b ? { get: () => b.mouseAim !== false, set: (v) => { b.mouseAim = v; } } : null; },
  gear: () => gearSections(gear),
  ui: {
    glass: () => glass.current,
    glassAvailable: (g) => glass.available(g),
    large: () => gear.prefs.size === 'large',
    get: (key) => prefs[key],
    set: (key, value) => { prefs[key] = value; },
    dark: () => theme === 'dark',
  },
  help: () => { const b = FX.HELP[whoId] ?? FX.HELP.dolphin; return helpPages(b.title, b.lines, b.name); },
  credits: () => FX.CREDIT_GROUPS,
  ending: (data) => endingModel((data ?? {}) as EndingDataLike),
  look: (data) => { const d = (data ?? {}) as EndingDataLike, c = d.sealegs?.choice; return c ? { title: c.title, options: c.options, choose: () => true } : null; },
  key: (code, down) => { if (!down) return; if (code === 'Space') session.kicks++; if (code === 'KeyC') session.leaps++; },
};
if (qs.get('attempt') === 'first') providers.leap = () => null;
gear.assist = (() => { let a = 'standard'; gear.setAssist = (v: string) => { a = v; }; return () => a; })();

const openToday = (): void => hud.card.show({ kind: 'today', data: {}, pauses: true, plain: { title: 'Today' }, actions: [{ id: 'start', label: 'Start', primary: true }], onAction: () => {} });
const openMenu = (page: string): void => hud.card.show({ kind: 'menu', data: { page }, pauses: true, plain: { title: 'Menu' } });
const app = new ApprovedApp(providers, { openToday, openPause: () => openMenu('menu') });
const play = new PlayHud(app, { pause: () => openMenu('menu'), settings: () => openMenu('gear'), controls: () => openMenu('keys') });
root.appendChild(play.el);
cards.styleMaker = () => (card, env) => app.view(card, env);
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !cards.open) openMenu('menu'); });

// ---- once a frame
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const open = hud.card.open !== 'none';
  if (playing && !open) { session.playSec += dt; session.activeSec += dt * 0.7; }
  if (standing.phase !== 'ready') { const p = standing.progress + dt / 1.4; standing = p >= 1 ? { phase: 'ready', progress: 0, calibrations: standing.calibrations + 1 } : { phase: 'standing', progress: p, calibrations: standing.calibrations }; }
  cards.frame(dt);
  play.frame(dt, !open);
  const comp = glass.compositor;
  if (comp && !comp.unitOverride) comp.unitOverride = () => 1;
  glass.frame(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- the page asked for, reached the way the game reaches it
const page = qs.get('page') ?? 'today';
const start = (seconds = 31): void => { app.launch(); session.playSec = seconds; session.kicks = 18; session.leaps = 1; session.bestLeapM = 0.27; };
const paused = (seconds?: number): void => { start(seconds); openMenu('menu'); };
const other = (): string => (bodies().find((b) => b.kind === 'fly') ?? bodies().find((b) => b.id !== 'dolphin') ?? bodies()[0]).id;
window.setTimeout(() => {
  openToday();
  switch (page) {
    case 'today': break;
    case 'picker': window.setTimeout(() => (root.querySelector('.apv .hit.audience') as HTMLElement | null)?.click(), 150); break;
    case 'settings': app.go('Settings'); break;
    case 'bay': app.go('Settings', { tab: 1 }); break;
    case 'sound': app.go('Settings', { tab: 2 }); break;
    case 'data': app.go('Settings', { tab: 3 }); break;
    case 'setup': app.go('Input'); break;
    case 'flight': app.go('Flight'); break;
    case 'help': app.go('Help'); break;
    case 'breach': app.go('Breach'); break;
    case 'trial': app.go('Sea trial'); break;
    case 'stand': app.go('Stand tall'); break;
    case 'roster': app.go('Bodies & craft'); break;
    case 'craft': app.go('Bodies & craft', { tab: 1 }); break;
    case 'log': app.go('The log'); break;
    case 'places': app.go('The log', { tab: 1 }); break;
    case 'play': start(); break;
    case 'pause': paused(); break;
    case 'planning': paused(); app.go('Today'); break;
    case 'switch': paused(); app.planBody(other()); app.go('Today'); break;
    case 'finish': paused(); app.go('Finish'); break;
    case 'summary': paused(612); app.go('Finish'); app.finish(); break;
    case 'controls': paused(); app.go('Controls'); break;
    case 'controls-gull': paused(); app.go('Controls', { help: other() }); break;
    case 'notice': hud.card.show({ kind: 'notice', plain: { title: 'Before you move' }, actions: [{ id: 'ok', label: 'Ready', primary: true }], onAction: () => {} }); break;
    default: break;
  }
}, 60);

(window as unknown as { __APPROVED: unknown }).__APPROVED = { app, play, providers, glass, hud, cards, session, setArms: (a: typeof arms) => { arms = a; }, state: () => ({ page: app.page, open: app.isOpen, active: app.active, plan: app.plan, completed: app.completed, reflection: app.reflection, topic: app.topic, drawn: glass.drawn, glass: glass.current, regions: glass.regionCount }) };
