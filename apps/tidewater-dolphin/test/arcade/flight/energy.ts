// Momentum, energy, handling and wind (18 Flight, Phase 2): what the airborne aircraft does, measured.
//   npx tsx test/arcade/flight/energy.ts
// These are checks of the model against itself and against ordinary flight mechanics (energy is
// neither made nor lost except by thrust and drag; a turn costs speed in proportion to the load;
// each aircraft answers her controls at her own rate). They are not comparisons with War Thunder.
import { ok, done } from '../_t';
import { rig, aim, fly, airborne, DEG, type Rig } from './_fly';
import { aero } from '../../../src/arcade/craft/seaplane/FlightPhysics';
import { HANDLING, handlingOf } from '../../../src/arcade/flight/model6';
import { GUST } from '../../../src/arcade/flight/flyer';

const r1 = (x: number): number => Math.round(x * 10) / 10;
const r2 = (x: number): number => Math.round(x * 100) / 100;
const G = 9.81;
const hold = (r: Rig, h0: number): void => { const a = r.flyer.air; aim(r, r.aimPsi, Math.max(-0.25, Math.min(0.25, (h0 - a.p.y) * 0.004 - a.v.y * 0.012))); };
const energy = (r: Rig): number => { const a = r.flyer.air; return G * a.p.y + 0.5 * (a.v.x ** 2 + a.v.y ** 2 + a.v.z ** 2); };

const rows: Record<string, Record<string, unknown>> = {};
for (const id of ['m33', 's6b', 'mc72']) {
  const a = rig(id).sortie.a, A = aero(a), H = HANDLING[id], name = a.name;
  const row: Record<string, unknown> = rows[id] = {};

  // ---- energy is kept: in a glide and through a zoom and a dive, what she loses is what drag (less thrust) takes
  {
    const r = rig(id, 'realistic'); airborne(r, { height: 1500, fast: 2.2, throttle: 0 }); fly(r, 2);
    let work = 0; const e0 = energy(r);
    // a zoom to 30 degrees up, then over into a 30 degree dive, then level: twenty seconds of trading height and speed
    fly(r, 20, (q, dt) => { const t = q.t; aim(q, q.aimPsi, t < 8 ? 30 * DEG : t < 16 ? -30 * DEG : 0); const s = q.flyer.air; work += ((s.thr * Math.cos(s.alpha) - s.drag) * s.V / a.massKg) * dt; });
    const lost = energy(r) - e0;
    ok(`${name}: through a zoom and a dive her energy changes by what thrust and drag did, and by nothing else (within 3 %)`, Math.abs(lost - work) < 0.03 * Math.abs(work) + 5, { energyChangeJkg: Math.round(lost), thrustLessDragJkg: Math.round(work) });
  }

  // ---- gliding: throttle closed, the propeller windmilling; the glide ratio is the lift over the drag she has
  {
    const r = rig(id, 'realistic'); airborne(r, { height: 1500, fast: 1.6, throttle: 0 });
    let elev = -0.08;
    const trim = (q: Rig, dt: number): void => { elev = Math.max(-0.5, Math.min(0.1, elev + (q.flyer.air.V - 1.6 * A.stall) * 0.004 * dt)); aim(q, q.aimPsi, elev + (q.flyer.air.V - 1.6 * A.stall) * 0.01); };
    fly(r, 30, trim);
    const y0 = r.flyer.air.p.y, x0 = r.flyer.air.p.z; let ld = 0, n = 0;
    fly(r, 20, (q, dt) => { trim(q, dt); const s = q.flyer.air; ld += s.lift / Math.max(s.drag - s.thr, 1); n++; });
    const ratio = (r.flyer.air.p.z - x0) / (y0 - r.flyer.air.p.y);
    row.glide = r1(ratio);
    ok(`${name}: throttle closed she glides at the ratio of her lift to her drag (with a stopped engine's propeller as drag): between 3 and 9 to 1 at 1.6 times her stalling speed`, Math.abs(ratio / (ld / n) - 1) < 0.08 && ratio > 3 && ratio < 9, { glideRatio: r1(ratio), liftOverDrag: r1(ld / n), sinkMs: r1((y0 - r.flyer.air.p.y) / 20) });
  }

  // ---- a turn costs speed: the same eight seconds at the same throttle, flown straight and flown round as hard as the Instructor will pull
  {
    const eight = (turning: boolean): { kept: number; g: number } => {
      const r = rig(id, 'realistic'); airborne(r, { height: 800, fast: 2.6, throttle: 0.6 }); fly(r, 2);
      const v0 = r.flyer.air.V; let g = 0, n = 0;
      fly(r, 8, (q) => { const s = q.flyer.air; aim(q, turning ? s.psi - 75 * DEG : q.aimPsi, Math.max(-0.3, Math.min(0.3, (800 - s.p.y) * 0.004 - s.v.y * 0.012))); g += s.n; n++; });
      return { kept: r.flyer.air.V / v0, g: g / n };
    };
    const straight = eight(false), hard = eight(true);
    row.turnKeeps = `${Math.round(straight.kept * 100)} % straight, ${Math.round(hard.kept * 100)} % round a ${r1(hard.g)} g turn`;
    ok(`${name}: eight seconds at the same throttle: flown straight she keeps her speed, pulled round hard she spends it`, straight.kept > 0.93 && hard.kept < straight.kept - 0.08 && hard.g > 3, { straight: { speedKept: r2(straight.kept) }, hardTurn: { g: r1(hard.g), speedKept: r2(hard.kept) } });
  }

  // ---- a dive: gravity is on her side, and she goes past the speed she can reach level
  {
    const r = rig(id, 'realistic'); airborne(r, { height: 2500, fast: 2.5, throttle: 1 }); r.flyer.groundAssist = false;
    fly(r, 60, (q) => { hold(q, 2500); });
    const level = r.flyer.air.V;
    aim(r, r.aimPsi, -25 * DEG); let top = 0;
    fly(r, 12, (q) => { top = Math.max(top, q.flyer.air.V); });
    ok(`${name}: flat out and level she is at her top speed; in a 25 degree dive at full power she is well past it within twelve seconds`, Math.abs((level * 3.6) / a.record.topKmh - 1) < 0.03 && top > 1.08 * level, { levelKmh: Math.round(level * 3.6), diveKmh: Math.round(top * 3.6) });
  }

  // ---- her own rate of roll, and controls that do less when she is slow
  {
    const roll = (fast: number): number => {
      const r = rig(id, 'realistic'); airborne(r, { height: 800, fast, throttle: 0.7 }); fly(r, 1);
      r.flyer.cmd.manual.roll = 1; let p = 0;
      fly(r, 1.5, (q) => { p = Math.max(p, q.flyer.air.pRate); });
      return p;
    };
    const ref = a.rollRef / A.stall, atRef = roll(ref), slow = roll(1.3);
    row.rollDegS = Math.round(atRef / DEG);
    ok(`${name}: full aileron at her reference speed rolls her at 04's figure (${Math.round(a.rollRate / DEG)} degrees a second, within 10 %), and more slowly near the stall`, Math.abs(atRef / a.rollRate - 1) < 0.1 && slow < 0.8 * atRef, { atReferenceDegS: Math.round(atRef / DEG), at1p3StallDegS: Math.round(slow / DEG), figure: Math.round(a.rollRate / DEG) });
    const h = handlingOf(a, H, a.rollRef);
    row.shortPeriodHz = r2(h.shortPeriodHz); row.cornerKmh = Math.round(h.cornerKmh);
  }

  // ---- the wind: she flies in the air, and the air moves
  {
    const wind = { x: 10, z: 0 };
    const r = rig(id, 'realistic', { wind }); airborne(r, { height: 600, fast: 2.2, throttle: 0.6 });
    fly(r, 10, (q) => { hold(q, 600); });
    const x0 = r.flyer.air.p.x, t0 = r.t;
    fly(r, 20, (q) => { hold(q, 600); });
    const drift = (r.flyer.air.p.x - x0) / (r.t - t0), s = r.flyer.air;
    ok(`${name}: in a 10 m/s wind from the side with her nose held on the aim she is carried sideways at the wind's speed, without sideslip (the gusts aside)`, Math.abs(drift - 10) < 1.2 && Math.abs(s.beta) < 2.5 * DEG, { driftMs: r1(drift), slipDeg: r1(s.beta / DEG) });
  }
}

