// The gallery (07 Glass): every component, slot and card of the interface, drawn by the real
// renderers from fixture data, with no engine behind it.
//
//   /src/arcade/ui/gallery/index.html?board=<name>&theme=light|dark&glass=original|astra|enhanced&bg=surf|dark|coast|ruins|sun
//     &motion=1   the backdrop drifts (the same drift for every style: matched moving frames)
//     &t=<s>      freeze the drift at this time (matched stills)
//     &bare=1     no chooser bar (captures)
//     &size=large the "Larger" display
//
// The backdrop is one canvas that every style reads: the CSS glass blurs it through the browser,
// and the Astra compositor samples the same pixels. So a frame of one style can be laid beside the
// same frame of another, and beside the source's.

import '../tokens.css';
import { SOLID } from '../astra/regions';
import '../glass.css';
import '../play.css';
import '../cards.css';
import '../vendor.css';
import '../styles/astra.css';
import '../reference/reference.css';
import './gallery.css';

import { Hud } from '../../kernel/hud';
import { Markers } from '../../kernel/markers';
import type { BodyLayer, BodyLayerState } from '../../body/BodyLayer';
import { h, button, icon, ICON_NAMES } from '../dom';
import { GlassHud } from '../hud';
import { CardHost } from '../cards';
import { BodyUI } from '../bodyUI';
import { menuCard, type MenuApi, type MenuPage } from '../sheet';
import { ReferenceShell } from '../reference/shell';
import { GlassStyleHost, isGlassStyle, GLASS_STYLES, type GlassStyle } from '../styles/style';
import { bodyChoices, tideModel, todayModel } from '../logic/models';
import { helpPages } from '../logic/help';
import { gearSections } from '../logic/gear';
import { figureSvg, FIGURE_IDS } from '../logic/figure';
import { dotSvg, DOT_IDS } from '../logic/dots';
import { tideBar, segmented, switchControl, rangeControl, row, actionsRow } from '../parts';
import type { TodayCardData } from '../cards/today';
import * as FX from './fixtures';
import { SOURCE } from '../astra/tables';
import type { Pane, Stage } from '../astra/compositor';

const qs = new URLSearchParams(location.search);
const html = document.documentElement;
const BOARDS = ['parity', 'seed', 'materials', 'play', 'event', 'result', 'air', 'prompt', 'craft', 'stand', 'lost', 'framing', 'today', 'today-body', 'ending', 'ending-keel', 'log', 'log-keel', 'menu', 'bodies', 'help', 'keys', 'gear', 'notice', 'plain', 'credits', 'figures'] as const;
type Board = typeof BOARDS[number];
// (temple: the colonnade of the drowned temple, a frame of this game taken with tools/arcade/shot.mjs on 2026-12-20; ruins: an earlier
// stand-in of rocks under water, kept because Original Tidewater's reference captures were frozen over it)
const BACKDROPS = ['surf', 'dark', 'coast', 'ruins', 'temple', 'sun'];

const board = (BOARDS as readonly string[]).includes(qs.get('board') ?? '') ? (qs.get('board') as Board) : 'materials';
const theme = qs.get('theme') === 'dark' ? 'dark' : 'light';
const bg = qs.get('bg') ?? 'surf';
html.setAttribute('data-ba-theme', theme);
if (qs.get('size') === 'large') html.setAttribute('data-ba-size', 'large');
if (qs.get('reduced') === '1') html.setAttribute('data-ba-reduced', '1');

// ------------------------------------------------------------------ the backdrop: one canvas for every style

