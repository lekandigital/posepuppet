// Fixture data for the gallery (07 Glass): what each owner hands the interface, as data.
// The shapes are the owners' own (02's ending beats, Today and log; each body's help lines as its
// craft returns them; the bar's actions), so that what the gallery draws is what the game draws.

import type { GlassStyle } from '../logic/glassStyle';
import type { BarAction, HelpLine } from '../../kernel/hud';
import type { EndingDataLike, LogViewLike, TodayDataLike, CraftLike } from '../logic/models';
import type { BayChart } from '../cards/log';
import type { GearSources, UiPrefs } from '../logic/gear';
import { defaultUiPrefs } from '../logic/gear';

export const NOW = new Date(2026, 11, 16, 16, 20); // a Wednesday afternoon

const week = { key: '2026-W51', activeSec: 41 * 60 + 20, days: ['2026-12-14', '2026-12-15', '2026-12-16'], kept: true, lighthouse: false, harbour: false, toKeepSec: 0, toLighthouseSec: 2020, toHarbourSec: 6520 };
export const TIDE_VIEW = { weeks: 3, best: 3, state: 'in', absorbed: 0, keptTotal: 3, keptBefore: 2, week };

export const LOG_VIEW: LogViewLike = {
  chapter: 3, found: 17, total: 31, nextLine: 'A stretch of water is still unfound in "The float".',
  next: { id: 'passage:temple-pier', shape: 'A stretch of water', chapter: 2 },
  chapters: [
    { n: 1, name: 'First water', open: true, brings: 'the bay, the pod and Luma', found: 9, total: 11, entries: [
      { id: 'creature:luma', kind: 'creature', name: 'Luma', shape: 'A creature', text: 'She swims the current a little ahead of you, and waits.', found: '2026-11-30' },
      { id: 'place:pier', kind: 'place', name: 'The pier', shape: 'A place', text: 'Where the boats tie up.', found: '2026-11-30' },
      { id: 'place:wreck', kind: 'place', name: 'The wreck', shape: 'A place', text: 'A fishing boat on her side, twelve metres down.', found: '2026-11-30' },
      { id: 'place:kelp', kind: 'place', name: 'The kelp wall', shape: 'A place', text: 'A curtain of kelp where the bay floor drops away.', found: '2026-12-01' },
      { id: 'place:temple', kind: 'place', name: 'The drowned temple', shape: 'A place', text: 'A colonnade on the basin floor.', found: '2026-12-01' },
      { id: 'place:head', kind: 'place', name: null, shape: 'A place', text: null, found: null },
      { id: 'skill:breach', kind: 'skill', name: 'Leaving the water', shape: 'Something to learn', text: 'A leap clear of the sea.', found: '2026-11-30' },
      { id: 'skill:swell', kind: 'skill', name: 'The first swell', shape: 'Something to learn', text: 'A rhythm held until the water gathers behind you.', found: '2026-12-02' },
      { id: 'skill:clean-entry', kind: 'skill', name: 'A clean entry', shape: 'Something to learn', text: 'Back into the sea without a sound.', found: '2026-12-02' },
      { id: 'passage:pier-wreck', kind: 'passage', name: 'Out to the wreck', shape: 'A stretch of water', text: null, found: '2026-12-03' },
      { id: 'event:breach-line', kind: 'event', name: null, shape: 'Something to do', text: null, found: null },
    ] },
    { n: 2, name: 'The float', open: true, brings: 'the scull and the rowboat at the float', found: 5, total: 9, entries: [
      { id: 'body:scull', kind: 'body', name: 'Single scull', shape: 'A body to try', text: null, found: '2026-12-08' },
      { id: 'body:rowboat', kind: 'body', name: null, shape: 'A body to try', text: null, found: null },
      { id: 'event:crossing', kind: 'event', name: 'The crossing', shape: 'Something to do', text: null, found: '2026-12-08' },
      { id: 'event:power-ten', kind: 'event', name: null, shape: 'Something to do', text: null, found: null },
      { id: 'rival:first', kind: 'rival', name: 'A buoy that is yours', shape: 'Someone to swim against', text: 'A run somebody else held, until you swam it.', found: '2026-12-09' },
      { id: 'skill:chain', kind: 'skill', name: 'A run of three', shape: 'Something to learn', text: 'Three leaps, each off a clean entry.', found: '2026-12-10' },
      { id: 'passage:temple-pier', kind: 'passage', name: null, shape: 'A stretch of water', text: null, found: null },
      { id: 'place:buoy', kind: 'place', name: 'The far buoy', shape: 'A place', text: 'The last thing before open sea.', found: '2026-12-10' },
      { id: 'place:moorings', kind: 'place', name: null, shape: 'A place', text: null, found: null },
    ] },
    { n: 3, name: 'The stack', open: true, brings: 'things to do on the wing, with their marks and their pages here, and the sea stack', found: 3, total: 11, entries: [
      { id: 'body:pteranodon', kind: 'body', name: 'Pteranodon', shape: 'A body to try', text: null, found: '2026-12-11' },
      { id: 'body:butterfly', kind: 'body', name: 'Butterfly', shape: 'A body to try', text: null, found: '2026-12-12' },
      { id: 'event:warm-air', kind: 'event', name: 'Warm air', shape: 'Something to do', text: null, found: '2026-12-14' },
      { id: 'event:flower-round', kind: 'event', name: null, shape: 'Something to do', text: null, found: null },
      { id: 'skill:porpoise', kind: 'skill', name: null, shape: 'Something to learn', text: null, found: null },
      { id: 'place:stack', kind: 'place', name: null, shape: 'A place', text: null, found: null },
    ] },
    { n: 4, name: 'The course', open: false, brings: 'the first seaplane, and the humpback\'s weekend', found: 0, total: 6, entries: [] },
    { n: 5, name: 'Night tides', open: false, brings: 'the bay by moonlight', found: 0, total: 5, entries: [] },
    { n: 6, name: 'The cup', open: false, brings: 'the racing seaplanes and the lighthouse run', found: 0, total: 6, entries: [] },
  ],
};

