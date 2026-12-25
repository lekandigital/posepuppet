// The verb, wired into the page (prompt 01 The Verb): surge and breach.
//
// What lives where:
//   packages/body-input/src/legs.ts   the squat, the burst, hops, kick quality (in the body signal)
//   src/dolphin/sim.ts (opt-in)       the launch, the air, the entry, the skip, the cruise by tier
//   src/dolphin/cameraRig.ts (opt-in) the breach shot
//   verb/core.ts                      the state machine: surge, coil, burst, chains (pure)
//   verb/calibration.ts               the calibration object, the sea trial, following the player (pure)
//   verb/tuning.ts                    every number
//   this file                         the wiring: signals in, events out, the simulation and the camera
//                                     told, the default interface slots driven, state for the harness
//
// The verb publishes events and never calls sound or interface. Until 06 Sound and 07 Glass land it
// drives Keel's default slots (ring, cue, toast, a label in the world) so the timing can be seen.
// With ?verb=off none of this is constructed and the dolphin is as it was at game-keel-v1.

import type { BodySignal } from '@bodyarcade/body-input';
import { Vector3 } from '../../../vendor/tidewater/src/engine/index.js';
import { SPRAY } from '../../../vendor/tidewater/src/fx/Spray.js';
import { defineModule } from '../kernel';
import type { Arcade } from '../index';
import type { SwimSim } from '../../dolphin/sim';
import { VERB_SIM } from '../../dolphin/sim';
import type { CameraRig } from '../../dolphin/cameraRig';
import type { VerbControlModel } from '../../input/swimControls';
import { VerbCore, type Leap, type VerbSignal, type VerbSimView } from './core';
import {
  Adapter, FramingWatch, SeaTrial, calibrationSummary, defaultCalibration, legsConfigFor, sanitizeCalibration, thresholdsFor, type Calibration,
} from './calibration';
import { ASSIST, LEGS, VERB, type AssistMode, type Framing } from './tuning';
import './events';

interface DolphinLike {
  sim: SwimSim;
  rig: CameraRig;
  controls: { setVerbModel?(m: VerbControlModel | null): void; hudState(): { source: string } };
  state(): { phase: 'swim' | 'air'; x: number; y: number; z: number; yaw: number; speed: number; waterlineM: number; depthHere: number; controlled: boolean };
}
interface SprayLike { emit(p: unknown, v: unknown, count: number, size: number, kind: number, opts?: Record<string, number>): void }

/** what the events and other owners reach through arcade.verb */
export interface VerbApi {
  core: VerbCore;
  calibration(): Calibration;
  framing(): Framing;
  assist(): AssistMode;
  /** shift the kick's target cadence band (sprint events): 1 = the player's own cadence */
  setBandShift(k: number): void;
  /** the sea trial is running */
  trialActive(): boolean;
  /** run the sea trial again (the gear sheet) */
  recalibrate(): void;
  /** Call off a sea trial that is running (07's request of 2026-12-25: its Sea trial page can be left
   *  at any second). Nothing is learned from it: the calibration is what it was before the trial
   *  began. A trial the player has called off is not sprung on them again in this visit (not at the
   *  next standing start, not when the director lets a held one go): `recalibrate()` starts one when
   *  they ask, and a framing that has still never been measured is offered its trial again on the
   *  next visit. Publishes `trial:cancel`. False if none was running */
  cancelTrial(): boolean;
  /** "A menu holds the dolphin" (Lekan, 2026-12-25). OPT-IN: nothing is held until this is given a
   *  function, and `setHold(null)` takes it away again. While the function answers true:
   *   - the player's simulation is not stepped (the host's own `update(dt, { paused: true })`, the
   *     path the free camera has always used: no sim step, the camera left where it is, the animation
   *     kept alive), so the dolphin is where it was and has the speed it had when the hold ends;
   *   - the verb takes no body signal and no key (no kick is counted, no squat begins, no burst
   *     launches, the sea trial's steps do not run on), and what the body did meanwhile is not
   *     credited afterwards.
   *  For the kernel: `arcade.verb.setHold(() => k.hud.card.pauses)` is the whole of it for the dolphin */
  setHold(fn: (() => boolean) | null): void;
  /** the verb is being held now */
  held(): boolean;
  /** hold the sea trial back (true) until released (false): the director may want it inside its
   *  warm-up, led by Luma, instead of straight after the standing start. A trial that was due starts
   *  when it is released */
  holdTrial(on: boolean): void;
  /** the sea trial is due (a new player in this framing) but has not started */
  trialDue(): boolean;
  /** called with every scored leap */
  onLeap(cb: (leap: Leap) => void): () => void;
  /** called with every skip */
  onHop(cb: (count: number, speed: number) => void): () => void;
  /** the dolphin's state as the verb sees it */
  view(): VerbSimView | null;
  /** Another body's calibrated values (03: stroke length; 05: each flying animal's span, raise and
   *  beat), kept in the calibration of the framing in use under `extra[owner]`: merged into what is
   *  there, saved with the progress document, and published as `body:calibrated`. Flat numeric keys. */
  setExtra(owner: string, values: Record<string, number>): void;
}

