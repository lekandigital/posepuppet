// The bay as the director sees it: a handful of named points in open water (anchors), the clear
// straight lines between them, and the laying of an outing's route through them. Pure logic over a
// small view of the water (is it water, how deep), so it is tested against a record of the real
// bay's depths without a browser.
//
// The anchors are written here and CHECKED against the water when the game starts: one that turns
// out to be on land or in the shallows (the bay changes; 08 adds to it) is simply dropped. Places
// that lie in swimmable water become anchors too, so a route can pass the wreck or the temple.
//
// A route is laid for a composed outing (./compose.ts): for every segment a leg, a line of points
// in the water. A leg before an event ends at that event's gate; an event that travels (a pod run)
// has a course; the last leg ends at a finishing place chosen for the hour.

import type { OutingPlan, Segment } from './compose';

export interface Water {
  inWater(x: number, z: number): boolean;
  /** metres of water at (x, z), positive down */
  depthAt(x: number, z: number): number;
}

export interface Pt { x: number; z: number }

export interface AnchorDef {
  id: string;
  /** what it is called when the game has to say (a finishing place, an event's site) */
  name: string;
  x: number;
  z: number;
  /** a finishing place: the hours of the day (0..24) at which it is at its best, and which way to face on arriving (radians, forward = (sin, cos)) */
  finish?: { hours: [number, number][]; face: number; line: string };
  /** Somewhere an outing may END and nothing else: no event is sited at it, no wander passes through
   *  it, no way to somewhere else goes by it. The finishing places other owners author (08 The Bay's
   *  five, on its places) come in like this, so that adding them changes where an outing can end and
   *  not the rest of its route. */
  leaf?: boolean;
}

/** Stone standing in the water that a way must keep clear of: a circle on the water (08's sea stack).
 *  The water sampler knows the sea bed, not what has been stood on it. */
export interface KeepOut { x: number; z: number; r: number; what?: string }

/** The sea stack's keep-out, from where 08's scenery put it (`arcade.bay.sites.stack`): its rocks
 *  reach 14 m from its middle (src/additions/BayScenery.js STACK_PARTS, with the models' sizes), and
 *  a swimmer following the light at speed cuts inside the line by several metres. In a build with all
 *  lanes the way home ran within reach of it, and the dolphin met stone at 6.4 m/s 2.7 s after the
 *  glide began in every outing played (06's report, COORDINATION/REQUESTS.md, 2026-12-22 11:29). */
export const STACK_KEEP_M = 22;
export function stoneKeepOuts(sites: { stack?: { x: number; z: number } | null } | null | undefined): KeepOut[] {
  const st = sites && sites.stack;
  return st && Number.isFinite(st.x) && Number.isFinite(st.z) ? [{ x: st.x, z: st.z, r: STACK_KEEP_M, what: 'the sea stack' }] : [];
}

/** +z is out to sea, the island is to the north (−z); the pier runs along x = 55 */
export const ANCHORS: AnchorDef[] = [
  { id: 'home', name: 'the float', x: 26, z: 24, finish: { hours: [[0, 24]], face: Math.PI, line: 'Home water, off the float.' } },
  { id: 'beach', name: 'the village beach', x: -12, z: 27, finish: { hours: [[16.5, 21]], face: Math.PI, line: 'The village beach, with the lamps coming on.' } },
  { id: 'shallows', name: 'the west shallows', x: -40, z: 58 },
  { id: 'pier', name: 'the pier head', x: 40, z: 60 },
  { id: 'mid', name: 'the middle of the bay', x: 2, z: 78 },
  { id: 'westshelf', name: 'the west shelf', x: -64, z: 104 },
  { id: 'basin', name: 'the basin', x: 22, z: 104 },
  { id: 'wall', name: 'the kelp wall', x: 60, z: 118, finish: { hours: [[9, 15.5]], face: -2.6, line: 'Over the kelp wall, with the light coming down through it.' } },
  { id: 'eastshelf', name: 'the east shelf', x: 104, z: 112 },
  { id: 'colonnade', name: 'the colonnade', x: 6, z: 148, finish: { hours: [[10, 16]], face: 0, line: 'Above the drowned temple.' } },
  { id: 'westdeep', name: 'the west deep', x: -62, z: 150 },
  { id: 'eastdeep', name: 'the east deep', x: 76, z: 164 },
  { id: 'bowl', name: 'the deep bowl', x: 10, z: 212 },
  { id: 'westmouth', name: 'the west head', x: -84, z: 218 },
  { id: 'eastmouth', name: 'the east head', x: 104, z: 220 },
  { id: 'mouth', name: 'the mouth of the bay', x: 8, z: 268, finish: { hours: [[15.5, 20]], face: Math.PI, line: 'The mouth of the bay, looking home across the whole of it.' } },
  { id: 'outerwest', name: 'the western water', x: -112, z: 296, finish: { hours: [[16, 20.5]], face: -1.7, line: 'The western water, toward the last of the light.' } },
  { id: 'outereast', name: 'under the point', x: 132, z: 292 },
  { id: 'offing', name: 'the offing', x: 12, z: 336 },
  { id: 'point', name: 'the lighthouse point', x: 186, z: 334, finish: { hours: [[6, 11], [19.5, 24]], face: -0.5, line: 'Off the point, under the lighthouse.' } },
];

/** The two worlds this water can be in. The original island (and `?world=legacy`), or the Moanara
 *  Isles: the two-island world built on branch bodyarcade-tidewater-archipelago (2026-12-09), which
 *  becomes the default when that branch is merged. Its home cove lies on the original bay, so
 *  every anchor above is open water there too (checked against its depths: test/arcade/current/
 *  moanara.ts), most of them a little deeper. What changed for the director is the lighthouse: it
 *  stands on the head at (378, 30), east of the bay, and the old point at (186, 334) is no longer
 *  under it. */
export type WorldName = 'original' | 'moanara';

/** which world this is, by the size of its terrain (the original island's is 2048 m across, the Moanara Isles' 8192) */
export function worldOf(terrainSize: number | undefined | null): WorldName {
  return (terrainSize ?? 0) > 4096 ? 'moanara' : 'original';
}