export const TODAY: TodayDataLike = {
  date: '2026-12-16', tide: TIDE_VIEW, tideWords: 'The tide is in: 3 weeks running. 34 minutes more lights the lighthouse.',
  conditions: { words: 'Gold afternoon, a long swell running', hour: 16.2, moonlit: false, whale: false, longSwell: true },
  log: { chapter: 3, chapterName: 'The stack', found: 17, total: 31, nextLine: 'A stretch of water is still unfound in "The float".' },
  lengths: [{ id: 'dip', minutes: 4 }, { id: 'swim', minutes: 10 }, { id: 'voyage', minutes: 18 }], moods: ['calm', 'steady', 'lively'],
  suggested: { length: 'swim', mood: 'steady' }, offer: 'lively',
  coming: [{ what: 'whale', line: 'The humpback comes inshore on Saturday', inDays: 3 }],
  welcomeBack: false, first: false,
};

/** a small picture to stand in for the postcard still (a sky, a sea and a leap, drawn here so the gallery needs no file) */
export function postcardImage(): string {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 360;
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, 200); sky.addColorStop(0, '#5aa7e6'); sky.addColorStop(1, '#cfe9f7');
  g.fillStyle = sky; g.fillRect(0, 0, 640, 205);
  const sea = g.createLinearGradient(0, 200, 0, 360); sea.addColorStop(0, '#1f7fb4'); sea.addColorStop(1, '#0b3f68');
  g.fillStyle = sea; g.fillRect(0, 200, 640, 160);
  g.fillStyle = '#2e5a3c'; g.beginPath(); g.moveTo(380, 202); g.quadraticCurveTo(470, 120, 560, 160); g.quadraticCurveTo(610, 180, 640, 170); g.lineTo(640, 202); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2;
  for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(40 + i * 70, 230 + (i % 3) * 30); g.lineTo(90 + i * 70, 232 + (i % 3) * 30); g.stroke(); }
  g.fillStyle = '#42586b'; g.save(); g.translate(250, 120); g.rotate(-0.7); g.beginPath(); g.ellipse(0, 0, 58, 17, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(-50, 0); g.lineTo(-78, -16); g.lineTo(-72, 14); g.fill(); g.beginPath(); g.moveTo(0, -14); g.lineTo(-14, -36); g.lineTo(14, -15); g.fill(); g.restore();
  g.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(196 + ((i * 37) % 90), 196 - ((i * 53) % 38), 2 + (i % 3), 0, 7); g.fill(); }
  return c.toDataURL('image/jpeg', 0.86);
}

