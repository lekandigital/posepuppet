// Help as pictures (07 Glass). Pure: tested in Node.
//
// Every body already says what the body does in it, as lines of `{ move, does }` in the `help`
// slot (the dolphin's from 01, the boats' from 03, the aircraft's from 04 and 18, each flying
// animal's from 05). Those owners do not change. This file reads a body's lines and decides, for
// each, which small figure shows the move, and which lines are not for a body at all (keys, the
// mouse): those go to a page of their own, which a player by body is never shown unless they ask.
//
// A figure is chosen from the words of `move` (and, where that says too little, of `does`). The
// table is ordered: the first rule that matches wins, so the specific phrases come first.

export interface HelpLineLike { move: string; does: string }

export type FigureId =
  | 'stand' | 'kick' | 'dips' | 'lean' | 'lean-fb' | 'squat' | 'fold' | 'burst' | 'burst-seated' | 'arms-up' | 'arms-out' | 'arms-high'
  | 'arms-down' | 'flap' | 'flutter' | 'tilt' | 'row' | 'row-long' | 'rest' | 'hands-forward' | 'throttle' | 'dip-one' | 'sit' | 'step-back' | 'still';

export interface HelpFigure { figure: FigureId; move: string; does: string }
export interface HelpPages {
  title: string;
  /** what the body does, as figures */
  body: HelpFigure[];
  /** keys, the mouse, a pad: only for someone who asks, or who has no camera */
  keys: { keys: string; does: string }[];
  /** a closing line about the body itself (an aircraft's own line), if its owner gave one */
  note: string;
}

const RULES: [RegExp, FigureId][] = [
  // ---- leaving, boarding, saying yes
  [/both arms (straight )?up|arms up, then down/i, 'arms-up'],
  // ---- the dolphin's verb
  [/quick shallow dips|skip/i, 'dips'],
  [/sit tall fast|sit tall,? fast/i, 'burst-seated'],
  [/stand up fast|stand,? fast|up, as fast|burst/i, 'burst'],
  [/fold forward|fold down/i, 'fold'],
  [/squat, then stand/i, 'burst'],
  [/squat|crouch|sitting down low|down we go/i, 'squat'],
  [/stand tall|tall and still/i, 'still'],
  [/ripple|kick|dip your knees/i, 'kick'],
  [/dive, then climb/i, 'burst'],
  [/both hands forward/i, 'hands-forward'],
  // ---- wings
  [/arms wide and high|flare/i, 'arms-high'],
  [/lift your arms and let them fall|burst of wingbeats/i, 'flutter'],
  [/beat your arms|flap|wing beats/i, 'flap'],
  [/arms held wide|arms wide while|arms out wide|arms spread|arms out for power|arms out\b/i, 'arms-out'],
  [/tilt your arms/i, 'tilt'],
  [/arms down/i, 'arms-down'],
  // ---- oars
  [/long and steady|full run|power ten/i, 'row-long'],
  [/^row\b|reach both hands|pull them back/i, 'row'],
  [/stop rowing|rest/i, 'rest'],
  // ---- steering
  [/lean back|lean forward|forward \/ back|back \/ forward/i, 'lean-fb'],
  [/lean sideways|lean to|lean\b/i, 'lean'],
  // ---- aircraft by body (04)
  [/quick dip of the knees|a dip|dip to ease/i, 'dip-one'],
  [/throttle/i, 'throttle'],
];

const KEYS_MOVE = /^(keys?|at a keyboard|the mouse|keyboard|a pad|gamepad)$/i;
/** a `move` that is itself a list of keys: 'W / S', 'A or ← · D or →', 'C · X · right button' */
const KEYCAPS = /^(?:[A-Z0-9]|↑|↓|←|→|Space|Shift|Enter|Esc|Ctrl|Backspace|(?:left|right|middle) button)(?:\s*(?:\/|·|or|,|\+)\s*(?:[A-Z0-9]|↑|↓|←|→|Space|Shift|Enter|Esc|Ctrl|Backspace|(?:left|right|middle) button))*$/;

export function isKeysLine(l: HelpLineLike): boolean {
  const m = l.move.trim();
  return KEYS_MOVE.test(m) || KEYCAPS.test(m);
}

export function figureFor(l: HelpLineLike): FigureId {
  for (const [re, id] of RULES) if (re.test(l.move)) return id;
  for (const [re, id] of RULES) if (re.test(l.does)) return id;
  return 'stand';
}

/** 'W row · Shift sprint · A / D turn' → [{ keys: 'W', does: 'row' }, …]. A line that does not
 *  split that way is kept whole. */
export function splitKeys(l: HelpLineLike): { keys: string; does: string }[] {
  const m = l.move.trim();
  if (!KEYS_MOVE.test(m)) return [{ keys: m, does: l.does }];
  const parts = l.does.split(/\s+·\s+/).map((p) => p.trim()).filter(Boolean);
  const out: { keys: string; does: string }[] = [];
  for (const p of parts) {
    // the keys come first: one or more caps (W, A / D, Shift, Space), then what they do
    const mm = /^((?:(?:[A-Z]\b|[0-9]\b|↑|↓|←|→|Space|Shift|Enter|Esc|Backspace|Tab)(?:\s*\/\s*|\s+or\s+|\s+)?)+)\s*(.*)$/.exec(p);
    if (mm && mm[2]) out.push({ keys: mm[1].trim(), does: mm[2].trim() });
    else if (/^tap |^hold |^let go/i.test(p)) out.push({ keys: '', does: p });
    else out.push({ keys: '', does: p });
  }
  // "Tap Space to kick, hold C to dive, let go to burst." is one sentence, not a list: keep it whole
  if (out.every((o) => !o.keys)) return [{ keys: '', does: l.does }];
  return out;
}

export function helpPages(title: string, lines: HelpLineLike[], craftName = ''): HelpPages {
  const body: HelpFigure[] = [], keys: { keys: string; does: string }[] = [];
  let note = '';
  for (const l of lines) {
    if (!l.move && !l.does) continue;
    if (craftName && l.move === craftName) { note = l.does; continue; }
    if (/^your body$/i.test(l.move.trim())) { note = note || l.does; continue; }
    if (isKeysLine(l)) { keys.push(...splitKeys(l)); continue; }
    body.push({ figure: figureFor(l), move: l.move, does: l.does });
  }
  return { title, body, keys, note };
}

/** the figure for a cue's glyph name (the names 01 and 03 already use, and a few more) */
export function figureForGlyph(glyph: string | undefined): FigureId | null {
  switch (glyph) {
    case 'kick': return 'kick';
    case 'lean': return 'lean';
    case 'squat': return 'squat';
    case 'stand': return 'still';
    case 'burst': return 'burst';
    case 'reach': case 'arms-up': return 'arms-up';
    case 'row': return 'row';
    case 'fold': return 'fold';
    case 'flap': case 'wings': return 'flap';
    case 'glide': case 'arms-out': return 'arms-out';
    case 'flutter': return 'flutter';
    case 'tuck': case 'arms-down': return 'arms-down';
    case 'sit': return 'sit';
    case 'step-back': return 'step-back';
    case 'dips': return 'dips';
    default: return null;
  }
}

/** a cue's words when it carries no glyph: is a picture quicker than these words? */
export function figureForCue(text: string): FigureId | null {
  if (/raise both arms|both arms up/i.test(text)) return 'arms-up';
  if (/step back/i.test(text)) return 'step-back';
  return null;
}
