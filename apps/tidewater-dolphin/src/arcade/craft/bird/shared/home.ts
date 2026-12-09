// Where the flying animals live. Nothing here is a coordinate written down for one island: each
// home is FOUND in the world the app built (the original island, or the Moanara Isles when that
// world is merged), from the terrain and the plant records, by the same rule. Pure functions over
// `ground(x, z)`; deterministic.
//
//   the Pteranodon   a ledge on high ground at the mouth of the home bay, with the sea straight
//                    below it: somewhere a 6 m animal can stand, be seen from the float, and fall
//                    into the air. (Prompt 08's sea stack takes over when it exists.)
//   the butterfly    among the flowers nearest the village: heliconias and birds of paradise.

export type Ground = (x: number, z: number) => number;

export interface Ledge { x: number; y: number; z: number; psi: number; dropM: number; seaM: number; score: number }

/**
 * A cliff-top ledge near `near`: ground between `minH` and `maxH`, nearly level where the animal
 * stands, with the sea within `reach` metres in some direction and a fall toward it.
 * `avoid`: places to keep clear of (the village, the lighthouse), each { x, z, r }.
 */
export function findLedge(
  ground: Ground,
  near: { x: number; z: number },
  { minR = 120, maxR = 700, minH = 10, maxH = 48, reach = 70, step = 8, avoid = [] as { x: number; z: number; r: number }[], seaward = { x: 0, z: 1 } } = {},
): Ledge | null {
  let best: Ledge | null = null;
  for (let z = near.z - maxR; z <= near.z + maxR; z += step) for (let x = near.x - maxR; x <= near.x + maxR; x += step) {
    const d = Math.hypot(x - near.x, z - near.z);
    if (d < minR || d > maxR) continue;
    const h = ground(x, z);
    if (h < minH || h > maxH) continue;
    if (avoid.some((a) => Math.hypot(x - a.x, z - a.z) < a.r)) continue;
    // somewhere to stand: within half a metre of level over three metres each way
    const rough = Math.max(Math.abs(ground(x + 3, z) - h), Math.abs(ground(x - 3, z) - h), Math.abs(ground(x, z + 3) - h), Math.abs(ground(x, z - 3) - h));
    if (rough > 1.6) continue;
    // the best direction to fall in: the sea nearest, the ground dropping away soonest
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
      let sea = -1, clear = true;
      for (let r = 6; r <= reach; r += 6) {
        const g = ground(x + dx * r, z + dz * r);
        if (g > h + 1.5) { clear = false; break; } // ground rising in front of it: not this way
        if (g < -1.5) { sea = r; break; }
      }
      if (!clear || sea < 0) continue;
      const drop = h - Math.max(ground(x + dx * 14, z + dz * 14), 0);
      if (drop < 0.35 * h) continue; // it should fall away within a wing's length or two
      // high enough to matter, not a mountain; near the bay; the sea close under it; facing open water
      const score = -Math.abs(h - 24) / 12 - d / 420 - sea / 60 + 0.6 * (dx * seaward.x + dz * seaward.z) + 0.02 * drop;
      if (!best || score > best.score) best = { x, y: h, z, psi: a, dropM: drop, seaM: sea, score };
    }
  }
  return best;
}

export interface FlowerRecord { x: number; y: number; z: number; s: number; yaw: number }

/**
 * The flower patch to live in: the flower (of those given) with the most others within `patch`
 * metres, among those within `maxR` of `near`; ties go to the nearer. Returns its index.
 */
export function findPatch(flowers: FlowerRecord[], near: { x: number; z: number }, { maxR = 160, patch = 14 } = {}): { index: number; count: number } | null {
  let best = -1, bestN = -1, bestD = 1e9;
  for (let i = 0; i < flowers.length; i++) {
    const f = flowers[i], d = Math.hypot(f.x - near.x, f.z - near.z);
    if (d > maxR) continue;
    let n = 0;
    for (const g of flowers) if (g !== f && Math.hypot(g.x - f.x, g.z - f.z) < patch) n++;
    if (n > bestN || (n === bestN && d < bestD)) { best = i; bestN = n; bestD = d; }
  }
  return best < 0 ? null : { index: best, count: bestN };
}
