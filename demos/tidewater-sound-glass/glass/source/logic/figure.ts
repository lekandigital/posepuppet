// The small figures (07 Glass). Pure: an SVG string from a pose, tested in Node.
//
// One figure, drawn from a pose by simple kinematics, so that every picture in the game's help and
// beside its cues is the same person in the same hand: a round head, a torso, arms and legs as
// rounded strokes. Movement is shown by a second, fainter pose behind the first (where the body
// came from) and by a few marks (an arc, an arrow, ripples). 100 x 120 units; the feet stand on
// y = 112.
//
// Seen from the front, as the camera sees the player, except where the move is toward or away from
// the camera (leaning forward and back, the rowing stroke), which is drawn from the side.

import type { FigureId } from './help';

export interface Pose {
  /** side-on instead of front-on */
  side?: boolean;
  /** lean of the whole trunk, degrees (+ = to the right on the picture; side-on: forward) */
  lean?: number;
  /** 0 standing … 1 a full squat */
  squat?: number;
  /** each arm: degrees from hanging straight down, outward and up (0 down, 90 level, 180 straight up) */
  armL?: number;
  armR?: number;
  /** elbows bent, 0..1 */
  bend?: number;
  /** seated on a chair */
  seated?: boolean;
  /** side-on only: hands forward of the shoulder, 0..1 */
  reach?: number;
  /** lift the whole body off the floor, units */
  hop?: number;
}

const R = (n: number): string => (Math.round(n * 10) / 10).toString();
const rad = (d: number): number => (d * Math.PI) / 180;

interface Pt { x: number; y: number }

/** the joints of a pose */
export function joints(p: Pose): { head: Pt; neck: Pt; hip: Pt; shoulderL: Pt; shoulderR: Pt; elbowL: Pt; elbowR: Pt; handL: Pt; handR: Pt; kneeL: Pt; kneeR: Pt; footL: Pt; footR: Pt } {
  const squat = Math.min(1, Math.max(0, p.squat ?? 0));
  const hop = p.hop ?? 0;
  const floor = 112 - hop;
  const thigh = 22, shin = 24, torso = 30, upper = 15, fore = 15;
  const lean = rad(p.lean ?? 0);
  if (p.side) {
    // side-on, facing right
    const kneeBend = p.seated ? 1 : squat;
    const foot: Pt = { x: 46, y: floor };
    const knee: Pt = { x: foot.x + 13 * kneeBend, y: foot.y - shin * (1 - 0.18 * kneeBend) };
    const hip: Pt = p.seated ? { x: knee.x - thigh, y: knee.y + 1 } : { x: knee.x - 15 * kneeBend, y: knee.y - thigh * (1 - 0.55 * kneeBend) };
    const neck: Pt = { x: hip.x + Math.sin(lean) * torso, y: hip.y - Math.cos(lean) * torso };
    const head: Pt = { x: neck.x + Math.sin(lean) * 9, y: neck.y - Math.cos(lean) * 9 };
    const reach = p.reach ?? 0;
    const a = rad(p.armR ?? 10 + reach * 80);
    const b = (p.bend ?? 0) * 1.4;
    const elbow: Pt = { x: neck.x + Math.sin(a + lean * 0.4) * upper, y: neck.y + 3 + Math.cos(a + lean * 0.4) * upper };
    const hand: Pt = { x: elbow.x + Math.sin(a + lean * 0.4 + b) * fore, y: elbow.y + Math.cos(a + lean * 0.4 + b) * fore };
    return { head, neck, hip, shoulderL: neck, shoulderR: neck, elbowL: elbow, elbowR: elbow, handL: hand, handR: hand, kneeL: knee, kneeR: knee, footL: foot, footR: foot };
  }
  // front-on
  const stance = 9 + 5 * squat;
  const footL: Pt = { x: 50 - stance, y: floor }, footR: Pt = { x: 50 + stance, y: floor };
  const drop = (thigh + shin) * 0.42 * squat;
  const hipY = floor - (thigh + shin) + drop + (p.seated ? 20 : 0);
  const hipC: Pt = { x: 50, y: hipY };
  const kneeOut = 5 + 9 * squat;
  const kneeY = p.seated ? hipY + 3 : (hipY + floor) / 2 + 2 * squat;
  const kneeL: Pt = { x: 50 - stance - (p.seated ? 2 : kneeOut - 5), y: kneeY }, kneeR: Pt = { x: 50 + stance + (p.seated ? 2 : kneeOut - 5), y: kneeY };
  const neck: Pt = { x: hipC.x + Math.sin(lean) * torso, y: hipC.y - Math.cos(lean) * torso };
  const head: Pt = { x: neck.x + Math.sin(lean) * 9.5, y: neck.y - Math.cos(lean) * 9.5 };
  const sw = 9;
  const shoulderL: Pt = { x: neck.x - Math.cos(lean) * sw, y: neck.y + 3 - Math.sin(lean) * sw };
  const shoulderR: Pt = { x: neck.x + Math.cos(lean) * sw, y: neck.y + 3 + Math.sin(lean) * sw };
  const arm = (s: Pt, deg: number, sign: number): [Pt, Pt] => {
    const a = rad(deg);
    const b = (p.bend ?? 0) * 1.5;
    // 0 = hanging down, 90 = level, 180 = straight up; `sign` is which side it swings out to
    const e: Pt = { x: s.x + sign * Math.sin(a) * upper, y: s.y + Math.cos(a) * upper };
    const h: Pt = { x: e.x + sign * Math.sin(a + b * (a > Math.PI / 2 ? -1 : 1)) * fore, y: e.y + Math.cos(a + b * (a > Math.PI / 2 ? -1 : 1)) * fore };
    return [e, h];
  };
  const [elbowL, handL] = arm(shoulderL, (p.armL ?? 8) - (p.lean ?? 0) * 0, -1);
  const [elbowR, handR] = arm(shoulderR, p.armR ?? 8, 1);
  return { head, neck, hip: hipC, shoulderL, shoulderR, elbowL, elbowR, handL, handR, kneeL, kneeR, footL, footR };
}

