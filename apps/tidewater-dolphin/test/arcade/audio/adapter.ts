// What the sound reads of a craft, through the kernel's contract. The first in-game sortie (2026-12-20)
// found that the adapter handed Craft.velocity() a plain { x, y, z }: every real craft answers with
// out.set(x, y, z), so the first frame aboard threw inside the craft. These hold the contract from both sides.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ok, done } from '../_t';
import { CAMERA_CUT_MPS, craftNow, FRAMING_BLEND_M, listenerVelocity, newListenerMotion, scratchVector, type CraftRead } from '../../../src/arcade/audio/adapter';
import { dopplerRate } from '../../../src/arcade/audio/acoustics';
import { OWN_CRAFT_HOLD_M } from '../../../src/arcade/audio/mix';
import { flyTelemetry, makeRig } from './_rig';
import type { Vec3Like } from '../../../src/arcade/kernel/craft';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'src', 'arcade');

// a craft that answers the way the real ones do (craft/seaplane/Seaplane.js: `return out.set( fx * s.v, 0, fz * s.v )`)
const s = { x: 120, z: -40, chi: Math.PI / 2, v: 30 };
const craft: CraftRead = {
  id: 'm33', kind: 'fly',
  pose: () => ({ x: s.x, y: 1.2, z: s.z, psi: s.chi }),
  velocity: (out: Vec3Like) => out.set(Math.sin(s.chi) * s.v, 0, Math.cos(s.chi) * s.v),
  telemetry: () => ({ rev: 0.6, power: 0.8, mode: 'water' }),
};
const tmp = scratchVector();
let threw = '';
let now = null as ReturnType<typeof craftNow> | null;
try { now = craftNow(craft, tmp); } catch (e) { threw = String(e); }
ok('a craft that answers velocity() with out.set(), as every real one does, is read without a throw', threw === '' && now !== null, threw || null);
ok('and read right: where she is, how she moves, her own telemetry', !!now && now.id === 'm33' && now.kind === 'fly' && now.pos.x === 120 && now.pos.y === 1.2 && now.pos.z === -40 && Math.abs(now.vel.x - 30) < 1e-9 && Math.abs(now.vel.z) < 1e-9 && now.t.rev === 0.6, now);
ok('the vector sound hands over is one a craft can set, and set() gives it back', tmp.set(1, 2, 3) === tmp && tmp.x === 1 && tmp.y === 2 && tmp.z === 3);
const bare = craftNow({ id: 'skiff', kind: 'row', pose: () => ({ x: 0, y: 0, z: 0, psi: 0 }), velocity: (out: Vec3Like) => out.set(NaN, 0, 2) }, tmp);
ok('a craft with no telemetry reads as an empty one, and a number that is not a number as 0', Object.keys(bare.t).length === 0 && bare.vel.x === 0 && bare.vel.z === 2);

// every craft in the tree: what its velocity(out) calls on `out` is something the handed vector has
const files: string[] = [];
const walk = (dir: string): void => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|js)$/.test(f)) files.push(p); } };
for (const d of ['craft', 'director', 'world']) { try { walk(join(SRC, d)); } catch { /* not on this branch */ } }
const has = new Set(Object.keys(tmp));
const calls: Record<string, string[]> = {};
for (const f of files) {
  const text = readFileSync(f, 'utf8');
  const at = text.search(/\bvelocity\s*\(\s*out\b/);
  if (at < 0) continue;
  // the method's own body: from its opening brace to the brace that closes it
  let i = text.indexOf('{', at), depth = 0, end = i;
  const arrow = text.slice(at, i).includes('=>') || !/\)\s*(:\s*[\w<>[\] |]+)?\s*$/.test(text.slice(at, i).trimEnd());
  if (arrow || i < 0) { end = text.indexOf('\n', at); i = at; } else { for (let k = i; k < text.length; k++) { if (text[k] === '{') depth++; else if (text[k] === '}') { depth--; if (depth === 0) { end = k; break; } } } }
  const used = [...text.slice(i, end).matchAll(/\bout\.(\w+)/g)].map((m) => m[1]);
  calls[f.slice(SRC.length + 1)] = [...new Set(used)];
}
const missing = Object.entries(calls).filter(([, used]) => used.some((u) => !has.has(u)));
ok('every craft\'s velocity(out) in the tree uses only what that vector has (x, y, z, set)', Object.keys(calls).length >= 2 && missing.length === 0, missing.length ? missing : Object.keys(calls).length + ' craft');

