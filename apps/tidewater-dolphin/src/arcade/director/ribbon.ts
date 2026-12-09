// The current as light — where the motes go. Pure: given the line of the current ahead of the
// player and the time, it says where each mote of light is, how big and what colour. Lights.js
// draws them.
//
// The ribbon lies ON the water (a mote every few metres, riding the swell, flowing toward where
// the current leads) and UNDER it (a sparser, bluer line two metres down, so that a diving player
// still has it). A pulse of brightness runs up it every couple of seconds: that is what makes it
// read as a direction and not a fence. At an event it gathers into a gate: light climbing two
// posts, and a line of it across the water between them.

import { pointAlong, type Pt } from './bay';
import type { Gate } from './events';

export interface MoteSink { (x: number, y: number, z: number, size: number, r: number, g: number, b: number, soft: number): void }

export interface RibbonInput {
  /** the current, from the player onward (null: nothing to follow) */
  line: Pt[] | null;
  /** seconds, for the flow */
  t: number;
  /** water height `s` metres up the current (the caller reads a few points from Tidewater's water query, a frame or two late, and fills in between) */
  height(s: number): number;
  /** mean sea level where the camera is (for the motes that are not measured) */
  sea: number;
  /** 1: the light flows the way the current leads. −1: against the player (the tide is against them) */
  flow?: 1 | -1;
  /** a rest: the light is gentler and slower */
  resting?: boolean;
  /** an event is running: the ribbon is its course, a little brighter */
  racing?: boolean;
  gate?: (Gate & { open: boolean; gather: number }) | null;
  /** how far ahead the ribbon is drawn, metres */
  reach?: number;
  /** Where the line's first point lies on the leg it is cut from, metres (0 when it is not cut from
   *  one). The motes are FIXED IN THE WORLD at even steps of that measure: the player swims past
   *  them. (Motes that slid along with the player smeared into streaks in the temporal resolve, and
   *  a light that keeps its distance from you is not a way to go.) The direction is a pulse of
   *  brightness that runs along them. */
  s0?: number;
  /** the line is drawn from the player to something (a gate, the float): its motes are fixed by their distance from its END */
  fromEnd?: boolean;
}

/** the current's colours (linear rgb): on the water, under it, a gate that is open, one still gathering */
export const LIGHT = {
  surface: [0.42, 1.0, 0.78] as const,
  under: [0.2, 0.75, 1.0] as const,
  gate: [1.0, 0.93, 0.62] as const,
  gathering: [0.5, 0.78, 0.9] as const,
  racing: [0.95, 1.0, 0.8] as const,
};

const SPACING = 2.2;
const UNDER_SPACING = 4;
/** half the width of the lane of light under the water, metres */
const LANE = 2.8;
/** how far up the current the lane under the water is drawn, metres (the water hides anything further) */
const UNDER_REACH = 64;

const lineLen = (pts: Pt[]): number => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); return s; };

