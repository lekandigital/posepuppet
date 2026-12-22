// Where the ruins are (Tidewater 19): the drowned temple's site as the scenery additions placed it in
// this world, for laying a route. Pure: the placement records and a ground function in, plain data out.

export interface RuinsPlaced {
  columns?: number[][];
  temple?: { x: number; z: number } | null;
  ruin?: { x: number; z: number } | null;
  models?: Record<string, { x: number; y: number; z: number; yaw?: number; pitch?: number }[]>;
}
/** The drowned temple's site, from the additions' own placement records, for route laying. */
export function ruinsOf(P: RuinsPlaced | undefined, groundAt: (x: number, z: number) => number, enabled: boolean): Record<string, unknown> | null {
  if (!P || !P.temple || !P.columns || !P.columns.length) return null;
  const r2 = (v: number): number => Math.round(v * 100) / 100;
  const cols = P.columns.map((c) => [r2(c[0]!), r2(c[1]!)]);
  const xs = cols.map((c) => c[0]!), zs = cols.map((c) => c[1]!);
  const axisX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const rec = P.models && P.models.temple ? P.models.temple[0] : undefined;
  const yaw = rec && rec.yaw !== undefined ? rec.yaw : 0;
  // the temple is eight pillars 22.5° either side of each of its own axes: the gaps are at its yaw + k·45°.
  // The way through that lies nearest the colonnade's line (north to south): in by the gap facing north, out opposite.
  let best = 0, bestErr = Infinity;
  for (let kk = 0; kk < 8; kk++) { const a = yaw + (kk * Math.PI) / 4; const e = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))); if (e < bestErr) { bestErr = e; best = a; } }
  const R = 7.5;
  const gate = (a: number): { x: number; z: number } => ({ x: r2(P.temple!.x + Math.sin(a) * R), z: r2(P.temple!.z + Math.cos(a) * R) });
  // standing whole columns (the pillars a route must go round), and the fallen ones (low: a route goes over)
  const standing = (P.models && P.models.column ? P.models.column : []).filter((c) => Math.abs(c.pitch ?? 0) < 1).map((c) => [r2(c.x), r2(c.z)]);
  return {
    enabled,
    axis: { x: r2(axisX), z0: r2(Math.min(...zs)), z1: r2(Math.max(...zs)) },
    rows: { west: r2(Math.min(...xs)), east: r2(Math.max(...xs)) },
    columns: standing.length ? standing : cols,
    temple: { x: r2(P.temple.x), z: r2(P.temple.z), yaw: r2(yaw), floor: r2(groundAt(P.temple.x, P.temple.z)), in: gate(best), out: gate(best + Math.PI), heading: r2(best + Math.PI) },
    // (the ruined wall's own heading: its corner's two legs and its doorway are laid from it, tools/playtest/policies/deep-personas.mjs)
    // (… and the height of its base: its doorway's lintel is 3.4 m over that, whatever the bed is in this world)
    ruin: P.ruin ? { x: r2(P.ruin.x), z: r2(P.ruin.z), yaw: r2(P.models && P.models.ruin_wall && P.models.ruin_wall[0] ? (P.models.ruin_wall[0].yaw ?? 0) : 0), base: r2(P.models && P.models.ruin_wall && P.models.ruin_wall[0] ? P.models.ruin_wall[0].y : groundAt(P.ruin.x, P.ruin.z) - 1.4) } : null,
    bed: { north: r2(groundAt(axisX, Math.min(...zs))), south: r2(groundAt(axisX, Math.max(...zs))) },
    // (the carved head's own placement: it sits at another height in each world, and the route that puts the dolphin
    // beside it, deep-head-*, is laid from it)
    head: P.models && P.models.statue_head && P.models.statue_head[0] ? { x: r2(P.models.statue_head[0].x), y: r2(P.models.statue_head[0].y), z: r2(P.models.statue_head[0].z) } : null,
  };
}
