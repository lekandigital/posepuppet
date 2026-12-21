// The first exploration route (Tidewater 08, Lekan's brief of 2026-12-21): "Start in the water below
// the lighthouse. Draw me toward a recognizable sea stack, through a sunlit arch, down between the
// drowned columns, under a broken roof, past a small wreck garden and back through clear shallows."
//
// Laid from the sites this world has (world/bay/sites.ts), so it is the same route in whichever
// world was built. Pure numbers: a list of waypoints with a depth to swim at, in order; swum
// backwards it is the same list reversed. It is not drawn in the world and nothing leads the player
// along it: it is what the places invite, written down so that a policy can swim it and a person
// can be told it.

import type { BaySites } from '../../play/Places';
import type { Lamp } from './sites';

export interface Waypoint {
  /** what this point is, in the route's own words */
  name: string;
  x: number; z: number;
  /** the depth to pass it at, m below the surface (positive down) */
  depth: number;
  /** how near counts as passed, m (horizontal) */
  within: number;
  /** the place it belongs to, if any (kernel place id) */
  place?: string;
  /** a swim-through: the point is inside the opening, and a body that goes round it has not swum the route */
  thread?: boolean;
}

export interface BayRoute {
  /** where it begins and the way to face there (forward = (sin psi, cos psi)) */
  start: { x: number; z: number; psi: number };
  legs: Waypoint[];
  /** its length swum point to point, m */
  length: number;
  /** one line for a person */
  line: string;
}

/** `depthAt`: metres of water at (x, z), positive down, over the bare bed */
export function layRoute(S: BaySites, lamp: Lamp | null, depthAt: (x: number, z: number) => number): BayRoute | null {
  if (!S.stack || !S.bridge || !S.roof || !S.garden) return null;
  // ---- the start: swimmable water off the stack on the lighthouse's side (with no lighthouse, on the shore's side):
  // the nearest point to that line, 46 to 70 m from the stack, with three metres of water all round it
  const toward = lamp ? { x: lamp.x, z: lamp.z } : { x: S.stack.x + 40, z: S.stack.z - 60 };
  let start: { x: number; z: number } | null = null;
  {
    const b = Math.atan2(toward.x - S.stack.x, toward.z - S.stack.z);
    search: for (const off of [0, 0.26, -0.26, 0.52, -0.52, 0.79, -0.79, 1.2, -1.2, 1.7, -1.7]) for (let d = 46; d <= 70; d += 6) {
      const x = S.stack.x + Math.sin(b + off) * d, z = S.stack.z + Math.cos(b + off) * d;
      let ok = depthAt(x, z) >= 3.4;
      for (const [ox, oz] of [[6, 0], [-6, 0], [0, 6], [0, -6]] as const) if (depthAt(x + ox, z + oz) < 2.8) ok = false;
      if (ok) { start = { x, z }; break search; }
    }
  }
  if (!start) return null;
  const B = S.bridge;
  // the way under the bridge is along (sin psi, cos psi); come to it from whichever side is nearer the stack
  let fx = Math.sin(B.psi), fz = Math.cos(B.psi);
  if ((S.stack.x - B.x) * fx + (S.stack.z - B.z) * fz > 0) { fx = -fx; fz = -fz; }
  const archDepth = -(B.floor + (B.crown - B.floor) * 0.45);
  const R = S.roof;
  /** a depth that keeps `clear` metres of water under the swimmer where the bed is nearer than that */
  const over = (x: number, z: number, want: number, clear = 2.2): number => Math.max(1.2, Math.min(want, depthAt(x, z) - clear));
  const legs: Waypoint[] = [
    // out to the stack: abeam of it first, then round its seaward foot (its rocks awash lie to the west of it)
    // out to the stack, and round it by the north and the west with ten metres to spare (its rocks awash lie to the
    // west of it, its shoulder to the east: BayScenery.js STACK_PARTS), to the open water at its seaward foot
    { name: 'toward the sea stack', x: S.stack.x - 6, z: S.stack.z - 25, depth: 1.5, within: 8 },
    { name: 'round the foot of the stack', x: S.stack.x - 23, z: S.stack.z + 2, depth: 2.5, within: 8, place: 'stack' },
    { name: 'the break in the kelp', x: B.x - fx * 17, z: B.z - fz * 17, depth: over(B.x - fx * 17, B.z - fz * 17, archDepth - 1.5), within: 6 },
    { name: 'under the middle arch', x: B.x, z: B.z, depth: archDepth, within: 3.2, place: 'bridge', thread: true },
    { name: 'out of the arch', x: B.x + fx * 13, z: B.z + fz * 13, depth: over(B.x + fx * 13, B.z + fz * 13, archDepth), within: 5 },
    { name: 'the head of the colonnade', x: R.x, z: R.z - 24, depth: over(R.x, R.z - 24, 11), within: 5 },
    { name: 'down between the columns', x: R.x, z: R.z - 10, depth: over(R.x, R.z - 10, -R.under + 1.2), within: 3.5 },
    { name: 'under the roof stone', x: R.x, z: R.z, depth: -(R.bed + (R.under - R.bed) * 0.5), within: 2.6, place: 'roof', thread: true },
  ];
  // on through the temple where this world has it (in by the gap that faces the colonnade, out by the one opposite)
  const Tm = S.temple;
  let ex = R.x, ez = R.z + 8;
  if (Tm) {
    // its eight pillars stand 22.5 degrees either side of its own axes: the gaps are at its yaw + k x 45 degrees
    let best = 0, err = Infinity;
    for (let k = 0; k < 8; k++) { const a = Tm.yaw + (k * Math.PI) / 4; const e = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))); if (e < err) { err = e; best = a; } }
    const gx = Math.sin(best), gz = Math.cos(best);
    const under = -(Tm.floor + 2.3);
    legs.push({ name: 'into the temple', x: Tm.x + gx * 4.1, z: Tm.z + gz * 4.1, depth: under, within: 2.2, place: 'temple', thread: true });
    legs.push({ name: 'out of the temple', x: Tm.x - gx * 7.5, z: Tm.z - gz * 7.5, depth: under - 0.5, within: 3.5 });
    ex = Tm.x - gx * 7.5; ez = Tm.z - gz * 7.5;
  }
  const gxm = S.garden.x - 3, gzm = S.garden.z + 4;
  legs.push(
    { name: 'up over the rim of the basin', x: ex + (gxm - ex) * 0.28, z: ez + (gzm - ez) * 0.1, depth: 9.5, within: 8 },
    { name: 'past the wreck garden', x: gxm, z: gzm, depth: Math.max(3, -S.garden.y - 4.5), within: 7, place: 'garden' },
    { name: 'the clear shallows', x: (S.garden.x + start.x) / 2 + 4, z: (S.garden.z + start.z) / 2 - 2, depth: 2, within: 8 },
    { name: 'home water, below the lighthouse', x: start.x, z: start.z, depth: 1.5, within: 8 },
  );
  let length = Math.hypot(legs[0]!.x - start.x, legs[0]!.z - start.z);
  for (let i = 1; i < legs.length; i++) length += Math.hypot(legs[i]!.x - legs[i - 1]!.x, legs[i]!.z - legs[i - 1]!.z);
  return {
    start: { x: start.x, z: start.z, psi: Math.atan2(legs[0]!.x - start.x, legs[0]!.z - start.z) },
    legs, length: Math.round(length),
    line: 'From the water below the lighthouse: out to the sea stack and round its seaward foot, in through the break in the kelp and under the middle arch of the drowned bridge, across to the colonnade and down it, under the roof stone and through the temple, up over the rim of the basin past the wreck garden, and home through the shallows.',
  };
}