const scene = document.getElementById('scene') as HTMLCanvasElement;
const g2 = scene.getContext('2d', { alpha: false })!;
const img = new Image();
const motion = qs.get('motion') === '1';
const frozen = qs.has('t') ? Number(qs.get('t')) : null;
let sceneReady = false;
function drawScene(t: number): void {
  const dpr = window.devicePixelRatio || 1;
  const W = Math.round(window.innerWidth * dpr), H = Math.round(window.innerHeight * dpr);
  if (scene.width !== W || scene.height !== H) { scene.width = W; scene.height = H; }
  if (!img.naturalWidth) { g2.fillStyle = '#0a3a5c'; g2.fillRect(0, 0, W, H); return; }
  // cover the window; with motion, a slow drift and breathing zoom (the same for every style)
  const z = motion || frozen !== null ? 1.12 + 0.04 * Math.sin(t * 0.37) : 1;
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight) * z;
  const w = img.naturalWidth * s, hh = img.naturalHeight * s;
  const ox = motion || frozen !== null ? Math.sin(t * 0.23) * (w - W) * 0.5 : 0, oy = motion || frozen !== null ? Math.cos(t * 0.31) * (hh - H) * 0.5 : 0;
  g2.drawImage(img, (W - w) / 2 + ox, (H - hh) / 2 + oy, w, hh);
  sceneReady = true;
}
img.onload = () => drawScene(frozen ?? 0);
img.src = BACKDROPS.includes(bg) ? new URL(`./backdrops/${bg}.jpg`, import.meta.url).href : bg;

// ------------------------------------------------------------------ the interface, on fixtures

const root = h('div', 'ba-layer');
document.body.appendChild(root);
const hud = new Hud();
const markers = new Markers();
const W = (): number => window.innerWidth, H = (): number => window.innerHeight;
hud.project = (x, y) => ({ x: W() * x, y: H() * y, dist: 14 });

let bodyState: BodyLayerState = { source: 'none', phase: 'off', calibrated: false, standing: 0, confidence: 0, calibrations: 0, poseFps: 0, profile: 'dolphin', error: null };
const bodySubs = new Set<(s: BodyLayerState) => void>();
const fakeBody = { state: () => bodyState, onState: (cb: (s: BodyLayerState) => void) => { bodySubs.add(cb); return () => bodySubs.delete(cb); } } as unknown as BodyLayer;
const setBody = (p: Partial<BodyLayerState>): void => { bodyState = { ...bodyState, ...p }; for (const cb of bodySubs) cb(bodyState); };
let arms: { raised: number; confidence: number } | null = null;

const cards = new CardHost(root, hud, () => arms);
const play = new GlassHud(root, hud, markers, { openMenu: () => openMenu('menu'), bodyLive: () => bodyState.phase === 'ready' });
const bodyUI = new BodyUI(root, play.el.querySelector('.ba-corner') as HTMLElement, fakeBody, { allowCamera: true }, { wantCamera: () => {}, openHelp: () => openMenu('help'), toldFraming: () => false, setToldFraming: () => {} });
hud.help.attach({ set: (t, l) => bodyUI.setHelp(t, l), show: (ms) => bodyUI.showHelp(ms) });
cards.onChange = (open) => { play.setQuiet(open !== 'none'); bodyUI.setQuiet(open !== 'none'); };

// ---- the glass style (the gallery's own scene canvas is what Astra samples)
// (opened with no style named, the gallery shows Astra Reference: it is the style under review. Nothing is saved here;
// the capture tools always name the style they want.)
const flag = qs.get('glass') ?? 'reference';
let chosen: GlassStyle | null = null;
const glass = new GlassStyleHost({ root, flag: isGlassStyle(flag) ? flag : null, choice: () => chosen, engine: () => null, scene: () => scene, debug: qs.has('glassDebug') });