/** In the Moanara Isles the lighthouse point is the deep water off the mouth of the bay on the
 *  lighthouse's side: fifteen metres of water, 270 m from the light (the old place is 360 m from it),
 *  and within a clear 150 m of the east head and of the water under the old point, so the run out to
 *  it is as long as it was (333 m against 331). The other nineteen anchors do not move. */
export const MOANARA_ANCHORS: AnchorDef[] = ANCHORS.map((a) => (a.id === 'point' ? { ...a, x: 240, z: 262 } : a));

/** the anchors of a world */
export function anchorsFor(world: WorldName): AnchorDef[] {
  return world === 'moanara' ? MOANARA_ANCHORS : ANCHORS;
}

/** The point's ending is "Off the point, under the lighthouse": its view is the lighthouse, wherever
 *  this world has put it. As written on 2026-12-06 the point faced −0.5 rad, out to sea and away from
 *  the light, in both worlds; in the Moanara Isles a Dip that ended there was played in the page on
 *  2026-12-25 with the camera looking seaward, 30 degrees off even that. The anchors of a world, with
 *  the point turned to face the lighthouse where the game says it stands. */
export function facingTheLighthouse(defs: AnchorDef[], lighthouse: Pt | null | undefined): AnchorDef[] {
  if (!lighthouse || !Number.isFinite(lighthouse.x) || !Number.isFinite(lighthouse.z)) return defs;
  return defs.map((a) => (a.id === 'point' && a.finish ? { ...a, finish: { ...a.finish, face: heading(a, lighthouse) } } : a));
}


export interface Anchor extends AnchorDef { depth: number }

const EDGE_MAX = 150;
/** a finishing place that stands alone (the far buoy, beyond the offing) is joined to the bay by a line of up to this */
const EDGE_MAX_LEAF = 280;
/** an anchor that turns out to stand inside a keep-out is moved this far outside it */
const KEEP_CLEAR_M = 3;
/** A wander is long enough at this share of what was asked. (At 0.8, as first written, and with the
 *  tenth that rounding its corners takes off, every easy stretch was a quarter short: the first voyage
 *  played by body took 13:12 of a planned 17:25, its steady middle 62 s of 165.) */
const TOUR_ENOUGH = 0.96;
/** how much shorter a line of anchors becomes when its corners are rounded: about a tenth (so that much more is asked for) */
const ROUNDING = 1.1;
const CLEAR_DEPTH = 2.6;
const CLEAR_STEP = 4;

export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.z - b.z);
export const heading = (a: Pt, b: Pt): number => Math.atan2(b.x - a.x, b.z - a.z);

/** total length of a line of points */
export function lineLength(pts: Pt[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
  return s;
}

/** the point `s` metres along a line (clamped to its ends), with the heading there */
export function pointAlong(pts: Pt[], s: number): Pt & { psi: number; i: number } {
  if (pts.length < 2) return { x: pts[0]?.x ?? 0, z: pts[0]?.z ?? 0, psi: 0, i: 0 };
  let left = Math.max(0, s);
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    if (left <= d || i === pts.length - 1) {
      const k = d > 1e-6 ? Math.min(1, left / d) : 0;
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, z: pts[i - 1].z + (pts[i].z - pts[i - 1].z) * k, psi: heading(pts[i - 1], pts[i]), i: i - 1 };
    }
    left -= d;
  }
  const n = pts.length;
  return { x: pts[n - 1].x, z: pts[n - 1].z, psi: heading(pts[n - 2], pts[n - 1]), i: n - 2 };
}

/** where a point lies along a line: how far along (metres), and how far to the side */
export function project(pts: Pt[], p: Pt): { s: number; off: number } {
  let best = { s: 0, off: Infinity }, acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
    const k = d2 > 1e-9 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / d2)) : 0;
    const off = Math.hypot(p.x - (a.x + dx * k), p.z - (a.z + dz * k));
    if (off < best.off) best = { s: acc + Math.sqrt(d2) * k, off };
    acc += Math.sqrt(d2);
  }
  return best;
}

/** Where a point lies along a line, looking only near where it was last known to be: from `back`
 *  metres behind `around` to `ahead` metres past it. A route that comes back beside itself (out to
 *  a turn and home again) has two stretches near any point between them; project() takes whichever
 *  is nearer, and so can carry a player from the way out straight to the way back. Progress along
 *  a route is therefore followed with this. */
export function projectNear(pts: Pt[], p: Pt, around: number, back = 20, ahead = 70): { s: number; off: number } {
  const lo = Math.max(0, around - back), hi = around + ahead;
  let best = { s: Math.max(0, around), off: Infinity }, acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    const s0 = acc;
    acc += d;
    if (acc < lo || s0 > hi || d < 1e-9) continue;
    const k = Math.min(Math.min(1, (hi - s0) / d), Math.max(Math.max(0, (lo - s0) / d), ((p.x - a.x) * dx + (p.z - a.z) * dz) / (d * d)));
    const off = Math.hypot(p.x - (a.x + dx * k), p.z - (a.z + dz * k));
    if (off < best.off) best = { s: s0 + d * k, off };
  }
  return best;
}

/** the first `len` metres of a line */
/** the part of a line from `a` metres along it to `b` metres along it (clamped to its ends) */
export function sliceLine(pts: Pt[], a: number, b: number): Pt[] {
  const total = lineLength(pts);
  const s0 = Math.min(Math.max(a, 0), total), s1 = Math.min(Math.max(b, s0), total);
  const A = pointAlong(pts, s0), B = pointAlong(pts, s1);
  const out: Pt[] = [{ x: A.x, z: A.z }];
  for (let q = A.i + 1; q <= B.i; q++) if (dist(out[out.length - 1], pts[q]) > 0.01 && dist(pts[q], B) > 0.01) out.push(pts[q]);
  if (dist(out[out.length - 1], B) > 0.01 || out.length < 2) out.push({ x: B.x, z: B.z });
  return out;
}

export function trimLine(pts: Pt[], len: number): Pt[] {
  const out: Pt[] = [pts[0]];
  let left = len;
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    if (left <= d) { const e = pointAlong([pts[i - 1], pts[i]], left); out.push({ x: e.x, z: e.z }); return out; }
    out.push(pts[i]);
    left -= d;
  }
  return out;
}

