// Where things may sit on the screen (07 Glass). Pure: tested in Node.
//
// "Nothing important at the edges": a player three metres from a laptop reads the middle of the
// picture. Everything that follows a point in the world is kept inside a safe area, and marks that
// are behind the player are given a line each (04's request of 2026-12-09: two such marks were
// drawn at one place and neither could be read).

export interface Slot { x: number; y: number }

/** Keep a point inside the safe area: `mx` and `my` are the margins as fractions of the width and
 *  height. `clamped` says it was moved (the mark is then drawn as "over there", at the edge). */
export function clampToSafe(x: number, y: number, W: number, H: number, mx = 0.07, my = 0.12): { x: number; y: number; clamped: boolean } {
  const lo = W * mx, hi = W * (1 - mx), top = H * my, bot = H * (1 - my);
  const cx = Math.min(hi, Math.max(lo, x)), cy = Math.min(bot, Math.max(top, y));
  return { x: cx, y: cy, clamped: cx !== x || cy !== y };
}

/** the height of one line of a mark's label, as the stylesheet sets it: clamp(22px, 4.4vmin, 60px) */
export function markLine(W: number, H: number): number {
  return Math.min(60, Math.max(22, Math.min(W, H) * 0.044));
}

/** `n` marks behind the player: centred, one above another, the first lowest, clear of the cue line
 *  at the bottom (which ends at about 88 % of the height) */
export function stackBehind(n: number, W: number, H: number): Slot[] {
  const line = markLine(W, H) * 1.25;
  const base = H * 0.66;
  const out: Slot[] = [];
  for (let i = 0; i < n; i++) out.push({ x: W / 2, y: base - i * line });
  return out;
}

/** The sizes the play display is drawn at for a viewport, in CSS pixels: the same formulas as
 *  play.css (kept beside it; the test "play display at 480 pixels" reads both and requires them to
 *  agree). A frame scaled to 480 pixels wide stands in for three metres away. */
export function playSizes(W: number, H: number): { number: number; unit: number; label: number; cue: number; prompt: number; toast: number; gauge: number; ring: number } {
  const vmin = Math.min(W, H) / 100;
  const c = (lo: number, v: number, hi: number): number => Math.min(hi, Math.max(lo, v * vmin));
  return {
    number: c(72, 17, 260),
    unit: c(72, 17, 260) * 0.3,
    label: c(15, 2.9, 40),
    cue: c(21, 4.4, 62),
    prompt: c(21, 4.4, 62),
    toast: c(15, 2.8, 40),
    gauge: c(16, 3.1, 44),
    ring: c(84, 17, 240),
  };
}

/** what a size becomes when the frame is scaled to `to` pixels wide */
export const scaled = (px: number, W: number, to = 480): number => (px * to) / W;

/** the least a letter may be, in a 480-pixel frame, and still be read: capital height in pixels.
 *  Seven pixels is the smallest at which Latin capitals keep their counters (a 5 x 7 dot matrix). */
export const MIN_CAP_480 = 7;
/** capital height as a fraction of the font size, for the interface's sans (Inter: 0.727) */
export const CAP_RATIO = 0.727;
