// Where the bay's places are in THIS world (Tidewater 08). Pure: the scenery additions' placement
// records, the terrain and a little of Tidewater's layout in, plain numbers out. The original island
// and the Moanara Isles share a home cove with different depths and different land round it, so
// nothing here is a fixed coordinate: each site is found, or is not there.

import type { BaySites } from '../../play/Places';

export interface TerrainLike { heightAt(x: number, z: number): number; size?: number }

/** as much of the scenery additions as is read here (src/additions/SceneryAdditions.js; never written) */
export interface AdditionsLike {
  placed: Record<string, Record<string, unknown> | undefined>;
  enabled: Record<string, boolean>;
  /** a category's models are in the page (not ?noAdditions, not left out by ?additions=) */
  loaded?(id: string): boolean;
}

export interface Lamp { x: number; y: number; z: number }

/** the routes other owners have laid on the water, which nothing of the bay's may stand in (metres, world) */
export const LANES = {
  /** 03 Oars: both rowing lanes run down x = 5 from the float out through the mouth, 14 m wide; the day gate is at (5, 32) */
  rowing: { x: 5, half: 7 + 6, z0: 20, z1: 570 },
  /** 04 Seaplanes: the cast-off points her from the float at some part of the mouth between x −80 and x 100 at z 310,
   *  and she alights at (22, 250): everything between the float and that line is her run */
  seaplane: { fromX0: 14, fromX1: 53, fromZ: 0, toX0: -80, toX1: 100, toZ: 310, margin: 25 },
} as const;

/** is (x, z) inside the seaplanes' take-off and alighting water (with its margin)? */
export function inSeaplaneWater(x: number, z: number): boolean {
  const L = LANES.seaplane;
  if (z < L.fromZ - 10 || z > 700) return false;
  const k = Math.min(1, Math.max(0, (z - L.fromZ) / (L.toZ - L.fromZ)));
  const x0 = L.fromX0 + (L.toX0 - L.fromX0) * k, x1 = L.fromX1 + (L.toX1 - L.fromX1) * k;
  return x > x0 - L.margin && x < x1 + L.margin;
}

/** is (x, z) in a rowing lane? */
export function inRowingLane(x: number, z: number): boolean {
  const L = LANES.rowing;
  return Math.abs(x - L.x) < L.half && z > L.z0 && z < L.z1;
}

/** the deepest clear water near the mouth of the bay: the deep bowl. Searched on a 4 m grid round the bay's own axis. */
export function findBowl(T: TerrainLike, around = { x: 10, z: 212 }, reach = 44): { x: number; z: number; depth: number } | null {
  let best: { x: number; z: number; depth: number } | null = null;
  for (let dz = -reach; dz <= reach; dz += 4) for (let dx = -reach; dx <= reach; dx += 4) {
    const x = around.x + dx, z = around.z + dz;
    // the mean of five soundings: a bowl, not a hole
    let sum = 0, min = Infinity;
    for (const [ox, oz] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]] as const) { const d = -T.heightAt(x + ox, z + oz); sum += d; if (d < min) min = d; }
    const depth = sum / 5;
    if (min < 12) continue;
    if (!best || depth > best.depth) best = { x, z, depth };
  }
  return best;
}

/** can the lamp be seen from an eye at (x, eyeY, z)? The line is walked over the terrain every 6 m. */
export function seesLamp(T: TerrainLike, x: number, z: number, lamp: Lamp, eyeY = 1.2): boolean {
  const dx = lamp.x - x, dz = lamp.z - z, len = Math.hypot(dx, dz);
  const n = Math.max(2, Math.ceil(len / 6));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    // (stop short of the lamp's own headland: the tower stands on it)
    if ((1 - t) * len < 30) break;
    if (T.heightAt(x + dx * t, z + dz * t) > eyeY + (lamp.y - eyeY) * t - 0.5) return false;
  }
  return true;
}

/**
 * The far buoy: the farthest open water out from the bay from which the lighthouse's lamp is in
 * sight, clear of the rowing lane and of the seaplanes' water. Looked for on rings round the bay's
 * mouth, farthest first; null when this world has no such water (then there is no far buoy).
 */
export function findFarBuoy(T: TerrainLike, lamp: Lamp | null, mouth = { x: 20, z: 300 }): { x: number; z: number; depth: number; lamp: boolean; toLamp?: number } | null {
  const half = (T.size ?? 2048) / 2 - 60;
  let fallback: { x: number; z: number; depth: number; lamp: boolean; toLamp?: number } | null = null;
  for (const r of [260, 230, 200, 170, 140, 110]) {
    // bearings from the mouth, east of south first (the lighthouse's side), then round to the west
    for (const deg of [28, 36, 20, 44, 12, 52, 60, -12, -20, -28, -36, -44]) {
      const a = (deg * Math.PI) / 180;
      const x = mouth.x + Math.sin(a) * r, z = mouth.z + Math.cos(a) * r;
      if (Math.abs(x) > half || Math.abs(z) > half) continue;
      let min = Infinity;
      for (const [ox, oz] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]] as const) min = Math.min(min, -T.heightAt(x + ox, z + oz));
      if (min < 6 || inRowingLane(x, z) || inSeaplaneWater(x, z)) continue;
      const sees = !!lamp && seesLamp(T, x, z, lamp);
      // (`toLamp`: the heading from the buoy to the lighthouse's lantern, for the line that ends an outing "looking home at the light")
      if (sees) return { x, z, depth: -T.heightAt(x, z), lamp: true, toLamp: Math.atan2(lamp!.x - x, lamp!.z - z) };
      if (!fallback) fallback = { x, z, depth: -T.heightAt(x, z), lamp: false };
    }
  }
  // (no water from which the lamp shows: the farthest open water there is; the place says what it sees)
  return fallback;
}

