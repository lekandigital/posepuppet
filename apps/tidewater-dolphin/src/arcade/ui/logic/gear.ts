// The gear sheet, as data (07 Glass). Pure: tested in Node with stand-in sources.
//
// One sheet for the whole game. Each control here changes a setting that ANOTHER owner reads, in
// the place that owner said it keeps it; a section whose owner is not in the build is left out, so
// the sheet never shows a control that does nothing. No body gets a panel of its own: 18's flight
// sheet (every key, the mouse, the Instructor, the camera) stays 18's, restyled, and is reached
// from here by one button; the three choices a player makes most often are also here, bound to the
// same settings object, so nothing is kept twice.
//
// Shoulders (lean) is the default steering in every body and is said so first; what can be changed
// about steering is offered beside the body it belongs to.

type Rec = Record<string, unknown>;

import { GLASS_STYLES, GLASS_NAMES, type GlassStyle } from './glassStyle';

export type Control =
  | { kind: 'choice'; id: string; label: string; note?: string; options: { value: string; label: string; sub?: string }[]; get(): string; set(v: string): void }
  | { kind: 'switch'; id: string; label: string; note?: string; get(): boolean; set(v: boolean): void }
  | { kind: 'range'; id: string; label: string; note?: string; min: number; max: number; step: number; get(): number; set(v: number): void; format?(v: number): string }
  | { kind: 'button'; id: string; label: string; note?: string; text: string; press(): void }
  | { kind: 'info'; id: string; label: string; note?: string };

export interface GearSection { id: string; title: string; controls: Control[] }

/** the interface's own preferences (progress.section('ui')) */
/** `glass` is absent until the player chooses a glass style: a save from before the choice existed
 *  keeps the appearance it had (Original Tidewater), and nothing is written for it. */
export interface UiPrefs { theme: 'auto' | 'light' | 'dark'; size: 'standard' | 'large'; liquid: boolean; seenNotice: boolean; toldFraming: boolean; glass?: GlassStyle }
export const defaultUiPrefs = (): UiPrefs => ({ theme: 'auto', size: 'standard', liquid: true, seenNotice: false, toldFraming: false });

/** what the sheet needs from the running game (ui/sources.ts supplies it; a test supplies stand-ins) */
export interface GearSources {
  prefs: UiPrefs;
  /** the interface's own preferences changed: apply and keep */
  prefsChanged(key: keyof UiPrefs): void;
  /** this browser can bend light at a pane's edge */
  canRefract: boolean;
  /** the glass style showing now (the player's choice, or ?glass= for the visit) */
  glassStyle(): GlassStyle;
  /** can this style be drawn as itself here (false: a marked stand-in would be shown) */
  glassAvailable(s: GlassStyle): boolean;

  assist(): string | null;
  setAssist(v: string): void;
  /** 01's verb: how the camera frames the player, and the sea trial */
  verb(): { framing?: () => string; recalibrate?: () => void } | null;
  /** a body is being tracked (camera, clip or injected) */
  bodyOn(): boolean;
  restand(): void;

  /** 02 is in the build (a current can be shaped) */
  hasCurrent(): boolean;
  settings(): Rec;
  section(name: string): Rec | null;
  sectionOrMake(name: string, defaults: Rec): Rec;
  changed(area: string, key: string, value: unknown): void;

  flight(): { settings?: Rec; sheet?: () => void } | null;
  setFlight(key: string, value: unknown): void;

  hasSound(): boolean;
  /** 06's driver is attached (levels mean something) */
  soundDriver(): boolean;
  muted(): boolean;
  setMuted(m: boolean): void;

  progressFile(): { text(): string; name(): string; load(text: string): { ok: boolean; why?: string } } | null;
  exportProgress(): void;
  importProgress(): void;
  openCredits(): void;
}

export const SOUND_DEFAULTS = { master: 1, music: 0.8, effects: 1, quieter: false, pteranodonVoice: false };

const FRAMING_WORDS: Record<string, string> = { full: 'all of you, head to feet', waist: 'you from the waist up', seated: 'you sitting down' };
const pct = (v: number): string => `${Math.round(v * 100)}`;

