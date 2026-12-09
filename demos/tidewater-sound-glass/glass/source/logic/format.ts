// Words and numbers as the interface says them (07 Glass). Pure: tested in Node.
//
// The rules are the contract's: honest numbers (active minutes, counts, metres, seconds), nothing
// about calories, nothing about a missed day.

export const esc = (s: string): string => String(s).replace(/[&<>"]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'));

/** 3:07 */
export const mmss = (sec: number): string => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** 312 m, 1.24 km */
export const metres = (m: number): string => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`);

/** the headline of an ending: active time, large. Under a minute it is seconds; under five seconds it was a look around */
export function activeHeadline(activeSec: number): { value: string; unit: string } {
  if (activeSec >= 60) {
    const m = activeSec / 60;
    return { value: m < 10 ? m.toFixed(1) : String(Math.round(m)), unit: m < 10 && m.toFixed(1) === '1.0' ? 'active minute' : 'active minutes' };
  }
  if (activeSec >= 5) return { value: String(Math.round(activeSec)), unit: 'active seconds' };
  return { value: '', unit: 'A look around' };
}

/** how a distance was covered, as a past participle: 'swum', 'rowed', 'flown' */
export function travelWord(kind: string): string {
  switch (kind) {
    case 'swim': return 'swum';
    case 'row': return 'rowed';
    case 'fly': case 'bird': return 'flown';
    case 'walk': return 'walked';
    case 'ride': return 'ridden';
    case 'boat': return 'by boat';
    default: return kind;
  }
}

/** whole minutes of a week's active time */
export const weekMinutes = (activeSec: number): number => Math.floor(Math.max(0, activeSec) / 60);

/** a KeyboardEvent.code as a person reads it */
export function keyName(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const m: Record<string, string> = {
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Enter: 'Enter', Escape: 'Esc', Backspace: 'Backspace',
    ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', Mouse0: 'left button', Mouse1: 'middle button', Mouse2: 'right button',
  };
  return m[code] ?? code;
}

/** the three marks, in the game's words */
export const MARK_NAMES = ['', 'Low water', 'High water', 'Spring tide'] as const;

/** the three tiers of the surge */
export const TIER_NAMES = ['', 'Ripple', 'Swell', 'Surge'] as const;

/** a date key (2026-12-09) as a person says it: Wednesday 9 December */
export function dayWords(key: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return key;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`;
}

/** Text that must never reach a player (the contract's rule 12 and the prompt's "no guilt"): used by
 *  the tests over every string the interface can show, and by the gallery over its fixtures. */
export const FORBIDDEN = [/calorie/i, /kcal/i, /burn(ed|t)?\b/i, /heart rate/i, /\bbpm\b/i, /missed/i, /streak/i, /you (have not|haven't) played/i, /expires?/i, /hurry/i, /last chance/i, /lose your/i, /weight loss/i, /\bfat\b/i];

export function forbiddenIn(text: string): string | null {
  for (const re of FORBIDDEN) { const m = re.exec(text); if (m) return m[0]; }
  return null;
}