function body(p: Pose, cls: string): string {
  const j = joints(p);
  const P = (a: Pt): string => `${R(a.x)} ${R(a.y)}`;
  const parts: string[] = [];
  if (p.side) {
    parts.push(`<path d="M${P(j.footL)} L${P(j.kneeL)} L${P(j.hip)} L${P(j.neck)}"/>`);
    parts.push(`<path d="M${P(j.neck)} L${P(j.elbowR)} L${P(j.handR)}"/>`);
    if (p.seated) parts.push(`<path class="prop" d="M${R(j.hip.x - 8)} ${R(j.hip.y + 5)} H${R(j.kneeL.x - 2)} M${R(j.hip.x - 6)} ${R(j.hip.y + 5)} V112 M${R(j.kneeL.x - 4)} ${R(j.hip.y + 5)} V112"/>`);
  } else {
    parts.push(`<path d="M${P(j.footL)} L${P(j.kneeL)} L${P(j.hip)} L${P(j.kneeR)} L${P(j.footR)}"/>`);
    parts.push(`<path d="M${P(j.hip)} L${P(j.neck)}"/>`);
    parts.push(`<path d="M${P(j.handL)} L${P(j.elbowL)} L${P(j.shoulderL)} L${P(j.shoulderR)} L${P(j.elbowR)} L${P(j.handR)}"/>`);
    if (p.seated) parts.push(`<path class="prop" d="M${R(j.hip.x - 17)} ${R(j.hip.y + 5)} H${R(j.hip.x + 17)} M${R(j.hip.x - 15)} ${R(j.hip.y + 5)} V112 M${R(j.hip.x + 15)} ${R(j.hip.y + 5)} V112"/>`);
  }
  parts.push(`<circle class="head" cx="${R(j.head.x)}" cy="${R(j.head.y)}" r="7.5"/>`);
  return `<g class="${cls}">${parts.join('')}</g>`;
}

