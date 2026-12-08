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
}

/** the current's colours (linear rgb): on the water, under it, a gate that is open, one still gathering */
export const LIGHT = {
  surface: [0.62, 1.0, 0.86] as const,
  under: [0.3, 0.82, 1.0] as const,
  gate: [1.0, 0.93, 0.62] as const,
  gathering: [0.5, 0.78, 0.9] as const,
  racing: [0.95, 1.0, 0.8] as const,
};

const SPACING = 2.2;
const UNDER_SPACING = 4.4;

const lineLen = (pts: Pt[]): number => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); return s; };

/** place the motes; returns how many were placed on the surface */
export function ribbon(inp: RibbonInput, out: MoteSink): number {
  const reach = inp.reach ?? 115;
  let measured = 0;
  const line = inp.line;
  if (line && line.length >= 2) {
    const len = Math.min(lineLen(line), reach);
    const dir = inp.flow ?? 1;
    const speed = inp.resting ? 1.6 : inp.racing ? 4.2 : 2.6;
    const phase = (((inp.t * speed * dir) / SPACING) % 1 + 1) % 1;
    const c = inp.racing ? LIGHT.racing : LIGHT.surface;
    const gain = inp.resting ? 0.7 : 1;
    const n = Math.floor(len / SPACING);
    for (let k = 0; k <= n; k++) {
      const s = (k + phase) * SPACING;
      if (s < 5 || s > len) continue;
      const at = pointAlong(line, s);
      // a slow sideways wander, so that it is a ribbon and not a ruled line
      const w = Math.sin(s * 0.21 + inp.t * 0.6) * 0.55;
      const x = at.x + Math.cos(at.psi) * w, z = at.z - Math.sin(at.psi) * w;
      const h = inp.height(s);
      measured++;
      // a pulse of light running up the current, away from the player
      const pulse = Math.max(0, Math.sin((s - inp.t * 11 * dir) * 0.11));
      const near = Math.min(1, (s - 5) / 9), far = Math.min(1, (len - s) / 14 + 0.25);
      const size = (0.95 + 0.85 * pulse * pulse * pulse) * (0.55 + 0.45 * near) * far;
      const b = gain * (0.6 + 1.3 * pulse * pulse) * near * far;
      out(x, h + 0.42 + 0.06 * Math.sin(s * 1.7 + inp.t * 2.1), z, size, c[0] * b, c[1] * b, c[2] * b, 0.95);
    }
    const nu = Math.floor(len / UNDER_SPACING);
    for (let k = 0; k <= nu; k++) {
      const s = (k + phase * 0.5) * UNDER_SPACING + 2;
      if (s < 7 || s > len) continue;
      const at = pointAlong(line, s);
      const pulse = Math.max(0, Math.sin((s - inp.t * 11 * dir) * 0.11));
      const b = gain * (0.5 + 0.9 * pulse) * Math.min(1, (len - s) / 14 + 0.25);
      out(at.x, inp.sea - 2.0 - 0.5 * Math.sin(s * 0.13 + inp.t * 0.4), at.z, 0.8 + 0.5 * pulse, LIGHT.under[0] * b, LIGHT.under[1] * b, LIGHT.under[2] * b, 0.9);
    }
  }
  const g = inp.gate;
  if (g) {
    const c = g.open ? LIGHT.gate : LIGHT.gathering;
    const ax = Math.cos(g.psi), az = -Math.sin(g.psi), half = g.width / 2;
    const beat = 0.75 + 0.25 * Math.sin(inp.t * (g.open ? 3.2 : 1.3));
    // light climbing the two posts (as it gathers, higher)
    const tall = g.open ? 4.4 : 1.2 + 3.0 * g.gather;
    for (const side of [-1, 1]) {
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