// ---- the one menu, on fixtures
let helpBody = qs.get('body') ?? 'dolphin';
let who = { id: 'dolphin', name: 'Dolphin', kind: 'swim' };
const gear: ReturnType<typeof FX.gearFixture> = FX.gearFixture((key) => { if (key === 'liquid') glass.setLiquid(gear.prefs.liquid !== false); if (key === 'size') { if (gear.prefs.size === 'large') document.documentElement.setAttribute('data-ba-size', 'large'); else document.documentElement.removeAttribute('data-ba-size'); } }, () => glass.current, (s) => { chosen = s; glass.override(s); syncBar(); }, () => glass.available('astra'));
const api: MenuApi = {
  who: () => who,
  activeLine: () => '7:27 active this time',
  tide: () => tideModel({ view: FX.TIDE_VIEW, now: FX.NOW }),
  actions: () => FX.ACTIONS,
  bodies: () => bodyChoices({ craft: FX.CRAFT, present: () => true, open: (c) => (c.chapter ?? 1) <= 3, activeId: who.id === 'dolphin' ? null : who.id }),
  chooseBody: (id) => { const c = FX.CRAFT.find((x) => x.id === id); who = c ? { id: c.id, name: c.name, kind: c.kind } : { id: 'dolphin', name: 'Dolphin', kind: 'swim' }; hud.toast.show({ text: `You are the ${who.name.toLowerCase()}`, ms: 2400 }); },
  help: () => { const b = FX.HELP[helpBody] ?? FX.HELP.dolphin; return helpPages(b.title, b.lines, b.name); },
  bodyLive: () => bodyState.phase === 'ready',
  gear: () => gearSections(gear),
  hasCurrent: () => true, hasSound: () => true, muted: () => false, setMuted: () => {},
  openToday: () => show('today'), openLog: () => show('log'),
  go: (p) => openMenu(p),
};
cards.register('menu', menuCard(api));
function openMenu(p: MenuPage): void { hud.card.show({ kind: 'menu', data: { page: p }, plain: { title: 'Menu' } }); }

// ---- Astra Reference: the same cards, drawn as one view laid out as the source page is
const shell = new ReferenceShell({
  menu: api, today: () => todayData(bodyState.phase === 'ready'), log: () => ({ view: FX.LOG_VIEW, chart: FX.chartFixture ? FX.chartFixture() : null }), credits: () => FX.CREDIT_GROUPS,
  camera: { allowed: true, state: () => ({ source: bodyState.source, phase: bodyState.phase }), want: () => {} },
  large: () => document.documentElement.getAttribute('data-ba-size') === 'large',
});
cards.styleMaker = () => (glass.current === 'reference' ? (card, env) => shell.view(card, env) : null);
let wasReference = glass.current === 'reference';
glass.onChange((s) => { const r = s === 'reference'; if (r !== wasReference) { wasReference = r; window.setTimeout(() => { cards.redraw(); window.setTimeout(() => { if (r) shell.focusControl('glass'); else (root.querySelector(`.ba-seg button[data-v="${s}"]`) as HTMLElement | null)?.focus({ preventScroll: true }); }, 60); }, 0); } });

// ------------------------------------------------------------------ the boards

function playBase(): void {
  hud.bar.set({ label: 'Dolphin', activeSec: 192, activeNow: true });
  for (const [k, a] of FX.ACTIONS) hud.actions.set(k, a);
  hud.ring.set({ beat: 40, quality: 0.9, tier: 2, coil: 0 });
}
let beat = 40;
function beating(tier = 2, coil = 0): void {
  window.setInterval(() => { beat++; hud.ring.set({ beat, quality: 0.55 + 0.45 * Math.abs(Math.sin(beat)), tier, coil }); }, 830);
}