export class Bay {
  readonly anchors: Anchor[] = [];
  /** graph distance between anchors, by index (Infinity = no way through) */
  private D: number[][] = [];
  private next: number[][] = [];
  private adj: number[][] = [];
  readonly keepOut: KeepOut[];
  /** anchors that were not taken, and why (a finishing place on land, in the shallows, or with no clear way to it) */
  readonly rejected: { id: string; why: string }[] = [];
  /** anchors that stood inside a keep-out and were moved clear of it */
  readonly moved: { id: string; from: Pt; to: Pt; clearOf: string }[] = [];

  constructor(readonly water: Water, extra: AnchorDef[] = [], defs: AnchorDef[] = ANCHORS, o: { keepOut?: KeepOut[] } = {}) {
    this.keepOut = o.keepOut ?? [];
    const own = new Set(defs.map((d) => d.id));
    for (const def of [...defs, ...extra]) {
      if (this.anchors.some((b) => b.id === def.id)) continue;
      let a = def;
      // (stone stood where an anchor was written: the anchor moves out of its reach, on the side it was on)
      const k = this.keepOut.find((c) => dist(c, a) < c.r);
      if (k) {
        const d = dist(k, a), ux = d > 0.01 ? (a.x - k.x) / d : -1, uz = d > 0.01 ? (a.z - k.z) / d : 0;
        const to = { x: Math.round((k.x + ux * (k.r + KEEP_CLEAR_M)) * 10) / 10, z: Math.round((k.z + uz * (k.r + KEEP_CLEAR_M)) * 10) / 10 };
        this.moved.push({ id: a.id, from: { x: a.x, z: a.z }, to, clearOf: k.what ?? 'stone' });
        a = { ...a, ...to };
      }
      const ownDef = own.has(def.id);
      if (!water.inWater(a.x, a.z)) { if (!ownDef) this.rejected.push({ id: a.id, why: 'not in the water' }); continue; }
      const depth = water.depthAt(a.x, a.z);
      if (depth < CLEAR_DEPTH) { if (!ownDef) this.rejected.push({ id: a.id, why: `only ${Math.round(depth * 10) / 10} m of water` }); continue; }
      if (this.keepOut.some((c) => dist(c, a) < c.r)) { if (!ownDef) this.rejected.push({ id: a.id, why: 'in stone' }); continue; }
      this.anchors.push({ ...a, depth });
    }
    this.build();
    // a finishing place with no way to it from the float is not offered (said in `rejected`); the bay's own anchors stay as they were
    const home = Math.max(0, this.index('home'));
    const lost = this.anchors.filter((a, i) => a.leaf && !Number.isFinite(this.D[home][i]));
    if (lost.length) {
      for (const a of lost) { this.rejected.push({ id: a.id, why: 'no clear way to it' }); this.anchors.splice(this.anchors.indexOf(a), 1); }
      this.build();
    }
  }

