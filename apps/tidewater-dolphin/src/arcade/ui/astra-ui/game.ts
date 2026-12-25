// What Tidewater gives Astra's interface, and what it does when asked (07 Glass).
//
// host.ts speaks Astra's terms (preferences, a session, events). This file turns each of them into the game's own:
// the arcade's session and progress document, the fleet, the body layer, the swim simulation, and whatever other
// owners' systems are in the build. Each is looked for where its owner put it (the names are theirs, read on the
// combined tree of 2026-12-23), and where one is not in the build its part reads as "nothing" and is named in
// `missing()`. Nothing here invents a value: a figure no system measures is not shown as measured.
//
//   01 the verb      arcade.verb (.core.kicks/.leaps/.bestM/.diving, .onLeap, .framing, .recalibrate, .trialActive);
//                    its keyboard is Space (a kick) and C (held: the dive; let go: the burst), heard on the window
//   02 the current   arcade.director (.outing.phase/.t, .plan.length/.mood/.totalSec, .begin(), .again()); the book
//                    (today, the log, conditions, open bay) through ui/sources.ts
//   03 oars          the kernel's fleet: berths, canLeave(), leave() ("tie up and step off"), board()
//   18 flight        the aircraft's own telemetry() (height, mode, phi, gamma, cue); window.__FLIGHT.aim()/.mouse();
//                    its pointer lock, asked for by a press on the game's canvas; bus 'flight:skim'
//   05 the animals   the animal's own state() (agl, bank, pitch, mode); the same press for its pointer lock
//   06 sound         progress.data.sections.sound, in place (master, music, voiceOn), and the settings:change hook
//   08 the bay       arcade.bay.world()/.mood()/.setDay()
//   the kernel       hud.prompt and hud.cue (what another owner is telling the player now: the fleet's offer of a
//                    craft, a craft's own advice, 02's line for the current), the places registry (the pier), the
//                    terrain's size (the swim simulation holds a swimmer 24 m inside its border)

import type { Kernel } from '../../kernel';
import type { Arcade } from '../../index';
import type { Sources } from '../sources';
import type { Providers } from '../approved/model';
import { isCraft, typeOf } from '../approved/model';
import type { UiPrefs } from '../logic/gear';
import { LENGTHS, MOODS } from '../logic/models';
import type { GlassStyle } from '../styles/style';
import type { Attempt, Conditions, Dock, Game, GameSubject, Journal, Plan, Prefs, Provider, Reading, SignalAction, Week } from './host';
import { giveKey } from './own';
import { EdgeWatch, bearingErr, lineFor, weekKeys, weekMinutes, weekParts, weekPartsFromDays, type DaySource, type DaysView } from './logic';

type Rec = Record<string, unknown>;
type Fn = (...a: unknown[]) => unknown;
const GLASS: GlassStyle[] = ['original', 'astra', 'enhanced', 'reference'];
const THEMES = ['auto', 'light', 'dark'] as const;
const ASSIST = ['full', 'standard', 'expert'];
const isObj = (v: unknown): v is Rec => !!v && typeof v === 'object';
const isFn = (v: unknown): v is Fn => typeof v === 'function';
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** The top of each character's dial, in km/h: a round figure at or just above what it reaches in this game, chosen
 *  so that the six marks of Astra's dial are whole numbers. The sources are each owner's own: the swim simulation's
 *  burst of 9 m/s (32 km/h); the rowboat's hull speed and the scull's power tens; each racer's record speed
 *  (FlightPhysics.ts AIRFRAMES: 320, 610 and 709 km/h); the Pteranodon's 15 m/s and the butterfly's 5. */
const LIMIT: Record<string, number> = { dolphin: 36, rowboat: 12, scull: 18, m33: 360, s6b: 660, mc72: 720, pteranodon: 60, butterfly: 18 };
const LIMIT_BY_KIND: Record<string, number> = { swim: 36, bird: 60, fly: 360, row: 12, paddle: 12 };
/** the height that reads as the top of Astra's 0 to 1 "altitude" (it only decides which hint shows: skimming, low, clear) */
const CEILING_M: Record<string, number> = { fly: 150, bird: 60 };

export interface GameDeps {
  k: Kernel;
  arcade: Arcade;
  src: Sources;
  providers: Providers;
  /** 07's own section of the progress document, and how it is kept */
  prefs: UiPrefs & Rec;
  save(): void;
  /** the interface's own preference changed: apply it where the rest of the game looks */
  applied(key: 'theme' | 'size' | 'glass' | 'liquid'): void;
  wake(): void;
  holdBay(on: boolean): void;
  /** the results were put away: answer the game's ending card */
  endingDone(feeling: number, effort: number): void;
  lastLeap(): Attempt | null;
  leapsReset(): void;
  /** say one of Astra's cues (host.cue) */
  cue(kind: 'place' | 'week' | 'passed' | 'streak' | 'breach' | 'cast'): void;
}

export interface TidewaterGame extends Game {
  /** where each day of this week's minutes comes from (for checks and the handoff) */
  weekFacts(): { days: { date: string; minutes: number; seconds: number; source: string }[]; totalSec: number; totalMin: number; spreadSec: number; tideWeeks: number; from: '02' | '07' };
  /** the edge cue's own state (for checks) */
  edgeFacts(): { on: boolean; dist: number | null; turning: boolean; way: boolean };
  /** the pointer was pressed on the open water during a flight: the game's own pointer lock is asked for */
  aimStart(): void;
  /** is the pointer the game's now (locked to its canvas) */
  aimLocked(): boolean;
}