// the game's adapter goes through this and has no loose craft type of its own
const mod = readFileSync(join(SRC, 'audio', 'module.ts'), 'utf8');
ok('the game\'s adapter reads a craft only through craftNow()', mod.includes('craftNow(c, tmp)') && !/\.velocity\(/.test(mod) && !mod.includes('interface CraftLike'));
ok('a fault of sound\'s own is caught in the frame and in an event, counted, and reported in its state', /try \{ frameOf\(dt, at\); faultRun = 0; \} catch/.test(mod) && /catch \(err\) \{ fault\(`event \$\{type\}`, err\); \}/.test(mod) && mod.includes('phase, faults,'));

// ------------------------------------------------------------------ how the listener moves (2026-12-23)
// Found in a flight played in the game (18's own script, the red M.33: flight-long-sound-rec-b on the trial of
// 2026-12-23): the pilot looks back over the tail and forward again, the camera goes round the aircraft 14 m off in a
// third of a second, and the sound's tape has the listener at 170 m/s beside an aircraft doing 59. Her own engine's
// loops played a fourth flat for a quarter of a second, twice. The path below is the camera's place against the
// aircraft as that tape has it (seconds from the first frame; metres east, up, south of her).
const cents = (r: number): number => 1200 * Math.log2(r);
const SWING: [number, number, number, number][] = [
  [0, 5.35, 3.33, -13.21], [0.067, 7.35, 3.33, -12.21], [0.133, 13.93, 3.23, -3.68], [0.183, 13.63, 3.08, 5.25], [0.233, 9.26, 2.95, 11.55],
  [0.3, 2.65, 2.86, 14.68], [0.35, -0.83, 2.83, 14.93], [0.417, -3.48, 2.81, 14.57], [0.483, -4.7, 2.81, 14.21], [0.533, -5.14, 2.81, 14.07], [0.6, -5.41, 2.81, 13.96],
];
const relAt = (time: number): { x: number; y: number; z: number } => {
  if (time <= 0) return { x: SWING[0][1], y: SWING[0][2], z: SWING[0][3] };
  for (let i = 1; i < SWING.length; i++) if (time <= SWING[i][0]) { const a = SWING[i - 1], b = SWING[i], q = (time - a[0]) / (b[0] - a[0]); return { x: a[1] + (b[1] - a[1]) * q, y: a[2] + (b[2] - a[2]) * q, z: a[3] + (b[3] - a[3]) * q }; }
  const e = SWING[SWING.length - 1]; return { x: e[1], y: e[2], z: e[3] };
};
const FLY = { x: -18.9, y: -0.43, z: 56.0 }; // how she was flying then (59 m/s)
/** fly her for `from`..`to` seconds with the camera where `rel(t)` puts it; each frame's shift of her own sound, the camera's movement alone (`alone`) or as the game now has it */
function shifts(rel: (time: number) => { x: number; y: number; z: number }, alone: boolean, from: number, to: number, dtOf: (i: number) => number = () => 1 / 60, vel = FLY): number[] {
  const m = newListenerMotion(), v = { x: 0, y: 0, z: 0 }, pos = { x: 0, y: 30, z: 0 }, out: number[] = [];
  let time = from;
  for (let i = 0; time <= to; i++) {
    const dt = dtOf(i);
    pos.x += vel.x * dt; pos.y += vel.y * dt; pos.z += vel.z * dt; time += dt;
    const r = rel(time), at = { x: pos.x + r.x, y: pos.y + r.y, z: pos.z + r.z };
    listenerVelocity(m, at, dt, alone ? null : { pos, vel }, v);
    if (time >= 0) out.push(dopplerRate(pos, vel, at, v));
  }
  return out;
}
{
  const steady = shifts(() => relAt(0), false, -2, 3);
  ok('the camera behind the craft in hand, following her: the listener travels with her, at her own velocity exactly, and her own sound is under no shift at all', steady.every((r) => r === 1), { frames: steady.length });
  const was = shifts(relAt, true, -2, 1.2), now = shifts(relAt, false, -2, 1.2);
  ok('THE CAMERA GOING ROUND HER (the pilot looking back and forward again, as in the flight of 2026-12-23): by the camera\'s own movement, which is what the sound went by until then, her engine would be bent more than a major third flat; with the listener travelling with her it is under no shift at any frame', cents(Math.min(...was)) < -400 && now.every((r) => r === 1), { byTheCamerasMovementCents: Math.round(cents(Math.min(...was))), nowCents: [Math.round(cents(Math.min(...now))), Math.round(cents(Math.max(...now)))] });
  // a change of view at speed: the camera is in the cockpit, then 37 m behind her in one frame (a cut), and back
  const fast = { x: 0, y: 0, z: -150 }; // 540 km/h
  const view = (time: number): { x: number; y: number; z: number } => (time < 0.5 || time >= 1.5 ? { x: 0, y: 0.6, z: 0.4 } : { x: 0, y: 6, z: 37 });
  const cutWas = shifts(view, true, -2, 2.5, () => 1 / 60, fast), cutNow = shifts(view, false, -2, 2.5, () => 1 / 60, fast);
  ok('A CHANGE OF VIEW AT SPEED (the camera cut from the cockpit to 37 m behind her at 540 km/h, and back): answering the cut by calling the listener still, as before, left her flying away from a still listener for the next few frames (a third flat and more); now the cut does not reach the pitch at all', cents(Math.min(...cutWas)) < -300 && cutNow.every((r) => r === 1), { byTheCamerasMovementCents: Math.round(cents(Math.min(...cutWas))), nowCents: [Math.round(cents(Math.min(...cutNow))), Math.round(cents(Math.max(...cutNow)))] });
  // a frame that took four times as long as the game's clock says (a hitch): the camera has covered four frames' ground in one
  const uneven = (alone: boolean): number[] => {
    const m = newListenerMotion(), v = { x: 0, y: 0, z: 0 }, pos = { x: 0, y: 30, z: 0 }, out: number[] = [];
    for (let i = 0; i < 300; i++) {
      const moved = i === 200 ? 4 / 60 : 1 / 60, dt = 1 / 60; // frame 200: four frames of ground, one frame of clock
      pos.x += FLY.x * moved; pos.y += FLY.y * moved; pos.z += FLY.z * moved;
      const r = relAt(0), at = { x: pos.x + r.x, y: pos.y + r.y, z: pos.z + r.z };
      listenerVelocity(m, at, dt, alone ? null : { pos, vel: FLY }, v);
      if (i > 120) out.push(dopplerRate(pos, FLY, at, v));
    }
    return out;
  };
  const hWas = uneven(true), hNow = uneven(false);
  ok('A FRAME THAT COVERS FOUR FRAMES OF GROUND (a hitch): by the camera\'s own movement the listener seems to leap ahead and her pitch is bent; travelling with her it is not', Math.max(...hWas.map((r) => Math.abs(cents(r)))) > 50 && hNow.every((r) => r === 1), { byTheCamerasMovementCents: Math.round(Math.max(...hWas.map((r) => Math.abs(cents(r))))), now: 0 });
}
{
  // far from her, the camera is a place to listen from, and a pass is a pass: nothing of that is changed
  const m = newListenerMotion(), v = { x: 9, y: 9, z: 9 };
  const still = { x: 0, y: 2, z: 0 };
  const passing = { pos: { x: -300, y: 30, z: -71 }, vel: { x: 150, y: 0, z: 0 } };
  listenerVelocity(m, still, 1 / 60, passing, v); listenerVelocity(m, still, 1 / 60, passing, v);
  const far = dopplerRate(passing.pos, passing.vel, still, v);
  ok(`a still camera far from the craft (beyond the ${OWN_CRAFT_HOLD_M} m inside which it is framing her, and the ${FRAMING_BLEND_M} m after) is a still listener: she passes with the whole of her shift (c / (c - v) along the line to the listener)`, v.x === 0 && v.y === 0 && v.z === 0 && Math.abs(far - 343 / (343 - 150 * (300 / Math.hypot(300, 28, 71)))) < 1e-9, { shift: far });
  // between the two there is no step: the share of the camera's own movement rises evenly from the held distance
  const share = (d: number): number => { const mm = newListenerMotion(), vv = { x: 0, y: 0, z: 0 }; listenerVelocity(mm, { x: 0, y: 0, z: 0 }, 1 / 60, { pos: { x: d, y: 0, z: 0 }, vel: { x: 100, y: 0, z: 0 } }, vv); return 1 - vv.x / 100; };
  const ramp = [0, 30, OWN_CRAFT_HOLD_M, OWN_CRAFT_HOLD_M + FRAMING_BLEND_M / 3, OWN_CRAFT_HOLD_M + (2 * FRAMING_BLEND_M) / 3, OWN_CRAFT_HOLD_M + FRAMING_BLEND_M, 500].map(share);
  ok('from her own velocity to the camera\'s own movement there is no step: wholly hers out to the held distance, then evenly the camera\'s over the blend, wholly the camera\'s beyond', ramp[0] === 0 && ramp[1] === 0 && ramp[2] === 0 && Math.abs(ramp[3] - 1 / 3) < 1e-9 && Math.abs(ramp[4] - 2 / 3) < 1e-9 && ramp[5] === 1 && ramp[6] === 1, ramp);
  // with no craft in hand (swimming): the camera's own movement, smoothed, and a cut is not a movement: as it was
  const sm = newListenerMotion(), sv = { x: 0, y: 0, z: 0 };
  for (let i = 0; i <= 60; i++) listenerVelocity(sm, { x: i * (6 / 60), y: -2, z: 0 }, 1 / 60, null, sv);
  const swimming = sv.x;
  listenerVelocity(sm, { x: 500, y: -2, z: 0 }, 1 / 60, null, sv);
  const afterCut = { ...sv };
  listenerVelocity(sm, { x: 500 + 6 / 60, y: -2, z: 0 }, 1 / 60, null, sv);
  ok(`with no craft in hand the listener moves as the camera does (6 m/s, within a tenth after a second), and a camera that covers ground faster than ${CAMERA_CUT_MPS} m/s between two frames has been cut, not moved: the listener is still in that frame and takes up the camera's movement again after it`, Math.abs(swimming - 6) < 0.1 && afterCut.x === 0 && afterCut.y === 0 && afterCut.z === 0 && sv.x > 0.5 && sv.x < 6, { swimming, afterCut: afterCut.x, next: sv.x });
}
{
  // and through the driver itself: the M.33 flying, heard from outside, the camera going round her as it did in the game
  const f = await makeRig();
  f.step(0.5);
  f.world.craft = { id: 'm33', kind: 'fly', t: flyTelemetry({ engine: false, rev: 0 }), pos: { x: 0, y: 0.5, z: -14 }, vel: { x: 0, y: 0, z: 0 } };
  f.emit('craft:board', { craft: 'm33', kind: 'fly', name: 'Macchi M.33' });
  await new Promise((r) => setTimeout(r, 0));
  f.step(1);
  f.emit('craft:engine', { craft: 'm33', state: 'on' });
  f.world.craft.t = flyTelemetry({ engine: true, rev: 0.6, power: 0.5, load: 0.4, mode: 'air', kmh: 212, view: 'chase', airKmh: 212 });
  const heard = (alone: boolean): number[] => {
    const m = newListenerMotion(), v = { x: 0, y: 0, z: 0 }, pos = { x: 0, y: 30, z: 0 }, out: number[] = [];
    for (let time = -2; time <= 1.2; time += 1 / 60) {
      pos.x += FLY.x / 60; pos.y += FLY.y / 60; pos.z += FLY.z / 60;
      const r = relAt(time), at = { x: pos.x + r.x, y: pos.y + r.y, z: pos.z + r.z };
      f.world.craft!.pos = { ...pos }; f.world.craft!.vel = { ...FLY };
      listenerVelocity(m, at, 1 / 60, alone ? null : f.world.craft, v);
      f.listener = { ...f.listener, ...at, vx: v.x, vy: v.y, vz: v.z };
      f.step(1 / 60);
      if (time >= 0) out.push(Number((f.audio.parts.seaplane.state() as Record<string, unknown>).doppler));
    }
    return out;
  };
  const was = heard(true), now = heard(false);
  ok('THROUGH THE DRIVER, the M.33 flying and heard from outside: by the camera\'s own movement her engine\'s loops are played as much as a fifth slow while the camera goes round her (what the flight of 2026-12-23 did); with the listener travelling with her they are played at her engine\'s own speed throughout', Math.min(...was) < 0.82 && now.every((r) => r === 1), { byTheCamerasMovement: Math.min(...was), now: [Math.min(...now), Math.max(...now)] });
}
// the game's module goes by this and by nothing of its own
ok('the game\'s module takes the listener\'s velocity from listenerVelocity(), given the craft in hand as the driver has her', /listenerVelocity\(motion, at, dt, world\.craft\(\), vel\)/.test(mod) && !/vel\.x \+= \(dx \/ dt/.test(mod));

done();