function materials(): void {
  const el = h('div', 'gx-materials');
  // a panel (E5): a shell, a bezel, an inner pane
  const panel = h('div', 'ba-panel gx-panel', {}, h('div', 'gx-in', { html: `
    <span class="ba-kicker">Panel · from E5</span>
    <h2 class="ba-title">The kelp wall</h2>
    <p class="sub">A curtain of kelp where the bay floor drops away. A shell, six pixels of bezel, a frosted pane.</p>` }));
  const pin = panel.querySelector('.gx-in') as HTMLElement;
  pin.appendChild(h('hr', 'ba-rule'));
  let seg = 'swim';
  pin.appendChild(row('How long', 'A choice of a few', segmented([{ value: 'dip', label: 'Dip', sub: '4 min' }, { value: 'swim', label: 'Swim', sub: '10 min' }, { value: 'voyage', label: 'Voyage', sub: '18 min' }], () => seg, (v) => { seg = v; })));
  let sw = true, rg = 0.7;
  pin.appendChild(row('Open bay', 'A switch', switchControl('Open bay', () => sw, (v) => { sw = v; })));
  const rc = rangeControl('Music', 0, 1, 0.05, () => rg, (v) => { rg = v; });
  pin.appendChild(row('Music', 'A slider', rc.input, rc.out));
  pin.appendChild(h('hr', 'ba-rule soft'));
  const acts = actionsRow([{ id: 'keep', label: 'Keep swimming' }, { id: 'done', label: 'Done for now', primary: true }], () => {});
  pin.appendChild(acts.el);
  // pills (E7), round buttons, keys
  const col = h('div', 'gx-col');
  col.appendChild(h('div', 'ba-pill gx-pill is-on', {}, h('span', '', { html: `${figureSvg('squat')}<b>Squat to dive, then stand up fast</b>` })));
  col.appendChild(h('div', 'ba-pill gx-pill sm is-on', {}, h('span', '', { html: '<kbd>Enter</kbd><b>Board the single scull</b>' })));
  const rounds = h('div', 'gx-rounds');
  for (const n of ['menu', 'arms', 'camera', 'close', 'gear', 'sound']) { const b = button('ba-round', '', () => {}, { 'aria-label': n }); b.innerHTML = icon(n); rounds.appendChild(b); }
  const sm = button('ba-round sm', '', () => {}, { 'aria-label': 'back' }); sm.innerHTML = icon('back'); rounds.appendChild(sm);
  col.appendChild(rounds);
  const btns = h('div', 'gx-btns');
  btns.append(button('ba-btn primary big', 'Start', () => {}), button('ba-btn', 'The log', () => {}), button('ba-btn quiet', 'Play with the keyboard', () => {}));
  col.appendChild(btns);
  const sheet = h('div', 'ba-sheet gx-sheet', {}, h('div', 'gx-in', { html: `<span class="ba-kicker">Sheet</span><h2 class="ba-title">The week's tide</h2>` }));
  (sheet.querySelector('.gx-in') as HTMLElement).appendChild(tideBar(tideModel({ view: FX.TIDE_VIEW, now: FX.NOW }), { big: true }));
  col.appendChild(sheet);
  el.append(panel, col);
  root.appendChild(el);
}

function figures(): void {
  const el = h('div', 'ba-panel gx-figs');
  const inn = h('div', 'gx-in', { html: '<span class="ba-kicker">Every figure, every dot picture, every icon</span>' });
  const f = h('div', 'grid');
  for (const id of FIGURE_IDS) f.appendChild(h('div', 'cell', { html: `${figureSvg(id)}<small>${id}</small>` }));
  const d = h('div', 'grid dots');
  for (const id of DOT_IDS) d.appendChild(h('div', 'cell', { html: `${dotSvg(id)}<small>${id}</small>` }));
  const ic = h('div', 'grid icons');
  for (const id of ICON_NAMES) ic.appendChild(h('div', 'cell', { html: `${icon(id)}<small>${id}</small>` }));
  inn.append(f, d, ic);
  el.appendChild(inn);
  root.appendChild(el);
}

function todayData(live: boolean): TodayCardData {
  return { model: todayModel({ data: FX.TODAY, now: FX.NOW, dayKey: '2026-12-16' }), bodyLive: live, camera: true, who, canChoose: true, setLength: () => {}, setMood: () => {} };
}