/** marks: what moves, drawn in the accent colour */
const arrow = (x1: number, y1: number, x2: number, y2: number): string => {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 5;
  return `<path d="M${R(x1)} ${R(y1)} L${R(x2)} ${R(y2)} M${R(x2 - h * Math.cos(a - 0.5))} ${R(y2 - h * Math.sin(a - 0.5))} L${R(x2)} ${R(y2)} L${R(x2 - h * Math.cos(a + 0.5))} ${R(y2 - h * Math.sin(a + 0.5))}"/>`;
};
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, head = true): string => {
  const x0 = cx + r * Math.sin(rad(a0)), y0 = cy - r * Math.cos(rad(a0)), x1 = cx + r * Math.sin(rad(a1)), y1 = cy - r * Math.cos(rad(a1));
  const sweep = a1 > a0 ? 1 : 0;
  let d = `M${R(x0)} ${R(y0)} A${r} ${r} 0 0 ${sweep} ${R(x1)} ${R(y1)}`;
  if (head) {
    const t = rad(a1) + (sweep ? Math.PI / 2 : -Math.PI / 2), h = 4.5;
    const tx = Math.sin(t), ty = -Math.cos(t);
    const nx = -ty, ny = tx;
    d += ` M${R(x1 - tx * h + nx * h * 0.6)} ${R(y1 - ty * h + ny * h * 0.6)} L${R(x1)} ${R(y1)} L${R(x1 - tx * h - nx * h * 0.6)} ${R(y1 - ty * h - ny * h * 0.6)}`;
  }
  return `<path d="${d}"/>`;
};
const ripples = (x: number, y: number, n = 3, w = 9): string => {
  let d = '';
  for (let i = 0; i < n; i++) d += `M${R(x - w / 2)} ${R(y + i * 5)} q${R(w / 4)} -3 ${R(w / 2)} 0 t${R(w / 2)} 0 `;
  return `<path d="${d.trim()}"/>`;
};

interface Spec { now: Pose; was?: Pose; marks?: string }