export function makeGame(d: GameDeps): TidewaterGame {
  const { k, arcade, src, providers, prefs } = d;
  const app = arcade.app as unknown as Rec;
  const any = arcade as unknown as Rec;
  const bus = k.bus as unknown as { on(type: string, cb: (data: Rec) => void): void };

  /** a key of the game's own, pressed for the player by a control on the screen */
  const key = (code: string, down: boolean): void => giveKey(down ? 'keydown' : 'keyup', code);

  // ------------------------------------------------------------------ who the player is

  type CraftLike = Rec & { id: string; name: string; kind: string };
  const active = (): CraftLike | null => (arcade.app.playerMode === 'arcade' ? (src.fleet().active as unknown as CraftLike | null) : null);
  let lastCraft: string | null = null;
  /** The body in the bay now: the craft in hand, or the dolphin. It is read from the game, never remembered from a
   *  menu: a swimmer who boards a boat at the float is the boat, and a rower the game puts back in the water (the
   *  fleet's rule for a player who came from the water) is the dolphin. On foot on the float (Tidewater's walker,
   *  for a player who came aboard on foot) the outing is still the craft's. */
  const subjectNow = (): string => {
    const c = active();
    if (c) { lastCraft = c.id; return c.id; }
    if (arcade.app.playerMode === 'dolphin') { lastCraft = null; return 'dolphin'; }
    return lastCraft ?? 'dolphin';
  };
  const kindNow = (): string => { const id = subjectNow(); return id === 'dolphin' ? 'swim' : (providers.bodies().find((b) => b.id === id)?.kind ?? 'swim'); };

  const subjects = (): GameSubject[] => {
    const seen = new Set<string>();
    const out: GameSubject[] = [];
    for (const b of providers.bodies()) {
      // (Astra knows a character by its name: two of the same name would be one)
      let name = b.name;
      for (let n = 2; seen.has(name); n++) name = `${b.name} ${n}`;
      seen.add(name);
      const type = typeOf(b);
      out.push({
        id: b.id, name, group: isCraft(b) ? 'craft' : 'animal', type, note: b.line || undefined,
        // (every aircraft here is a seaplane: she leaves the water and alights on it. The animals settle on a perch.)
        floats: type === 'Fly' && isCraft(b),
        limit: LIMIT[b.id] ?? LIMIT_BY_KIND[b.kind] ?? 24,
      });
    }
    return out;
  };
  const byName = (name: string): GameSubject | undefined => subjects().find((s) => s.name === name);
  const nameOf = (id: string): string | undefined => subjects().find((s) => s.id === id)?.name;

  // ------------------------------------------------------------------ the outing's own figures

  const verb = (): Rec | null => { const v = any.verb; return isObj(v) ? v : null; };
  const core = (): Rec | null => { const v = verb(); return v && isObj(v.core) ? v.core : null; };
  /** the swim simulation's own count of kicks (the session's `kicks` is the body layer's) */
  const simKicks = (): number => {
    const dol = app.dolphin as Rec | undefined;
    const st = dol && isFn(dol.state) ? (dol.state() as Rec) : null;
    return num(st?.kickCount, 0);
  };
  let base = { session: null as unknown, playSec: 0, kicks: 0, strokes: 0, flaps: 0, breaches: 0, sim: 0, verbKicks: 0, verbLeaps: 0, craft: '', craftMoves: 0 };
  /** the craft's own count of what it does (a boat's strokes, an animal's wingbeats), where it keeps one */
  const craftMoves = (): number => { const c = active(); if (!c) return 0; const st = isFn(c.state) ? (c.state() as Rec) : c; return num(c.strokes, num(st.strokes, num(st.wingbeats, 0))); };
  let bestM = 0;
  const mark = (): void => {
    const s = arcade.session, c = core();
    base = { session: s, playSec: s.playSec, kicks: s.kicks, strokes: s.strokes, flaps: s.flaps, breaches: s.breaches, sim: simKicks(), verbKicks: num(c?.kicks, 0), verbLeaps: num(c?.leaps, 0), craft: active()?.id ?? '', craftMoves: craftMoves() };
    bestM = 0;
  };
  const since = (): { elapsed: number; kicks: number; leaps: number; bestM: number } => {
    const s = arcade.session, c = core();
    const same = base.session === s;
    const b = same ? base : { ...base, playSec: 0, kicks: 0, strokes: 0, flaps: 0, breaches: 0 };
    const kind = kindNow();
    const swim = Math.max(s.kicks - b.kicks, simKicks() - base.sim, c ? num(c.kicks, 0) - base.verbKicks : 0);
    const own = active()?.id === base.craft ? craftMoves() - base.craftMoves : 0;
    const moves = kind === 'row' || kind === 'paddle' ? Math.max(s.strokes - b.strokes, own) : kind === 'bird' || kind === 'fly' ? Math.max(s.flaps - b.flaps, own) : swim;
    const leaps = Math.max(s.breaches - b.breaches, c ? num(c.leaps, 0) - base.verbLeaps : 0);
    return { elapsed: s.playSec - b.playSec, kicks: Math.max(0, moves), leaps: Math.max(0, leaps), bestM: Math.max(bestM, same ? s.bestBreachM : 0) };
  };
  // 01 scores every leap: the outing's best is the best of those since it began
  let leapHooked = false;
  const hookLeaps = (): void => {
    const v = verb();
    if (leapHooked || !v || !isFn(v.onLeap)) return;
    leapHooked = true;
    v.onLeap((leap: unknown) => { const m = isObj(leap) ? num(leap.metres, 0) : 0; if (m > bestM) bestM = m; });
  };

  const director = (): Rec | null => { const x = any.director; return isObj(x) ? x : null; };
  /** 02's current is running and asking something of this body (a flying animal's is set aside: it asks nothing) */
  const directed = (): boolean => {
    const o = director()?.outing;
    return isObj(o) && o.phase !== 'offered' && o.phase !== 'ended' && !o.aside;
  };
  /** the seconds 02 planned for this current, less the seconds it has run */
  const remaining = (): number | null => {
    const dir = director();
    if (!dir || !directed() || !isObj(dir.outing) || !isObj(dir.plan)) return null;
    const total = num(dir.plan.totalSec, 0);
    return total > 0 ? Math.max(0, total - num(dir.outing.t, 0)) : null;
  };

  // ------------------------------------------------------------------ the body

  let holdT = 0, holdDone = false, holdAt = performance.now();
  /** Both arms raised and held, 0 to 1 over the time Astra's own press takes (1.1 s to pause, 0.9 s to resume). At a
   *  craft's side the same gesture is the fleet's (step aboard, step off): there it is not Astra's. */
  const hold = (resume: boolean): number => {
    const now = performance.now(), dt = Math.min(0.1, (now - holdAt) / 1000);
    holdAt = now;
    const a = src.arms();
    const fleetHas = !!(src.fleet() as unknown as Rec).prompt;
    const up = !!a && a.confidence > 0.5 && a.raised > 0.6 && !fleetHas;
    if (!up) { holdT = 0; holdDone = false; return 0; }
    if (holdDone) return 0;
    holdT += dt;
    const f = clamp(holdT / (resume ? 0.9 : 1.1), 0, 1);
    if (f >= 1) holdDone = true;
    return f;
  };

  // ------------------------------------------------------------------ flight (18's aircraft, 05's animals)

  const flightApi = (): Rec | null => { const f = (window as unknown as Rec).__FLIGHT; return isObj(f) ? f : null; };
  let skimming = false;
  bus.on('flight:skim', (e) => { skimming = !!e.on; });
  /** a climb or a descent being held for the player (Astra's Climb and Skim), and when to let go of it */
  let course: 'free' | 'up' | 'down' = 'free';
  let courseUntil = 0;
  /** the pointer steering without a lock (a finger, or a browser that refused the lock): Astra's own -1 to 1 */
  const stick = { turn: 0, pitch: 0 };
  let stickAt = performance.now();
  const tele = (): { kind: 'fly' | 'bird'; height: number; onWater: boolean; run: boolean; bank: number; pitch: number; chi: number; cue: string } | null => {
    const c = active();
    if (!c) return null;
    if (c.kind === 'fly' && isFn(c.telemetry)) {
      const t = c.telemetry() as Rec;
      // (on the water with the lever open she is on her take-off run: that is a climb beginning, not a touchdown)
      return { kind: 'fly', height: num(t.height, 0), onWater: t.mode === 'water', run: t.mode === 'water' && num(t.lever, 0) > 0.5, bank: num(t.phi, 0), pitch: num(t.gamma, 0), chi: num(t.chi, 0), cue: String(t.cue ?? '') };
    }
    if (c.kind === 'bird' && isFn(c.state)) {
      const s = c.state() as Rec;
      return { kind: 'bird', height: num(s.agl, 0), onWater: s.mode !== 'air', run: false, bank: num(s.bank, 0), pitch: num(s.pitch, 0), chi: num(s.psi, 0), cue: '' };
    }
    return null;
  };
  /** put 18's aim on the aircraft's own heading at an elevation: she is then flown on to it by 18's own hand */
  const aimAt = (elev: number): boolean => {
    const f = flightApi(), t = tele();
    if (!f || !isFn(f.aim) || !t || t.kind !== 'fly') return false;
    f.aim(t.chi, elev);
    return true;
  };
  const flightNow = (): Reading['flight'] => {
    const t = tele();
    if (!t) return null;
    const ceiling = CEILING_M[t.kind];
    // a climb or a descent asked for by a button ends by itself: high enough, low enough, or after its time
    if (course !== 'free') {
      const now = performance.now();
      if ((course === 'up' && t.height >= 0.85 * ceiling) || (course === 'down' && (skimming || t.height < 2.5 || t.onWater)) || now > courseUntil) { course = 'free'; aimAt(0); }
    }
    return { altitude: t.onWater || skimming ? 0 : clamp(Math.max(0.006, t.height / ceiling), 0, 1), course: t.run ? 'up' : course, landed: t.onWater && !t.run };
  };
  /** the lever, by its own keys (W opens it, S closes it), held until it is where it was asked */
  let leverJob: { code: string; until: number } | null = null;
  const lever = (code: 'KeyW' | 'KeyS', ms: number): void => { if (leverJob) key(leverJob.code, false); leverJob = { code, until: performance.now() + ms }; key(code, true); };
  const everyFrame = (paused: boolean): void => {
    const now = performance.now(), dt = Math.min(0.1, (now - stickAt) / 1000);
    stickAt = now;
    edgeStep(dt, paused);
    turnStep(now, paused);
    wayStep(dt, paused);
    if (leverJob && now > leverJob.until) { key(leverJob.code, false); leverJob = null; }
    if (rowJob && now > rowJob) { key('KeyW', false); rowJob = 0; }
    // the pointer as a stick: it moves 18's aim as a mouse would, at up to 300 counts a second
    if ((stick.turn || stick.pitch) && !aimLocked()) { const f = flightApi(); if (f && isFn(f.mouse) && active()?.kind === 'fly') f.mouse(stick.turn * 300 * dt, -stick.pitch * 300 * dt); }
  };
  const canvasOf = (): HTMLCanvasElement | null => ((app.engine as Rec | undefined)?.canvas as HTMLCanvasElement | undefined) ?? (document.querySelector('#app canvas') as HTMLCanvasElement | null);
  const aimLocked = (): boolean => !!document.pointerLockElement && document.pointerLockElement === canvasOf();

  // ------------------------------------------------------------------ the edge of the water, and the way back

  /** The swim simulation holds a swimmer inside the terrain's own square, 24 m in from its border, as it holds one
   *  off a shore: nothing is drawn there, and nothing is here. A swimmer, a rower or a flying animal heading out is
   *  told once, in time to turn; never while heading in, and never for long (the rule is logic.ts's EdgeWatch).
   *  An aircraft has her own word for it from 04 and 18: her cue 'back'. */
  const edge = new EdgeWatch();
  /** the heading of the body in the bay (forward is (sin, cos) of it), or null where nothing gives one */
  const headingNow = (): number | null => {
    const c = active();
    if (c) { const p = isFn(c.pose) ? (c.pose() as Rec) : null; return p && typeof p.psi === 'number' ? p.psi : null; }
    if (arcade.app.playerMode !== 'dolphin') return null;
    const dol = app.dolphin as Rec | undefined, st = dol && isFn(dol.state) ? (dol.state() as Rec) : null;
    return st && typeof st.yaw === 'number' ? st.yaw : null;
  };
  /** Where "back" is, and where a swimmer goes to board: the float, on its seaward side, where a swimmer is
   *  offered the craft that lie along it (the fleet's own berths; the animals' perches are elsewhere and do not
   *  count). Without a fleet at the float, the pier as the places registry has it. */
  const homePoint = (): { x: number; z: number } => {
    const fleet = src.fleet() as unknown as Rec;
    const berths = isObj(fleet.world) && isObj(fleet.world.berths) ? Object.values(fleet.world.berths as Rec).filter((b): b is Rec => isObj(b) && b.tie !== 'none') : [];
    if (berths.length) return { x: berths.reduce((a, b) => a + num(b.x, 0), 0) / berths.length, z: Math.max(...berths.map((b) => num(b.z, 0))) + 5 };
    const p = k.registry.places.list.find((q) => q.id === 'pier');
    return p ? { x: p.x, z: p.z } : { x: 0, z: 0 };
  };
  const edgeStep = (dt: number, paused: boolean): void => {
    if (paused) { edge.turned = false; return; }
    const size = num((app.terrainData as Rec | undefined)?.size, 0);
    const yaw = headingNow();
    const c = active();
    if (!size || yaw === null || (c && c.kind === 'fly')) { edge.step(dt, null); return; }
    const p = arcade.sample();
    edge.step(dt, { x: p.x, z: p.z, yaw, speed: p.speed, size, steered: !!turnJob });
  };
  /** "Turn back", for a swimmer, a rower or a flying animal: the body's own turn key (A or D) held for the player
   *  until it points at the float, for fourteen seconds at most (a dolphin's half-turn takes about eight). Which of the two closes the angle is the body's own
   *  business (a mirror setting, a rudder): if the angle is opening, the other key is taken. */
  let turnJob: { until: number; code: 'KeyA' | 'KeyD'; err0: number; at: number; flips: number } | null = null;
  const endTurn = (): void => { if (turnJob) { key(turnJob.code, false); turnJob = null; } };
  const homeErr = (): number | null => {
    const yaw = headingNow();
    if (yaw === null) return null;
    const h = homePoint(), p = arcade.sample();
    return bearingErr(p.x, p.z, yaw, h.x, h.z);
  };
  const turnStep = (now: number, paused: boolean): void => {
    if (!turnJob) return;
    const err = homeErr();
    if (err === null || paused || now > turnJob.until || Math.abs(err) < 0.3) { endTurn(); return; }
    if (now - turnJob.at > 700) {
      if (Math.abs(err) > Math.abs(turnJob.err0) + 0.04 && turnJob.flips < 2) { key(turnJob.code, false); turnJob.code = turnJob.code === 'KeyA' ? 'KeyD' : 'KeyA'; turnJob.flips++; key(turnJob.code, true); }
      turnJob.err0 = err; turnJob.at = now;
    }
  };
  const turnHome = (): boolean => {
    const err = homeErr();
    if (err === null) return false;
    // A turn already under way is left to finish. Asked again mid-turn it would choose its side afresh, and with
    // the float almost dead astern (where a body at the edge always has it) the side flips from one press to the
    // next: pressed twice, or pressed again by a Space meant for a kick, she swung left and right and never came
    // about (seen in the page, 2026-12-25).
    if (turnJob && performance.now() < turnJob.until) return true;
    endTurn();
    if (Math.abs(err) < 0.3) return true;
    turnJob = { until: performance.now() + 14000, code: err > 0 ? 'KeyD' : 'KeyA', err0: err, at: performance.now(), flips: 0 };
    key(turnJob.code, true);
    return true;
  };

  // ------------------------------------------------------------------ what another owner is telling the player

  /** A swimmer who has never been offered a craft is shown once where the craft are: "Swim to the float to board a
   *  craft" in Astra's hint line, and the float marked on the water (the kernel's own marker, kept at the screen's
   *  edge when the float is off to one side). From the end of the opening hint until they are first offered a
   *  craft, for forty seconds at most, once per profile. Not for a player whose only body is the dolphin. */
  const WAY_ID = 'ui:float';
  const way = { t: 0, on: false, done: false };
  const wayStep = (dt: number, paused: boolean): void => {
    const off = (): void => { if (way.on) { way.on = false; k.markers.clear(WAY_ID); } };
    if (way.done || prefs.toldFloat === true) { off(); return; }
    if (paused) return;
    const fleet = src.fleet() as unknown as Rec;
    const offered = !!fleet.prompt;
    if (arcade.app.playerMode !== 'dolphin' || offered) {
      // aboard, or at a craft's side: they have found it
      if (offered || active()) { way.done = true; prefs.toldFloat = true; d.save(); }
      off();
      return;
    }
    // (only where a craft at the float is open to this player: a new player's log may not have opened one yet)
    if (!providers.bodies().some((b) => isCraft(b))) { off(); return; }
    way.t += dt;
    if (way.t < 8 || way.t > 48) { off(); return; }
    way.on = true;
    const h = homePoint(), p = arcade.sample(), m = Math.hypot(h.x - p.x, h.z - p.z);
    k.markers.set({ id: WAY_ID, kind: 'label', x: h.x, y: 2.5, z: h.z, label: `The float · ${Math.round(m / 10) * 10} m`, clamp: true });
  };
  /** The line another owner has for the player now, in the words for the way they are playing: the fleet's offer of
   *  a craft or a craft's own advice (hud.prompt), else 02's line for the current (hud.cue), else the way to the
   *  float. Astra shows it where it has nothing more pressing of its own. */
  const lineNow = (input: 0 | 1 | 2, paused: boolean): string | null => {
    if (paused) return null;
    const p = k.hud.prompt.get(), c = k.hud.cue.get();
    const text = (p && typeof p.text === 'string' && p.text.trim()) || (c && typeof c.text === 'string' && c.text.trim()) || (stepped && performance.now() < stepped.until ? stepped.text : '') || (way.on ? 'Swim to the float to board a craft' : '');
    if (!text) return null;
    // (the fleet says both ways in; Astra's cues say the one for the player's own input)
    return lineFor(text, input);
  };
  /** a craft has just been stepped off into the water: said for a few seconds */
  let stepped: { text: string; until: number } | null = null;

  // ------------------------------------------------------------------ the float (03's boats, the kernel's fleet)

  /** Astra's five places at the float. The game has "near her berth and slow enough to leave" and "tie up and step
   *  off" as one act; tied is the moment between Astra's two buttons, held here, with the boat at rest. An outing
   *  begins at the berth: until she has been away from the float once, she is simply on open water. */
  const dock = { state: 'open' as Dock, boarded: false, out: false, came: false };
  let lastDist = Infinity, closing = 0;
  const nearFloat = (): { near: boolean; can: boolean; dist: number } | null => {
    const c = active();
    if (!c || (c.kind !== 'row' && c.kind !== 'paddle')) return null;
    const fleet = src.fleet() as unknown as Rec;
    const berths = isObj(fleet.world) && isObj(fleet.world.berths) ? fleet.world.berths : null;
    const b = berths && isObj(berths[c.id]) ? (berths[c.id] as Rec) : null;
    if (!b) return null;
    const p = arcade.sample();
    const dist = Math.hypot(p.x - num(b.x, 0), p.z - num(b.z, 0));
    const can = isFn(c.canLeave) ? (c.canLeave(fleet.ctx) as Rec) : { ok: true };
    return { near: dist < num(c.homeRadius, 16), can: !!can.ok, dist };
  };
  let dockCraft = '';
  const dockNow = (): Reading['dock'] => {
    const c = active();
    const mode = arcade.app.playerMode;
    // another craft in hand than a moment ago (boarded at the float, in the water): she begins at her berth
    if (c && c.id !== dockCraft && dock.state !== 'ashore') { dock.state = 'open'; dock.boarded = false; dock.out = dock.came = false; lastDist = Infinity; closing = 0; }
    dockCraft = c ? c.id : '';
    // On foot on the float (Tidewater's walker), having stepped off a craft: ashore, whoever did the stepping off (a
    // button here, the game's own Enter, a raised pair of arms). A player the game has put back in the water is the
    // dolphin on open water: `ashore` is never held for a body that is not on the float.
    if (!c && mode !== 'dolphin' && lastCraft) { dock.state = 'ashore'; dock.boarded = false; return { state: 'ashore', boarded: false }; }
    if (dock.state === 'ashore') { if (c) { dock.state = 'tied'; dock.boarded = true; } else { dock.state = 'open'; dock.boarded = false; } }
    const f = nearFloat();
    if (!f) { dock.state = 'open'; dock.boarded = false; dock.out = dock.came = false; lastDist = Infinity; return c ? { state: 'open', boarded: false } : null; }
    const speed = arcade.sample().speed;
    // is she coming toward the float, or going from it (a little memory, so one wave does not decide)
    if (Number.isFinite(lastDist)) closing += ((lastDist - f.dist > 0.002 ? 1 : lastDist - f.dist < -0.002 ? -1 : 0) - closing) * 0.05;
    lastDist = f.dist;
    if (f.dist > 45) dock.out = true;
    // (she has been within reach of the float on this approach, tied up or not, slow enough or not)
    if (dock.out && f.near) dock.came = true;
    if (dock.state === 'tied') {
      // tied is at rest by the float. The keys do not row her while she is tied (`blocks`); a boat that is under
      // way all the same (a body rowing) has cast off, and it is said
      if (!f.near || speed > 1.6) { dock.state = 'open'; dock.boarded = false; dock.out = false; dock.came = false; d.cue('cast'); }
    } else if (!dock.out) dock.state = 'open';
    else if (f.near && f.can) dock.state = 'alongside';
    else if (f.dist < 45 && closing > 0.2) dock.state = 'approach';
    else {
      // she came alongside and has gone on, and nobody tied her up: rowed past
      if (dock.came && !f.near) { d.cue('passed'); dock.came = false; dock.out = false; }
      dock.state = 'open';
    }
    return { state: dock.state, boarded: dock.boarded };
  };
  /** one stroke, for a press of Astra's Row: the boat's own key (W rows while it is down) held for one drive */
  let rowJob = 0;

  // ------------------------------------------------------------------ sound (06's section, in place)

  /** read in place and never completed with defaults: opening a page must not write a save */
  const sound = (): Rec | null => src.section('sound');
  const soundPrefs = (): Pick<Prefs, 'sound' | 'narration' | 'volume' | 'music'> => {
    const s = sound();
    const pct = (v: unknown, dflt: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(clamp(v, 0, 1) * 100) : dflt);
    return {
      sound: !src.muted(),
      // (absent: narration is on. An explicit false stays false, through mute and through a restored copy.)
      narration: s ? s.voiceOn !== false : true,
      volume: pct(s?.master, 100),
      music: pct(s?.music, 80),
    };
  };

  // ------------------------------------------------------------------ the bay (08's world, 02's day)

  const bay = (): Rec | null => { const b = any.bay; return isObj(b) ? b : null; };
  const bayNight = (): boolean => {
    const w = bay() && isFn(bay()!.world) ? (bay()!.world as Fn)() : null;
    if (isObj(w)) return num(w.night, 0) > 0.5 || w.sky === 'moonlit';
    return providers.conditions().night;
  };
  const conditions = (): Conditions => {
    const c = providers.conditions();
    const m = bay() && isFn(bay()!.mood) ? (bay()!.mood as Fn)() : null;
    if (isObj(m) && typeof m.words === 'string' && m.words) {
      // 08's words for the bay as it is shown ("Golden evening, a long swell running"): the name, then the sea
      const [title, ...rest] = m.words.split(', ');
      // (a day the bay says in one phrase, "A full moon on the water": the line under it is 02's words for the day
      // or the hour's own name, whichever is not that same phrase again; failing both, nothing)
      const same = (a: string, b: string): boolean => a.trim().toLowerCase().replace(/\.$/, '') === b.trim().toLowerCase().replace(/\.$/, '');
      return { title, detail: rest.length ? cap(rest.join(', ')) : [c.line, c.title].find((x) => !!x && !same(x, title)) ?? '' };
    }
    return { title: c.title, detail: c.line };
  };
  /** "Night in the bay": 08 shows the day it is given. On: this day by moonlight. Off: the day as 02 has it. */
  const setNight = (on: boolean): void => {
    const b = bay();
    if (!b || !isFn(b.setDay)) return;
    const book = src.book() as unknown as Rec | null;
    const day = book && isFn(book.conditions) ? (book.conditions() as Rec) : null;
    const w = isFn(b.world) ? (b.world() as Rec | null) : null;
    if (on) b.setDay({ sky: 'clear', swell: num(w?.swell, 0.3), ...(day ?? {}), hour: 22.5, moonlit: true });
    else b.setDay(day ? { ...day } : null);
  };

  // ------------------------------------------------------------------ the week and the log

  /** Minutes on Monday to Sunday, and which of them are measurements.
   *
   *  Where the build has 02's own day-by-day record (`progress.weekDays()`, 02's commit f1872f0b of 2026-12-24) that
   *  is what is read: a day it knows in full is measured, a day it does not is an estimate above its floor
   *  (logic.ts weekPartsFromDays). In a build without it:
   *
   *  The game keeps a week's active seconds and which days were active (core/Progress.ts: weeks[...]), not each
   *  day's seconds. So, in this order, for each active day of the week:
   *    measured   the seconds this interface has itself added up for that day since it arrived (sections.ui.days,
   *               written here as the session's active seconds grow)
   *    recorded   failing that, the active seconds of that date's finished outings in 02's own record
   *    estimated  failing both, an even share of what the week's total leaves over. Astra is told which days
   *               these are (`estimated`), and draws them as outlines and says "about".
   *  The total is the game's own figure in whole minutes passed (never rounded up: a mark of the week, 5, 75 or 150
   *  minutes, shows as reached when the game has reached it and not half a minute before), and the seven add up to
   *  it. Time the total holds that no day can be given (a day that is measured or recorded, in a week that also
   *  has seconds from before this interface kept days) goes to the measured days in proportion and is not called
   *  an estimate of any one day; `weekFacts()` says how many seconds that was. */
  let lastActive = -1;
  const keepDay = (): void => {
    const s = arcade.session.activeSec;
    if (lastActive < 0 || s < lastActive) { lastActive = s; return; }
    const add = s - lastActive;
    if (add <= 0) return;
    lastActive = s;
    if (!isObj(prefs.days)) prefs.days = {};
    const log = prefs.days as Record<string, number>, key = k.clock.dayKey();
    log[key] = (log[key] ?? 0) + add;
  };
  /** 02's own day-by-day record, where the build has it (`progress.weekDays()`, 02's f1872f0b): the owner's figures */
  const days02 = (): DaysView | null => {
    const p = arcade.progress as unknown as Rec;
    if (!isFn(p.weekDays)) return null;
    const v = p.weekDays();
    return isObj(v) && Array.isArray(v.days) && v.days.length === 7 ? (v as unknown as DaysView) : null;
  };
  const partsNow = (): { keys: string[]; parts: ReturnType<typeof weekParts>; from: '02' | '07' } => {
    const mine = (isObj(prefs.days) ? prefs.days : {}) as Record<string, number>;
    const theirs = days02();
    if (theirs) return { keys: theirs.days.map((x) => x.day), parts: weekPartsFromDays(theirs, mine), from: '02' };
    const w = src.week();
    const keys = weekKeys(k.clock.now());
    const outings = (arcade.progress.data as unknown as { outings?: { date?: string; activeSec?: number }[] }).outings ?? [];
    const recorded: Record<string, number> = {};
    for (const o of outings) if (typeof o.date === 'string' && keys.includes(o.date)) recorded[o.date] = (recorded[o.date] ?? 0) + num(o.activeSec, 0);
    return { keys, parts: weekParts({ keys, active: w.days, measured: mine, recorded, totalSec: w.activeSec }), from: '07' };
  };
  const week = (): Week => {
    const { days, estimated } = weekMinutes(partsNow().parts);
    return { days, streak: src.tideWeeks(), ...(estimated.some(Boolean) ? { estimated } : {}) };
  };
  /** the same week, said plainly for a check or a handoff: where each day's figure comes from */
  const weekFacts = (): { days: { date: string; minutes: number; seconds: number; source: DaySource }[]; totalSec: number; totalMin: number; spreadSec: number; tideWeeks: number; from: '02' | '07' } => {
    const { keys, parts, from } = partsNow(), shown = weekMinutes(parts);
    return { from, days: keys.map((date, i) => ({ date, minutes: shown.days[i], seconds: Math.round(parts.secs[i]), source: parts.source[i] })), totalSec: parts.totalSec, totalMin: Math.floor(parts.totalSec / 60), spreadSec: Math.round(parts.spreadSec), tideWeeks: src.tideWeeks() };
  };

  let discovery: { tab: 0 | 1; index: number } | undefined;
  let located: string | undefined;
  let best: string | undefined;
  /** The log as Astra lists it. Stories are what the log holds that is not a place: each thing found, in the open
   *  chapters, then the pages other owners add (marks, records). With nothing found yet the chapter the player is in
   *  stands first, with the log's own line about what lies ahead. The counts are the log's own. */
  const log = (): Journal => {
    const m = providers.log(), places = providers.places(), today = providers.today();
    const seen = places.filter((p) => p.found);
    const stories: Journal['stories'] = [];
    let current = '', entries = 0;
    if (m) {
      for (const c of m.chapters) {
        if (!c.open) continue;
        if (c.n === m.chapter || !current) current = c.name;
        for (const e of c.entries) if (e.name && e.kind !== 'place') stories.push({ name: e.name, summary: e.text ?? '', chapter: `${c.name}${e.when ? ` · found ${e.when}` : ''}` });
      }
      entries = stories.length;
      if (!stories.length && current) stories.push({ name: current, summary: m.nextLine || 'Explore the bay to start your log.' });
      for (const pg of m.pages) stories.push({ name: pg.title, summary: pg.rows.length ? pg.rows.slice(0, 2).map(([x, y]) => `${x} ${y}`).join(' · ') : 'Nothing yet.', chapter: pg.rows.map(([x, y]) => `${x}: ${y}`).join(' · ') || undefined });
    }
    return {
      stories,
      places: seen.map((p) => ({ name: p.name, summary: p.text })),
      foundStories: m ? m.found : stories.length, totalStories: m ? m.total : stories.length, totalPlaces: places.length,
      next: (m && m.nextLine) || today.next || undefined,
      location: located, best, discovery,
      // the results offer the thing most lately found, or the chapter in hand
      highlight: entries ? entries - 1 : 0,
    };
  };
  bus.on('place:first', (e) => {
    located = typeof e.name === 'string' ? e.name : undefined;
    const i = providers.places().filter((p) => p.found).findIndex((p) => p.name === located);
    discovery = i >= 0 ? { tab: 1, index: i } : undefined;
    d.cue('place');
  });
  // 02 offers the breach line as the current reaches it (01's event): Astra's own cue for it
  bus.on('event:offer', (e) => { if (typeof e.event === 'string' && e.event.startsWith('breach')) d.cue('breach'); });
  bus.on('tide:kept', () => d.cue('week'));
  bus.on('tide:lighthouse', () => d.cue('week'));
  bus.on('tide:harbour', () => d.cue('week'));
  bus.on('passage:end', (e) => {
    if (!e.best) return;
    const s = num(e.seconds, 0);
    best = `${typeof e.name === 'string' ? e.name : 'A passage'} · ${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
    d.cue('streak');
  });

  // ------------------------------------------------------------------ preferences

  const plan = (): { body: string; length: string; mood: string } => {
    const t = providers.today();
    const planned = typeof prefs.planBody === 'string' && providers.bodies().some((b) => b.id === prefs.planBody) ? (prefs.planBody as string) : subjectNow();
    return { body: planned, length: t.length, mood: t.mood };
  };
  const flightSettings = (): Rec | null => (src.flight()?.settings as Rec | undefined) ?? null;
  const readPrefs = (): Partial<Prefs> => {
    hookLeaps();
    const p = plan();
    const lengths = LENGTHS.map((l) => l.id as string), moods = [...MOODS] as string[];
    const assist = src.assist();
    const fl = flightSettings(), bird = src.section('bird');
    const body = arcade.body.state();
    const out: Partial<Prefs> = {
      animal: nameOf(p.body) ?? 'Dolphin',
      duration: Math.max(0, lengths.indexOf(p.length)), energy: Math.max(0, moods.indexOf(p.mood)),
      input: providers.input(),
      guide: prefs.guide !== false,
      theme: THEMES.includes(prefs.theme) ? prefs.theme : 'auto',
      night: bayNight(),
      // a save with no style of its own shows Astra Reference, and is not written until the player chooses
      glass: prefs.glass && GLASS.includes(prefs.glass) ? GLASS.indexOf(prefs.glass) : 3,
      large: prefs.size === 'large',
      bend: prefs.liquid !== false,
      introduced: prefs.introduced === true,
      flightGuided: prefs.flightGuided === true,
      openBay: src.openBay(),
      outfit: clamp(Math.round(num(prefs.outfit, 0)), 0, 2),
      calibrated: prefs.calibrated === true,
      upright: body.source !== 'none' ? body.calibrated : prefs.upright === true,
      ...soundPrefs(),
    };
    if (assist !== null) out.assist = Math.max(0, ASSIST.indexOf(assist));
    // mouse aim: 18's scheme for the aircraft ('wt' is aim by the pointer, 'classic' the keys), 05's switch for the animals
    const kind = providers.bodies().find((b) => b.id === p.body)?.kind;
    const aim = kind === 'bird' && bird && typeof bird.mouseAim === 'boolean' ? bird.mouseAim : fl && typeof fl.scheme === 'string' ? fl.scheme === 'wt' : bird && typeof bird.mouseAim === 'boolean' ? bird.mouseAim : null;
    if (aim !== null) out.aim = aim;
    const sens = fl && typeof fl.sensitivity === 'number' ? fl.sensitivity : bird && typeof bird.aimSensitivity === 'number' ? bird.aimSensitivity : null;
    if (sens !== null) out.sensitivity = clamp(Math.round(sens * 20) / 20, 0.25, 3);
    return out;
  };

  const setPref = (key: keyof Prefs, value: Prefs[keyof Prefs]): void => {
    const st = src.settings();
    switch (key) {
      case 'animal': { const s = byName(value as string); if (s) { prefs.planBody = s.id; d.save(); } break; }
      case 'duration': { const id = LENGTHS[value as number]?.id; if (id) providers.setLength(id); break; }
      case 'energy': { const id = MOODS[value as number]; if (id) providers.setMood(id); break; }
      case 'assist': { const id = ASSIST[value as number]; if (id && src.assist() !== null) src.setAssist(id); break; }
      case 'input': providers.setInput(value as 0 | 1 | 2); break;
      case 'guide': prefs.guide = value; d.save(); break;
      case 'theme': prefs.theme = value as UiPrefs['theme']; d.save(); d.applied('theme'); break;
      case 'glass': { const g = GLASS[value as number]; if (g) { prefs.glass = g; d.save(); d.applied('glass'); } break; }
      case 'large': prefs.size = value ? 'large' : 'standard'; d.save(); d.applied('size'); break;
      case 'bend': prefs.liquid = !!value; d.save(); d.applied('liquid'); break;
      case 'introduced': prefs.introduced = !!value; d.save(); break;
      case 'flightGuided': prefs.flightGuided = !!value; d.save(); break;
      case 'outfit': prefs.outfit = value; d.save(); break;
      case 'calibrated': prefs.calibrated = !!value; d.save(); break;
      case 'upright': prefs.upright = !!value; d.save(); break;
      case 'aim': {
        if (flightSettings()) src.setFlight('scheme', value ? 'wt' : 'classic');
        const bird = src.section('bird');
        if (bird) { bird.mouseAim = !!value; src.changed('bird', 'mouseAim', !!value); }
        break;
      }
      case 'sensitivity': {
        if (flightSettings()) src.setFlight('sensitivity', value);
        const bird = src.section('bird');
        if (bird) { bird.aimSensitivity = value; src.changed('bird', 'aimSensitivity', value); }
        break;
      }
      case 'sound': src.setMuted(!value); break;
      case 'narration': {
        // (06's contract: only `voiceOn` is written, in the live section, then `changed('sound', 'voiceOn', value)` once)
        const s = sound() ?? src.sectionOrMake('sound', {});
        s.voiceOn = !!value;
        src.changed('sound', 'voiceOn', !!value);
        break;
      }
      case 'volume': case 'music': {
        const s = sound() ?? src.sectionOrMake('sound', {});
        const field = key === 'volume' ? 'master' : 'music';
        s[field] = clamp((value as number) / 100, 0, 1);
        src.changed('sound', field, s[field]);
        break;
      }
      case 'night': setNight(!!value); break;
      case 'openBay': if (src.book()) { st.openBay = !!value; src.changed('current', 'openBay', !!value); } break;
    }
  };

  // ------------------------------------------------------------------ what Astra asks for

  let feeling = -1, effort = -1, trialAt = -1, standAt = 0, calibratingTrial = false;

  const game: TidewaterGame = {
    canvas: canvasOf,
    subjects,
    read(): Reading {
      keepDay();
      const held = k.hud.card.open !== 'none';
      everyFrame(held);
      const s = arcade.sample();
      const o = since();
      const dol = arcade.app.playerMode === 'dolphin' ? (app.dolphin as Rec | undefined) : undefined;
      const hud = dol && isObj(dol.controls) && isFn(dol.controls.hudState) ? (dol.controls.hudState() as Rec) : null;
      const body = arcade.body.state();
      const input = providers.input();
      const t = tele();
      const c = core();
      const paused = k.hud.card.open !== 'none';
      const dk = dockNow();
      return {
        subject: subjectNow(),
        speedKmh: Math.max(0, s.speed * 3.6),
        elapsed: o.elapsed, remaining: remaining(),
        kicks: o.kicks, leaps: o.leaps, bestM: o.bestM,
        diving: !!(c && c.diving),
        power: clamp(num(hud?.swimLevel, 0), 0, 1),
        // (a bank of 50 degrees and a climb of 20 read as full deflection on Astra's cues)
        turn: t ? clamp(t.bank / 0.87, -1, 1) : 0, pitch: t ? clamp(t.pitch / 0.35, -1, 1) : 0,
        flight: flightNow(), dock: dk,
        input,
        lost: input !== 2 && body.phase === 'lost',
        centering: input !== 2 && body.phase === 'standing' && body.calibrations > 0 ? (1 - body.standing) * 3 : null,
        hold: input !== 2 ? hold(paused) : 0,
        // the aircraft's own cue that she is a long way out; for every other body, the water's own limit (edgeStep)
        edge: t && t.kind === 'fly' ? t.cue === 'back' : edge.on,
        turnedBack: t && t.kind === 'fly' ? true : edge.turned,
        hint: lineNow(input, paused),
      };
    },
    attempt: () => d.lastLeap(),
    week, log, conditions,
    prefs: readPrefs,
    setPref,
    launch(p: Plan): void {
      // become the character now: never while it was only being chosen or read about
      if (subjectNow() !== p.animal) providers.become(p.animal);
      const len = LENGTHS[p.duration]?.id, mood = MOODS[p.energy];
      if (len && providers.today().length !== len) providers.setLength(len);
      if (mood && providers.today().mood !== mood) providers.setMood(mood);
      d.leapsReset();
      discovery = undefined; located = undefined; best = undefined;
      dock.state = 'open'; dock.boarded = false; dock.out = dock.came = false; lastDist = Infinity; closing = 0; course = 'free'; stick.turn = stick.pitch = 0;
      endTurn(); edge.reset(); way.t = 0; stepped = null;
      // 02 composes a current once, with the length and liveliness of that moment. A new outing is a new current
      // when the last one has run, or when the plan has changed since it was composed. Never while only planning.
      const dir = director();
      if (dir) {
        const o = isObj(dir.outing) ? dir.outing : null, pl = isObj(dir.plan) ? dir.plan : null;
        const stale = !o || o.phase !== 'offered';
        const differs = !!pl && ((!!len && pl.length !== len) || (!!mood && pl.mood !== mood));
        if ((stale || differs) && isFn(dir.again)) dir.again();
        if (isFn(dir.begin)) dir.begin();
      }
      mark();
    },
    finish: () => providers.finish(),
    ended: () => { d.endingDone(feeling, effort); feeling = effort = -1; },
    hold: (on) => d.holdBay(on),
    timed: () => directed(),
    nativeKey(code: string): boolean {
      // Space is the dolphin's kick and an animal's wingbeat; a rowing boat has no use for it (her stroke is W)
      if (code === 'Space') { const kind = kindNow(); return kind !== 'row' && kind !== 'paddle'; }
      return true;
    },
    // tied up, the keys that row and steer her are not hers until she is cast off
    blocks: (code: string) => dock.state === 'tied' && (code === 'KeyW' || code === 'KeyS' || code === 'KeyA' || code === 'KeyD' || code.startsWith('Arrow') || code === 'Space'),
    kick(): void {
      const kind = kindNow();
      if (dock.state === 'tied') return;
      if (kind === 'row' || kind === 'paddle') { if (!rowJob) key('KeyW', true); rowJob = performance.now() + 1300; return; }
      key('Space', true); key('Space', false);
    },
    key,
    // as the player pressed it, in the page's own document, where the game listens
    pass: (e: KeyboardEvent) => giveKey(e.type === 'keyup' ? 'keyup' : 'keydown', e.code, e.key, { repeat: e.repeat, shiftKey: e.shiftKey }),
    steer(turn: number, pitch: number): void { stick.turn = clamp(turn, -1, 1); stick.pitch = clamp(pitch, -1, 1); if (turn || pitch) course = 'free'; },
    aimStart(): void {
      // 18 and 05 each take the pointer on a press on the game's canvas, when their own rules say it is wanted
      const c = canvasOf();
      if (c && !aimLocked()) c.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true }));
    },
    aimLocked,
    cancelDive(): boolean {
      // 01 lets go of a held dive without the burst when the window loses the focus: the same is said to it here
      if (!verb()) return false;
      window.dispatchEvent(new Event('blur'));
      return true;
    },
    signal(action: SignalAction): boolean {
      const c = active();
      const fleet = src.fleet();
      switch (action) {
        case 'recenter': case 'center': if (arcade.body.state().source === 'none') return false; arcade.body.recalibrate(); return true;
        case 'keys': providers.setInput(2); return true;
        case 'sound': case 'dismiss': return true;
        // ---- the float
        case 'tie': if (dock.state !== 'alongside') return false; dock.state = 'tied'; dock.boarded = false; return true;
        case 'step': {
          if (dock.state !== 'tied' || !c) return false;
          lastCraft = c.id;
          if (!fleet.leave(false)) return false;
          // the fleet puts a player who came from the water back in it, and one who came on foot on the float
          if (arcade.app.playerMode === 'dolphin') { dock.state = 'open'; dock.boarded = false; dock.out = dock.came = false; stepped = { text: `${c.name} tied up`, until: performance.now() + 4000 }; }
          else dock.state = 'ashore';
          return true;
        }
        case 'board': if (dock.state !== 'ashore' || !lastCraft) return false; if (!fleet.board(lastCraft)) return false; dock.state = 'tied'; dock.boarded = true; return true;
        // (cast off, she is on open water until she has been away from the float again: not "at the float" the next moment)
        case 'cast': if (dock.state !== 'tied') return false; dock.state = 'open'; dock.boarded = false; dock.out = dock.came = false; return true;
        // ---- the flight
        case 'released': stick.turn = stick.pitch = 0; if (aimLocked()) document.exitPointerLock(); return true;
        case 'level': course = 'free'; stick.turn = stick.pitch = 0; return aimAt(0);
        case 'climb': {
          const t = tele();
          // (an aircraft only: 05 offers no aim from outside, so this does nothing for an animal)
          if (!t || t.kind !== 'fly') return false;
          // on the water this is "Lift off": the lever opened, and 18's own hand lifts her when she has the speed
          if (t.onWater) lever('KeyW', 3500);
          if (!aimAt(t.onWater ? 0.1 : 0.21)) return t.onWater;
          course = 'up'; courseUntil = performance.now() + 14000;
          return true;
        }
        case 'descend': if (!aimAt(-0.14)) return false; course = 'down'; courseUntil = performance.now() + 14000; return true;
        // "Land": level, and the lever closed. She settles onto the water as she slows, by her own rules.
        case 'land': { const t = tele(); if (!t || t.kind !== 'fly') return false; course = 'free'; aimAt(0); lever('KeyS', 4000); return true; }
        case 'homeward': {
          // a swimmer, a rower, a flying animal: the body's own turn key, held until it points at the float
          if (!c || c.kind !== 'fly') return turnHome();
          // an aircraft, toward the float: her own home mark gives the bearing
          const f = flightApi(), mk = c && isFn(c.homeMark) ? (c.homeMark() as Rec | null) : null, p = arcade.sample();
          if (!f || !isFn(f.aim) || !isObj(mk)) return false;
          f.aim(Math.atan2(num(mk.x, 0) - p.x, num(mk.z, 0) - p.z), 0.05);
          return true;
        }
      }
      return false;
    },
    calibrate(trial: boolean): void {
      if (trial) { const t = providers.seaTrial(); if (t) { t.start(); trialAt = performance.now(); } else trialAt = -1; }
      else { const t = providers.standTall(); if (t) { t.start(); standAt = performance.now(); } }
      calibratingTrial = trial;
    },
    calibration(): number {
      if (calibratingTrial) {
        const t = providers.seaTrial();
        if (!t || trialAt < 0) return -1;
        const sec = Math.floor((performance.now() - trialAt) / 1000);
        return !t.active && sec > 1 ? 40 : Math.min(39, sec);
      }
      const t = providers.standTall();
      if (!t) return -1;
      if (standAt && t.phase === 'ready') return 3;
      return Math.min(2, Math.floor(clamp(t.progress, 0, 1) * 3));
    },
    reflect(f: number, e: number): void { feeling = f; effort = e; },
    backup: {
      // (a copy of the choices Astra shows, kept in 07's own section: it is not the whole progress document)
      read: async () => (isObj(prefs.copy) && isObj((prefs.copy as Rec).astra) ? (prefs.copy as Rec).astra : null),
      write: async (value: Prefs) => { prefs.copy = { ...(isObj(prefs.copy) ? prefs.copy : {}), astra: { ...value }, at: k.clock.dayKey() }; d.save(); },
    },
    wake: () => d.wake(),
    providers(): Provider[] {
      // Each is looked for where its owner put it, now: a part that goes away is seen to have gone. A craft is in the
      // build when the fleet holds it, whether or not the log has opened it to this player yet (a new player's
      // roster is short; the build is not).
      const fleet = src.fleet() as unknown as Rec;
      const ids = new Set((Array.isArray(fleet.crafts) ? (fleet.crafts as Rec[]) : []).map((c) => String(c.id)));
      const has = (list: string[]): boolean => list.every((id) => ids.has(id));
      const dir = director(), v = verb(), f = flightApi(), b = bay();
      return [
        { id: '01-verb', name: '01 the verb', present: !!v && isObj(v.core), without: 'no dive on hold, no burst on release' },
        { id: '02-director', name: '02 the current', present: !!dir && isFn(dir.begin), without: 'the plan’s minutes are counted by the interface’s own clock' },
        { id: '02-book', name: '02 the book', present: !!src.book(), without: 'Open bay is always on' },
        { id: '03-oars', name: '03 oars', present: has(['rowboat', 'scull']), without: 'no rowing boat to choose' },
        { id: '04-seaplanes', name: '04 seaplanes', present: has(['m33', 's6b', 'mc72']), without: 'no aircraft to choose' },
        { id: '05-bird', name: '05 the animals', present: has(['pteranodon', 'butterfly']), without: 'no flying animal to choose' },
        { id: '06-sound', name: '06 sound', present: !!sound(), without: 'Narration and the two levels are kept and nothing plays them' },
        { id: '08-bay', name: '08 the bay', present: !!b && isFn(b.world) && isFn(b.mood), without: 'Night in the bay shows the hour and cannot change it' },
        { id: '18-flight', name: '18 flight', present: !!f && isFn(f.aim), without: 'no aim, climb, skim or landing for an aircraft' },
      ];
    },
    // (the words other owners' checks have read since 2026-12-23: "<nn> <name>: not in this build; <what then>")
    missing(): string[] { return this.providers().filter((p) => !p.present).map((p) => `${p.name}: not in this build; ${p.without}`); },
    weekFacts,
    edgeFacts: () => ({ on: edge.on, dist: Number.isFinite(edge.dist) ? Math.round(edge.dist) : null, turning: !!turnJob, way: way.on }),
  };
  return game;
}
