// Leaving the berth and coming back to it (src/arcade/craft/seaplane/mooring.ts): no wing, nose or
// tail may cross a guide pile of the float or an aircraft moored alongside.
//   npx tsx test/arcade/seaplane/mooring.ts
import { ok, done } from '../_t';

{
  const M = await import('../../../src/arcade/craft/seaplane/mooring');
  // the float as world/DockSite.js builds it (these four numbers are checked against it in play:
  // the cast-off is looked at from above in docs/arcade/04-seaplanes.md)
  const FLOAT = { z: -1.5734375, halfW: 1.25, xWest: 14, xEast: 53.45 };
  const edge = FLOAT.z + FLOAT.halfW; // the seaward edge
  const piles = [FLOAT.xWest + 0.5, FLOAT.xWest + 12.5, FLOAT.xWest + 25, FLOAT.xEast - 4.2].map((x) => ({ x, z: edge + 0.24, r: 0.2 }));
  const WEST = -Math.PI / 2;
  // each aircraft: berth, half span, nose and tail from the reference point, and where the wing sits along the hull
  const planes: Record<string, { x: number; off: number; tip: number; nose: number; tail: number; wing: [number, number] }> = {
    m33: { x: 44, off: 3.7, tip: 4.99, nose: 4.13, tail: -4.13, wing: [-0.08, 2.04] },
    mc72: { x: 32.5, off: 2.3, tip: 4.73, nose: 4.12, tail: -4.13, wing: [0.01, 1.66] },
    s6b: { x: 21, off: 2.1, tip: 4.56, nose: 4.4, tail: -4.39, wing: [-0.27, 1.56] },
  };
  const berth = (id: string): { x: number; z: number; psi: number } => ({ x: planes[id].x, z: edge + planes[id].off, psi: WEST });
  type Seg = [number, number, number, number];
  // her outline in plan, as segments: the hull from tail to nose, and the wing's two edges tip to tip
  const outline = (id: string, p: { x: number; z: number; chi: number }): Seg[] => {
    const a = planes[id], fx = Math.sin(p.chi), fz = Math.cos(p.chi), lx = Math.cos(p.chi), lz = -Math.sin(p.chi);
    const at = (along: number, port: number): [number, number] => [p.x + fx * along + lx * port, p.z + fz * along + lz * port];
    const seg = (a0: [number, number], a1: [number, number]): Seg => [a0[0], a0[1], a1[0], a1[1]];
    return [seg(at(a.tail, 0), at(a.nose, 0)), seg(at(a.wing[0], -a.tip), at(a.wing[0], a.tip)), seg(at(a.wing[1], -a.tip), at(a.wing[1], a.tip))];
  };
  const pointSeg = (px: number, pz: number, s: Seg): number => { const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz; const t = l2 ? Math.max(0, Math.min(1, ((px - s[0]) * dx + (pz - s[1]) * dz) / l2)) : 0; return Math.hypot(px - s[0] - t * dx, pz - s[1] - t * dz); };
  const cross = (a: Seg, b: Seg): boolean => { const d = (x1: number, z1: number, x2: number, z2: number, x3: number, z3: number): number => (x2 - x1) * (z3 - z1) - (z2 - z1) * (x3 - x1); const d1 = d(b[0], b[1], b[2], b[3], a[0], a[1]), d2 = d(b[0], b[1], b[2], b[3], a[2], a[3]), d3 = d(a[0], a[1], a[2], a[3], b[0], b[1]), d4 = d(a[0], a[1], a[2], a[3], b[2], b[3]); return d1 * d2 < 0 && d3 * d4 < 0; };
  const segSeg = (a: Seg, b: Seg): number => (cross(a, b) ? 0 : Math.min(pointSeg(a[0], a[1], b), pointSeg(a[2], a[3], b), pointSeg(b[0], b[1], a), pointSeg(b[2], b[3], a)));
  const clearance = (id: string, p: { x: number; z: number; chi: number }): { pile: number; other: number } => {
    const o = outline(id, p);
    let pile = Infinity, other = Infinity;
    for (const s of o) for (const q of piles) pile = Math.min(pile, pointSeg(q.x, q.z, s) - q.r);
    for (const k of Object.keys(planes)) { if (k === id) continue; const b = berth(k); for (const s of o) for (const t of outline(k, { x: b.x, z: b.z, chi: b.psi })) other = Math.min(other, segSeg(s, t)); }
    return { pile, other };
  };
  const AIM = { x: 20, z: 330 };

  // ---- where the cast-off points her: into what wind there is, within the bay's mouth
  {
    const from = M.castEnd(berth('m33'));
    const head = (aim: { x: number; z: number }, w: { x: number; z: number }): number => { const dx = aim.x - from.x, dz = aim.z - from.z, d = Math.hypot(dx, dz); return -(w.x * dx + w.z * dz) / d; };
    const mid = { x: M.MOUTH.xMid, z: M.MOUTH.z };
    ok('in a calm she is pointed at the middle of the bay\'s mouth', M.castAim(from, { x: 0.3, z: 0.2 }).x === M.MOUTH.xMid);
    // Tidewater's own breeze: 7 m/s, the air moving east and a little out to sea
    const breeze = { x: 6.34, z: 2.96 }, a = M.castAim(from, breeze);
    ok('in Tidewater\'s usual breeze she is pointed at the western side of the mouth: a 3 m/s tail wind down the middle becomes about 1 m/s', a.x === M.MOUTH.xWest && head(mid, breeze) < -2.5 && head(a, breeze) > -1.3, { aimX: a.x, tailDownTheMiddle: +(-head(mid, breeze)).toFixed(1), tailAsPointed: +(-head(a, breeze)).toFixed(1) });
    // the bay's own breeze as the browser showed it (2026-12-08): 7 m/s off the land. No heading out of the bay is into it
    const off = { x: 2, z: 6.7 }, c = M.castAim(from, off);
    ok('in the bay\'s own breeze (off the land) she is pointed at the western side, which takes a little off a tail wind nothing can avoid', c.x === M.MOUTH.xWest && head(c, off) > head(mid, off) && head(c, off) < -4, { aimX: c.x, tailDownTheMiddle: +(-head(mid, off)).toFixed(1), tailAsPointed: +(-head(c, off)).toFixed(1) });
    const onshore = { x: 0, z: -6 }, b = M.castAim(from, onshore);
    ok('with the wind blowing straight in from the sea, down the middle is already into it', Math.abs(b.x - from.x) <= 20 && head(b, onshore) > 5.9, { aimX: b.x });
    const east = M.castAim(from, { x: -7, z: 0 });
    ok('and with the air moving west she is pointed at the eastern side', east.x === M.MOUTH.xEast);
  }
  for (const id of Object.keys(planes)) {
    const b = berth(id);
    // at rest, as Keel moored them
    const rest = clearance(id, { x: b.x, z: b.z, chi: b.psi });
    ok(`${id}: lying at her berth she is clear of the piles and her neighbours`, rest.pile > 0.3 && rest.other > 1, { pileM: +rest.pile.toFixed(2), neighbourM: +rest.other.toFixed(2) });
    // the cast-off, every 20th of a second
    let pile = Infinity, other = Infinity, maxStep = 0, last = M.castPose(b, 0, AIM), turned = 0;
    for (const aim of [AIM, { x: M.MOUTH.xWest, z: M.MOUTH.z }, { x: M.MOUTH.xEast, z: M.MOUTH.z }]) for (let t = 0; t <= M.CAST.seconds + 1e-9; t += 0.05) {
      const p = M.castPose(b, t, aim);
      const c = clearance(id, p);
      pile = Math.min(pile, c.pile); other = Math.min(other, c.other);
      maxStep = Math.max(maxStep, Math.hypot(p.x - last.x, p.z - last.z) / 0.05);
      if (aim === AIM) turned = p.chi - b.psi;
      last = t + 0.05 > M.CAST.seconds ? M.castPose(b, 0, AIM) : { ...p };
    }
    ok(`${id}: through the whole cast-off, wherever in the mouth she is pointed, no part of her comes within 0.3 m of a pile or 1 m of a neighbour`, pile > 0.3 && other > 1, { pileM: +pile.toFixed(2), neighbourM: +other.toFixed(2) });
    const end = M.castPose(b, M.CAST.seconds, AIM);
    const lane = Math.atan2(AIM.x - end.x, AIM.z - end.z);
    ok(`${id}: she is let go ${M.CAST.out} m off the float, bows on the bay's mouth, having swung left about a quarter turn`, Math.abs(end.z - b.z - M.CAST.out) < 0.01 && Math.abs(end.chi - lane) < 1e-6 && turned > 1.3 && turned < 1.8, { z: +end.z.toFixed(1), chiDeg: +(end.chi * 57.3).toFixed(1), turnedDeg: +(turned * 57.3).toFixed(0) });
    ok(`${id}: the launch never moves her faster than a jog (under 4 m/s)`, maxStep < 4, +maxStep.toFixed(2));
    // walking home from where a sortie usually ends, and from awkward places
    for (const from of [{ x: b.x, z: b.z + 22, chi: Math.PI, what: 'bows on the float, 22 m off' }, { x: b.x - 25, z: b.z + 14, chi: 1.2, what: 'west of her berth, bows east' }, { x: b.x + 18, z: b.z + 30, chi: -2.4, what: 'east and further out' }, { x: b.x + 1, z: b.z + 3, chi: WEST + 0.1, what: 'almost alongside already' }]) {
      const p = { x: from.x, z: from.z, chi: from.chi }, w = { leg: 0 };
      let t = 0, arrived = false, pile2 = Infinity, other2 = Infinity;
      while (t < 240 && !arrived) { arrived = M.walkHomeStep(p, w, b, 1 / 60).arrived; const c = clearance(id, p); pile2 = Math.min(pile2, c.pile); other2 = Math.min(other2, c.other); t += 1 / 60; }
      ok(`${id}: walked home (${from.what}): on her berth in under two minutes, clear all the way`, arrived && t < 120 && pile2 > 0.3 && other2 > 1 && p.x === b.x && p.z === b.z && p.chi === b.psi, { seconds: +t.toFixed(0), pileM: +pile2.toFixed(2), neighbourM: +other2.toFixed(2) });
    }
  }
}

done();