export function gearSections(s: GearSources): GearSection[] {
  const out: GearSection[] = [];

  // ---- how you play
  const play: Control[] = [
    { kind: 'info', id: 'steering', label: 'Steering: your shoulders', note: 'Lean the way you want to go. It is the same in every body, and a keyboard always works beside it.' },
  ];
  if (s.assist() !== null) {
    play.push({
      kind: 'choice', id: 'assist', label: 'Help with the dolphin', note: 'Full keeps it level and softens a flat entry. Expert leaves every angle to you.',
      options: [{ value: 'full', label: 'Full' }, { value: 'standard', label: 'Standard' }, { value: 'expert', label: 'Expert' }],
      get: () => s.assist() ?? 'full', set: (v) => s.setAssist(v),
    });
  }
  const verb = s.verb();
  if (verb && verb.framing) {
    const f = verb.framing();
    play.push({ kind: 'info', id: 'framing', label: `The camera sees ${FRAMING_WORDS[f] ?? f}`, note: f === 'full' ? 'Everything works standing, close up or seated: it changes by itself when you do.' : 'Everything works like this. Step back until your knees show and the full squat-and-leap opens.' });
  }
  if (verb && verb.recalibrate) play.push({ kind: 'button', id: 'trial', label: 'The sea trial', note: 'Forty seconds with Luma that measure your own kick, squat and reach. Everything is judged against them.', text: 'Do it again', press: () => verb.recalibrate!() });
  if (s.bodyOn()) play.push({ kind: 'button', id: 'restand', label: 'Standing tall', note: 'Take "upright" again, if the game seems to lean when you do not.', text: 'Stand again', press: () => s.restand() });
  out.push({ id: 'play', title: 'How you play', controls: play });

  // ---- today's current (02)
  if (s.hasCurrent()) {
    const st = s.settings();
    out.push({
      id: 'current', title: 'Today\'s current', controls: [
        { kind: 'choice', id: 'length', label: 'How long', options: [{ value: 'dip', label: 'Dip', sub: '4 min' }, { value: 'swim', label: 'Swim', sub: '10 min' }, { value: 'voyage', label: 'Voyage', sub: '18 min' }], get: () => (typeof st.length === 'string' ? st.length : 'swim'), set: (v) => { st.length = v; s.changed('current', 'length', v); } },
        { kind: 'choice', id: 'mood', label: 'How lively', note: 'It changes how many events there are and how long they last. Nothing else.', options: [{ value: 'calm', label: 'Calm' }, { value: 'steady', label: 'Steady' }, { value: 'lively', label: 'Lively' }], get: () => (typeof st.mood === 'string' ? st.mood : 'steady'), set: (v) => { st.mood = v; s.changed('current', 'mood', v); } },
        { kind: 'switch', id: 'openBay', label: 'Open bay', note: 'Every boat and aircraft at the float now, for free play. The log still fills in its own order. The flying animals are always open.', get: () => !!st.openBay, set: (v) => { st.openBay = v; s.changed('current', 'openBay', v); } },
      ],
    });
  }

  // ---- wings (05: progress.section('bird'); names, values, defaults and words as 05 gave them in REQUESTS.md, 2026-12-20 03:23)
  const bird = s.section('bird');
  if (bird) {
    const sw = (key: string, id: string, label: string, note: string, dflt: boolean): Control => ({ kind: 'switch', id, label, note, get: () => (typeof bird[key] === 'boolean' ? (bird[key] as boolean) : dflt), set: (v) => { bird[key] = v; s.changed('bird', key, v); } });
    out.push({
      id: 'wings', title: 'Wings', controls: [
        sw('mouseAim', 'birdMouseAim', 'Mouse Aim', 'Click the picture and the mouse steers: you point, the view follows your hand, and the animal turns to it as fast as its kind can. Esc lets the pointer go. Off: the mouse steers nothing.', true),
        { kind: 'range', id: 'birdAimSensitivity', label: 'Mouse sensitivity', note: 'How far the aim moves for a movement of the mouse. 1 is the aircraft\'s own figure.', min: 0.2, max: 3, step: 0.1, get: () => (typeof bird.aimSensitivity === 'number' ? bird.aimSensitivity : 1), set: (v) => { bird.aimSensitivity = Math.round(v * 10) / 10; s.changed('bird', 'aimSensitivity', bird.aimSensitivity); }, format: (v) => v.toFixed(1) },
        sw('aimInvertY', 'birdAimInvertY', 'Invert up and down', 'On: pulling the mouse toward you raises the aim.', false),
        { kind: 'choice', id: 'birdView', label: 'View', note: 'Near or far. The V key steps it.', options: [{ value: '0', label: 'Near' }, { value: '1', label: 'Far' }], get: () => (bird.view === 1 ? '1' : '0'), set: (v) => { bird.view = v === '1' ? 1 : 0; s.changed('bird', 'view', bird.view); } },
        sw('realism', 'realism', 'Realism', 'On: the wings do what your arms do (arms at your sides draw them in) and the air is the bay\'s own. Off: the wings stay spread when your arms rest, and the wind is gentled.', true),
        sw('armSteer', 'armSteer', 'Steer with your arms', 'A tilt of your outstretched arms adds to the lean of your shoulders.', true),
      ],
    });
  }

  // ---- aircraft (18's flight layer; 04's flying aid)
  const fl = s.flight(), fly = s.section('fly');
  if ((fl && fl.settings) || fly) {
    const c: Control[] = [];
    if (fl && fl.settings) {
      const S = fl.settings;
      c.push({ kind: 'choice', id: 'preset', label: 'How she flies', note: 'Arcade: more engine, quicker controls, a wing that does not let go. Realistic: she stalls, can drop a wing, and loses speed in a hard turn.', options: [{ value: 'arcade', label: 'Arcade' }, { value: 'realistic', label: 'Realistic' }], get: () => (S.preset === 'realistic' ? 'realistic' : 'arcade'), set: (v) => s.setFlight('preset', v) });
      c.push({ kind: 'choice', id: 'profile', label: 'How you fly by hand', note: 'Mouse Aim: point a ring where you want to go and she flies there. Direct: keys or a pad on the controls themselves. Mouse joystick: the mouse is the stick.', options: [{ value: 'mouseAim', label: 'Mouse Aim' }, { value: 'direct', label: 'Direct' }, { value: 'mouseJoystick', label: 'Mouse stick' }], get: () => (S.scheme === 'classic' ? '' : typeof S.profile === 'string' ? S.profile : 'mouseAim'), set: (v) => { if (S.scheme === 'classic') s.setFlight('scheme', 'wt'); s.setFlight('profile', v); } });
      c.push({ kind: 'switch', id: 'bodyFlies', label: 'My body may take her', note: 'When you are in view and the mouse and keys are idle, your body flies: lean to bank and climb, arms out for power.', get: () => S.bodyFlies !== false, set: (v) => s.setFlight('bodyFlies', v) });
    }
    if (fly) c.push({ kind: 'choice', id: 'flyAssist', label: 'Help in the air, by body', note: 'By itself: full help until three flights have come home, then less.', options: [{ value: 'auto', label: 'By itself' }, { value: 'full', label: 'Full' }, { value: 'standard', label: 'Standard' }, { value: 'expert', label: 'Expert' }], get: () => (typeof fly.assist === 'string' ? fly.assist : 'auto'), set: (v) => { fly.assist = v; s.changed('fly', 'assist', v); } });
    if (fl && fl.sheet) c.push({ kind: 'button', id: 'flightSheet', label: 'Every flight control', note: 'Keys, the mouse, the Instructor and the camera. Also K while aboard.', text: 'Open', press: () => fl.sheet!() });
    out.push({ id: 'aircraft', title: 'Aircraft', controls: c });
  }

  // ---- sound (Tidewater's own soundscape; 06's driver when it is attached)
  if (s.hasSound()) {
    const c: Control[] = [{ kind: 'switch', id: 'sound', label: 'Sound', note: 'Also M.', get: () => !s.muted(), set: (v) => s.setMuted(!v) }];
    if (s.soundDriver() || s.section('sound')) {
      const snd = s.sectionOrMake('sound', { ...SOUND_DEFAULTS });
      const level = (id: 'master' | 'music' | 'effects', label: string, note = ''): Control => ({ kind: 'range', id, label, note, min: 0, max: 1, step: 0.05, get: () => (typeof snd[id] === 'number' ? (snd[id] as number) : SOUND_DEFAULTS[id]), set: (v) => { snd[id] = v; s.changed('sound', id, v); }, format: pct });
      c.push(level('master', 'Everything'), level('music', 'Music'), level('effects', 'The bay, the engines, your own moves'));
      c.push({ kind: 'switch', id: 'quieter', label: 'Quieter', note: 'Engines and loud moments are held down, for a shared room or late at night.', get: () => !!snd.quieter, set: (v) => { snd.quieter = v; s.changed('sound', 'quieter', v); } });
      // (06, REQUESTS.md 2026-12-20 03:43: narration is off unless asked for; its level means something only when it is on)
      c.push({ kind: 'switch', id: 'voiceOn', label: 'Narration', note: 'Six short spoken lines at the moments of an outing. Off unless you ask.', get: () => snd.voiceOn === true, set: (v) => { snd.voiceOn = v; s.changed('sound', 'voiceOn', v); } });
      if (snd.voiceOn === true) c.push({ kind: 'range', id: 'voice', label: 'Narration level', min: 0, max: 1, step: 0.05, get: () => (typeof snd.voice === 'number' ? (snd.voice as number) : 1), set: (v) => { snd.voice = v; s.changed('sound', 'voice', v); } });
      c.push({ kind: 'switch', id: 'pteranodonVoice', label: 'A voice for the Pteranodon', note: 'Nobody knows what one sounded like. This is a guess, labelled as one, and it is off unless you ask.', get: () => !!snd.pteranodonVoice, set: (v) => { snd.pteranodonVoice = v; s.changed('sound', 'pteranodonVoice', v); } });
    }
    out.push({ id: 'sound', title: 'Sound', controls: c });
  }

  // ---- appearance: the glass style, light and dark, the size of what is read while moving. Each is
  // independent of the others; changing one never changes another.
  const look: Control[] = [
    {
      kind: 'choice', id: 'glass', label: 'Glass Style',
      note: s.glassAvailable('astra')
        ? 'Original Tidewater is the game\'s first glass. Astra is a milkier, more luminous pane that bends the bay at its edges. Enhanced is Astra with more life in its edges when something moves. Astra Reference lays the interface out after the Astra page itself: a navigation down the left, and panes of glass set into one another, each carrying something of its own.'
        : 'Original Tidewater is the game\'s first glass. Astra, Enhanced and Astra Reference need a renderer this page does not have: here they show a plain stand-in.',
      options: GLASS_STYLES.map((g) => ({ value: g, label: GLASS_NAMES[g] })),
      get: () => s.glassStyle(), set: (v) => { s.prefs.glass = v as UiPrefs['glass']; s.prefsChanged('glass'); },
    },
    { kind: 'choice', id: 'theme', label: 'Light or dark', note: 'With the bay: light by day, dark at night or when your computer asks for dark.', options: [{ value: 'auto', label: 'With the bay' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }], get: () => s.prefs.theme, set: (v) => { s.prefs.theme = v as UiPrefs['theme']; s.prefsChanged('theme'); } },
    { kind: 'choice', id: 'size', label: 'What you read while moving', note: 'Larger is for a small screen or a long room.', options: [{ value: 'standard', label: 'Standard' }, { value: 'large', label: 'Larger' }], get: () => s.prefs.size, set: (v) => { s.prefs.size = v as UiPrefs['size']; s.prefsChanged('size'); } },
  ];
  if (s.canRefract) look.push({ kind: 'switch', id: 'liquid', label: 'Glass that bends the light', note: 'A few small pieces refract the bay at their edges. Off is the plain glass, which is what other browsers draw.', get: () => s.prefs.liquid, set: (v) => { s.prefs.liquid = v; s.prefsChanged('liquid'); } });
  out.push({ id: 'look', title: 'Appearance', controls: look });

  // ---- your progress
  const prog: Control[] = [{ kind: 'info', id: 'local', label: 'Kept in this browser', note: 'The tide, the log and your marks live here and nowhere else. There is no account.' }];
  if (s.progressFile()) {
    prog.push({ kind: 'button', id: 'export', label: 'Take it with you', note: 'Save everything as one file, to move to another browser or keep safe.', text: 'Save a file', press: () => s.exportProgress() });
    prog.push({ kind: 'button', id: 'import', label: 'Bring it back', note: 'Load a file saved from here. It replaces what this browser holds.', text: 'Load a file', press: () => s.importProgress() });
  }
  prog.push({ kind: 'button', id: 'credits', label: 'Credits', note: 'The models, the sounds and the people.', text: 'Read', press: () => s.openCredits() });
  out.push({ id: 'progress', title: 'Your progress', controls: prog });

  return out;
}

/** every word the sheet can show, for the test that no forbidden word reaches a player */
export function gearWords(sections: GearSection[]): string[] {
  const out: string[] = [];
  for (const sec of sections) {
    out.push(sec.title);
    for (const c of sec.controls) {
      out.push(c.label);
      if (c.note) out.push(c.note);
      if (c.kind === 'choice') for (const o of c.options) { out.push(o.label); if (o.sub) out.push(o.sub); }
      if (c.kind === 'button') out.push(c.text);
    }
  }
  return out;
}