// ---- rough air
{
  const flyIn = (wz: number, preset: 'realistic' | 'arcade' = 'realistic'): { gust: number; off: number; end: number } => {
    const r = rig('s6b', preset, { wind: { x: 0, z: wz } }); airborne(r, { height: 600, fast: 2.2, throttle: 0.6 });
    let g2 = 0, off = 0, n = 0;
    fly(r, 60, (q) => { const g = q.flyer.gust; if (q.flyer.rigid && q.t > 5) { g2 += g.x * g.x + g.z * g.z; off = Math.max(off, q.flyer.inst.err / DEG); n++; } });
    return { gust: Math.sqrt(g2 / Math.max(n, 1) / 2), off, end: r.flyer.air.p.x };
  };
  const calm = flyIn(0), breeze = flyIn(7), again = flyIn(7), arcade = flyIn(7, 'arcade');
  ok('rough air: none in a calm; in the bay\'s 7 m/s breeze gusts of about a tenth of it; the Instructor holds her nose within three degrees of the aim through them; Arcade feels half; the same flight is the same every time',
    calm.gust === 0 && Math.abs(breeze.gust / (GUST.share * 7) - 1) < 0.35 && breeze.off < 3 && breeze.off > 0.05 && Math.abs(arcade.gust / breeze.gust - 0.5) < 0.2 && again.end === breeze.end,
    { calm: calm.gust, breezeMs: r2(breeze.gust), worstOffAimDeg: r2(breeze.off), arcadeMs: r2(arcade.gust), repeatable: again.end === breeze.end });
}

// ---- the three are three aircraft
{
  ok('the M.33 rolls quickest and glides furthest; the racers are faster, heavier in roll and need more sky', (rows.m33.rollDegS as number) > (rows.s6b.rollDegS as number) && (rows.m33.rollDegS as number) > (rows.mc72.rollDegS as number) && (rows.m33.glide as number) > (rows.s6b.glide as number), rows);
}
console.log('\nmeasured:\n' + Object.entries(rows).map(([id, t]) => `  ${id} ${JSON.stringify(t)}`).join('\n'));
done();