/** place the motes; returns how many were placed on the surface */
export function ribbon(inp: RibbonInput, out: MoteSink): number {
  const reach = inp.reach ?? 115;
  let measured = 0;
  const line = inp.line;
  if (line && line.length >= 2) {
    const full = lineLen(line);
    const len = Math.min(full, reach);
    const dir = inp.flow ?? 1;
    const c = inp.racing ? LIGHT.racing : LIGHT.surface;
    const gain = inp.resting ? 0.7 : 1;
    const speed = inp.resting ? 7 : inp.racing ? 15 : 11;
    const s0 = inp.s0 ?? 0;
    // the place of mote k: `a` is its measure along the leg (what makes it a fixed place), `s` how far up the line from the player
    const each = (step: number, first: number, fn: (s: number, a: number) => void): void => {
      if (inp.fromEnd) { for (let k = 0; ; k++) { const u = first + k * step; const s = full - u; if (s < 5) break; if (s <= len) fn(s, -u); } }
      else { for (let k = Math.ceil((s0 + 5 - first) / step); ; k++) { const a = first + k * step; const s = a - s0; if (s > len) break; if (s >= 5) fn(s, a); } }
    };
    each(SPACING, 0, (s, a) => {
      const at = pointAlong(line, s);
      // a slow sideways wander, fixed in the world, so that it is a ribbon and not a ruled line
      const w = Math.sin(a * 0.21) * 0.55;
      const x = at.x + Math.cos(at.psi) * w, z = at.z - Math.sin(at.psi) * w;
      const h = inp.height(s);
      measured++;
      // a pulse of light running up the current, away from the player (toward them, against the tide)
      const pulse = Math.max(0, Math.sin((a - inp.t * speed * dir) * 0.11));
      const near = Math.min(1, (s - 5) / 9), far = Math.min(1, (len - s) / 14 + 0.25);
      const size = (0.95 + 0.85 * pulse * pulse * pulse) * (0.55 + 0.45 * near) * far;
      const b = gain * (0.6 + 1.3 * pulse * pulse) * near * far;
      out(x, h + 0.42 + 0.06 * Math.sin(a * 1.7 + inp.t * 2.1), z, size, c[0] * b, c[1] * b, c[2] * b, 0.95);
    });
    // under the water: a lane, a line of light either side of the way. (One line down the middle sat
    // exactly behind the player's own dolphin in the chase camera, and behind Luma.)
    // It is what a swimmer under the surface steers by (from below, the light ON the water is hidden
    // by the water's own underside at any distance), so its nearest lights are never faint: they
    // start five metres ahead at half strength, at about the depth a dolphin cruises.
    each(UNDER_SPACING, 1.1, (s, a) => {
      if (s > UNDER_REACH) return;
      const at = pointAlong(line, s);
      const pulse = Math.max(0, Math.sin((a - inp.t * speed * dir) * 0.11));
      const b = gain * (0.75 + 1.0 * pulse) * Math.min(1, 0.5 + (s - 5) / 10) * Math.min(1, (Math.min(len, UNDER_REACH) - s) / 14 + 0.25);
      const y = inp.sea - 1.9 - 0.3 * Math.sin(a * 0.13);
      for (const side of [-1, 1]) out(at.x + Math.cos(at.psi) * LANE * side, y, at.z - Math.sin(at.psi) * LANE * side, 0.62 + 0.4 * pulse, LIGHT.under[0] * b, LIGHT.under[1] * b, LIGHT.under[2] * b, 0.9);
    });
  }
  const g = inp.gate;
  if (g) {
    const c = g.open ? LIGHT.gate : LIGHT.gathering;
    const ax = Math.cos(g.psi), az = -Math.sin(g.psi), half = g.width / 2;
    const beat = 0.75 + 0.25 * Math.sin(inp.t * (g.open ? 3.2 : 1.3));
    // light climbing the two posts (as it gathers, higher)
    const tall = g.open ? 4.4 : 1.2 + 3.0 * g.gather;
    for (const side of [-1, 1]) {
      // (below the surface as well: from under water the part of a post above it cannot be seen)
      for (let j = 0; j < 3; j++) out(g.x + ax * half * side, inp.sea - 0.9 - j * 1.1, g.z + az * half * side, 0.75, c[0] * (g.open ? 1.2 : 0.55) * beat, c[1] * (g.open ? 1.2 : 0.55) * beat, c[2] * (g.open ? 1.2 : 0.55) * beat, 0.9);
      for (let j = 0; j < 7; j++) {
        const y = 0.5 + ((j + ((inp.t * 0.9) % 1)) / 7) * tall;
        const b = (g.open ? 1.5 : 0.7) * beat * (1 - (y - 0.5) / (tall + 0.6));
        out(g.x + ax * half * side, inp.sea + y, g.z + az * half * side, 0.9, c[0] * b, c[1] * b, c[2] * b, 0.95);
      }
    }
    // and across the water between them, once it is open
    const across = g.open ? 9 : Math.round(9 * g.gather);
    for (let j = 0; j < across; j++) {
      const f = (j + 0.5) / 9 - 0.5;
      const b = (g.open ? 1.25 : 0.55) * beat;
      out(g.x + ax * g.width * f, inp.sea + 0.45, g.z + az * g.width * f, 0.8, c[0] * b, c[1] * b, c[2] * b, 0.9);
    }
  }
  return measured;
}