export function endingData(image: string | null): EndingDataLike {
  return {
    summary: { activeSec: 447, playSec: 612, distanceM: { swim: 1840, row: 0 }, kicks: 512, strokes: 0, steps: 0, flaps: 0, breaches: 14, bestBreachM: 4.3, places: ['wreck', 'kelp', 'temple'], newPlaces: ['head'], records: ['Your best on Out to the wreck: 0:41.2'] },
    weekActiveSec: week.activeSec, weekDays: week.days, tideWeeks: 3, placeNames: { head: 'The stone head' }, now: NOW,
    beats: {
      did: { activeSec: 447, playSec: 612, distance: [{ kind: 'swim', metres: 1840 }], counts: [{ label: 'kicks', value: 512 }, { label: 'leaps', value: 14 }], places: 3, newPlaces: ['The stone head'], length: 'swim', mood: 'steady', finished: true },
      moment: { image, what: 'The top of the best leap, off the kelp wall', number: 4.3, unit: 'm', kind: 'leap' },
      tide: { view: TIDE_VIEW, words: 'The tide is in: 3 weeks running. 34 minutes more lights the lighthouse.', crossed: [] },
      log: {
        found: [{ id: 'place:head', name: 'The stone head', kind: 'place' }],
        marks: [{ on: 'event:breach-line', name: 'Breach line', mark: 2, markName: 'High water', isNew: true }, { on: 'event:pod-run', name: 'Pod run', mark: 1, markName: 'Low water', isNew: false }],
        records: ['Your best on Out to the wreck: 0:41.2'], chapterOpened: null, nextLine: 'A stretch of water is still unfound in "The float".', view: LOG_VIEW,
      },
    },
    next: 'The humpback comes inshore on Saturday.',
    sealegs: { level: 3, frac: 0.42, choice: { level: 3, slot: 'kit', title: 'Something to row in', options: [{ id: 'kit:guernsey', name: 'A navy guernsey' }, { id: 'kit:stripe', name: 'A striped jersey' }, { id: 'kit:oilskin', name: 'A yellow oilskin' }] } },
    welcomeBack: false,
    chooseLook: () => true,
  };
}

/** Keel's ending: no beats, no postcard (what the card is given at the tag) */
export const ENDING_KEEL: EndingDataLike = {
  summary: { activeSec: 51, playSec: 72, distanceM: { swim: 313 }, kicks: 61, breaches: 2, bestBreachM: 1.6, places: ['wreck', 'kelp', 'temple', 'pier'], newPlaces: ['wreck', 'kelp', 'temple', 'pier'], records: ['Your best on The colonnade run: 0:06.7'] },
  weekActiveSec: 51, weekDays: ['2026-12-16'], tideWeeks: 0, placeNames: { wreck: 'The wreck', kelp: 'The kelp wall', temple: 'The drowned temple', pier: 'The pier' }, now: NOW,
};

// ---- what each body says its body does: the lines its craft returns from help(), as written by its owner

