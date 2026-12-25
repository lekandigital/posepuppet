// The monarch's route in the finished bay with no page: the island's own terrain, the plants round the lighthouse
// and 08 Bay's 19 flowering plants (data/bay-headland.json), the game's air and flight core, the butterfly's own
// reading of the air near the ground, its manner of coming down and its perches; flown by the player that flies the
// same route in a real page (tools/playtest/policies/bird-bay-player.mjs: one rule, imported by both).
//
// What is the game's here and what is a copy of it: the air, the near-ground air, the tower's wind shadow, the plants'
// shelter, the flight, the reader of the keys, the aim, the manner, the perches and what "within its aim" means are
// the game's own code. The order of a frame, the take-off's push, the touch of the ground and the settling are
// written again here after butterfly/Butterfly.ts (which needs a model and cannot run without a page), and the moods'
// wind and sun are figures (08's record of its five moods; the sun's height is the game's rule on an hour).
import { readFileSync } from 'node:fs';
import { TerrainData } from '../../../vendor/tidewater/src/world/TerrainData.js';
import { Air } from '../../../src/arcade/craft/bird/core/air';
import { flightStep } from '../../../src/arcade/craft/bird/core/flight';
import { IntentReader } from '../../../src/arcade/craft/bird/core/intent';
import { aimOfHeading, moveAim, newAim, seedAim, steerToAim } from '../../../src/arcade/craft/bird/core/aim';
import { newFlight, seeded, stillAir, type AirSample, type Intent } from '../../../src/arcade/craft/bird/core/types';
import { MONARCH } from '../../../src/arcade/craft/bird/butterfly/species';
import { Plants, type PlantRecord } from '../../../src/arcade/craft/bird/butterfly/plants';
import { Perches, type Perch } from '../../../src/arcade/craft/bird/butterfly/flowers';
import { HOUSE_BOX, axisOf, houseCorners, insideWalls, lighthouseHome, towerShadow, type Placed } from '../../../src/arcade/craft/bird/butterfly/lighthouse';
import { bankLee, nearGround } from '../../../src/arcade/craft/bird/butterfly/nearAir';
import { manner } from '../../../src/arcade/craft/bird/butterfly/manner';
import { guide } from '../../../src/arcade/craft/bird/butterfly/guide';
import { CLEAR_M, KEY_NOSE_UP, LIFT_OFF_S, STRONG_BREEZE, driftStep, steadyNose, touchGround } from '../../../src/arcade/craft/bird/butterfly/Butterfly';
// @ts-expect-error (a plain module of the playtest tools: no types of its own)
import { bayPlayer } from '../../../../../tools/playtest/policies/bird-bay-player.mjs';

export interface Headland {
  from: string; lighthouse: Placed;
  bayFlowers: { heliconias: number[][]; strelitzias: number[][] };
  near: Record<string, number[][]>;
}
export const HEADLAND = JSON.parse(readFileSync(new URL('./data/bay-headland.json', import.meta.url), 'utf8')) as Headland;
const LEGACY = JSON.parse(readFileSync(new URL('./data/legacy-air.json', import.meta.url), 'utf8')) as { thermals: { id: number; x: number; z: number; radius: number; strength: number; top: number }[] };
const T = new TerrainData() as { heightAt(x: number, z: number): number };
export const ground = (x: number, z: number): number => T.heightAt(x, z);

/** 08 Bay's moods as its record gives them (docs/arcade/08-bay.md on game/08-bay, .local/firstflight/*.json): the
 *  hour, and the wind of the day at ten metres. `sun`: the game's own rule on the sun's height (clamp(sunDir.y × 1.3)),
 *  as the page gave it in the merged build on 2026-12-22 (noon 1, haze 0.85, evening 0.24, night 0), and the wind
 *  as the page gave it ((6.34, 2.96) on a breezy day, half that on a calm one). `moonbreeze`: a calendar night with the
 *  day's breeze still blowing, which 02's calendar can give. */