// ---- the comparison with the source: exactly the source's panes, at the source's coordinates, over
// whatever backdrop the page is handed (ui/gallery/parity.mjs lays this beside the source itself)
function sourceStages(): Stage[] {
  const all: [number, number, number, number] = [-1e6, -1e6, 1e6, 1e6];
  const rect4 = (a: number[]): [number, number, number, number] => [a[0], a[1], a[2], a[3]];
  const lens = (kind: number, c: number[], r: number[], clip = all): Pane => ({ kind, rect: [c[0] - r[0] - 14, c[1] - r[1] - 14, c[0] + r[0] + 14, c[1] + r[1] + 14], inner: [c[0], c[1], r[0], r[1]], radii: [r[1], r[1], r[1], r[1]], iradii: [0, 0, 0, 0], clip });
  const box = (kind: number, rect: number[], r: number): Pane => ({ kind, rect: rect4(rect), inner: rect4(rect), radii: [r, r, r, r], iradii: [r, r, r, r] });
  const frame: Pane = { kind: 4, rect: rect4(SOURCE.frame.rect), inner: rect4(SOURCE.frame.inner), radii: rect4(SOURCE.frame.radii), iradii: rect4(SOURCE.frame.iradii) };
  const nav: Pane = { kind: 5, rect: rect4(SOURCE.nav.rect), inner: rect4(SOURCE.nav.inner), radii: rect4(SOURCE.nav.radii), iradii: rect4(SOURCE.nav.iradii) };
  const account: Pane = { kind: 6, rect: rect4(SOURCE.account.rect), inner: rect4(SOURCE.account.inner), radii: rect4(SOURCE.account.radii), iradii: rect4(SOURCE.account.iradii) };
  return [
    { blur: 1.48, panes: [frame, nav, account] },
    { blur: 2.95, panes: SOURCE.panels.map((p) => ({ kind: p.kind, rect: rect4(p.rect), inner: rect4(p.inner), radii: rect4(p.radii), iradii: rect4(p.iradii) })) },
    { blur: 1.65, panes: [
      // (the source's order on its left: the chosen destination's blue lens, the dot, the blue action, the profile)
      lens(30, SOURCE.home.centre, SOURCE.home.radius),
      lens(21, SOURCE.dot.centre, SOURCE.dot.radius),
      lens(31, SOURCE.post.centre, SOURCE.post.radius),
      lens(23, SOURCE.profile.centre, SOURCE.profile.radius),
      box(10, SOURCE.tile.rect, SOURCE.tile.radius),
      lens(22, SOURCE.down.centre, SOURCE.down.radius),
      // (the gear sits on the frame's header: the frame's glare beneath it is taken off its ray)
      { ...lens(20, SOURCE.gear.centre, SOURCE.gear.radius), host: rect4(SOURCE.frame.rect) },
      // (the source draws its two pills either side of x = 976: controls.glsl)
      lens(24, SOURCE.audience.centre, SOURCE.audience.radius, [-1e6, -1e6, 976, 270]),
      lens(25, SOURCE.submit.centre, SOURCE.submit.radius, [976, -1e6, 1097, 270]),
    ] },
    // (the source's last stage: its inset square, then its glints)
    { blur: 0, panes: [box(11, SOURCE.square.rect, SOURCE.square.radius), { ...frame, kind: 50, aux: 1 }, { ...box(51, SOURCE.tile.rect, SOURCE.tile.radius) }, { ...nav, kind: 52 }, { ...account, kind: 53 }] },
  ];
}
function parity(): void {
  glass.override('astra');
  const apply = (): void => { const c = glass.compositor; if (c) c.setFixed({ stages: sourceStages(), span: [window.innerWidth, window.innerHeight] }); };
  apply(); glass.onChange(apply);
  // (the comparison is of the glass alone: the source's words are hidden too)
  root.style.visibility = 'hidden';
}

