// Settings, How you play and Flight setup (07 Glass): tidewater-design 087e3e8 `src/Settings.tsx`, in the game.
//
// The design's four tabs and their order are kept: Look, Bay, Sound, Data. What each row changes is a setting of the
// game's, taken from the one list the game keeps of them (ui/logic/gear.ts: 07's own and every other owner's, each
// changed through its owner's own hook). A setting whose owner is not in the build is not listed there and so is not
// shown here. Rows the design has no example of (another owner's switch, level or choice) are drawn with the design's
// own three controls: the two-position switch, the round-lens level, the stops selector.
//
// Not here: the design's "Night in the bay" (it switched its sample bay; nothing in the game offers the hour as a
// setting), and its line about a silent preview.

import type { ApprovedApp } from '../app';
import type { Control, GearSection } from '../../logic/gear';
import { GLASS_STYLES, GLASS_NAMES } from '../../logic/glassStyle';
import { action, link, row, el, hr, ico, type Kid } from '../kit';
import { liquid, liquidSwitch } from '../controls/liquid';
import { hubs } from '../controls/hubs';
import { range } from '../controls/rail';
import { typeOf, cap, VIEW } from '../model';

const TABS = ['Look', 'Bay', 'Sound', 'Data'];

const find = (sections: GearSection[], id: string): Control | null => {
  for (const s of sections) for (const c of s.controls) if (c.id === id) return c;
  return null;
};
/** the same control, from the game's list as it stands now (a row drawn a moment ago must not act on a stale one) */
const live = <K extends Control['kind']>(app: ApprovedApp, id: string, kind: K): Extract<Control, { kind: K }> | null => {
  const c = find(app.p.gear(), id);
  return c && c.kind === kind ? (c as Extract<Control, { kind: K }>) : null;
};
const words = (label: string, note?: string, strong: 'h3' | 'strong' = 'strong'): HTMLElement =>
  el('div', '', {}, el(strong, '', { text: label }), note ? el('small', '', { text: note }) : null);

/** a two-position setting: the design's small glass switch */
function switchRow(app: ApprovedApp, c: Extract<Control, { kind: 'switch' }>, o: { label?: string; note?: string | null; strong?: 'h3' | 'strong' } = {}): HTMLElement {
  const label = o.label ?? c.label;
  const sw = app.keep(`sw:${c.id}`, () => liquidSwitch({ name: label, value: c.get(), onChange: (v: boolean) => { live(app, c.id, 'switch')?.set(v); app.refresh(); } }), { value: c.get() });
  const note = o.note === null ? undefined : o.note ?? c.note;
  return row('', note || o.strong === 'h3' ? words(label, note, o.strong ?? 'strong') : el('strong', '', { text: label }), sw.el);
}
/** a level: the design's rail with its round 36 px lens over a native range input */
function rangeRow(app: ApprovedApp, c: Extract<Control, { kind: 'range' }>, label = c.label): HTMLElement {
  const unit = c.min === 0 && c.max === 1;
  const value = unit ? Math.round(c.get() * 100) : c.get();
  const props = unit
    ? { label, min: 0, max: 100, step: Math.max(1, Math.round(c.step * 100)), value, onChange: (v: number) => { live(app, c.id, 'range')?.set(v / 100); } }
    : { label, multiplier: true, min: c.min, max: c.max, step: c.step, value, onChange: (v: number) => { live(app, c.id, 'range')?.set(v); } };
  return app.keep(`rg:${c.id}`, () => range(props), { value }).el;
}
/** one of a few: the design's stops selector, with the names over the stops */
function choiceRows(app: ApprovedApp, c: Extract<Control, { kind: 'choice' }>, o: { label?: string; names?: string[]; note?: string | null; head?: Kid } = {}): Kid[] {
  const label = o.label ?? c.label;
  const value = c.options.findIndex((x) => x.value === c.get());
  const sel = app.keep(`ch:${c.id}`, () => liquid({
    name: label, options: o.names ?? c.options.map((x) => x.label), value,
    onChange: (i: number) => { const now = live(app, c.id, 'choice'); const opt = now?.options[i]; if (now && opt) { now.set(opt.value); app.refresh(); } },
  }), { value });
  const note = o.note === null ? undefined : o.note ?? c.note;
  return [o.head ?? el('h3', '', { text: label }), sel.el, note ? el('small', '', { text: note }) : null];
}
function buttonRow(c: Extract<Control, { kind: 'button' }>): HTMLElement {
  return row('', words(c.label, c.note), action(c.text, { pale: true, className: c.text.length > 8 ? 'wide-action' : '', onClick: () => c.press() }));
}
/** any setting, drawn with the design's control for its kind */
function anyRows(app: ApprovedApp, c: Control): Kid[] {
  if (c.kind === 'switch') return [switchRow(app, c)];
  if (c.kind === 'range') return [rangeRow(app, c), c.note ? el('small', '', { text: c.note }) : null];
  if (c.kind === 'choice') return choiceRows(app, c);
  if (c.kind === 'button') return [buttonRow(c)];
  return [el('p', '', {}, el('strong', '', { text: c.label }), c.note ? el('small', '', { text: c.note }) : null)];
}