const SPECS: Record<FigureId, Spec> = {
  stand: { now: {} },
  still: { now: {}, marks: `<path d="M22 112 H78"/><path d="M50 12 v-7 M42 14 l-3 -6 M58 14 l3 -6"/>` },
  kick: { now: { squat: 0.16 }, was: {}, marks: `${ripples(18, 54)}${ripples(82, 54)}` },
  dips: { now: { squat: 0.3 }, was: {}, marks: `${arrow(84, 70, 84, 84)}${arrow(92, 84, 92, 70)}` },
  'dip-one': { now: { squat: 0.34 }, was: {}, marks: arrow(86, 70, 86, 86) },
  lean: { now: { lean: 17 }, was: {}, marks: arc(50, 66, 46, 6, 26) },
  'lean-fb': { now: { side: true, lean: 20 }, was: { side: true, lean: -12 }, marks: `${arc(46, 66, 44, 12, 34)}` },
  squat: { now: { squat: 0.92, armL: 30, armR: 30 }, was: {}, marks: arrow(86, 44, 86, 70) },
  fold: { now: { side: true, seated: true, lean: 52, armR: 20 }, was: { side: true, seated: true }, marks: arc(40, 80, 44, 14, 50) },
  burst: { now: { armL: 168, armR: 168, hop: 3 }, was: { squat: 0.92 }, marks: `${arrow(86, 76, 86, 40)}<path d="M80 34 h12"/>` },
  'burst-seated': { now: { seated: true, armL: 168, armR: 168 }, was: { side: false, seated: true, lean: 0, squat: 0, armL: 20, armR: 20 }, marks: arrow(88, 70, 88, 40) },
  'arms-up': { now: { armL: 172, armR: 172 }, marks: `<path d="M26 22 l-4 -6 M74 22 l4 -6 M50 8 v-6"/>` },
  'arms-out': { now: { armL: 92, armR: 92 }, marks: `<path d="M6 44 h8 M86 44 h8"/>` },
  'arms-high': { now: { armL: 128, armR: 128 }, was: { armL: 92, armR: 92 }, marks: `${arc(50, 46, 34, 62, 44)}` },
  'arms-down': { now: { armL: 24, armR: 24 }, was: { armL: 92, armR: 92 }, marks: `${arc(50, 46, 34, 96, 132)}` },
  flap: { now: { armL: 126, armR: 126 }, was: { armL: 58, armR: 58 }, marks: `${arc(50, 46, 36, 100, 56)}${arc(50, 46, 36, -100, -56)}` },
  flutter: { now: { armL: 136, armR: 136 }, was: { armL: 40, armR: 40 }, marks: `${arc(50, 46, 36, 112, 56)}${arc(50, 46, 36, -112, -56)}<path d="M50 8 v-5 M44 9 l-2 -4 M56 9 l2 -4"/>` },
  tilt: { now: { armL: 70, armR: 112 }, was: { armL: 92, armR: 92 }, marks: `${arc(50, 46, 38, 84, 66)}` },
  row: { now: { side: true, seated: true, lean: 16, reach: 1 }, was: { side: true, seated: true, lean: -14, reach: 0.25, bend: 0.9 }, marks: arrow(92, 62, 74, 62) },
  'row-long': { now: { side: true, seated: true, lean: 26, reach: 1 }, was: { side: true, seated: true, lean: -18, reach: 0.2, bend: 0.9 }, marks: `${arrow(96, 62, 70, 62)}<path d="M70 70 h26"/>` },
  rest: { now: { side: true, seated: true, lean: -4, reach: 0.3, bend: 0.5 }, marks: ripples(84, 92, 2, 12) },
  'hands-forward': { now: { side: true, reach: 1 }, was: { side: true }, marks: arrow(70, 44, 90, 44) },
  throttle: { now: { armL: 92, armR: 92 }, marks: `<path d="M6 44 h8 M86 44 h8"/><path d="M50 10 v-6 M44 12 l-3 -5 M56 12 l3 -5"/>` },
  sit: { now: { seated: true }, was: {}, marks: arrow(88, 60, 88, 78) },
  'step-back': { now: { hop: 0 }, marks: `<path class="frame" d="M14 8 H86 V112 H14 Z"/>${arrow(50, 118, 50, 119)}` },
};

/** the figure as an SVG string. `title` is read by a screen reader; the picture itself is decoration beside words */
export function figureSvg(id: FigureId, title = ''): string {
  const s = SPECS[id] ?? SPECS.stand;
  return `<svg class="ba-fig" data-fig="${id}" viewBox="0 0 100 120" fill="none" stroke-linecap="round" stroke-linejoin="round" ${title ? `role="img" aria-label="${title.replace(/"/g, '&quot;')}"` : 'aria-hidden="true"'}>`
    + (s.was ? body(s.was, 'was') : '')
    + body(s.now, 'now')
    + (s.marks ? `<g class="marks">${s.marks}</g>` : '')
    + '</svg>';
}

export const FIGURE_IDS = Object.keys(SPECS) as FigureId[];

/** every number in a figure is finite and inside (or very near) the box: a test, and the gallery, use this */
export function figureBounds(id: FigureId): { ok: boolean; minX: number; maxX: number; minY: number; maxY: number } {
  const svg = figureSvg(id);
  const nums = (svg.replace(/viewBox="[^"]*"/, '').match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const s = SPECS[id];
  const pts: Pt[] = [];
  for (const p of [s.now, s.was].filter(Boolean) as Pose[]) { const j = joints(p); pts.push(...Object.values(j)); }
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const b = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys) - 7.5, maxY: Math.max(...ys) };
  return { ok: nums.every((n) => Number.isFinite(n)) && b.minX >= -2 && b.maxX <= 102 && b.minY >= -2 && b.maxY <= 114, ...b };
}