  private build(): void {
    const n = this.anchors.length;
    this.D = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)));
    this.next = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? j : -1)));
    this.adj = Array.from({ length: n }, () => []);
    const link = (i: number, j: number, d: number): void => {
      this.D[i][j] = this.D[j][i] = d;
      this.next[i][j] = j; this.next[j][i] = i;
      this.adj[i].push(j); this.adj[j].push(i);
    };
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const A = this.anchors[i], B = this.anchors[j];
      // (a leaf is joined only to the bay's own anchors: a way never goes from one finishing place to another)
      if (A.leaf && B.leaf) continue;
      const d = dist(A, B);
      if (d > EDGE_MAX || !this.clear(A, B)) continue;
      link(i, j, d);
    }
    // a leaf with nothing within the ordinary reach (the far buoy) takes the nearest two it has a clear line to
    for (let i = 0; i < n; i++) {
      if (!this.anchors[i].leaf || this.adj[i].length) continue;
      const near = this.anchors.map((b, j) => ({ j, d: dist(this.anchors[i], b) })).filter((x) => x.j !== i && !this.anchors[x.j].leaf && x.d <= EDGE_MAX_LEAF).sort((a, b) => a.d - b.d);
      let made = 0;
      for (const x of near) { if (made >= 2) break; if (this.clear(this.anchors[i], this.anchors[x.j])) { link(i, x.j, x.d); made++; } }
    }
    // (shortest ways; never THROUGH a leaf)
    for (let k = 0; k < n; k++) {
      if (this.anchors[k].leaf) continue;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        if (this.D[i][k] + this.D[k][j] < this.D[i][j] - 1e-9) { this.D[i][j] = this.D[i][k] + this.D[k][j]; this.next[i][j] = this.next[i][k]; }
      }
    }
  }

  /** the straight line between two points stays in water deep enough to swim */
  clear(a: Pt, b: Pt, minDepth = CLEAR_DEPTH): boolean {
    for (const c of this.keepOut) if (segDist(c, a, b) < c.r) return false;
    const d = dist(a, b), n = Math.max(1, Math.ceil(d / CLEAR_STEP));
    for (let i = 0; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n;
      if (!this.water.inWater(x, z) || this.water.depthAt(x, z) < minDepth) return false;
    }
    return true;
  }

  index(id: string): number { return this.anchors.findIndex((a) => a.id === id); }
  byId(id: string): Anchor | undefined { return this.anchors.find((a) => a.id === id); }

  /** the anchor nearest a point that can be reached from it in a straight line (else simply the nearest) */
  nearest(p: Pt): Anchor {
    let best = this.anchors[0], bd = Infinity, bestAny = this.anchors[0], bda = Infinity;
    for (const a of this.anchors) {
      if (a.leaf) continue;
      const d = dist(a, p);
      if (d < bda) { bda = d; bestAny = a; }
      if (d < bd && (d < 3 || this.clear(p, a))) { bd = d; best = a; }
    }
    return bd < Infinity ? best : bestAny;
  }

  graphDist(a: string, b: string): number {
    const i = this.index(a), j = this.index(b);
    return i < 0 || j < 0 ? Infinity : this.D[i][j];
  }

  /** the anchors along the shortest way from a to b (both included); [] if there is none */
  path(a: string, b: string): Anchor[] {
    let i = this.index(a);
    const j = this.index(b);
    if (i < 0 || j < 0 || this.next[i][j] < 0) return [];
    const out = [this.anchors[i]];
    while (i !== j) { i = this.next[i][j]; out.push(this.anchors[i]); }
    return out;
  }

  /** the anchors an anchor has a clear line to (finishing-only places left out: nothing goes on by way of one) */
  neighbours(id: string): Anchor[] {
    const i = this.index(id);
    return i < 0 ? [] : this.adj[i].map((j) => this.anchors[j]).filter((a) => !a.leaf);
  }

  /** A course of `len` metres starting at an anchor: it wanders on from anchor to anchor without
   *  doubling straight back, keeping to water at least `minDepth` deep, and prefers the gentler turn
   *  (from `o.heading`, the way the player arrives, for the first of them). Returns the line (ending
   *  mid-way between two anchors when `len` runs out) and the anchor it is heading for at the end.
   *  Null if the bay offers no such course from there. */
  course(from: string, len: number, minDepth: number, rnd: () => number, avoid: string[] = [], o: { heading?: number | null; maxZ?: number } = {}): { pts: Pt[]; to: Anchor } | null {
    const start = this.byId(from);
    if (!start) return null;
    const maxZ = o.maxZ ?? Infinity;
    const pts: Pt[] = [{ x: start.x, z: start.z }];
    let cur = start, prev: Anchor | null = null, left = len, guard = 0;
    let came: number | null = o.heading ?? null;
    const seen = new Set<string>([start.id]);
    while (left > 0 && guard++ < 40) {
      const cands = this.neighbours(cur.id).filter((n) => n.depth >= minDepth && n.z <= maxZ && (!prev || n.id !== prev.id) && this.clear(cur, n, minDepth));
      if (!cands.length) return null;
      let best = cands[0], bs = -Infinity;
      for (const c of cands) {
        const turn = came !== null ? Math.abs(wrapAngle(heading(cur, c) - came)) : 0;
        const s = -turn * 0.9 - (turn > 1.75 ? 3 : 0) - (seen.has(c.id) ? 1.5 : 0) - (avoid.includes(c.id) ? 0.8 : 0) + rnd() * 1.2 + Math.min(dist(cur, c), 120) / 200;
        if (s > bs) { bs = s; best = c; }
      }
      const d = dist(cur, best);
      if (left <= d) { const e = pointAlong([cur, best], left); pts.push({ x: e.x, z: e.z }); return { pts, to: best }; }
      pts.push({ x: best.x, z: best.z });
      left -= d;
      seen.add(best.id);
      came = heading(cur, best);
      prev = cur; cur = best;
    }
    return left <= 0 ? { pts, to: cur } : null;
  }

  /** A wander of about `want` metres from a point in open water, through anchors, to an anchor that
   *  will do as a site (`ok`). It sets off the way the player is facing when it can, turns wide, keeps
   *  inside `maxZ`, and prefers water it has not been through. The easy stretches of an outing are
   *  these: a way to somewhere, not a straight line at it. */
  tour(from: Pt, want: number, o: { heading?: number | null; maxZ?: number; ok(a: Anchor): boolean; rnd(): number; avoid?: string[]; draw?(a: Anchor): number }): { pts: Pt[]; to: Anchor } | null {
    const maxZ = o.maxZ ?? Infinity, avoid = o.avoid ?? [];
    const pts: Pt[] = [{ x: from.x, z: from.z }];
    const seen = new Set<string>();
    let cur: Pt = from, curA: Anchor | null = null, came: number | null = o.heading ?? null, total = 0;
    const allowed = (a: Anchor): boolean => a.z <= maxZ && a.id !== 'point';
    // (a long steady stretch is a dozen hops of this bay)
    for (let hop = 0; hop < 16; hop++) {
      const pool: Anchor[] = curA ? this.neighbours(curA.id) : this.anchors.filter((a) => !a.leaf && dist(from, a) > 12 && dist(from, a) < 170 && this.clear(from, a));
      const cands = pool.filter(allowed);
      if (!cands.length) break;
      const left = want - total;
      let best: Anchor | null = null, bs = -Infinity;
      for (const c of cands) {
        const d = dist(cur, c);
        const turn = came !== null ? Math.abs(wrapAngle(heading(cur, c) - came)) : 0;
        let sc = -turn * 1.0 - (turn > 1.75 && hop > 0 ? 3 : 0) - (seen.has(c.id) ? 2.2 : 0) - (avoid.includes(c.id) ? 0.7 : 0) + o.rnd() * 1.1 - Math.abs(d - Math.min(Math.max(left, 40), 115)) / 115 + (o.draw && !seen.has(c.id) ? o.draw(c) : 0);
        // the hop that ends the wander has to end somewhere that will do
        if (total + d >= want * TOUR_ENOUGH && !o.ok(c)) sc -= 3;
        if (total + d > want * 1.35) sc -= 2.5;
        if (sc > bs) { bs = sc; best = c; }
      }
      if (!best) break;
      const d = dist(cur, best);
      pts.push({ x: best.x, z: best.z });
      total += d;
      came = heading(cur, best);
      cur = best; curA = best;
      seen.add(best.id);
      if (total >= want * TOUR_ENOUGH && o.ok(best)) break;
    }
    if (!curA) return null;
    if (!o.ok(curA)) {
      // on to the nearest place that will do
      let target: Anchor | null = null, bd = Infinity;
      for (const a of this.anchors) { if (a.leaf || !allowed(a) || !o.ok(a)) continue; const d = this.graphDist(curA.id, a.id); if (d < bd) { bd = d; target = a; } }
      if (!target) return null;
      for (const a of this.path(curA.id, target.id).slice(1)) pts.push({ x: a.x, z: a.z });
      curA = target;
    }
    return { pts, to: curA };
  }

  /** Round the corners of a line (twice cut, ends kept), so that a route turns wide instead of at a
   *  point. Each rounding is kept only if it still lies in clear water. */
  smooth(pts: Pt[], minDepth = CLEAR_DEPTH): Pt[] {
    let cur = pts;
    for (let pass = 0; pass < 2; pass++) {
      const n = cur.length - 1;
      if (n < 2) break;
      const out: Pt[] = [cur[0]];
      for (let i = 0; i < n; i++) {
        const a = cur[i], b = cur[i + 1];
        if (i > 0) out.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 });
        if (i < n - 1) out.push({ x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
      }
      out.push(cur[n]);
      let fine = true;
      for (let i = 1; i < out.length && fine; i++) fine = this.clear(out[i - 1], out[i], minDepth);
      if (!fine) break;
      cur = out;
    }
    return cur;
  }
}