// ---- the three seed pieces by themselves, as Tidewater elements: one large milky panel, one inset
// control, one small glass button
function seed(): void {
  const el = h('div', 'gx-seed');
  const panel = h('div', 'ba-panel', { 'data-glass': 'panel0' }, h('div', 'gx-in', { html: '<span class="ba-kicker">One large milky panel</span><h2 class="ba-title">The kelp wall</h2><p class="sub">A curtain of kelp where the bay floor drops away.</p>' }));
  const inn = panel.querySelector('.gx-in') as HTMLElement;
  inn.appendChild(h('div', 'gx-tile', { 'data-glass': 'tile', html: '<b>One inset control</b><span>It samples the panel it is set into.</span>' }));
  const b = button('ba-round', '', () => {}, { 'aria-label': 'close' }); b.innerHTML = icon('close');
  inn.appendChild(h('div', 'gx-rowb', {}, h('span', '', { text: 'One small glass button' }), b));
  el.appendChild(panel);
  root.appendChild(el);
}

function show(b: Board): void {
  switch (b) {
    case 'parity': parity(); break;
    case 'seed': seed(); break;
    case 'materials': materials(); break;
    case 'figures': figures(); break;
    case 'play':
      playBase(); beating();
      hud.cue.set({ text: 'Kick in a steady rhythm to build the surge', glyph: 'kick' });
      hud.toast.show({ text: 'Swell', ms: 600000 });
      markers.set({ id: 'cur:gate:l', kind: 'label', x: 0.69, y: 0.47, z: 0, label: 'Breach line · 40 m', clamp: true });
      markers.set({ id: 'rival:1', kind: 'ghost', x: 0.3, y: 0.5, z: 0, label: 'Marlow' });
      markers.sync();
      break;
    case 'event':
      playBase(); beating(3);
      hud.number.set('event', { style: 'big', phase: 'event', label: 'Breach line · the peak', value: '16.1', unit: 'm of air', meter: 0.62, marks: [9, 14, 18], cue: 'Leap along the line of buoys', foot: 'your usual {}', footStrong: '12.4 m' });
      hud.number.set('passage', { style: 'timer', label: 'Out to the wreck', value: '0:31.2', foot: 'best 0:41.2', tone: 'ahead' });
      break;
    case 'result':
      playBase();
      hud.number.set('event', { style: 'big', phase: 'result', label: 'Breach line · High water', value: '16.1', unit: 'm of air', meter: 1, cue: 'Your usual best.', foot: 'a bay record', tone: 'ahead' });
      hud.place.show({ name: 'The stone head', text: 'A face the sea has been wearing down for a long time.', first: true, found: 6, total: 16 });
      break;
    case 'air':
      playBase(); hud.ring.set({ beat: 40, quality: 1, tier: 3, coil: 0 });
      markers.set({ id: 'verb:height', kind: 'label', x: 0.52, y: 0.4, z: 0, label: '4.3 m' });
      hud.number.set('verb:leap', { style: 'big', phase: 'air', label: 'Leap', value: '4.3', unit: 'm' });
      hud.cue.set({ text: 'Stand tall and still', glyph: 'stand' });
      markers.sync();
      break;
    case 'prompt':
      playBase(); setBody({ source: 'inject', phase: 'ready', calibrated: true });
      hud.ring.set({ beat: 40, quality: 1, tier: 1, coil: 0.7 });
      hud.prompt.set({ key: 'Enter', text: 'Raise both arms to board the single scull · N for the next craft' });
      markers.set({ id: 'fleet:home', kind: 'label', x: -1, y: -1, z: 0, label: 'the float · 310 m', clamp: true });
      markers.set({ id: 'fly:line', kind: 'label', x: -1, y: -1, z: 0, label: 'the line · 1.0 km', clamp: true });
      hud.project = (x, y) => (x < 0 ? null : { x: W() * x, y: H() * y, dist: 14 });
      markers.sync();
      break;
    case 'craft':
      hud.bar.set({ label: 'Pteranodon', activeSec: 64, activeNow: false });
      hud.gauges.set([['Height', '148 m'], ['Airspeed', '51 km/h'], ['Climb', '+1.2'], ['Air', 'rising 2.6'], ['Strength', '82 %']]);
      hud.number.set('fly:lap', { style: 'timer', label: 'Round the island', value: '1:39.2', foot: 'your best' });
      hud.help.set(FX.HELP.pteranodon.title, FX.HELP.pteranodon.lines);
      setBody({ source: 'inject', phase: 'ready', calibrated: true });
      bodyUI.showHelp(600000);
      break;
    case 'stand': setBody({ source: 'camera', phase: 'standing', standing: 0.62 }); break;
    case 'lost': playBase(); setBody({ source: 'camera', phase: 'lost', calibrated: true }); break;
    case 'framing': playBase(); setBody({ source: 'camera', phase: 'ready', calibrated: true }); bodyUI.framing('waist'); break;
    case 'today': hud.card.show({ kind: 'today', data: todayData(false), plain: { title: 'Today' }, onAction: (id) => { if (id === 'bodies') openMenu('bodies'); } }); break;
    case 'today-body': setBody({ source: 'inject', phase: 'ready', calibrated: true }); arms = { raised: 0, confidence: 1 }; hud.card.show({ kind: 'today', data: todayData(true), plain: { title: 'Today' } }); break;
    case 'ending': arms = { raised: 0, confidence: 1 }; hud.card.show({ kind: 'ending', pauses: true, data: FX.endingData(FX.postcardImage()), plain: { kicker: 'Today\'s swim', title: '7.5 active minutes' }, actions: [{ id: 'again', label: 'Another current' }, { id: 'keep', label: 'Keep swimming' }, { id: 'done', label: 'Done for now', primary: true }] }); break;
    case 'ending-keel': hud.card.show({ kind: 'ending', pauses: true, data: FX.ENDING_KEEL, plain: { kicker: 'A swim', title: '51 active seconds' } }); break;
    case 'log': hud.card.show({ kind: 'log', data: { view: FX.LOG_VIEW, pages: [{ title: 'Marks', rows: [['Breach line', 'High water'], ['Pod run', 'Low water'], ['The crossing', 'Spring tide']] }, { title: 'Bay records', rows: [['Out to the wreck', '0:41.2'], ['The best leap', '4.3 m']] }], chart: FX.chartFixture() }, plain: { title: 'The log' } }); break;
    case 'log-keel': hud.card.show({ kind: 'guide', data: { places: [{ name: 'The pier', text: 'Where the boats tie up.', found: { first: '2026-11-16', visits: 3 } }, { name: 'The wreck', text: 'A fishing boat on her side.', found: { first: '2026-11-16', visits: 1 } }, { name: '', text: '', found: null }, { name: '', text: '', found: null }], found: 2, total: 4, sections: [{ title: 'Passages · dolphin', rows: [['The colonnade run', '0:06.7']] }] }, plain: { title: 'Field guide' } }); break;
    case 'menu': openMenu('menu'); break;
    case 'bodies': openMenu('bodies'); break;
    case 'help': openMenu('help'); break;
    case 'keys': openMenu('keys'); break;
    case 'gear': openMenu('gear'); break;
    case 'notice': hud.card.show({ kind: 'notice', plain: { title: 'Before you move' } }); break;
    case 'plain': hud.card.show({ kind: 'welcome', plain: { kicker: 'A card of another owner\'s', title: 'Welcome back', sub: 'Luma is at the float.', rows: [['41 min', 'this week'], ['3', 'weeks kept']], lines: ['A short, easy current today.', 'The whale comes inshore on Saturday.'] }, actions: [{ id: 'ok', label: 'Into the water', primary: true }] }); break;
    case 'credits': hud.card.show({ kind: 'credits', data: { groups: FX.CREDIT_GROUPS }, plain: { title: 'Credits' } }); break;
  }
}