/**
 * Named places to start from (?bayStart=<name>): the route's own start, and open water from which each
 * swim-through and the stack can be come at squarely. Each is { x, z, psi } or absent in a world
 * without that site. `depthAt` as for layRoute.
 */
export function namedStarts(S: BaySites, route: BayRoute | null, depthAt: (x: number, z: number) => number): Record<string, { x: number; z: number; psi: number }> {
  const out: Record<string, { x: number; z: number; psi: number }> = {};
  const put = (name: string, x: number, z: number, tx: number, tz: number): void => { if (depthAt(x, z) > 3) out[name] = { x, z, psi: Math.atan2(tx - x, tz - z) }; };
  if (route) out.lighthouse = { ...route.start };
  if (S.bridge) {
    const B = S.bridge;
    let fx = Math.sin(B.psi), fz = Math.cos(B.psi);
    if (S.stack && (S.stack.x - B.x) * fx + (S.stack.z - B.z) * fz > 0) { fx = -fx; fz = -fz; }
    // (on the side the route comes from, thirty metres off, in line with the middle arch)
    put('bridge', B.x - fx * 30, B.z - fz * 30, B.x, B.z);
  }
  if (S.roof) put('colonnade', S.roof.x, S.roof.z - 44, S.roof.x, S.roof.z);
  if (S.stack) put('stack', S.stack.x - 42, S.stack.z + 16, S.stack.x, S.stack.z);
  if (S.garden) put('garden', S.garden.x + 14, S.garden.z + 18, S.garden.x, S.garden.z);
  if (S.bowl) put('bowl', S.bowl.x, S.bowl.z - 30, S.bowl.x, S.bowl.z);
  return out;
}