const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** the least distance from a point to the straight line between two others */
export function segDist(c: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
  const k = d2 > 1e-9 ? Math.min(1, Math.max(0, ((c.x - a.x) * dx + (c.z - a.z) * dz) / d2)) : 0;
  return Math.hypot(c.x - (a.x + dx * k), c.z - (a.z + dz * k));
}

// ------------------------------------------------------------------ laying an outing's route

/** what an event asks of the water (from its card's `needs`, and the framework's optional extras) */
/** the most a gate is moved out along its course to stand clear of a berth, metres */
export const STAND_OFF_MOST = 60;

export interface CourseNeeds {
  /** metres the event travels from its gate (0 or absent: it stays where it starts) */
  room?: number;
  /** least depth along it, metres */
  depth?: number;
  /** it must start at this anchor (a place: the wreck for a deep hold; the float for a row) */
  at?: string;
  /** its course is this fixed line of anchors (the lighthouse run: the same route every month) */
  via?: string[];
  /** it happens beside something that moves (the humpback): about where that will be. The way there ends at the nearest good water to it */
  near?: Pt;
}

export interface Leg {
  /** the line to follow, in order */
  pts: Pt[];
  length: number;
  /** the anchor this leg ends at or is heading for */
  to: string;
  /** for an event: where its gate stands and which way one passes through it */
  gate?: { x: number; z: number; psi: number };
  /** for an event that travels: its course is this leg's line */
  course?: boolean;
}

export interface Route {
  legs: Leg[];
  finish: Anchor;
  /** metres in all */
  length: number;
  /** anything that could not be honoured, in plain words */
  notes: string[];
}

/** metres a second the route is laid for: an easy stretch, a steady one (scaled by the player's own pace) */
export const PACE = { easy: 3.3, steady: 4.2, hard: 5.0 } as const;
/** how far out an outing of each length goes: the largest z its sites may have */
const REACH: Record<string, number> = { dip: 235, swim: 300, voyage: 400 };

/** how far beyond an outing's reach (its largest z) its ending may lie, metres */
const FINISH_BEYOND = 40, FINISH_BEYOND_VOYAGE = 140;
/** How far back from a finishing place the way turns to come in facing its view, metres (the longest
 *  that is clear is used). A little over half of it stays straight when the corners are rounded
 *  (nine-sixteenths: 19, 13 and 9 m): at an easy pace two to five seconds on the heading the view is
 *  on, so the camera that follows the swimmer is behind them, looking where the place's author meant. */
export const APPROACH_M = [34, 24, 16] as const;

/** the finishing places that suit an hour, best first */
export function finishesFor(bay: Bay, hour: number): Anchor[] {
  const fits = (a: Anchor): number => (a.finish && a.finish.hours.some(([lo, hi]) => hour >= lo && hour <= hi) ? (a.finish.hours[0][1] - a.finish.hours[0][0] >= 24 ? 1 : 2) : 0);
  return bay.anchors.filter((a) => a.finish).map((a) => ({ a, f: fits(a) })).filter((x) => x.f > 0).sort((x, y) => y.f - x.f).map((x) => x.a);
}

export interface LayInput {
  plan: OutingPlan;
  /** where the player is now */
  start: Pt;
  hour: number;
  rnd: () => number;
  /** what each event asks of the water, by event id */
  needs: (eventId: string, seconds: number) => CourseNeeds;
  /** finishing places used on the last few outings (so today's is another when it can be) */
  recentFinishes?: string[];
  /** the player's own easy pace as a multiple of the nominal one (1 = as written; a slow swimmer's legs are shorter) */
  pace?: number;
  /** things worth passing (places the player has not found yet), and how much they draw the way toward them (0 none … 2 strongly: a welcome back passes one thing the player has not seen) */
  prefer?: Pt[];
  preferWeight?: number;
  /** end at this finishing place, whatever the hour (?finish=, for looking at an ending view); ignored when it is not in this bay */
  finishAt?: string | null;
}

/** Lays a composed outing through the bay one stretch at a time: the easy segments up to the next
 *  gate share one way there, then the event's own course. The game lays each stretch when the
 *  player reaches it (from where they really are, at the pace they are really swimming);
 *  layRoute() below lays the whole outing at once, for the record and the tests. It never fails:
 *  when the bay cannot give what an event asks it says so in `notes` and does the nearest thing. */
export class RouteLayer {
  readonly notes: string[] = [];
  private used = new Set<string>();
  private lastSite: Anchor | null = null;

  constructor(readonly bay: Bay, readonly inp: LayInput) {}

  /** the anchors from a point to an anchor, by the shortest way through the bay */
  private way(from: Pt, to: Anchor): Pt[] {
    const fromA = this.bay.nearest(from);
    const chain = this.bay.path(fromA.id, to.id);
    const pts: Pt[] = [{ x: from.x, z: from.z }];
    for (const a of chain) if (dist(pts[pts.length - 1], a) > 2) pts.push({ x: a.x, z: a.z });
    // do not swim to an anchor only to turn round: cut the corner when the next one is in clear reach
    while (pts.length >= 3 && this.bay.clear(pts[0], pts[2])) pts.splice(1, 1);
    if (pts.length < 2) pts.push({ x: to.x, z: to.z });
    return pts;
  }

  private wayLen(from: Pt, to: Anchor): number {
    return lineLength(this.way(from, to));
  }