// ------------------------------------------------------------------ the chooser bar (not in captures)

const bar = document.getElementById('bar') as HTMLElement;
function link(params: Record<string, string>): string { const p = new URLSearchParams(location.search); for (const [k, v] of Object.entries(params)) p.set(k, v); return `?${p.toString()}`; }
function syncBar(): void {
  if (qs.get('bare') === '1') { bar.hidden = true; return; }
  bar.innerHTML = `
    <label>board <select data-k="board">${BOARDS.map((b) => `<option${b === board ? ' selected' : ''}>${b}</option>`).join('')}</select></label>
    <label>backdrop <select data-k="bg">${BACKDROPS.map((b) => `<option${b === bg ? ' selected' : ''}>${b}</option>`).join('')}</select></label>
    <span class="grp">${['light', 'dark'].map((t) => `<a class="${t === theme ? 'on' : ''}" href="${link({ theme: t })}">${t}</a>`).join('')}</span>
    <span class="grp" id="styles">${GLASS_STYLES.map((s) => `<button type="button" data-s="${s}" class="${s === glass.current ? 'on' : ''}">${s}</button>`).join('')}</span>
    <a class="${motion ? 'on' : ''}" href="${link({ motion: motion ? '0' : '1' })}">drift</a>
    <em>${glass.drawn === 'fallback' ? 'fallback: no device for the Astra pass here' : glass.drawn}</em>`;
  for (const s of Array.from(bar.querySelectorAll('select'))) s.addEventListener('change', () => { location.search = link({ [(s as HTMLElement).dataset.k!]: (s as HTMLSelectElement).value }); });
  // the style switches live: nothing on the board is rebuilt
  for (const b of Array.from(bar.querySelectorAll('#styles button'))) b.addEventListener('click', () => { glass.override((b as HTMLElement).dataset.s as GlassStyle); syncBar(); });
}
glass.onChange(() => syncBar());