export const HELP: Record<string, { title: string; name: string; lines: HelpLine[] }> = {
  dolphin: { title: 'Your body, as a dolphin', name: 'Dolphin', lines: [
    { move: 'Kick in rhythm', does: 'Swim. Deep, steady kicks build the surge: ripple, swell, surge.' },
    { move: 'Lean sideways', does: 'Turn.' },
    { move: 'Squat', does: 'Dive. Hold it a moment to wind the coil.' },
    { move: 'Stand up fast', does: 'Burst out of the sea. Arms up adds a little.' },
    { move: 'Stand tall and still', does: 'A clean entry. Clean entries chain.' },
    { move: 'Quick shallow dips', does: 'Skip along the surface, faster than swimming.' },
    { move: 'At a keyboard', does: 'Tap Space to kick, hold C to dive, let go to burst.' },
  ] },
  seated: { title: 'Your body, as a dolphin', name: 'Dolphin', lines: [
    { move: 'Ripple your body in rhythm', does: 'Swim. Deep, steady kicks build the surge: ripple, swell, surge.' },
    { move: 'Lean sideways', does: 'Turn.' },
    { move: 'Fold forward', does: 'Dive. Hold it a moment to wind the coil.' },
    { move: 'Sit tall fast, arms up', does: 'Burst out of the sea.' },
    { move: 'Tall and still', does: 'A clean entry. Clean entries chain.' },
  ] },
  pteranodon: { title: 'Your body, as a Pteranodon', name: 'Pteranodon', lines: [
    { move: 'Squat, then stand fast', does: 'The vault: it pushes off all fours into the air. A beat of the arms does it too.' },
    { move: 'Arms held wide', does: 'Soar. It rises in warm air over the land and where the wind meets a slope.' },
    { move: 'Beat your arms', does: 'A few deep strokes to climb. They are dear: it tires, and cannot hold height by flapping.' },
    { move: 'Lean sideways (or tilt your arms)', does: 'Bank. It turns wide and answers late.' },
    { move: 'Lean back / forward', does: 'Slower, nose up / faster, nose down.' },
    { move: 'Arms wide and high, held', does: 'The flare: cambered wings, slow, for landing on its feet.' },
    { move: 'Arms down', does: 'Wings swept back: faster, and it sinks.' },
    { move: 'Both arms straight up, held, at rest', does: 'Leave it.' },
    { move: 'Keys', does: 'Space vault / beat · A D turn · W S nose up / down · Shift flare · Q sweep the wings · C view · R home · Backspace leave' },
  ] },
  butterfly: { title: 'Your body, as a butterfly', name: 'Butterfly', lines: [
    { move: 'Lift your arms and let them fall', does: 'A burst of wingbeats. The wings beat ten times a second on their own: you set when, and how hard.' },
    { move: 'Arms held wide', does: 'A glide between bursts.' },
    { move: 'Lean sideways (or tilt your arms)', does: 'A new heading, at once.' },
    { move: 'Lean back / forward', does: 'Climb / dip.' },
    { move: 'Arms down, near a flower or the ground', does: 'Settle on it and close the wings.' },
    { move: 'Arms wide while it sits', does: 'Open the wings to the sun. A warm butterfly flies better.' },
    { move: 'Both arms straight up, held, at rest', does: 'Leave it.' },
    { move: 'Keys', does: 'Space burst of beats / lift off · A D turn · W S climb / dip · Q settle, close the wings · Shift open the wings at rest · C view · R home · Backspace leave' },
  ] },
  scull: { title: 'Your body, rowing', name: 'Single scull', lines: [
    { move: 'Row', does: 'Reach both hands forward, pull them back to your ribs. The blades go where your hands are.' },
    { move: 'Long and steady', does: 'A long stroke with your hips and knees bending is worth most. Steady strokes build her run.' },
    { move: 'Lean sideways', does: 'Pull harder on one side: she turns the way you lean.' },
    { move: 'Stop rowing', does: 'She runs on, then slows. Lean while she runs and the inside blade trails: she swings round.' },
    { move: 'Arms out wide', does: 'Hold water: both blades square, a brake. (Standing, sitting down low does the same.)' },
    { move: 'Full run, then lift the rate', does: 'The power ten: ten long strokes, and her speed at the tenth.' },
    { move: 'Keys', does: 'W row · Shift sprint · A / D turn · S hold water' },
  ] },
  m33: { title: 'Flying the Macchi M.33', name: 'Macchi M.33', lines: [
    { move: 'The mouse', does: 'The ring is where you want to go; she banks, pulls and levels by herself. The cross is her nose. Click the picture to take the mouse; Esc gives it back.' },
    { move: 'W / S', does: 'Throttle up and down. Opening it starts the engine.' },
    { move: 'A or ← · D or →', does: 'Roll. Held, your hand is on the ailerons instead of the Instructor\'s.' },
    { move: 'Q / E · ↑ / ↓', does: 'Rudder · stick forward and back.' },
    { move: 'C · X · right button or Z', does: 'Look around (held) · look back · zoom.' },
    { move: 'V · K', does: 'Chase or cockpit view · the controls, and Arcade or Realistic (now Arcade, Mouse Aim).' },
    { move: 'Your body', does: 'Flies her as before: lean to bank and climb, arms out for power, dip to ease it.' },
    { move: 'Macchi M.33', does: 'The 1925 flying boat: forgiving, slow to answer, happiest low over the water.' },
  ] },
};

export const CRAFT: CraftLike[] = [
  { id: 'pteranodon', kind: 'bird', name: 'Pteranodon', chapter: 0, order: 30 },
  { id: 'butterfly', kind: 'bird', name: 'Butterfly', chapter: 0, order: 31 },
  { id: 'scull', kind: 'row', name: 'Single scull', chapter: 2, order: 10 },
  { id: 'rowboat', kind: 'row', name: 'Rowboat', chapter: 2, order: 11 },
  { id: 'm33', kind: 'fly', name: 'Macchi M.33', chapter: 4, order: 20 },
  { id: 's6b', kind: 'fly', name: 'Supermarine S.6B', chapter: 6, order: 21 },
  { id: 'mc72', kind: 'fly', name: 'Macchi M.C.72', chapter: 6, order: 22 },
];

export const ACTIONS: [string, BarAction][] = [
  ['places', { label: 'Places 5/8', order: 10, onPress: () => {} }],
  ['breach', { label: 'Breach', order: 20, pressed: false, onPress: () => {} }],
  ['finish', { label: 'Finish', order: 90, onPress: () => {} }],
];