// ------------------------------------------------------------------ the saved copy of the player's choices

interface Copy { at: string; values: Record<string, string | number | boolean>; body: string }
/** every choice the settings pages can make, as it stands */
function snapshot(app: ApprovedApp): Copy {
  const values: Copy['values'] = {};
  for (const s of app.p.gear()) for (const c of s.controls) if (c.kind === 'choice' || c.kind === 'switch' || c.kind === 'range') values[c.id] = c.get();
  const t = app.p.today();
  values['plan:length'] = t.length; values['plan:mood'] = t.mood;
  const guide = app.p.ui.get('guide'); values['ui:guide'] = guide !== false;
  return { at: new Date().toISOString(), values, body: app.plan.body };
}
const readCopy = (app: ApprovedApp): Copy | null => {
  const c = app.p.ui.get('copy') as Copy | undefined;
  return c && typeof c === 'object' && c.values && typeof c.values === 'object' ? c : null;
};
const same = (a: Copy, b: Copy): boolean => a.body === b.body && JSON.stringify(Object.entries(a.values).sort()) === JSON.stringify(Object.entries(b.values).sort());
/** put the saved choices back, each through its owner's own setter. An outing under way is left alone: the plan is
 *  the NEXT outing's, and nothing here touches who the player is now. */
function restoreCopy(app: ApprovedApp, copy: Copy): void {
  for (const s of app.p.gear()) for (const c of s.controls) {
    if (!(c.id in copy.values)) continue;
    const v = copy.values[c.id];
    if (c.kind === 'choice' && typeof v === 'string' && c.options.some((o) => o.value === v) && c.get() !== v) c.set(v);
    else if (c.kind === 'switch' && typeof v === 'boolean' && c.get() !== v) c.set(v);
    else if (c.kind === 'range' && typeof v === 'number' && v >= c.min && v <= c.max && c.get() !== v) c.set(v);
  }
  const t = app.p.today();
  const length = copy.values['plan:length'], mood = copy.values['plan:mood'];
  if (typeof length === 'string' && t.lengths.some((l) => l.id === length) && t.length !== length) app.p.setLength(length);
  if (typeof mood === 'string' && t.moods.includes(mood) && t.mood !== mood) app.p.setMood(mood);
  if (typeof copy.values['ui:guide'] === 'boolean') app.p.ui.set('guide', copy.values['ui:guide']);
  if (app.p.bodies().some((b) => b.id === copy.body)) app.planBody(copy.body);
}

// ------------------------------------------------------------------ Settings