export const MOODS: Record<string, { wind: { x: number; z: number }; sun: number; what: string }> = {
  noon: { wind: { x: 3.17, z: 1.48 }, sun: 1.0, what: 'calm noon (12.6 h, 3.5 m/s)' },
  haze: { wind: { x: 6.34, z: 2.96 }, sun: 0.85, what: 'sunny haze (15.2 h, 7 m/s)' },
  evening: { wind: { x: 6.34, z: 2.96 }, sun: 0.24, what: 'evening (17.4 h, 7 m/s)' },
  moonlit: { wind: { x: 3.17, z: 1.48 }, sun: 0, what: 'moonlit, calm (21.6 h, 3.5 m/s)' },
  moonbreeze: { wind: { x: 6.34, z: 2.96 }, sun: 0, what: 'moonlit, breezy (21.6 h, 7 m/s)' },
};

const L = HEADLAND.lighthouse;
export const AXIS = axisOf(L);
const recs: Record<string, PlantRecord[]> = {};
for (const [k, v] of Object.entries(HEADLAND.near)) recs[k] = v.map((p) => ({ x: p[0], y: p[1], z: p[2], s: p[3] }));
const flowersOf = (a: number[][]) => a.map((p) => ({ x: p[0], y: p[1], z: p[2], s: p[3], yaw: p[4] }));
export const PLANTS = new Plants(recs);
const NO_PLANTS = new Plants({});
export const PERCHES = new Perches(flowersOf(HEADLAND.bayFlowers.heliconias), flowersOf(HEADLAND.bayFlowers.strelitzias));
const HOME = lighthouseHome(PERCHES.all, L);
PERCHES.setExtras(HOME.rail);
export const HOME_PERCH = HOME.perch as Perch;
export const RAIL = HOME.rail as Perch[];
const FOOT = 0.012; // (how far its body sits over what its feet are on: the model's, a centimetre)

/** what of the new work is in the flight: all of it, unless a part is asked left out (the game as it was) */
export interface Parts { near?: boolean; tower?: boolean; bank?: boolean; plants?: boolean; manner?: boolean; noseUp?: boolean; crab?: boolean; /** false: a wall that holds it does not stop it correcting for the wind (as until 2026-12-25) */ wallHold?: boolean }
export const AS_IT_WAS: Parts = { near: false, tower: false, bank: false, manner: false, noseUp: false, crab: false };

/** the air of a mood as the butterfly meets it */
export function airOf(mood: string, seed: number, parts: Parts = {}) {
  const M = MOODS[mood], plants = parts.plants === false ? NO_PLANTS : PLANTS;
  const air = new Air({
    ground, wind: () => M.wind, sun: () => M.sun, thermals: LEGACY.thermals,
    shelter: (x: number, y: number, z: number, wx: number, wz: number) => {
      const lee = plants.shelter(x, y, z, wx, wz), can = plants.canopy(x, z, y - Math.max(ground(x, z), 0));
      const bank = parts.bank === false ? 0 : bankLee(ground, x, y, z, -wx, -wz);
      const tower = parts.tower === false ? 0 : towerShadow(L, x, y, z, wx, wz);
      return 1 - (1 - lee) * (1 - can) * (1 - bank) * (1 - tower);
    },
  }, { gustScaleM: MONARCH.gustScaleM, slopeScaleM: MONARCH.slopeScaleM, seed });
  return (x: number, y: number, z: number, t: number, out: AirSample): AirSample => {
    air.sample(x, y, z, t, out);
    if (parts.near !== false) nearGround(out, ground, x, y, z, M.wind, MONARCH.slopeScaleM);
    return out;
  };
}