const TIER_NAME = ['', 'Ripple', 'Swell', 'Surge'];
/** the key cap shown beside the verb's cue when it is mirrored into Tidewater's prompt pill */
const CUE_KEY = '≈';
const HELP = {
  title: 'Your body, as a dolphin',
  lines: [
    { move: 'Kick in rhythm', does: 'Swim. Deep, steady kicks build the surge: ripple, swell, surge.' },
    { move: 'Lean sideways', does: 'Turn.' },
    { move: 'Squat', does: 'Dive. Hold it a moment to wind the coil.' },
    { move: 'Stand up fast', does: 'Burst out of the sea. Arms up adds a little.' },
    { move: 'Stand tall and still', does: 'A clean entry. Clean entries chain.' },
    { move: 'Quick shallow dips', does: 'Skip along the surface, faster than swimming.' },
    { move: 'At a keyboard', does: 'Tap Space to kick, hold C to dive, let go to burst.' },
  ],
};
const HELP_FOLD = {
  title: 'Your body, as a dolphin',
  lines: [
    { move: 'Ripple your body in rhythm', does: 'Swim. Deep, steady kicks build the surge: ripple, swell, surge.' },
    { move: 'Lean sideways', does: 'Turn.' },
    { move: 'Fold forward', does: 'Dive. Hold it a moment to wind the coil.' },
    { move: 'Sit tall fast, arms up', does: 'Burst out of the sea.' },
    { move: 'Tall and still', does: 'A clean entry. Clean entries chain.' },
  ],
};