  /** a way from a point to an anchor that is about `want` metres long: the shortest way, taken round by another anchor when it is much too short.
   *  `exact`: the way home. Its length is the time the outing has left, so the nearest length there
   *  is is taken (no chance in it: the finishing place was already chosen by chance). */
  private wayOf(from: Pt, to: Anchor, want: number, exact = false): Pt[] {
    const direct = this.way(from, to);
    const dl = lineLength(direct);
    if (dl >= want * (exact ? 0.95 : 0.8)) return direct;
    const noise = exact ? 0 : 30;
    let best: Pt[] = direct, bs = Math.abs(dl - want), bl = dl;
    const vias = this.bay.anchors.filter((v) => !v.leaf && v.id !== to.id && v.z <= REACH[this.inp.plan.length] && v.id !== 'point');
    const firsts = vias.map((v) => ({ v, a: this.way(from, v) }));
    for (const { v, a } of firsts) {
      const b = this.way(v, to);
      const len = lineLength(a) + lineLength(b);
      const s = Math.abs(len - want) + (this.used.has(v.id) && !exact ? 25 : 0) + this.inp.rnd() * noise;
      if (len <= want * (exact ? 1.06 : 1.25) && s < bs) { bs = s; best = [...a, ...b.slice(1)]; bl = len; }
    }
    // (by way of one place the longest way home in this bay is some 450 m: a glide of two minutes and a
    // half at a quick swimmer's pace asks for 800. By way of two, when one leaves it a quarter short.)
    if (bl < want * (exact ? 0.95 : 0.75)) {
      for (const { v, a } of firsts) {
        const la = lineLength(a);
        if (la > want) continue;
        for (const w of vias) {
          if (w.id === v.id) continue;
          const m = this.way(v, w), b = this.way(w, to);
          const len = la + lineLength(m) + lineLength(b);
          if (len > want * (exact ? 1.06 : 1.2)) continue;
          const s = Math.abs(len - want) + (exact ? 0 : (this.used.has(v.id) ? 25 : 0) + (this.used.has(w.id) ? 25 : 0)) + this.inp.rnd() * noise;
          if (s < bs) { bs = s; best = [...a, ...m.slice(1), ...b.slice(1)]; bl = len; }
        }
      }
    }
    return best;
  }

  /** where the next event's gate should stand */
  private siteFor(ev: Segment, from: Pt, want: number): Anchor {
    const need = this.inp.needs(ev.event!.id, ev.seconds);
    const fixed = need.via && need.via.length ? this.bay.byId(need.via[0]) : need.at ? this.bay.byId(need.at) : null;
    if (fixed) return fixed;
    const minD = need.depth ?? CLEAR_DEPTH;
    const reach = REACH[this.inp.plan.length];
    const cands: { a: Anchor; w: number }[] = [];
    for (const a of this.bay.anchors) {
      if (a.leaf || a.depth < minD || a.z > reach || a.id === 'point') continue;
      if (this.lastSite && a.id === this.lastSite.id) continue;
      const d = this.wayLen(from, a);
      if (!Number.isFinite(d) || d < 30 || d > want * 1.2 + 40) continue;
      if ((need.room ?? 0) > 0 && !this.bay.neighbours(a.id).some((n) => n.depth >= minD && n.z <= reach + 60)) continue;
      // nearer the wanted distance is better, a site not used yet today much better
      const fit = 1 - Math.min(1, Math.abs(d - want * 0.85) / Math.max(want, 80));
      cands.push({ a, w: (0.25 + fit) * (this.used.has(a.id) ? 0.2 : 1) });
    }
    if (!cands.length) { this.notes.push(`${ev.event!.id}: no site ${minD} m deep within reach; it starts at the nearest water`); return this.bay.nearest(from); }
    let r = this.inp.rnd() * cands.reduce((s, c) => s + c.w, 0);
    for (const c of cands) { r -= c.w; if (r <= 0) return c.a; }
    return cands[cands.length - 1].a;
  }

  private finishFor(from: Pt, want: number): Anchor {
    const named = this.inp.finishAt ? this.bay.byId(this.inp.finishAt) : null;
    if (named && named.finish) return named;
    if (this.inp.finishAt) this.notes.push(`${this.inp.finishAt}: not a finishing place in this water; the hour chooses`);
    const fins = finishesFor(this.bay, this.inp.hour);
    const recent = (this.inp.recentFinishes ?? []).slice(-2);
    const pool = fins.filter((a) => !recent.includes(a.id));
    // (how far out an ending may lie: a little beyond the outing's own reach; a voyage's glide is long enough for the far buoy)
    const most = REACH[this.inp.plan.length] + (this.inp.plan.length === 'voyage' ? FINISH_BEYOND_VOYAGE : FINISH_BEYOND);
    const cands = (pool.length ? pool : fins.length ? fins : this.bay.anchors.filter((a) => !a.leaf)).filter((a) => a.z <= most || a.id === 'home');
    let best = cands[0] ?? this.bay.nearest(from), bs = Infinity;
    for (const a of cands) {
      const d = this.wayLen(from, a);
      if (!Number.isFinite(d)) continue;
      // a place that suits the hour and can be reached in about the time of the glide (a way can be made
      // longer by going round, never shorter: a place further off than the time allows counts against it)
      // (and one much nearer than the time allows has to be come to by a long way round, which the bay
      // cannot always give: a voyage's way home was up to fifty seconds short. So nearer the right distance is better.)
      const s = Math.max(0, d - want * 1.03) / Math.max(want, 60) * 3 + Math.max(0, want * 0.8 - d) / Math.max(want, 60) * 1.2 + this.inp.rnd() * 0.5;
      if (s < bs) { bs = s; best = a; }
    }
    return best;
  }