interface Seen { t: number; x: number; y: number; z: number; psi: number; vx: number; vz: number; vy: number; agl: number; airspeed: number; breeze: number; sheltered: boolean; strong: boolean; reach: 'flower' | 'rail' | null; mode: string; on: string; aim: { yaw: number; pitch: number } | null; hint?: string | null; mark?: { x: number; y: number; z: number; label: string } | null }
export interface Sample { t: number; phase: string; mode: string; x: number; y: number; z: number; psi: number; agl: number; airspeed: number; wind: number; up: number; vy: number; keys: string; theta: number; open: number; beating: boolean; track: number; aimYaw: number | null }
export interface Flown {
  mood: string; ok: boolean; fail: string; flownAt: string;
  flower: { x: number; y: number; z: number; fromRailM: number; belowRailM: number; plant: string };
  /** seconds: from the beat off the rail to rest on the flower; from the beat off the flower to rest on the rail */
  toFlowerS: number | null; homeS: number | null; homeSide: number | null; landedOn: string | null; landedOffM: number | null;
  furthestFromTowerM: number; highestOverRailM: number; lowestAglM: number;
  /** settled anywhere it did not mean to, times it went round the tower again, touches of the ground with wings working */
  strays: number; rounds: number; touches: number;
  /** frames in which it was against the tower's or the house's wall */
  wallFrames: number;
  /** its first three seconds off the rail: how far out it was, the lowest it was below the rail */
  firstOutM: number; firstDropM: number;
  marks: Record<string, unknown>; track: Sample[];
}

/**
 * One flight of the route. `mouse`: by Mouse Aim, else by keys. `flower`: 'nearest' | 'lee' | 'auto'.
 * `every`, `lag`: how often the player looks and how old what they act on is (a person: 0.2 s, 0.25 s).
 */