/** the mooring field: sheltered water east of the pier, 2.6 to 6 m deep, clear of the dock and the pier head */
export function findMoorings(T: TerrainLike, pier: { x: number; zEnd: number }, dock: { x: number; z: number }): { x: number; z: number; buoys: { x: number; z: number }[] } | null {
  for (const [dx, dz] of [[42, 6], [46, 12], [38, 0], [50, 18], [34, -8]] as const) {
    const cx = pier.x + dx, cz = pier.zEnd + dz;
    // five buoys on two lines, as a harbour lays them: bows to the swell
    const buoys = ([[-9, -5], [0, -6], [9, -4], [-5, 6], [6, 7]] as const).map(([bx, bz]) => ({ x: cx + bx, z: cz + bz }));
    const ok = buoys.every((b) => { const d = -T.heightAt(b.x, b.z); return d >= 2.6 && d <= 6.5 && Math.hypot(b.x - dock.x, b.z - dock.z) > 18 && !inSeaplaneWater(b.x, b.z) && !inRowingLane(b.x, b.z); });
    if (ok) return { x: cx, z: cz, buoys };
  }
  return null;
}

/** the sites the scenery additions placed, for those categories whose models are in the page */
export function additionSites(A: AdditionsLike | null | undefined, bedAt?: (x: number, z: number) => number): BaySites {
  const out: BaySites = {};
  if (!A || !A.placed) return out;
  const has = (id: string): boolean => (A.loaded ? A.loaded(id) : true);
  const P = A.placed as Record<string, Record<string, unknown> | undefined>;
  const stack = P.seaStack?.stack as BaySites['stack'];
  if (stack && has('seaStack')) out.stack = stack;
  const through = P.drownedBridge?.through as { x: number; z: number; floor: number; crown: number; psi: number } | undefined;
  if (through && has('drownedBridge')) out.bridge = through;
  const roof = P.fallenRoof?.roof as BaySites['roof'];
  if (roof && has('fallenRoof') && has('drownedTemple')) out.roof = roof;
  // (the temple, for the route through it: its place is one of the original eight)
  const tm = P.drownedTemple?.temple as { x: number; z: number } | null | undefined;
  const tmRec = (P.drownedTemple?.models as Record<string, { y: number; yaw?: number }[]> | undefined)?.temple?.[0];
  if (tm && tmRec && has('drownedTemple') && bedAt) out.temple = { x: tm.x, z: tm.z, yaw: tmRec.yaw ?? 0, floor: bedAt(tm.x, tm.z) };
  const garden = P.wreckGarden?.garden as BaySites['garden'];
  if (garden && has('wreckGarden') && has('seagrassMeadows')) out.garden = garden;
  // the shoal the terns work (no place of its own: it is where the birds are)
  const shoal = P.shoal?.shoal as { x: number; z: number; depth: number } | null | undefined;
  if (shoal && has('shoal')) out.shoal = shoal;
  // the meadow the manatees graze: the middle of their own loop
  const swimmers = P.wildlife?.swimmers as { model: string; path: number[][] }[] | undefined;
  const loop = swimmers?.find((s) => s.model === 'manatee')?.path;
  if (loop && loop.length && has('wildlife')) {
    const n = loop.length;
    const mx = loop.reduce((s, p) => s + p[0]!, 0) / n, mz = loop.reduce((s, p) => s + p[2]!, 0) / n;
    out.meadow = { x: mx, y: loop.reduce((s, p) => s + p[1]!, 0) / n, z: mz, ...(bedAt ? { bed: bedAt(mx, mz) } : {}) };
  }
  return out;
}

/** the lighthouse's lantern: on the tower's axis, between the gallery's deck and the lantern's eave
 *  (read off the model: axis x −3.812, deck 13.32 m, eave 17.2 m). Null where no lighthouse is in the page. */
export function lampOf(additions: (AdditionsLike & { manifest?(): unknown }) | null | undefined): Lamp | null {
  if (!additions || typeof additions.manifest !== 'function') return null;
  if (additions.loaded && !additions.loaded('headland')) return null;
  let recs: { asset?: string; position?: number[]; rotationYXZ?: number[]; scale?: number[] }[] = [];
  try { const m = additions.manifest() as { records?: typeof recs } | typeof recs; recs = (Array.isArray(m) ? m : m.records) ?? []; } catch { return null; }
  const r = recs.find((x) => x && x.asset === 'lighthouse' && Array.isArray(x.position));
  if (!r || !r.position) return null;
  const yaw = r.rotationYXZ ? r.rotationYXZ[0] ?? 0 : 0, s = r.scale ? r.scale[1] ?? 1 : 1;
  const lx = -3.812, ly = 15.3, lz = -0.008;
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  return { x: r.position[0]! + (lx * c + lz * sn) * s, y: r.position[1]! + ly * s, z: r.position[2]! + (-lx * sn + lz * c) * s };
}

/** every site of this world, and the lamp: what the bay layer starts from (the page and the tests alike) */
export function surveyBay(o: { additions: (AdditionsLike & { manifest?(): unknown }) | null | undefined; terrain: TerrainLike; pier: { x: number; zEnd: number }; dock: { x: number; z: number } }): { sites: BaySites; lamp: Lamp | null } {
  const T = o.terrain;
  const lamp = lampOf(o.additions);
  const sites: BaySites = additionSites(o.additions, (x, z) => T.heightAt(x, z));
  const bowl = findBowl(T);
  if (bowl) sites.bowl = bowl;
  const moor = findMoorings(T, o.pier, o.dock);
  if (moor) sites.moorings = moor;
  const buoy = findFarBuoy(T, lamp);
  if (buoy) sites.buoy = buoy;
  return { sites, lamp };
}