  /** The way to a finishing place, made to arrive FACING ITS VIEW (`finish.face`). The line is brought
   *  to a point straight back from the place along that heading and turned in from there; when it
   *  comes from the far side (it would pass the place and double back on itself) it is first taken
   *  out to one side, so the turn is a wide one. Left as it was, with a note, when no such approach
   *  is in clear water. `face` had been written on every finishing place since 2026-12-06 and read by
   *  nothing: a player arrived on whatever heading the last anchor gave. */
  approach(pts: Pt[], to: Anchor): { pts: Pt[]; faced: boolean } {
    const face = to.finish ? to.finish.face : undefined;
    if (face === undefined || pts.length < 2) return { pts, faced: false };
    const fx = Math.sin(face), fz = Math.cos(face);
    const T: Pt = { x: to.x, z: to.z };
    for (const A of APPROACH_M) {
      const P: Pt = { x: T.x - fx * A, z: T.z - fz * A };
      if (!this.bay.clear(P, T)) continue;
      // what of the way lies before the turn: drop its end, and any point nearer the place than the turn is
      const head = pts.slice(0, -1);
      while (head.length > 1 && dist(head[head.length - 1], T) < A * 1.25) head.pop();
      const last = head[head.length - 1];
      if (dist(last, P) < 2) return { pts: [...head.slice(0, -1), P, T], faced: true };
      const turn = Math.abs(wrapAngle(heading(last, P) - face));
      if (turn <= 2.0) {
        if (!this.bay.clear(last, P)) continue;
        return { pts: [...head, P, T], faced: true };
      }
      // from beyond the place: out to one side first (the nearer clear one), then round to the turn.
      // (Not the longest turn: come to from beyond, that one put a dip's route over what a dip can cover.)
      if (A >= APPROACH_M[0]) continue;
      let best: Pt[] | null = null, bl = Infinity;
      for (const side of [1, -1]) {
        const Q: Pt = { x: T.x - fx * A * 0.35 + fz * side * A * 0.95, z: T.z - fz * A * 0.35 - fx * side * A * 0.95 };
        if (!this.bay.clear(last, Q) || !this.bay.clear(Q, P)) continue;
        const l = dist(last, Q) + dist(Q, P);
        if (l < bl) { bl = l; best = [...head, Q, P, T]; }
      }
      if (best) return { pts: best, faced: true };
    }
    this.notes.push(`${to.id}: no clear approach facing its view; the way arrives as it comes`);
    return { pts, faced: false };
  }

  /** will this anchor do as the site of an event that asks `need` of the water */
  private okSite(a: Anchor, need: CourseNeeds, reach: number): boolean {
    const minD = need.depth ?? CLEAR_DEPTH;
    if (a.leaf || a.depth < minD || a.z > reach || a.id === 'point') return false;
    if (this.lastSite && a.id === this.lastSite.id) return false;
    return !((need.room ?? 0) > 0) || this.bay.neighbours(a.id).some((n) => n.depth >= minD && n.z <= reach + 60);
  }