export function flyBay(mood: string, o: { mouse?: boolean; flower?: string; knows?: 'route' | 'screen' | 'nothing' | 'guide'; /** begin on this place of the rail instead of the one it lives on (an experiment: 0..7) */ startSide?: number; seed?: number; parts?: Parts; every?: number; lag?: number; fps?: number; seconds?: number } = {}): Flown {
  const seed = o.seed ?? 7, parts = o.parts ?? {}, fps = o.fps ?? 60, dt = 1 / fps;
  const M = MOODS[mood], sample = airOf(mood, seed, parts), a = stillAir(), rand = seeded(seed), sp = MONARCH;
  const player = bayPlayer({ home: HOME_PERCH, rail: RAIL, axis: AXIS, flowers: PERCHES.all, wind: M.wind, ground, house: { corners: houseCorners(L), top: L.y + HOUSE_BOX.top * L.s } }, { mouse: !!o.mouse, flower: o.flower ?? 'nearest', knows: o.knows ?? 'route' });
  const F = player.F as Perch;
  const START = o.startSide === undefined ? HOME_PERCH : (RAIL.find((q) => q.plantIndex === o.startSide) ?? HOME_PERCH);
  const s = newFlight(START.x, START.y + FOOT, START.z, START.psi);
  let mode: 'perched' | 'takeoff' | 'air' | 'landing' = 'perched', perch: Perch | null = START, on = 'lighthouse', leftPerch: Perch | null = null;
  let aloft = 0, takeT = 0, perchT = 1, landT = 0, landDur = 0, target: Perch | null = null, vyS = 0, wetCool = 0;
  const reader = new IntentReader(), held = new Set<string>(), was = new Set<string>();
  const keys = { down: (c: string) => held.has(c), hit: (c: string) => held.has(c) && !was.has(c) };
  const aim = newAim(), drift = { x: 0, z: 0 }, pointer = { dx: 0, dy: 0, button: false };
  const every = Math.max(1, Math.round((o.every ?? 0.2) * fps)), lagN = Math.round((o.lag ?? 0.25) * fps);
  const seen: Seen[] = [], track: Sample[] = [];
  type Tap = { key: string; for: number } | null;
  let look = { phase: 'rest', keys: [] as string[], turn: null as Tap, nose: null as Tap, mouse: null as [number, number] | null, button: false, done: false, fail: '' };
  let turnOff = 0, noseOff = 0;
  const wayOut = { x: 0, y: 0, z: 0 }; let walls = 0, sinceWall = 9;
  let far = 0, top = -1e9, low = 1e9, touches = 0, firstOut = 0, firstDrop = 0, tLift = -1, landed: { on: string; off: number; perch: Perch } | null = null, homeSide: number | null = null;
  const groundPerch = (x: number, z: number): Perch => ({ x, y: Math.max(ground(x, z), 0), z, psi: s.psi, tilt: 0, on: 'ground', plant: 'ground', plantIndex: -1 } as unknown as Perch);
  const sit = (p: Perch) => { s.x = p.x; s.y = p.y + FOOT; s.z = p.z; s.psi = p.psi; s.vx = s.vy = s.vz = 0; s.beatsLeft = 0; };
  const N = fps * (o.seconds ?? 480);
  let t = 0;
  for (let i = 0; i < N && !look.done; i++) {
    t = i * dt;
    const gh = Math.max(ground(s.x, s.z), 0), agl = s.y - gh;
    // (what the read-out's rows say: the Breeze figure, "(sheltered)", "stronger than you", and the Flower or Rail row)
    const breeze = Math.hypot(a.x, a.z), sheltered = a.shelter > 0.3, reachP = mode === 'air' ? PERCHES.aimed(s.x, s.y, s.z, Math.sin(s.psi), Math.cos(s.psi), null) : null;
    const now: Seen = { t, x: s.x, y: s.y, z: s.z, psi: s.psi, vx: mode === 'air' ? s.vx : 0, vz: mode === 'air' ? s.vz : 0, vy: mode === 'air' ? s.vy : 0, agl, airspeed: mode === 'air' ? s.airspeed : 0, breeze, sheltered, strong: !sheltered && breeze > STRONG_BREEZE, reach: reachP ? (reachP.perch.on === 'lighthouse' ? 'rail' : 'flower') : null, mode, on, aim: aim.on ? { yaw: aim.yaw, pitch: aim.pitch } : null };
    if (o.knows === 'guide') {
      // what the game's default interface shows of the air: the monarch's one line and its one mark (butterfly/guide.ts,
      // the game's own), and NOTHING of the read-out: "stronger than you" and "to settle" are taken from the line's words
      const reachNow = mode === 'air' && aloft > LIFT_OFF_S ? PERCHES.aimed(s.x, s.y, s.z, Math.sin(s.psi), Math.cos(s.psi), leftPerch) : null;
      const G = guide({ flying: mode === 'air', x: s.x, y: s.y, z: s.z, viewYaw: s.psi, agl, air: a, wind: M.wind, lighthouse: L, rail: RAIL, home: HOME_PERCH, ground, reach: reachNow ? { on: reachNow.perch.on, plant: reachNow.perch.plant, dist: reachNow.dist } : null, settleKey: 'Q' });
      const line = G.hint ? G.hint.text : null;
      now.hint = line; now.mark = mode === 'air' || mode === 'takeoff' ? G.mark : null;
      now.strong = !!line && /stronger than you/.test(line); now.reach = line && /to settle on the rail/.test(line) ? 'rail' : line && /to settle on the (heliconia|bird of paradise)/.test(line) ? 'flower' : null;
      now.breeze = NaN; now.sheltered = false;
    }
    seen.push(now);
    // ---- the player: a look every `every`, at what was there `lag` ago
    if (i % every === 0) {
      look = player.step(seen[Math.max(0, seen.length - 1 - lagN)], t);
      held.clear(); for (const k of look.keys) held.add(k);
      // (a turn or nose key is held for as long as the player said, then let go: a tap)
      if (look.turn) { held.add(look.turn.key); turnOff = t + look.turn.for; }
      if (look.nose) { held.add(look.nose.key); noseOff = t + look.nose.for; }
      if (look.mouse) { pointer.dx += look.mouse[0]; pointer.dy += look.mouse[1]; }
      pointer.button = look.button;
      if (look.button) held.add('Space'); // (the left button is the wings, as Space is)
    }
    if (look.turn && t >= turnOff) held.delete(look.turn.key);
    if (look.nose && t >= noseOff) held.delete(look.nose.key);
    // ---- the frame, in the game's order: the keys read, the mouse, the air, the animal
    const it0 = reader.read(keys, null, t, dt, { grounded: false, armTilt: null, wingsStayOpen: false, keyBeatHz: 2.2, keyRampOn: 8, keyRampOff: 12, ...(parts.noseUp === false ? {} : { keyNoseUp: KEY_NOSE_UP }) });
    let it: Intent = it0;
    const aimOn = !!o.mouse && mode === 'air';
    const D = parts.crab === false ? null : drift;
    if (aimOn && !aim.on) { seedAim(aim, s, true); aim.yaw = aimOfHeading(s, D); }
    aim.on = aimOn;
    if (aimOn) {
      moveAim(aim, pointer.dx, pointer.dy, 1, false);
      aim.idle += dt;
      const st = steerToAim(sp, s, aim, dt, D);
      it.turn = st.turn; it.pitch = parts.noseUp === false ? st.pitch : Math.min(st.pitch, KEY_NOSE_UP);
    }
    pointer.dx = 0; pointer.dy = 0;
    sample(s.x, s.y, s.z, t, a);
    sinceWall += dt;
    driftStep(drift, a, dt, mode === 'air' || mode === 'takeoff', parts.wallHold === false ? 9 : sinceWall);
    if (wetCool > 0) wetCool -= dt;
    if (mode === 'perched') {
      perchT += dt;
      if (perchT > 0.4 && it.beats > 0) {
        const fx = Math.sin(s.psi), fz = Math.cos(s.psi);
        s.vx = fx * 0.5; s.vz = fz * 0.5; s.vy = 1.1; s.open = 1; s.theta = 0.3;
        s.beatsLeft = sp.beat.perGesture + 2; s.beatStrength = Math.max(0.8, it.strength); s.phase = 0;
        mode = 'takeoff'; takeT = 0; aloft = 0; leftPerch = perch; perch = null; on = 'air';
        if (tLift < 0) tLift = t;
      }
    } else if (mode === 'takeoff') {
      takeT += dt; aloft += dt;
      flightStep(sp, s, it, a, dt, rand);
      if (takeT > 0.3) mode = 'air';
    } else if (mode === 'air') {
      aloft += dt;
      vyS += (s.vy - vyS) * (1 - Math.exp(-dt / 0.3));
      if (!aim.on && it.hold > 0 && !it.fold && !held.has('KeyW') && !held.has('KeyS')) it = { ...it, pitch: steadyNose(vyS) };
      if (parts.manner !== false) it = manner(it, s, s.y - Math.max(ground(s.x, s.z), 0));
      flightStep(sp, s, it, a, dt, rand);
      const inside = insideWalls(L, s.x, s.y, s.z, wayOut);
      if (inside > 0) { walls++; s.x += wayOut.x * inside; s.y += wayOut.y * inside; s.z += wayOut.z * inside; const vn = s.vx * wayOut.x + s.vy * wayOut.y + s.vz * wayOut.z; if (vn < 0) { s.vx -= vn * wayOut.x; s.vy -= vn * wayOut.y; s.vz -= vn * wayOut.z; sinceWall = 0; } }
      const g = ground(s.x, s.z), water = g <= 0, h = s.y - Math.max(g, 0);
      const land = (p: Perch, quick = 0) => { mode = 'landing'; target = p; landT = 0; landDur = quick > 0 ? quick : Math.max(0.45, Math.min(2.2, 0.45 + Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) / 1.6)); s.beatsLeft = 0; };
      if (it.fold && aloft > LIFT_OFF_S) {
        const fx = Math.sin(s.psi), fz = Math.cos(s.psi);
        if (leftPerch && (aloft > 4 || Math.hypot(leftPerch.x - s.x, leftPerch.y - s.y, leftPerch.z - s.z) > CLEAR_M)) leftPerch = null;
        const near = PERCHES.aimed(s.x, s.y, s.z, fx, fz, leftPerch);
        if (near) land(near.perch);
        else if (!water && h < 0.55) land(groundPerch(s.x + fx * 0.06, s.z + fz * 0.06));
      }
      if (mode === 'air') {
        if (water) { if (h < 0.025 && wetCool <= 0) { wetCool = 1; s.y = 0.03; s.vy = Math.max(s.vy, 0.5) + 0.3; s.beatsLeft = Math.max(s.beatsLeft, 4); s.beatStrength = Math.max(s.beatStrength, 0.9); } }
        else if (h <= FOOT + 0.004 && (s.vy <= 0.05 || h < 0)) {
          if (s.beatsLeft > 0 && !it.fold) { touches++; touchGround(s, ground, FOOT); }
          else land(groundPerch(s.x, s.z), 0.35);
        }
      }
      top = Math.max(top, s.y - HOME_PERCH.y); far = Math.max(far, Math.hypot(s.x - AXIS.x, s.z - AXIS.z)); low = Math.min(low, h);
      if (tLift >= 0 && t - tLift < 3 && !landed) { firstOut = Math.hypot(s.x - HOME_PERCH.x, s.z - HOME_PERCH.z); firstDrop = Math.max(firstDrop, HOME_PERCH.y - s.y); }
    } else if (mode === 'landing') {
      // (the game takes it to the perch along a curve in the time its landing clip takes: here it is there when that time is up)
      landT += dt;
      if (landT >= landDur && target) {
        const p = target as Perch;
        mode = 'perched'; perch = p; perchT = 0; on = p.on; sit(p);
        if (p.on === 'flower' && !landed) landed = { on: `${p.plant} ${p.plantIndex}`, off: Math.hypot(p.x - F.x, p.z - F.z), perch: p };
        if (p.on === 'lighthouse') homeSide = p.plantIndex;
      }
    }
    was.clear(); for (const c of held) was.add(c);
    if (i % Math.round(fps / 4) === 0) track.push({ t: Math.round(t * 100) / 100, phase: look.phase, mode, x: s.x, y: s.y, z: s.z, psi: s.psi, agl, airspeed: s.airspeed, wind: Math.hypot(a.x, a.z), up: a.y, vy: s.vy, keys: [...held].map((k) => k.replace('Key', '')).join(''), theta: s.theta, open: s.open, beating: s.beatsLeft > 0, track: Math.atan2(s.vx, s.vz), aimYaw: aim.on ? aim.yaw : null });
  }
  const m = player.marks as Record<string, any>, r1 = (x: number) => Math.round(x * 10) / 10;
  const fail = look.fail || (look.done ? '' : `time ran out in ${look.phase}`);
  return {
    mood, ok: !fail, fail, flownAt: player.which,
    flower: { x: r1(F.x), y: r1(F.y), z: r1(F.z), fromRailM: r1(Math.hypot(F.x - HOME_PERCH.x, F.z - HOME_PERCH.z)), belowRailM: r1(HOME_PERCH.y - F.y), plant: `${F.plant} ${F.plantIndex}` },
    toFlowerS: m.landed ? r1(m.landed.t - m.lift) : null, homeS: m.home && m.lift2 !== undefined ? r1(m.home.t - m.lift2) : null, homeSide,
    landedOn: landed ? landed.on : null, landedOffM: landed ? Math.round(landed.off * 100) / 100 : null,
    furthestFromTowerM: r1(far), highestOverRailM: r1(top), lowestAglM: Math.round(low * 100) / 100,
    strays: player.strays, rounds: player.rounds, touches, wallFrames: walls, firstOutM: r1(firstOut), firstDropM: r1(firstDrop), marks: m, track,
  };
}