export default defineModule({
  id: 'verb',
  order: 80,
  install(k, a) {
    const arcade = a as Arcade;
    const app = arcade.app as unknown as {
      dolphin: DolphinLike | null; playerMode: string; spray?: SprayLike | null; cameraWaterHeight?: number;
      terrainData?: { heightAt(x: number, z: number): number };
    };
    const dol = app.dolphin;
    if (!dol || !dol.sim || typeof dol.sim.setVerb !== 'function' || k.flags.get('verb') === 'off') return;
    const sim = dol.sim, rig = dol.rig;
    sim.setVerb(true);
    rig.levelInAir = true;
    const camOn = k.flags.get('breachCam') !== 'off';
    const debug = k.flags.has('verbDebug');

    // ---- the island (the breach shot looks toward it): the middle of the land, found once
    const island = (() => {
      const t = app.terrainData;
      if (!t) return null;
      let sx = 0, sz = 0, n = 0;
      for (let x = -400; x <= 400; x += 20) for (let z = -400; z <= 400; z += 20) if (t.heightAt(x, z) > 1.5) { sx += x; sz += z; n++; }
      return n > 0 ? { x: sx / n, z: sz / n } : null;
    })();

    // ---- what the world remembers of this player
    const store = arcade.progress.section('verb', {
      calibration: {} as Record<string, unknown>,
      bestM: 0, bestChain: 0, leaps: 0, runs: 0, hops: 0,
    });

    // ---- assist and framing
    const assistOf = (): AssistMode => sim.assist;
    const ff = k.flags.get('framing');
    const forced: Framing | null = ff === 'waist' || ff === 'seated' || ff === 'full' ? ff : null;
    let framing: Framing = forced ?? 'full';
    const watch = new FramingWatch(forced, framing);

    let cal: Calibration = sanitizeCalibration(store.data.calibration[framing], framing);
    let adapter = new Adapter(cal);
    let bandShift = 1;
    let trial: SeaTrial | null = null;
    let trialRaw = false;
    let lastQ = 0;

    let coreRef: VerbCore | null = null;
    // ---- the hold (opt-in: see VerbApi.setHold). Off until a function is given
    let holdFn: (() => boolean) | null = null;
    let playerWrapped = false, droppedHeld = false, wasHeld = false;
    const heldNow = (): boolean => { if (!holdFn) return false; try { return !!holdFn(); } catch { return false; } };
    const leapSubs = new Set<(l: Leap) => void>();
    const hopSubs = new Set<(count: number, speed: number) => void>();

    const applyCalibration = (): void => {
      const c = trial && !trial.done ? trial.current() : cal;
      arcade.body.setVerbConfig(legsConfigFor(c, assistOf(), { raw: trialRaw, bandShift, overrides: LEGS }));
      const th = thresholdsFor(c);
      dol.controls.setVerbModel?.({ diveDepth: th.dive, diveFull: Math.max(VERB.DIVE_FULL, th.dive + 0.15), leanLeft: c.lean.left, leanRight: c.lean.right });
      if (coreRef) {
        coreRef.cueDepth = th.cue; coreRef.cueEarlyDepth = th.cueEarly; coreRef.diveDepth = th.dive;
        // waist-up and seated: the reach is the release, not a bonus on top of it
        coreRef.reachBonus = c.framing === 'full' ? VERB.REACH_BONUS : 0;
      }
    };
    const publishCalibration = (): void => {
      k.bus.emit('body:calibrated', { calibrations: arcade.body.state().calibrations, summary: calibrationSummary(cal) });
    };
    const saveCalibration = (): void => {
      store.data.calibration[framing] = cal as unknown as Record<string, unknown>;
      store.save();
    };

    // ---- the core: events out, the simulation and the camera told
    let view: VerbSimView | null = null;
    let lastAssist: AssistMode = assistOf();
    const core = new VerbCore(lastAssist, (type, data) => k.bus.emit(type, data), {
      launch(vy) {
        const d = dol.state();
        const ok = sim.launch(vy);
        if (ok && camOn && app.playerMode === 'dolphin') {
          rig.beginBreachShot({ x: d.x, z: d.z, yaw: d.yaw, depthM: Math.max(0, d.waterlineM - d.y), vy: Math.min(vy, VERB_SIM.EXIT_VY_MAX), angle: VERB_SIM.LAUNCH_ANGLE, toward: island });
        }
        return ok;
      },
      hop: (boost) => sim.hop(boost),
      boostLaunch: (f) => sim.boostLaunch(f),
    }, {
      burstAllowed: () => !trial || trial.burstAllowed,
      holdSurge: () => !!trial && trial.holdsSurge,
      kickFloor: () => (trial ? trial.kickFloor : 0),
      onKick: (amp, rate, q) => { lastQ = q; if (!trial) adapter.kick(amp, rate, q); },
      onSquat: (peak) => { if (!trial) adapter.squat(peak); },
      onStand: (p) => { if (!trial) adapter.stand(p); },
      onLeap: (leap) => {
        arcade.session.breach(Math.round(leap.metres * 10) / 10);
        arcade.log('breach', `${leap.metres.toFixed(1)} m ${leap.clean ? 'clean' : 'flat'}${leap.chain > 1 ? ' chain ' + leap.chain : ''}`);
        k.bus.emit('jump', { metres: Math.round(leap.metres * 10) / 10 });
        store.data.leaps++;
        if (leap.metres > store.data.bestM) store.data.bestM = Math.round(leap.metres * 100) / 100;
        if (leap.chain > store.data.bestChain) store.data.bestChain = leap.chain;
        for (const cb of leapSubs) cb(leap);
      },
    });

    coreRef = core;
    // ---- body signals, as they arrive (the cue rule: nothing waits for the next frame)
    let lastSigTs = -1;
    const toVerb = (s: BodySignal): VerbSignal => ({
      leanX: s.axes.leanX, leanY: s.axes.leanY, armsRaised: s.axes.armsRaised,
      depth: s.legs ? s.legs.squatDepth : 0, rate: s.legs ? s.legs.crouchRate : 0, burst: s.legs ? s.legs.burst : 0, hops: s.legs ? s.legs.hops : 0,
      kickCount: s.swim ? s.swim.count : 0, kickAmp: s.swim ? s.swim.amp : 0, kickRate: s.swim ? s.swim.rate : 0,
      kickQuality: s.swim && s.swim.quality !== undefined ? s.swim.quality : 0.6,
    });
    const onSignal = (s: BodySignal): void => {
      if (s.ts === lastSigTs) return;
      const dt = lastSigTs < 0 ? 1 / 30 : Math.min(0.25, Math.max(0, (s.ts - lastSigTs) / 1000));
      lastSigTs = s.ts;
      if (app.playerMode !== 'dolphin') return;
      // held (a menu is open): the signal is not the game's. What the body does meanwhile is not
      // counted when the hold ends either (the running counts are started again)
      if (heldNow()) { droppedHeld = true; return; }
      if (droppedHeld) { droppedHeld = false; core.resync(); }
      const v = toVerb(s);
      // framing: what the camera sees of the player, voted over the first second, then followed
      // if it changes for good (a player who sits down, or steps back into view)
      const first = !watch.settled;
      const f = watch.see(s.seated ? 'seated' : arcade.body.framingSeen(), core.squatting);
      if (f) setFraming(f, first);
      if (trial && !trial.done) {
        // Both arms up is also how a craft is boarded. With one on offer the trial does not ask for it:
        // it ends there with what it has measured (the reach keeps the value it had). 19 saw the trial's
        // swim end beside the float in the Moanara world, its last step board a craft, and the trial
        // left at that step for good (REQUESTS.md, 2026-12-20 07:47).
        if (trial.step === 'arms' && arcade.fleet.prompt) trial.finish();
        else trial.onSample({ leanX: v.leanX, armsRaised: v.armsRaised, depth: v.depth, rate: v.rate, kickCount: v.kickCount, kickAmp: v.kickAmp, kickRate: v.kickRate, burst: v.burst }, dt);
        onTrialProgress();
      }
      core.onSignal(v);
    };
    arcade.body.onSignal(onSignal);
    // an external producer (a PosePuppet tab) arrives by window message; the body layer's own are deduped by timestamp
    window.addEventListener('message', (ev: MessageEvent) => {
      const d = ev.data as { t?: string; signal?: BodySignal };
      if (d && d.t === 'bodyarcade.body-input.v1' && d.signal && !arcade.body.active()) onSignal(d.signal);
    });

    // ---- the keyboard, so the verb can be tried at a desk (the body is the instrument; this is not):
    // each tap of Space is a kick of middling quality, C held is a full squat, letting go is a burst
    // at the player's own speed. Only while the keyboard is what is driving the dolphin.
    let keyC = false, keyBurst = false;
    const typing = (e: KeyboardEvent): boolean => { const t = e.target as HTMLElement | null; return !!t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable === true); };
    window.addEventListener('keydown', (e) => { if (e.code === 'KeyC' && !typing(e) && !e.ctrlKey && !e.metaKey && !e.altKey) keyC = true; });
    window.addEventListener('keyup', (e) => { if (e.code === 'KeyC') { if (keyC) keyBurst = true; keyC = false; } });
    window.addEventListener('blur', () => { keyC = false; keyBurst = false; });
    let lastSource = '';
    const keyboardSignal = (): VerbSignal | null => {
      const src = dol.controls.hudState().source;
      if (src !== lastSource) { lastSource = src; core.resync(); }
      if (app.playerMode !== 'dolphin' || src !== 'keyboard') { keyBurst = false; return null; }
      const burst = keyBurst ? 1 : 0;
      keyBurst = false;
      return { leanX: 0, leanY: 0, armsRaised: 0, depth: keyC ? 1 : 0, rate: keyC ? 0.5 : burst ? -1 : 0, burst, hops: 0, kickCount: sim.state.kickCount, kickAmp: 0.8, kickRate: 1.2, kickQuality: 0.7 };
    };

    // ---- framing
    /** `start`: straight after a standing start (a sea trial may begin); otherwise a change mid-play */
    function setFraming(f: Framing, start: boolean): void {
      const changed = f !== framing;
      framing = f;
      if (changed) {
        // each framing has its own calibration; a trial under way was for the other one
        cal = sanitizeCalibration(store.data.calibration[framing], framing);
        adapter = new Adapter(cal);
        if (trial) { trial = null; trialRaw = false; }
      }
      k.bus.emit('body:framing', { framing });
      k.hud.help.set((f === 'full' ? HELP : HELP_FOLD).title, (f === 'full' ? HELP : HELP_FOLD).lines);
      applyCalibration();
      if (start) maybeStartTrial();
      else {
        // mid-play (the player sat down, or stood back up): no trial is sprung on them. One is due if
        // this framing has never been measured; the generic or stored values serve until then
        if (cal.source === 'default' && trialFlag !== 'skip' && !trialDismissed) trialDue = true;
        publishCalibration();
      }
    }

    // ---- the sea trial
    const trialFlag = k.flags.get('trial');
    let trialHeld = false, trialDue = false;
    /** the player called a trial off in this visit: none starts by itself again (cancelTrial) */
    let trialDismissed = false;
    function maybeStartTrial(): void {
      if (trial || trialFlag === 'skip' || (trialDismissed && trialFlag !== 'force')) { publishCalibration(); return; }
      if (cal.source !== 'default' && trialFlag !== 'force') { publishCalibration(); return; }
      if (trialHeld) { trialDue = true; publishCalibration(); return; }
      startTrial();
    }
    function startTrial(): void {
      trialDue = false;
      trial = new SeaTrial(framing, defaultCalibration(framing));
      trialRaw = false;
      applyCalibration();
      k.bus.emit('trial:step', { step: trial.step, index: 0, of: 8, cue: trial.cue()?.text ?? '' });
    }
    function onTrialProgress(): void {
      if (!trial) return;
      for (const step of trial.drain()) {
        const raw = trial.raw;
        if (raw !== trialRaw || step === 'squat-2' || step === 'done') { trialRaw = raw; applyCalibration(); }
        if (step === 'done') {
          // (what other bodies have put under `extra` is kept through a new trial)
          const extra = cal.extra;
          cal = sanitizeCalibration(trial.current(), framing);
          cal.extra = { ...extra, ...cal.extra };
          adapter = new Adapter(cal);
          trial = null;
          trialRaw = false;
          applyCalibration();
          saveCalibration();
          k.bus.emit('trial:done', { summary: calibrationSummary(cal) });
          publishCalibration();
          k.hud.toast.show({ text: 'Sea trial done. The bay knows your stroke.', ms: 2600 });
          return;
        }
        k.bus.emit('trial:step', { step, index: trial.index, of: 8, cue: trial.cue()?.text ?? '' });
      }
    }

    // the standing start: every time upright is (re)captured the framing is looked at again
    k.bus.on('body:calibrated', (d) => {
      if (d.summary !== undefined) return; // our own publication
      const f = watch.restart();
      if (f) setFraming(f, true);
    });
    applyCalibration();

    // ---- splashes (Tidewater's own spray emitter: nothing new is drawn)
    const spray = app.spray ?? null;
    const p3 = new Vector3(), v3 = new Vector3();
    const splash = (x: number, y: number, z: number, vx: number, vz: number, kind: 'flat' | 'clean' | 'hop' | 'boil'): void => {
      if (!spray) return;
      p3.set(x, y + 0.1, z);
      if (kind === 'flat') {
        // a wall of spray: it should be funny
        for (let i = 0; i < 3; i++) {
          v3.set(vx * 0.25, 5.5 + i * 1.5, vz * 0.25);
          spray.emit(p3, v3, 34, 0.26, SPRAY.SPRAY, { spread: 4.2, jitter: 0.7, life: 2.2, sizeJitter: 0.8 });
          spray.emit(p3, v3, 40, 0.03, SPRAY.DROPLET, { spread: 5, jitter: 0.6, life: 2.0 });
        }
        v3.set(vx * 0.1, 2.2, vz * 0.1);
        spray.emit(p3, v3, 26, 0.5, SPRAY.MIST, { spread: 3.2, jitter: 0.5, life: 2.6 });
      } else if (kind === 'clean') {
        v3.set(vx * 0.1, 2.4, vz * 0.1);
        spray.emit(p3, v3, 10, 0.02, SPRAY.DROPLET, { spread: 1.2, jitter: 0.3, life: 1.1 });
      } else if (kind === 'boil') {
        // the water lifts where the dolphin is about to come out: the eye is drawn there before it does
        v3.set(vx * 0.15, 1.3, vz * 0.15);
        spray.emit(p3, v3, 14, 0.3, SPRAY.MIST, { spread: 1.3, jitter: 0.4, life: 0.9 });
        spray.emit(p3, v3, 10, 0.02, SPRAY.DROPLET, { spread: 1.1, jitter: 0.4, life: 0.7 });
      } else {
        // a skip: a little spray thrown forward, nothing that hides the dolphin
        v3.set(vx * 0.35, 1.5, vz * 0.35);
        spray.emit(p3, v3, 9, 0.02, SPRAY.DROPLET, { spread: 0.9, jitter: 0.3, life: 0.8 });
        spray.emit(p3, v3, 3, 0.14, SPRAY.SPRAY, { spread: 0.7, jitter: 0.4, life: 0.8, sizeJitter: 0.5 });
      }
    };

    // ---- the frame
    // was the moment on screen? Counted over the airborne frames of each breach shot
    const shotStats = { airFrames: 0, underFrames: 0, onScreen: 0, last: { air: 0, under: 0, on: 0 } };
    let shotWasOn = false;
    let wlPrev = 0, swell = 0;
    let lastEntrySeq = 0, lastAirSeq = 0, boiled = false;
    let label: { x: number; y: number; z: number; text: string; until: number } | null = null;
    let ringKey = '', cueKey = '', numKey = '', resultUntil = 0;
    /** an event (or the Breach game) is showing its own number: the leap's stays out of its way */
    const eventNumber = (): boolean => k.hud.number.entries().some(([key, n]) => key !== 'verb:leap' && n.style === 'big');
    let helpFor = '';
    let taught = 0; // leaps made this visit: the teaching cues stop after a few
    let saveT = 0;
    const offAir = k.bus.on('air:start', () => { /* (kept for symmetry; the shot begins at the burst) */ });
    void offAir;
    k.bus.on('surge:tier', (d) => {
      if (d.direction === 'up' && d.tier > 0) k.hud.toast.show({ text: TIER_NAME[d.tier], ms: 1400 });
    });
    k.bus.on('verb:run', (d) => { store.data.runs++; k.hud.toast.show({ text: `A run of ${d.chain}!`, ms: 2200 }); });
    k.bus.on('porpoise', (d) => { store.data.hops++; for (const cb of hopSubs) cb(d.count, d.speed); });

    k.registry.systems.add({
      id: 'verb', order: 45,
      drive(dt) {
        // before rendering: the simulation's inputs for the next step, the camera's
        const vb = sim.verb;
        if (!vb) return;
        const inp = core.simInputs();
        vb.formIn = inp.formIn;
        vb.spinIn = inp.spinIn * arcade.steerSign; // the same sense as the bank a lean gives
        vb.soft = inp.soft;
        vb.float = inp.float;
        sim.setVerbCruise(inp.cruise);
        rig.setShotWater(app.cameraWaterHeight ?? 0);
        const want = core.diving && app.playerMode === 'dolphin' ? 1 : 0;
        rig.diveClose += (want - rig.diveClose) * Math.min(1, dt * 3);
        // skipping: the chase eye holds a steady height above the water (up quickly, down gently)
        const skim = core.hopRun > 0 && app.playerMode === 'dolphin' ? 1 : 0;
        rig.skimLift += (skim - rig.skimLift) * Math.min(1, dt * (skim ? 4 : 1.2));
        if (rig.skimLift < 0.01) rig.skimLift = 0;
      },
      update(f) {
        const vb = sim.verb;
        if (!vb) return;
        const d = dol.state();
        const dolphinMode = app.playerMode === 'dolphin';
        if (assistOf() !== lastAssist) { lastAssist = assistOf(); core.assist = lastAssist; applyCalibration(); }

        // the sea surface at the dolphin: rising or falling (for the swell bonus)
        const rate = f.dt > 0 ? (d.waterlineM - wlPrev) / f.dt : 0;
        wlPrev = d.waterlineM;
        swell += (rate - swell) * Math.min(1, f.dt * 6);

        view = {
          phase: d.phase, depthM: Math.max(0, d.waterlineM - d.y), floorM: d.depthHere, speed: d.speed,
          launching: !!vb.launch, hopping: vb.hopping, airSeq: vb.airSeq, apexSeq: vb.apexSeq, airHop: vb.air.hop,
          apexM: vb.air.apexY, spins: Math.floor(Math.abs(vb.air.spin) / (2 * Math.PI) + 0.12), vy0: vb.air.vy0,
          entry: { seq: vb.entry.seq, clean: vb.entry.clean, hop: vb.entry.hop, apexM: vb.entry.apexM, spins: vb.entry.spins, airS: vb.entry.airS, nose: vb.entry.nose, rollOff: vb.entry.rollOff },
          swellRate: swell,
        };
        // (opt-in hold: a key that was down when the menu opened is not still down when it closes)
        const held = heldNow();
        if (held) { keyC = false; keyBurst = false; }
        else if (wasHeld) core.resync();
        wasHeld = held;
        if (dolphinMode && !f.paused && !held) {
          const ks = keyboardSignal();
          if (ks) core.onSignal(ks);
          core.update(f.dt, view);
        }

        // ---- the entry: the splash, the camera's cut back, the number in the world
        if (vb.entry.seq !== lastEntrySeq) {
          lastEntrySeq = vb.entry.seq;
          const e = vb.entry;
          if (e.hop) splash(d.x, d.waterlineM, d.z, sim.state.wvx, sim.state.wvz, 'hop');
          else {
            splash(d.x, d.waterlineM, d.z, sim.state.wvx, sim.state.wvz, e.clean ? 'clean' : 'flat');
            rig.endBreachShot();
            const l = core.lastLeap;
            if (l && l.metres >= VERB.LEAP_MIN_M) {
              taught++;
              const txt = `${l.metres.toFixed(1)} m${l.clean ? (l.chain > 1 ? ` · chain ${l.chain}` : ' · clean') : ' · flat!'}`;
              label = { x: d.x, y: d.waterlineM + Math.max(1.2, l.metres * 0.6), z: d.z, text: txt, until: f.t + 2.6 };
              resultUntil = f.t + 2.6;
            }
          }
        }
        if (vb.airSeq !== lastAirSeq) {
          lastAirSeq = vb.airSeq;
          if (vb.hopping) splash(d.x, d.waterlineM, d.z, sim.state.vx, sim.state.vz, 'hop');
        }
        // a launch on its way up: the water boils where it will break the surface, a moment before it does
        if (!vb.launch) boiled = false;
        else if (!boiled && view.depthM < 2.2 && dolphinMode) {
          boiled = true;
          const ahead = view.depthM / Math.tan(VERB_SIM.LAUNCH_ANGLE);
          splash(d.x + Math.sin(d.yaw) * ahead, d.waterlineM, d.z + Math.cos(d.yaw) * ahead, sim.state.wvx, sim.state.wvz, 'boil');
        }
        // the height, counting up beside the dolphin while it is in the air
        if (d.phase === 'air' && !vb.air.hop && dolphinMode) {
          const h = Math.max(0, d.y);
          if (h > 0.25) label = { x: d.x, y: d.y + 1.1, z: d.z, text: `${Math.max(h, view.apexM > 0 && vb.air.apexed ? view.apexM : 0).toFixed(1)} m`, until: f.t + 0.2 };
        }
        if (label && f.t < label.until && dolphinMode) k.markers.set({ id: 'verb:height', kind: 'label', x: label.x, y: label.y, z: label.z, label: label.text });
        else { k.markers.clear('verb:height'); label = null; }
        // the same number in the `number` slot (key 'verb:leap'), so it can be read from across the room
        // until 07 draws it in the world: the height while in the air, the result for a moment after
        let num: { label: string; value: string; foot: string; phase: string } | null = null;
        if (dolphinMode && !eventNumber()) {
          if (d.phase === 'air' && !vb.air.hop && Math.max(0, d.y) > 0.25) num = { label: 'Leap', value: Math.max(d.y, vb.air.apexed ? view.apexM : 0).toFixed(1), foot: core.chain > 0 ? `chain ${core.chain}` : '', phase: 'air' };
          else if (resultUntil > f.t && core.lastLeap) {
            const l = core.lastLeap;
            num = { label: l.clean ? (l.chain > 1 ? `Clean · chain of ${l.chain}` : 'Clean entry') : 'Flat!', value: l.metres.toFixed(1), foot: store.data.bestM > 0 ? `best ${store.data.bestM.toFixed(1)} m` : '', phase: 'result' };
          }
        }
        const nk = num ? `${num.label}|${num.value}|${num.foot}` : '';
        if (nk !== numKey) { numKey = nk; k.hud.number.set('verb:leap', num ? { style: 'big', unit: 'm', ...num } : null); }
        // was the moment on screen: the lens above the water, the dolphin inside the frame
        const shotOn = rig.breachShot().active;
        if (shotOn && !shotWasOn) shotStats.last = { air: 0, under: 0, on: 0 };
        shotWasOn = shotOn;
        if (shotOn && d.phase === 'air') {
          const cam = (arcade.app as unknown as { camera: { position: { y: number } } }).camera.position;
          const pr = arcade.project(d.x, d.y, d.z);
          const on = !!pr && pr.x > innerWidth * 0.04 && pr.x < innerWidth * 0.96 && pr.y > innerHeight * 0.04 && pr.y < innerHeight * 0.96;
          const under = cam.y < (app.cameraWaterHeight ?? 0);
          shotStats.airFrames++; shotStats.last.air++;
          if (under) { shotStats.underFrames++; shotStats.last.under++; }
          if (on && !under) { shotStats.onScreen++; shotStats.last.on++; }
        }
        // a leap that was never going to leave the water must not leave the camera at the waterline
        if (rig.breachShot().active && d.phase === 'swim' && !vb.launch && core.leap && core.leap.riseS === -1) rig.cancelBreachShot('no-leap');
        if (!dolphinMode && rig.breachShot().active) rig.cancelBreachShot('mode');

        // ---- the default interface, until 07 Glass draws its own: the ring, one line of cue
        const ready = arcade.body.state().phase === 'ready' && dolphinMode;
        const ring = ready ? `${core.kicks}|${core.surge.tier}|${Math.round(core.coil * 20)}` : '';
        if (ring !== ringKey) {
          ringKey = ring;
          k.hud.ring.set(ready ? { beat: core.kicks, quality: lastQ, tier: core.surge.tier, coil: core.coil } : null);
        }
        let cue: { text: string; glyph?: string } | null = null;
        if (ready) {
          if (trial) cue = trial.cue();
          else if (taught < 3 && store.data.leaps < 6) {
            if (core.hopRun > 0) cue = null; // skipping: the game asks nothing
            else if (d.phase === 'air') cue = { text: 'Stand tall and still', glyph: 'stand' };
            else if (core.diving) cue = core.shallow() ? { text: 'Shallow here: swim out to deeper water for a real leap', glyph: 'squat' }
              : core.coil >= 0.999 ? { text: 'Now stand up, fast!', glyph: 'burst' } : { text: 'Hold…', glyph: 'squat' };
            else if (core.surge.tier >= 1) cue = { text: 'Squat to dive, then stand up fast', glyph: 'squat' };
            else cue = { text: 'Kick in a steady rhythm to build the surge', glyph: 'kick' };
          }
          if (debug) {
            const l = core.lastLeap;
            cue = { text: `S ${core.surge.s.toFixed(2)} t${core.surge.tier} · coil ${core.coil.toFixed(2)} · squat ${core.depth().toFixed(2)} · chain ${core.chain}${l ? ` · last ${l.metres.toFixed(1)} m ${l.clean ? 'clean' : 'flat'} p${l.power.toFixed(2)} c${l.coil.toFixed(2)}` : ''}${cue ? ' · ' + cue.text : ''}` };
          }
        }
        const ck = cue ? cue.text : '';
        if (ck !== cueKey) { cueKey = ck; k.hud.cue.set(cue); }
        // The default cue line sits behind Tidewater's own pill ("Body input live") and cannot be read
        // (looked at 2026-12-08). While the default prompt renderer is in use, the cue is shown in that
        // pill too, unless the fleet has something to say there. 07's renderers draw `cue` themselves.
        const pr = k.hud.prompt.get();
        const mine = !!pr && pr.key === CUE_KEY;
        if (arcade.promptInVendorPill && cue && !debug) {
          if (!pr || (mine && pr.text !== cue.text)) k.hud.prompt.set({ key: CUE_KEY, text: cue.text });
        } else if (mine) k.hud.prompt.set(null);
        // the help follows who the player is (the host resets it when a craft is left)
        const hf = dolphinMode ? framing : '';
        if (hf !== helpFor) { helpFor = hf; if (dolphinMode) k.hud.help.set((framing === 'full' ? HELP : HELP_FOLD).title, (framing === 'full' ? HELP : HELP_FOLD).lines); }

        // ---- the calibration follows the player, slowly; saved now and then
        saveT += f.dt;
        if (saveT > 20) {
          saveT = 0;
          if (adapter.changed && !trial) { adapter.changed = false; applyCalibration(); saveCalibration(); }
          else store.save();
        }
      },
    });

    // ---- the harness
    const r2 = (v: number): number => Math.round(v * 100) / 100;
    k.registry.state.add('verb', () => {
      const l = core.lastLeap, sh = rig.breachShot(), vb = sim.verb;
      return {
        assist: assistOf(), framing, surge: r2(core.surge.s), tier: core.surge.tier, coil: r2(core.coil), squat: r2(core.depth()),
        squatting: core.squatting, diving: core.diving, shallow: core.shallow(), launching: !!(vb && vb.launch), inAir: core.inAir,
        chain: core.chain, chainLeft: r2(core.chainLeft()), runs: core.runs, hopRun: core.hopRun, hops: core.hopsTotal, leaps: core.leaps,
        best: r2(core.bestM), clean: core.cleanEntries, flat: core.flatEntries, kicks: core.kicks, q: r2(lastQ),
        leap: l ? { m: r2(l.metres), tier: l.tier, coil: r2(l.coil), power: r2(l.power), reach: l.reach, clean: l.clean, chain: l.chain, spins: l.spins, rise: l.riseS === null ? null : r2(l.riseS), score: r2(l.score) } : null,
        trial: trial ? { step: trial.step, index: trial.index, t: r2(trial.t), cue: trial.cue()?.text ?? '' } : null,
        trialDue, hold: holdFn ? (heldNow() ? 'held' : 'armed') : 'off',
        cal: calibrationSummary(cal),
        shot: { on: sh.active, side: sh.side, dist: r2(sh.dist), off: r2(sh.offAxisDeg), ended: sh.ended, n: sh.shots },
        cue: cueKey,
        height: vb && vb.air.on ? r2(vb.air.apexY) : 0,
        shotStats: { ...shotStats },
      };
    });

    const api: VerbApi = {
      core,
      calibration: () => cal,
      framing: () => framing,
      assist: assistOf,
      setBandShift(v) { if (v !== bandShift) { bandShift = v; applyCalibration(); } },
      trialActive: () => !!trial,
      recalibrate() { trial = null; startTrial(); },
      cancelTrial() {
        if (!trial) return false;
        const step = trial.step;
        // (the calibration in use was never replaced by the trial's: it only is at its last step)
        trial = null;
        trialRaw = false;
        trialDismissed = true;
        trialDue = false;
        applyCalibration();
        core.resync();
        k.bus.emit('trial:cancel', { step });
        return true;
      },
      setHold(fn) {
        holdFn = typeof fn === 'function' ? fn : null;
        if (!holdFn) { droppedHeld = false; return; }
        // The player's own update, asked for a paused frame while held. Until the host passes it
        // itself (DolphinApp.js: `this.dolphin.update(dt, { paused: this.freeCam || held })`, First
        // Light's line), this is how it is done from here; with the host's line in, this is the same
        // answer given twice.
        const p = dol as unknown as { update?: (dt: number, o?: { paused?: boolean }) => void };
        if (!playerWrapped && typeof p.update === 'function') {
          const inner = p.update.bind(dol);
          p.update = (dt, o) => inner(dt, heldNow() ? { ...(o ?? {}), paused: true } : o);
          playerWrapped = true;
        }
      },
      held: heldNow,
      holdTrial(on) { trialHeld = on; if (!on && trialDue && !trial) startTrial(); },
      trialDue: () => trialDue,
      onLeap(cb) { leapSubs.add(cb); return () => leapSubs.delete(cb); },
      onHop(cb) { hopSubs.add(cb); return () => hopSubs.delete(cb); },
      view: () => view,
      setExtra(owner, values) {
        const clean: Record<string, number> = {};
        for (const [key, v] of Object.entries(values)) if (typeof v === 'number' && Number.isFinite(v)) clean[key] = v;
        cal.extra[owner] = { ...(cal.extra[owner] ?? {}), ...clean };
        saveCalibration();
        publishCalibration();
      },
    };
    (arcade as unknown as { verb: VerbApi }).verb = api;
    // ?menuHold: the hold armed from the address with the kernel's own "a card holds the bay", for
    // looking at the decision before First Light wires it (off by default)
    if (k.flags.has('menuHold')) api.setHold(() => k.hud.card.pauses);
    void ASSIST;
  },
});