  /** Lay the stretch that begins with segment `i` (an easy one): every easy segment up to the next
   *  event, then that event's leg. Returns one leg per segment, in order. `from` is where the
   *  player is, `pace` their easy pace against the nominal one, `facing` the way they are heading
   *  (the current sets off that way when it can). */
  /** `standOff`: for an event the player comes to straight from a berth (a craft boarded at the float),
   *  where she lies and how far from there her gate must stand. The gate is then put that far out along
   *  the event's own course, facing down it, and the course is still the length the event asked for. */
  layStretch(i: number, from: Pt, pace = this.inp.pace ?? 1, facing: number | null = null, standOff: { from: Pt; clear: number } | null = null): Leg[] {
    const segs = this.inp.plan.segments;
    const run: Segment[] = [];
    let j = i;
    for (; j < segs.length && segs[j].kind !== 'event'; j++) run.push(segs[j]);
    const ev = j < segs.length ? segs[j] : null;
    const want = run.reduce((s, x) => s + x.seconds * PACE[x.effort === 'steady' ? 'steady' : 'easy'] * pace, 0);
    const reach = REACH[this.inp.plan.length];
    const legs: Leg[] = [];
    let end: Pt = { ...from };
    let target: Anchor | null = null;
    let arriving: number | null = facing;
    if (run.length) {
      let pts: Pt[] | null = null;
      const need = ev ? this.inp.needs(ev.event!.id, ev.seconds) : null;
      let fixed = need ? (need.via && need.via.length ? this.bay.byId(need.via[0]) : need.at ? this.bay.byId(need.at) : null) : null;
      if (need && !fixed && need.near) {
        // beside something that moves: the good water nearest to where it will be
        let bd = Infinity;
        for (const a of this.bay.anchors) { if (!this.okSite(a, need, reach + 80)) continue; const d = dist(a, need.near); if (d < bd) { bd = d; fixed = a; } }
      }
      const prefer = this.inp.prefer ?? [], pw = this.inp.preferWeight ?? 0;
      const draw = prefer.length && pw > 0 ? (a: Anchor): number => (prefer.some((q) => dist(a, q) < 45) ? pw : 0) : undefined;
      if (ev && need && !fixed) {
        // a wander to somewhere that will do for the event
        const t = this.bay.tour(from, want * ROUNDING, { heading: facing, maxZ: reach, ok: (a) => this.okSite(a, need, reach), rnd: this.inp.rnd, avoid: [...this.used], draw });
        if (t) { pts = t.pts; target = t.to; }
      }
      if (!pts) {
        target = fixed ?? (ev ? this.siteFor(ev, from, want) : this.finishFor(from, want));
        // (the turn in to a finishing place adds to the way: that much less is asked of the way to it)
        const turnIn = !ev && target.finish ? APPROACH_M[0] : 0;
        pts = this.wayOf(from, target, Math.max(want * ROUNDING - turnIn, want * 0.5), !ev);
        // the way home arrives facing the finishing place's view
        if (!ev) pts = this.approach(pts, target).pts;
      }
      pts = this.bay.smooth(pts);
      const total = lineLength(pts), runSec = run.reduce((s, x) => s + x.seconds, 0);
      let atS = 0;
      run.forEach((seg, k) => {
        const share = k === run.length - 1 ? total - atS : total * (seg.seconds / Math.max(runSec, 1));
        const a = pointAlong(pts!, atS), b = pointAlong(pts!, atS + share);
        const lp: Pt[] = [{ x: a.x, z: a.z }];
        for (let q = a.i + 1; q <= b.i; q++) if (dist(lp[lp.length - 1], pts![q]) > 0.5) lp.push(pts![q]);
        if (dist(lp[lp.length - 1], b) > 0.5 || lp.length < 2) lp.push({ x: b.x, z: b.z });
        legs.push({ pts: lp, length: lineLength(lp), to: target!.id });
        atS += share;
      });
      end = pts[pts.length - 1];
      if (pts.length >= 2 && dist(pts[pts.length - 2], pts[pts.length - 1]) > 0.5) arriving = heading(pts[pts.length - 2], pts[pts.length - 1]);
    }
    if (ev) {
      const need = this.inp.needs(ev.event!.id, ev.seconds);
      const site = target ?? this.bay.nearest(from);
      this.used.add(site.id);
      this.lastSite = site;
      // with no easy way before it (an event laid again from the float), the player comes to its gate
      // straight from where they are: that is the way they arrive
      if (!run.length && dist(from, site) > 2) arriving = heading(from, site);
      let leg: Leg = { pts: [{ x: end.x, z: end.z }, { x: site.x, z: site.z }], length: 0, to: site.id, gate: { x: site.x, z: site.z, psi: arriving ?? 0 } };
      const room = need.room ?? 0;
      let c: { pts: Pt[]; to: Anchor } | null = null;
      if (need.via && need.via.length > 1) {
        const line = need.via.map((id) => this.bay.byId(id)).filter((a): a is Anchor => !!a);
        if (line.length === need.via.length) c = { pts: line.map((a) => ({ x: a.x, z: a.z })), to: line[line.length - 1] };
        else this.notes.push(`${ev.event!.id}: part of its fixed course is not in the water`);
      } else if (room > 0) {
        // Rounding a line's corners shortens it (by up to 23 %, measured over two months of routes), and an
        // event is owed the room it asked for: the course is laid three-tenths longer, rounded, and its
        // first `room` metres kept.
        const minD = need.depth ?? CLEAR_DEPTH, o = { heading: arriving, maxZ: reach + 60 };
        // (a gate that must stand off from a berth is found along a course laid that much longer)
        const lead = standOff ? STAND_OFF_MOST : 0;
        const raw = (lead ? this.bay.course(site.id, (room + lead) * 1.3, minD, this.inp.rnd, [...this.used], o) ?? this.bay.course(site.id, room + lead, minD, this.inp.rnd, [...this.used], o) : null)
          ?? this.bay.course(site.id, room * 1.3, minD, this.inp.rnd, [...this.used], o) ?? this.bay.course(site.id, room, minD, this.inp.rnd, [...this.used], o);
        if (raw && standOff) {
          // A craft's gate stands out along her course, clear of where she lies. Laid at the course's
          // start (a place just off the float), it was thirty metres from a boat's berth on the far
          // side of the float: she rounded the float's end, had the gate behind her shoulder, came
          // back in to it, went through it toward the pier, and the event began with its far mark
          // behind her (seen in the captured hand-over of 2026-12-09). So: the first point of the
          // course at least `clear` metres from the berth, never more than STAND_OFF_MOST along it,
          // and from there the room the event asked for.
          const round = this.bay.smooth(raw.pts, minD), total = lineLength(round);
          let s0 = 0;
          const most = Math.min(STAND_OFF_MOST, Math.max(0, total - Math.min(room, total) * 0.6));
          while (s0 < most && dist(pointAlong(round, s0), standOff.from) < standOff.clear) s0 += 2;
          s0 = Math.min(s0, most);
          const pts = sliceLine(round, s0, s0 + room);
          if (lineLength(pts) < room - 0.5) this.notes.push(`${ev.event!.id}: ${Math.round(lineLength(pts))} m of the ${Math.round(room)} m it asked, from a gate ${Math.round(s0)} m out along its course`);
          let to = raw.to;
          const share = ((s0 + lineLength(pts)) / Math.max(total, 1)) * lineLength(raw.pts);
          let acc = 0;
          for (let q = 1; q < raw.pts.length - 1; q++) { acc += dist(raw.pts[q - 1], raw.pts[q]); if (acc >= share) { to = this.bay.nearest(raw.pts[q]); break; } }
          const first = pointAlong(pts, 0.01);
          const leg2: Leg = { pts, length: lineLength(pts), to: to.id, gate: { x: pts[0].x, z: pts[0].z, psi: first.psi }, course: true };
          legs.push(leg2);
          return legs;
        }
        if (raw) {
          const round = this.bay.smooth(raw.pts, minD);
          const cut = lineLength(round) > room;
          // (the anchor it is heading for where it now ends: the first one of the unrounded line at or past that share of it)
          let to = raw.to;
          if (cut) {
            const share = (room / lineLength(round)) * lineLength(raw.pts);
            let acc = 0;
            for (let q = 1; q < raw.pts.length - 1; q++) { acc += dist(raw.pts[q - 1], raw.pts[q]); if (acc >= share) { to = this.bay.nearest(raw.pts[q]); break; } }
          }
          c = { pts: cut ? trimLine(round, room) : round, to };
        } else this.notes.push(`${ev.event!.id}: no course of ${Math.round(room)} m from ${site.id}; it stays where it starts`);
      }
      if (c) {
        const first = pointAlong(c.pts, 0.01);
        // A gate is passed THROUGH, the way the player is going. Where the course sets off well to one
        // side of the way they arrive (more than an eighth of a turn), a gate facing down the course
        // would stand edge-on or with its back to them: a player following the current would pass
        // outside its post, or reach it from its far side, and be taken to have declined (or be
        // stuck beyond it). So such a gate faces the way they arrive, and the course turns behind it.
        const psi = arriving !== null && Math.abs(wrapAngle(first.psi - arriving)) > Math.PI / 4 ? arriving : first.psi;
        leg = { pts: c.pts, length: 0, to: c.to.id, gate: { x: c.pts[0].x, z: c.pts[0].z, psi }, course: true };
      }
      leg.length = lineLength(leg.pts);
      legs.push(leg);
    }
    return legs;
  }
}

/** Lay a whole composed outing at once (the record, the tests, the timeline). */
export function layRoute(bay: Bay, inp: LayInput): Route {
  const layer = new RouteLayer(bay, inp);
  const segs = inp.plan.segments;
  const legs: Leg[] = [];
  let at: Pt = { ...inp.start };
  let i = 0;
  while (i < segs.length) {
    const part = layer.layStretch(i, at);
    if (!part.length) break;
    legs.push(...part);
    i += part.length;
    const last = part[part.length - 1];
    at = last.pts[last.pts.length - 1];
  }
  const finish = bay.byId(legs[legs.length - 1]?.to ?? '') ?? bay.nearest(at);
  return { legs, finish, length: legs.reduce((s, l) => s + l.length, 0), notes: layer.notes };
}