/** a bay to chart: a horseshoe of land round deepening water (no engine in the gallery) */
export function chartFixture(): BayChart {
  const cols = 48, rows = 36, depth: number[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = (c + 0.5) / cols - 0.5, y = (r + 0.5) / rows;
    const shore = 0.47 - 0.28 * Math.pow(Math.abs(x) * 2, 2.2);
    const inBay = Math.abs(x) < shore && y < 0.9 + 0.08 * Math.cos(x * 9);
    const sea = y < 0.16;
    const d = sea ? 14 + 10 * (0.16 - y) * 6 : inBay ? Math.max(0.6, 13 * (1 - y) * (1 - Math.abs(x) / shore) + 1.5 * Math.sin(c * 0.9) * Math.cos(r * 0.7)) : -2;
    depth.push(d);
  }
  return {
    cols, rows, depth,
    places: [{ u: 0.5, v: 0.86, found: true, name: 'The pier' }, { u: 0.38, v: 0.52, found: true, name: 'The wreck' }, { u: 0.6, v: 0.4, found: true, name: 'The kelp wall' }, { u: 0.47, v: 0.3, found: true, name: 'The drowned temple' }, { u: 0.7, v: 0.62, found: false, name: '' }, { u: 0.3, v: 0.22, found: false, name: '' }],
    you: { u: 0.52, v: 0.6 },
  };
}

/** stand-in sources for the gear sheet: every owner present, so that every section is drawn */
export function gearFixture(onChange: (key: keyof UiPrefs) => void, style: () => GlassStyle, setStyle: (s: GlassStyle) => void, canDraw: () => boolean): GearSources {
  const prefs: UiPrefs = { ...defaultUiPrefs() };
  const settings: Record<string, unknown> = { length: 'swim', mood: 'steady', openBay: false };
  const sections: Record<string, Record<string, unknown>> = {
    bird: { realism: true, armSteer: true, view: 0 },
    fly: { assist: 'auto' },
    sound: { master: 1, music: 0.8, effects: 1, quieter: false, pteranodonVoice: false },
  };
  const flight = { scheme: 'wt', profile: 'mouseAim', preset: 'arcade', bodyFlies: true } as Record<string, unknown>;
  let assist = 'full', muted = false;
  return {
    prefs,
    prefsChanged: (key) => { if (key === 'glass' && prefs.glass) setStyle(prefs.glass); onChange(key); },
    canRefract: true,
    glassStyle: style,
    glassAvailable: () => canDraw(),
    assist: () => assist, setAssist: (v) => { assist = v; },
    verb: () => ({ framing: () => 'full', recalibrate: () => {} }),
    bodyOn: () => true, restand: () => {},
    hasCurrent: () => true,
    settings: () => settings,
    section: (name) => sections[name] ?? null,
    sectionOrMake: (name, d) => (sections[name] ??= { ...d }),
    changed: () => {},
    flight: () => ({ settings: flight, sheet: () => {} }),
    setFlight: (key, value) => { flight[key] = value; },
    hasSound: () => true, soundDriver: () => true, muted: () => muted, setMuted: (m) => { muted = m; },
    progressFile: () => ({ text: () => '{}', name: () => 'tidewater-progress.json', load: () => ({ ok: true }) }),
    exportProgress: () => {}, importProgress: () => {}, openCredits: () => {},
  };
}

export const CREDIT_GROUPS = [
  { title: 'The bay', rows: [{ what: 'Tidewater', who: 'Daniel Greenheck / DRG Software Solutions LLC, MIT License' }] },
  { title: 'The dolphin', rows: [{ what: 'Realistic Dolphin', who: 'GAMICO, CC-BY 4.0, modified for BodyArcade' }] },
  { title: 'Sound', rows: [
    { what: 'Curtiss D-12 (Macchi M.33)', who: 'a recording of a Curtiss D-12 on a test stand', kind: 'authentic' },
    { what: 'Rolls-Royce R (Supermarine S.6B)', who: 'a Rolls-Royce Griffon, its descendant', kind: 'related' },
    { what: 'Fiat AS.6 (Macchi M.C.72)', who: 'built from two V-12 recordings and a contra-rotating propeller model', kind: 'approximation' },
  ] },
  { title: 'The interface', rows: [{ what: 'Typefaces', who: 'Inter, Fraunces, JetBrains Mono: SIL Open Font License 1.1' }] },
];