/** Settings.tsx `Settings` */
export function settingsPage(app: ApprovedApp): HTMLElement {
  const p = app.p, gear = p.gear();
  const tab = Math.min(3, Math.max(0, app.viewState.tab ?? 0));
  const section = el('section', 'settings', { 'data-surface': 'settings' });
  section.append(row('', el('h1', '', { text: 'Settings' }), action('Back', { navigation: 'back', onClick: () => app.back() })));
  section.append(app.keep('tabs', () => hubs({ options: TABS, selected: tab, onChange: (i: number) => { app.viewState.tab = i; app.said = ''; app.refresh(); } }), { selected: tab }).el);
  const options = el('div', 'options');
  const add = (...kids: Kid[]): void => { for (const k of kids) if (k) options.append(k); };

  if (tab === 0) {
    const glass = find(gear, 'glass'), theme = find(gear, 'theme'), size = find(gear, 'size'), bend = find(gear, 'liquid');
    if (glass && glass.kind === 'choice') {
      const now = p.ui.glass();
      add(...choiceRows(app, glass, {
        label: 'Glass style', names: ['Original', 'Astra', 'Enhanced', 'Reference'],
        head: row('', el('h3', '', { text: 'Glass style' }), el('small', '', { text: GLASS_NAMES[now] })),
        note: GLASS_STYLES.every((g) => p.ui.glassAvailable(g)) ? null : 'Astra, Enhanced and Astra Reference need a renderer this page does not have: here they show a plain stand-in.',
      }));
    }
    if (theme && theme.kind === 'choice') add(hr(), ...choiceRows(app, theme, { label: 'Light or dark', names: ['With the bay', 'Light', 'Dark'], note: 'With the bay follows the light and your system’s dark mode.' }));
    add(hr());
    if (size && size.kind === 'choice') {
      const large = size.get() === 'large';
      const sw = app.keep('sw:size', () => liquidSwitch({ name: 'Larger text', value: large, onChange: (v: boolean) => { live(app, 'size', 'choice')?.set(v ? 'large' : 'standard'); app.refresh(); } }), { value: large });
      add(row('', el('strong', '', { text: 'Larger text' }), sw.el));
    }
    if (bend && bend.kind === 'switch') add(switchRow(app, bend, { label: 'Glass refraction', note: null }));
  } else if (tab === 1) {
    const t = p.today();
    const minutes = (t.lengths.find((l) => l.id === t.length) ?? { minutes: 10 }).minutes;
    add(
      row('plan-defaults', words('Next outing', 'Applies to your next session', 'h3'), link(['Edit in Today ', ico('ChevronRight')], () => app.go('Today'))),
      row('', el('strong', '', { text: `${cap(t.length)} · ${minutes} min` }), el('span', '', { text: cap(t.mood) })),
    );
    const open = find(gear, 'openBay');
    if (open && open.kind === 'switch') add(hr(), switchRow(app, open, { label: 'Open bay', note: 'All craft at the float', strong: 'h3' }));
    add(hr(), row('', link(['How you play ', ico('ChevronRight')], () => app.go('Input')), link(['Flight setup ', ico('ChevronRight')], () => app.go('Flight'))));
  } else if (tab === 2) {
    const sound = gear.find((s) => s.id === 'sound');
    if (!sound) add(el('p', 'muted', { text: 'There is nothing to hear in this build.' }));
    else for (const c of sound.controls) {
      if (c.id === 'sound' && c.kind === 'switch') add(switchRow(app, c, { label: 'Sound · M', note: null, strong: 'h3' }));
      // (the design's own choice control, with its heading set as Glass style's is: the name, and what is chosen)
      else add(...anyRows(app, c));
    }
  } else {
    const copy = readCopy(app), now = snapshot(app);
    const replacing = !!copy && !same(copy, now);
    const said = app.said || (copy ? `Copy saved in this browser, ${new Date(copy.at).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}.` : 'No copy yet.');
    add(
      el('h2', '', { text: 'Your preferences' }),
      el('p', '', { text: 'Preferences save automatically. Restoring replaces your settings and next outing choices. It leaves an outing in progress alone.' }),
      row('end copy-actions',
        action('Restore copy', { pale: true, className: 'wide-action', onClick: () => {
          const c = readCopy(app);
          if (!c) { app.said = 'Save a copy first.'; app.refresh(); return; }
          restoreCopy(app, c); app.said = 'Saved choices restored.'; app.refresh();
        } }),
        action(replacing ? 'Replace copy' : 'Save a copy', { className: 'wide-action', purpose: replacing ? 'replace' : undefined, onClick: () => {
          p.ui.set('copy', snapshot(app)); app.said = 'A copy is saved in this browser.'; app.refresh();
        }, attrs: { 'data-return': 'Save a copy' } }),
      ),
      el('p', '', { role: 'status', 'aria-live': 'polite', text: said }),
    );
    // the game's own record (the tide, the log, the marks): where it is kept, and its file where 02 offers one
    const progress = gear.find((s) => s.id === 'progress');
    if (progress) { add(hr()); for (const c of progress.controls) add(...anyRows(app, c)); }
  }
  section.append(options);
  return el('main', 'center', {}, section);
}