show(board);
syncBar();

// ------------------------------------------------------------------ the frame

let last = performance.now();
const t0 = last;
/** a script is stepping the interface itself, a sixtieth at a time (ui/gallery/motion.mjs) */
let held = false;
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (motion && frozen === null) drawScene((now - t0) / 1000);
  else if (!sceneReady || scene.width !== Math.round(window.innerWidth * (window.devicePixelRatio || 1))) drawScene(frozen ?? 0);
  const comp = glass.compositor;
  if (comp && !comp.unitOverride && !comp.fixedPanes) comp.unitOverride = () => (glass.current === 'reference' && shell.isOpen ? shell.unit() : null);
  if (!held) { cards.frame(dt); glass.frame(dt); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// for captures and tests: the page says when it is drawn, and lets a script raise the arms or switch style
(window as unknown as { __GALLERY: unknown }).__GALLERY = {
  /** the solid bases of the button faces (astra/regions.ts): here so that a capture tool can try others; the game has no such handle */
  solid: SOLID,
  board, theme, bg,
  ready: () => sceneReady && document.fonts.status === 'loaded',
  arms: (raised: number | null) => { arms = raised === null ? null : { raised, confidence: 1 }; },
  style: (s: GlassStyle | null) => { glass.override(s); syncBar(); },
  /** hand the page a backdrop (a data URL or a same-origin URL): resolves when it is drawn */
  backdrop: (src: string) => new Promise<void>((ok) => { sceneReady = false; img.onload = () => { drawScene(frozen ?? 0); ok(); }; img.src = src; }),
  drawnFrames: () => (glass.compositor ? glass.compositor.passes : 0),
  /** stop the page stepping the interface by the clock, and step it by hand: exact frames for a filmstrip */
  hold: (on: boolean) => { held = on; },
  step: (dt: number) => { cards.frame(dt); glass.frame(dt); },
  glass, hud, cards, shell,
  regions: () => Array.from(root.querySelectorAll<HTMLElement>('.ba-panel, .ba-sheet, .ba-pill, .ba-round, .ba-number.is-on')).filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').map((e) => { const r = e.getBoundingClientRect(); return { cls: e.className, x: r.x, y: r.y, w: r.width, h: r.height }; }).filter((r) => r.w > 2 && r.h > 2),
};