// ------------------------------------------------------------------ How you play, Flight setup

const MOVES: Record<'Row' | 'Fly' | 'Swim', [string, string]> = {
  Row: ['Pull in rhythm and lean to turn. Rest between strokes.', 'Tap Space to row. Pause between strokes to glide.'],
  Fly: ['Lean to turn, or use mouse aim to steer.', 'Click the view to steer. Esc releases aim.'],
  Swim: ['Kick in rhythm, then glide. Lean to turn.', 'Tap Space to swim, then glide.'],
};
const DOLPHIN = [
  'Lean to turn. Squat to dive and stand up fast to burst.',
  'Lean to turn. Dip your shoulders and sit up fast.',
  'Tap Space to kick. Hold C to dive, then release to burst.',
];

/** the same three lines for Tidewater's own dolphin, where 01's verb is not in the build */
const DOLPHIN_OWN = [
  'Lean to turn. Lean forward to dive and back to climb: dive, then climb fast, to leap.',
  'Lean to turn. Lean forward to dive and back to climb.',
  'Hold Space to swim. W dives and S climbs: dive, then climb fast, to leap.',
];

/** Settings.tsx `Setup` */
export function setupPage(app: ApprovedApp): HTMLElement {
  const p = app.p, gear = p.gear();
  const flight = app.page === 'Flight';
  const who = app.body(app.viewState.help ?? app.active?.body ?? app.plan.body);
  const input = p.input();
  const section = el('section', '', { 'data-surface': 'setup' });
  section.append(row('', el('h1', '', { text: flight ? 'Flight setup' : 'How you play' }), action('Back', { navigation: 'back', onClick: () => app.back() })));
  const add = (...kids: Kid[]): void => { for (const k of kids) if (k) section.append(k); };

  if (flight) {
    const wings = gear.find((s) => s.id === 'wings'), craft = gear.find((s) => s.id === 'aircraft');
    const aim = find(gear, 'birdMouseAim'), sens = find(gear, 'birdAimSensitivity');
    if (!wings && !craft) add(el('p', '', { text: 'Nothing that flies is in this build yet. Its controls appear here when it is.' }));
    else add(el('p', '', { text: 'Click the picture in flight to steer with the pointer. Esc releases it.' }));
    if (aim && aim.kind === 'switch') add(switchRow(app, aim, { label: 'Mouse aim', note: null }));
    if (sens && sens.kind === 'range') add(rangeRow(app, sens, 'Sensitivity'), el('small', '', { text: 'Default sensitivity is 1.00×.' }));
    // every other choice the flying animals and the aircraft have, as their owners list them
    const rest = [...(wings?.controls ?? []), ...(craft?.controls ?? [])].filter((c) => c.id !== 'birdMouseAim' && c.id !== 'birdAimSensitivity');
    if (rest.length) { add(hr()); for (const c of rest) add(...anyRows(app, c)); }
  } else {
    const cam = p.camera;
    add(el('p', '', { text: !cam.allowed ? 'This visit runs without the camera: the keyboard plays.' : cam.on() ? 'The camera is on. What it sees stays on this computer.' : 'Playing by body uses your camera. What it sees stays on this computer.' }));
    add(app.keep('movement', () => liquid({ name: 'Movement', options: [...VIEW], value: input, onChange: (i: number) => { app.p.setInput(i as 0 | 1 | 2); app.refresh(); } }), { value: input }).el);
    const move = typeOf(who);
    add(el('p', '', { text: who.id === 'dolphin' ? (p.verb() ? DOLPHIN : DOLPHIN_OWN)[input] : MOVES[move][input === 2 ? 1 : 0] }));
    const framing = find(gear, 'framing');
    if (framing) add(el('p', 'muted', { text: `${framing.label}. ${framing.note ?? ''}`.trim() }));
    const guide = p.ui.get('guide') !== false;
    add(hr(), row('', words('Leap guide', 'Compare your leap with the dashed target.', 'h3'),
      app.keep('sw:guide', () => liquidSwitch({ name: 'Leap guide', value: guide, onChange: (v: boolean) => { app.p.ui.set('guide', v); app.refresh(); } }), { value: guide }).el));
    add(hr(), link(['Flight setup ', ico('ChevronRight')], () => app.go('Flight')));
  }
  return el('main', 'center', {}, section);
}
