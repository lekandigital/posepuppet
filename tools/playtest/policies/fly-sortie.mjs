// fly-sortie — a whole sortie in one of the Schneider seaplanes, by body: swim to the float, board
// (both arms up), start (arms spread), be cast off, open the throttle, hold her straight on the run,
// lift off, climb, fly out, turn back, close the throttle, glide in, alight, taxi back, close the
// throttle at the float and step off (both arms up). No keys, no test hooks. (04 Seaplanes)
//
//   FLY_PLANE=m33|s6b|mc72  FLY_PERSONA=regular|newcomer|erratic  [FLY_ASSIST=full|standard|expert] [FLY_SEED=n] [FLY_EVENT=scenic-return]
//   [FLY_SKIM=0.4]  (2026-12-25, F006) on the way out, at cruise power over open water, the player leans FORWARD by this
//                   share of a full lean and holds it: until six seconds after her hull first touches the sea, or for 75 s
//                   if it never does (as it never did before 2026-12-25: the aid held a body 3.5 m off at speed, 12 m at
//                   the fullest level). Then they stand up and the sortie goes on as it always did. What became of her is
//                   in the report (`a lean forward for the water`) and, ten times a second, in `skim trace`. The power is
//                   whatever the player had on (a regular: cruise).
//   TIDEWATER_URL=http://127.0.0.1:5204 node tools/playtest/play.mjs tidewater --policy=fly-sortie --inject
//
// The three players (generated bodies, not people; see docs/arcade/design/GAMEPLAY_VALIDATION.md):
//   regular    reference form. Uses what the read-outs show (speed, height, the game's own estimate
//              of where she would stop). Flies at the standard level of the aid.
//   newcomer   does only what the prompt on screen says, a second or two late, with leans of two
//              thirds of full, never leans back or forward (nobody has told them to), and holds the
//              arms out longer than needed. Flies at the full level.
//   erratic    a regular who makes mistakes on a schedule (twelve in a sortie): tracking drops out, they step out of
//              frame, hold a lean too long, lean forward too long, spread their arms or sit down at
//              the wrong moment. What is checked is that every mistake ends in a recovery, a tow
//              back or a completed sortie, never a stuck state.
import { withMirror } from './fly-mirror.mjs';   // the picture on the box, for captured runs only (FLY_MIRROR and --capture)
const PLANE = process.env.FLY_PLANE ?? 'm33';
const PERSONA = process.env.FLY_PERSONA ?? 'regular';
const ASSIST = process.env.FLY_ASSIST ?? (PERSONA === 'regular' ? 'standard' : 'full');
const SEED = Number(process.env.FLY_SEED ?? 1);
// FLY_EVENT=scenic-return|touch-and-go|pylon-lap: begin that event card on boarding (?flyEvent), and report its number
const EVENT = process.env.FLY_EVENT ?? '';
const SKIM = Math.min(Math.max(Number(process.env.FLY_SKIM ?? 0) || 0, 0), 1);
// FLY_SLOW=<seconds>: a newcomer who takes this much LONGER to act on "close the throttle" than it takes to read it
// (2026-12-25, F003: where does a slow first-timer come to rest, when the cue's lead is shortened?)
const SLOW = Math.max(Number(process.env.FLY_SLOW ?? 0) || 0, 0);
// FLY_TOUCH=1: (2026-12-25, F005) while a touch-and-go card is running and she has not yet touched, the player keeps her
// low after lift-off with a small lean forward, so that she touches the water again by the buoy (390 m beyond the
// resting mark, on the line she takes off along), and then flies on as usual.
const TOUCH = !!Number(process.env.FLY_TOUCH ?? 0);
const NAMES = { m33: 'Macchi M.33', s6b: 'Supermarine S.6B', mc72: 'Macchi-Castoldi M.C.72' };

export default {
  name: `fly-sortie-${PLANE}-${PERSONA}${SKIM ? '-skim' : ''}`,
  describe: `A whole sortie in the ${NAMES[PLANE]} by body, as a ${PERSONA} player (flying aid: ${ASSIST}): board, start, cast off, take off, climb, turn back, alight, taxi back and step off.`,
  seconds: 660,
  flags: `assist=${ASSIST}&persona=${PERSONA}${EVENT ? '&flyEvent=' + EVENT : ''}`,
  state: ['fly', 'prompt', 'flyCourse', 'flight'],
  goal: { plane: PLANE, persona: PERSONA, assist: ASSIST, seed: SEED, skim: SKIM, slow: SLOW, touch: TOUCH, climbTo: PLANE === 'm33' ? 80 : 120, outM: PLANE === 'm33' ? 1500 : 3000, laps: Number(process.env.FLY_LAPS ?? 0) },
  policy: withMirror(function (s, t, mem, goal) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const A = s.arcade;
    if (!A) return { tag: 'no arcade layer', done: true };
    const newcomer = goal.persona === 'newcomer', erratic = goal.persona === 'erratic';
    if (mem.stage === undefined) {
      mem.stage = 'swim'; mem.t0 = t; mem.ts = t;
      mem.log = { plane: goal.plane, persona: goal.persona, assist: goal.assist, mishaps: 0, tows: 0, lost: 0, goRounds: 0, mistakes: [], prompts: [], stuck: null };
      mem.rng = (goal.seed * 2654435761) >>> 0;
      mem.next = 14; mem.err = null; mem.pw = null; mem.lean = 0;
    }
    const L = mem.log;
    const go = (stage) => { mem.stage = stage; mem.ts = t; mem.pw = null; };
    const since = t - mem.ts;
    const rnd = () => { mem.rng = (Math.imul(mem.rng ^ (mem.rng >>> 15), mem.rng | 1) + 0x6d2b79f5) >>> 0; return ((mem.rng ^ (mem.rng >>> 14)) >>> 0) / 4294967296; };
    // the stick, as a lean: x + = to the right of the screen, y + = back (climb). Full stick is about 11° / 8.5°.
    const amp = newcomer ? 0.65 : 1;
    const stick = (x, y) => ({ leanX: clamp(x, -1, 1) * 11 * amp, leanY: -clamp(y, -1, 1) * 8.5 });
    const ARMS_UP = { armsOut: 1, armsUp: 1 }, SPREAD = { armsOut: 1 }, LOW = { crouch: 0.85 };
    // steering toward an error e (rad, + = the target is to the right): a regular leans in proportion (never
    // so little that the dead zones eat it); a newcomer leans, holds, and lets go late
    const steer = (e, gain = 2.5, max = 1) => {
      if (newcomer) {
        if (Math.abs(e) > 0.2) mem.lean = Math.sign(e); else if (Math.abs(e) < 0.07) mem.lean = 0;
        return mem.lean * max;
      }
      const x = clamp(e * gain, -max, max);
      return Math.abs(e) > 0.035 && Math.abs(x) < 0.32 ? Math.sign(e) * 0.32 : x;
    };

    // ---------------------------------------------------------------- the standing start, and being lost
    if (s.body && s.body.source !== 'none' && !s.body.calibrated) {
      if (mem.stage !== 'swim' && !mem.wasLost) { mem.wasLost = true; L.lost++; }
      // (an erratic player leans at the standing start for its first two seconds: upright must not be taken then)
      return { tag: 'standing start', pose: erratic && t < 2 ? { leanX: 7 } : {} };
    }
    mem.wasLost = false;

    const berth = A.berths ? A.berths[goal.plane] : null;
    if (!berth) return { tag: `no ${goal.plane} in this world`, done: true };

    // ---------------------------------------------------------------- getting aboard
    if (mem.stage === 'swim') {
      const tx = berth.x + Math.cos(berth.psi) * berth.boardSide, tz = berth.z - Math.sin(berth.psi) * berth.boardSide;
      const d = Math.hypot(tx - s.x, tz - s.z);
      if (A.near === goal.plane) { go('board'); L.swimS = +(t - mem.t0).toFixed(1); return { tag: 'at the aircraft', note: `reached the ${goal.plane} after ${L.swimS} s of swimming; raising both arms to board` }; }
      if (since > 110) { L.stuck = 'swim'; return { tag: 'gave up swimming', done: true, note: 'could not reach the aircraft in 110 s' }; }
      const e = wrap(Math.atan2(tx - s.x, tz - s.z) - s.yaw);
      const depth = -s.y, wantPitch = clamp((1.2 - depth) * 0.25, -0.35, 0.35);
      return { tag: 'swimming to the float', pose: { leanX: clamp((s.steer ?? 1) * e * 22, -12, 12), leanY: clamp((wantPitch - s.pitch) * 25, -8, 10) }, kick: { hz: d > 12 ? 1.3 : 0.7, amp: 0.25 } };
    }
    if (mem.stage === 'board') {
      if (A.mode === 'arcade' && A.craft && A.craft.id === goal.plane) { const held = since.toFixed(1); go('settle'); return { tag: 'aboard', note: `aboard after holding the arms up for ${held} s` }; }
      // the dolphin glides on while the arms come up, and the offer is by where she is along the float: if the
      // prompt no longer names this aircraft, a player lowers the arms and swims back to her (three tries)
      if (since > 3 && A.near !== goal.plane && (mem.boardTries = (mem.boardTries || 0) + 1) <= 3) { go('swim'); return { tag: 'drifted past her', note: `arms up for ${since.toFixed(0)} s and the prompt no longer offers the ${goal.plane}: swimming back to her (try ${mem.boardTries + 1})` }; }
      if (since > 16) { L.stuck = 'board'; return { tag: 'boarding failed', done: true, note: `raised both arms for 16 s and was not taken aboard (the game offers: ${A.near || 'nothing'})` }; }
      return { tag: 'both arms up (board)', pose: ARMS_UP };
    }
    const c = A.craft;
    if (!c) {
      if (mem.stage === 'leave' || mem.stage === 'ashore') { const first = mem.stage !== 'ashore'; mem.stage = 'ashore'; L.totalS = L.totalS ?? +(t - mem.t0).toFixed(0); return first ? { tag: 'ashore', done: true, note: `stepped off at the float, ${L.totalS} s after starting` } : { tag: 'ashore', done: true }; }
      L.stuck = L.stuck ?? 'lost the aircraft';
      return { tag: 'lost the aircraft', done: true };
    }
    const prompt = A.prompt ? A.prompt.text : '';
    if (prompt && L.prompts[L.prompts.length - 1] !== prompt && L.prompts.length < 60) L.prompts.push(prompt);
    const stall = c.stallKmh;
    const home = { x: berth.x, z: berth.z };
    const dHome = Math.hypot(home.x - c.x, home.z - c.z);
    // heading error to a point: + = the point is to the right of the nose (χ must fall)
    const toRight = (x, z) => -wrap(Math.atan2(x - c.x, z - c.z) - c.chi);
    // the lane she comes home on: north up the middle of the bay to where she should come to rest
    const REST = { x: 22, z: 250 };
    const laneAim = (ahead) => ({ x: REST.x, z: Math.max(c.z - ahead, REST.z - 120) });
    mem.top = Math.max(mem.top || 0, c.height); mem.fast = Math.max(mem.fast || 0, c.kmh);
    if (c.mode === 'air') { mem.bank = Math.max(mem.bank || 0, Math.abs(c.phi)); if ((mem.stage === 'out' || mem.stage === 'back') && c.height < (mem.low ?? 1e9)) mem.low = c.height; }

    // ---------------------------------------------------------------- a mishap: she is towed back, and the player steps off
    if (c.wreck) {
      if (!mem.inWreck) { mem.inWreck = true; L.mishaps++; mem.pw = null; return { tag: 'mishap', note: `a mishap during "${mem.stage}": ${c.status}` }; }
      return { tag: 'mishap' };
    }
    if (mem.inWreck) { mem.inWreck = false; L.tows++; go('leave'); return { tag: 'towed back', note: 'towed back to her mooring after the mishap; stepping off' }; }

    // ---------------------------------------------------------------- the throttle, as a body works it
    // reach a notch: arms out (held) to go up, a quick dip to come down one, a held dip to close it
    const power = (want) => {
      const P = mem.pw;
      if (P && t < P.until) return P.pose;
      mem.pw = null;
      if (c.notch === want) return null;
      if (c.notch < want) { mem.pw = { until: t + 0.25, pose: SPREAD }; return SPREAD; } // (re-armed every quarter second while more is wanted)
      if (want === 0) { mem.pw = { until: t + 0.25, pose: LOW }; return LOW; }
      // one notch down: down for 0.4 s, then up and wait to see what happened
      if (!mem.dipAt || t - mem.dipAt > 1.6) { mem.dipAt = t; mem.pw = { until: t + 0.4, pose: LOW }; return LOW; }
      return null;
    };

    // ---------------------------------------------------------------- an erratic player's mistakes
    let mistake = null;
    if (erratic && mem.stage !== 'leave' && mem.stage !== 'settle') {
      if (mem.err && t >= mem.err.until) { mem.err = null; mem.next = t + 9 + rnd() * 12; }
      // (a player who never stops making mistakes never lands a racer: her approach is 35 s long and a go-round costs
      // two and a half minutes. Twelve mistakes in a sortie is erratic; one every twenty seconds for ever is not a player.)
      if (!mem.err && t >= mem.next && L.mistakes.length < (goal.mistakes ?? 12)) {
        const air = c.mode === 'air';
        const kinds = air ? ['dropout', 'out of frame', 'lean held', 'lean forward', 'sat down', 'arms out'] : ['dropout', 'lean held', 'arms out', 'sat down', 'out of frame'];
        const kind = kinds[Math.floor(rnd() * kinds.length)];
        const dur = kind === 'dropout' ? 0.4 + rnd() * 0.9 : kind === 'out of frame' ? 3.4 : kind === 'lean held' ? 2.5 + rnd() * 1.5 : kind === 'lean forward' ? 4 : kind === 'sat down' ? 1.6 : 1.4;
        mem.err = { kind, until: t + dur, side: rnd() < 0.5 ? -1 : 1 };
        L.mistakes.push(`${kind} at ${t.toFixed(0)} s (${mem.stage})`);
      }
      if (mem.err) {
        const k = mem.err.kind;
        mistake = k === 'dropout' || k === 'out of frame' ? { tag: `mistake: ${k}`, dropout: true }
          : k === 'lean held' ? { tag: 'mistake: a lean held too long', pose: stick(mem.err.side, 0) }
          : k === 'lean forward' ? { tag: 'mistake: leaning forward too long', pose: stick(0, -1) }
          : k === 'sat down' ? { tag: 'mistake: sat down', pose: LOW }
          : { tag: 'mistake: arms out', pose: SPREAD };
      }
    }
    const out = (cmd) => (mistake ? { ...mistake, note: cmd.note, done: cmd.done } : cmd);
    const stuck = (why) => { L.stuck = `${mem.stage}: ${why}`; return { tag: 'stuck', done: true, note: `stuck in "${mem.stage}": ${why}` }; };
    const wait = newcomer ? 1.6 : 0; // a newcomer reads the prompt first

    // ---------------------------------------------------------------- at the float
    if (mem.stage === 'settle') { if (since > 1.6) go('start'); return { tag: 'settling in the cockpit' }; }
    if (mem.stage === 'start') {
      if (c.phase === 'casting' || c.phase === 'free') { go('cast'); L.startS = +since.toFixed(1); return out({ tag: 'engine running', note: `engine running ${L.startS} s after spreading the arms; being cast off` }); }
      if (since > 30) return stuck('spread the arms for 30 s and the engine did not start');
      if (since < wait) return out({ tag: 'reading the prompt' });
      // arms out until the starter turns; a newcomer keeps them out
      return out({ tag: 'arms spread (start)', pose: c.starting && !newcomer ? {} : SPREAD });
    }
    if (mem.stage === 'cast') {
      if (c.phase === 'free') { go('open'); mem.chi0 = c.chi; L.castS = +since.toFixed(1); return out({ tag: 'cast off', note: `cast off after ${L.castS} s, ${Math.round(dHome)} m from the berth, heading ${(c.chi * 57.3).toFixed(0)}°` }); }
      if (since > 30) return stuck('not cast off after 30 s');
      return out({ tag: 'being cast off', pose: newcomer ? SPREAD : {} });
    }
    if (mem.stage === 'open') {
      // arms out until the lever is at full; hold her on the heading the cast-off left her on
      const e = c.chi - mem.chi0;
      if (c.notch === 3) { go('run'); mem.run0 = { x: c.x, z: c.z }; L.throttleS = +since.toFixed(1); return out({ tag: 'full throttle', note: `full power ${L.throttleS} s after being cast off` }); }
      if (since > 30) return stuck(`the throttle only reached notch ${c.notch}`);
      if (since < wait) return out({ tag: 'reading the prompt' });
      return out({ tag: 'arms spread (power)', pose: { ...SPREAD, ...stick(steer(e, 5), 0) } });
    }
    if (mem.stage === 'run') {
      const e = c.chi - mem.chi0; // + = swung left: lean right
      if (c.mode === 'air') { go('climb'); L.runS = +since.toFixed(1); L.runM = Math.round(Math.hypot(c.x - mem.run0.x, c.z - mem.run0.z)); L.unstickKmh = Math.round(c.kmh); L.swingDeg = +((mem.swing || 0) * 57.3).toFixed(0); return out({ tag: 'airborne', note: `off the water after a ${L.runS} s run of ${L.runM} m, at ${L.unstickKmh} km/h (most she swung: ${L.swingDeg}°)` }); }
      if (since > 170) return stuck(`still on the water after 170 s at ${Math.round(c.kmh)} km/h`);
      mem.swing = Math.max(mem.swing || 0, Math.abs(e));
      const pw = power(3);
      // a regular leans back when the prompt says she has flying speed; a newcomer at the full level is lifted off
      const back = !newcomer && goal.assist !== 'full' && c.kmh > 1.1 * stall ? 0.85 : 0;
      return out({ tag: back ? 'leaning back (lift off)' : 'holding her straight', pose: { ...(pw || {}), ...stick(steer(e, 5), back) } });
    }

    // ---------------------------------------------------------------- in the air
    if (c.mode === 'air' && (mem.stage === 'runout' || mem.stage === 'taxi' || mem.stage === 'stop')) go('out'); // (bounced back into the air, or opened up by mistake)
    // (FLY_TOUCH) the touch of a touch-and-go: she is on the water again with the power on, which is what was wanted: on with the run
    const touchEv = goal.touch && A.flyCourse && A.flyCourse.event && A.flyCourse.event.id === 'touch-and-go' ? A.flyCourse.event : null;
    if (touchEv && c.mode === 'water' && mem.stage === 'climb' && !touchEv.flewOn) { go('run'); L.touchedAtM = L.touchedAtM ?? Math.round(dHome); return out({ tag: 'touched (touch-and-go)', note: `touched the water ${Math.round(dHome)} m from the float at ${Math.round(c.kmh)} km/h (the card says ${touchEv.number === null || touchEv.number === undefined ? '?' : Math.round(touchEv.number)} m from the buoy): power on, and on` }); }
    if (c.mode === 'water' && mem.stage === 'skim' && L.skim) { L.skim.endedBy = 'on the water (04\'s alighting)'; L.skimRows = mem.skim.rows; }
    if (c.mode === 'water' && (mem.stage === 'climb' || mem.stage === 'out' || mem.stage === 'skim' || mem.stage === 'back' || mem.stage === 'goround' || mem.stage === 'toLine' || mem.stage === 'lap')) {
      // back on the water without meaning to be (a mistake closed the throttle): taxi home from wherever she is
      go('runout'); mem.tWater = t; L.alightKmh = L.alightKmh ?? Math.round(c.kmh); L.alightAtM = L.alightAtM ?? Math.round(dHome); L.unplanned = true;
      return out({ tag: 'on the water (unplanned)', note: `alighted ${Math.round(dHome)} m from the float without meaning to` });
    }
    if (mem.stage === 'climb' && touchEv && !touchEv.touched && since < 40) {
      // keep her low for the buoy: a small lean forward, full power, straight
      const pw = power(3);
      return out({ tag: 'holding her low for the buoy', pose: { ...(pw || {}), ...stick(steer(c.chi - mem.chi0, 2), -0.35) } });
    }
    if (mem.stage === 'climb') {
      const need = newcomer ? 28 : goal.climbTo;
      if (c.height > (goal.laps ? Math.min(need, 45) : need)) { go(goal.laps ? 'toLine' : 'out'); L.climbS = +since.toFixed(1); return out({ tag: 'levelling', note: `${Math.round(c.height)} m up ${L.climbS} s after leaving the water${goal.laps ? '; turning left for the start line' : ''}` }); }
      if (since > 120) return stuck(`only ${Math.round(c.height)} m up after 120 s`);
      const pw = power(3);
      return out({ tag: newcomer ? 'letting her climb' : 'leaning back (climb)', pose: { ...(pw || {}), ...stick(steer(c.chi - mem.chi0, 2), newcomer ? 0 : 0.7) } });
    }
    // ---------------------------------------------------------------- the pylon course (goal.laps)
    if (mem.stage === 'toLine' || mem.stage === 'lap') {
      const FC = A.flyCourse;
      if (!FC) return stuck('no pylon course in this build');
      const hold = clamp((goal.climbTo - c.height) * 0.02, -0.3, 0.5);
      // the power for the course: full, except where her full-power turn at this level of the aid is wider
      // than the course itself (the M.C.72 at 700 km/h and 60° of bank turns on a radius of 2.7 km)
      // (round the original island the M.C.72 is flown at cruise power: at full power she turns wider than that course. The Moanara course has room for her.)
      const pw = power(goal.lapNotch ?? (goal.plane === 'mc72' && !(FC.lengthM > 10000) ? 2 : 3));
      if (mem.stage === 'toLine') {
        // a left turn after take-off, to fly east across the line south of the lighthouse
        if (FC.running) { go('lap'); mem.lapN = 1; mem.lapsSeen = FC.laps; L.laps = []; L.lineS = +since.toFixed(1); return out({ tag: 'across the line', note: `across the start line ${L.lineS} s after turning for it, at ${Math.round(c.kmh)} km/h and ${Math.round(c.height)} m: the clock is running` }); }
        if (since > 150) return stuck('never crossed the start line');
        // aim east; if she has drifted past the line's sea end, come back north-east
        const e = c.z > 2250 ? -wrap(2.2 - c.chi) : -wrap(Math.PI / 2 - c.chi);
        return out({ tag: 'turning for the line', pose: { ...(pw || {}), ...stick(steer(e), hold) } });
      }
      // a lap ended (the same crossing starts the next)
      if (FC.last && FC.last.seconds !== mem.lastLapS && (FC.laps > mem.lapsSeen || !FC.running)) {
        mem.lastLapS = FC.last.seconds; mem.lapsSeen = FC.laps;
        L.laps.push({ seconds: +FC.last.seconds.toFixed(1), clean: FC.last.clean, best: FC.last.best, mark: FC.last.mark, ghost: !!mem.sawGhost, line: mem.lapN >= 2 ? 'early turns, close to the pylons' : 'wide, turning after each pylon' });
        mem.sawGhost = false; mem.lapN++;
        const done = L.laps.length >= goal.laps;
        if (done) go('out');
        return out({ tag: 'lap', note: `lap ${L.laps.length}: ${L.laps[L.laps.length - 1].seconds} s, ${FC.last.clean ? 'clean' : 'a pylon cut'}${FC.last.best ? ', the best so far' : ''}${done ? '; leaving the course' : ''}` });
      }
      if (!FC.running) { if (since > 30) return stuck('the lap was given up'); return out({ tag: 'off the clock', pose: stick(0, hold) }); }
      if (FC.ghost) mem.sawGhost = true;
      if (since > (FC.lengthM > 10000 ? 780 : 420)) return stuck(`a lap took over ${FC.lengthM > 10000 ? 'thirteen' : 'seven'} minutes`);
      // the course as the game publishes it (a player reads it off the pylons): the original island's when the build says nothing
      const PYL = FC.pylons || [[950, 620], [950, -1300], [-870, -1300], [-870, 620]], MID = FC.centre || [40, -340], LINE = FC.line || [250, 400, 250, 2400];
      // where the last leg (the last pylon to the first) crosses the line: she aims a little to seaward of it
      const P0 = PYL[0], PN = PYL[PYL.length - 1], zCross = PN[1] + (P0[1] - PN[1]) * ((LINE[0] - PN[0]) / (P0[0] - PN[0] || 1));
      const v = c.kmh / 3.6, R = (v * v) / (9.81 * 1.43); // her turn at 55° of bank
      const tight = mem.lapN >= 2;
      // how far outside each pylon she aims, and how early she begins the turn: on the second lap the
      // turn is begun a radius early and cut as close as an arc of that radius allows
      const margin = tight ? 0.41 * R + 90 : 380, lead = tight ? R * 1.05 : 0;
      const corner = (k) => { if (k >= PYL.length) {
        // the line may be crossed anywhere along it. Where the last leg crosses it is the short way; but a fast aircraft's
        // turn after the last pylon can carry her far to seaward of that, and a point inside her own turning circle can
        // never be reached: then she takes the line where she is (flying east), or at its sea end if she is beyond it
        const want = Math.min(zCross + (tight ? 140 : 280), LINE[3] - 150);
        return { x: LINE[0] + 80, z: c.z > want + 0.6 * R ? Math.min(c.z, LINE[3] - 150) : want };
      } const dx = PYL[k][0] - MID[0], dz = PYL[k][1] - MID[1], d = Math.hypot(dx, dz); return { x: PYL[k][0] + (dx / d) * margin, z: PYL[k][1] + (dz / d) * margin }; };
      let T = corner(FC.next);
      if (FC.next < PYL.length && lead > 0 && Math.hypot(T.x - c.x, T.z - c.z) < lead) T = corner(FC.next + 1);
      const e = toRight(T.x, T.z);
      return out({ tag: `lap ${mem.lapN}: ${FC.next < PYL.length ? 'to pylon ' + (FC.next + 1) : 'to the line'}`, pose: { ...(pw || {}), ...stick(steer(e), hold) } });
    }
    // ---------------------------------------------------------------- a lean forward for the water (FLY_SKIM)
    if (mem.stage === 'out' && goal.skim && !mem.skim && c.mode === 'air' && dHome > 500 && c.z > 500 && c.height > 20 && since > 5) {
      mem.skim = { t0: t, tTouch: -1, last: -1, low: [], rows: [] };
      L.skim = { lean: goal.skim, fromM: Math.round(c.height), atKmh: Math.round(c.kmh), touched: false, afterS: null, kmhAtTouch: null, metMs: null, contacts: 0, pushMostW: 0, deepestCm: 0, lowestM: 99, heldAtM: null, damage: 0, crash: '', seaPoints: null, endedBy: '' };
      go('skim');
      return out({ tag: 'leaning forward', note: `${Math.round(dHome)} m out at ${Math.round(c.kmh)} km/h and ${Math.round(c.height)} m: leaning forward ${goal.skim} of a full lean, for the water` });
    }
    if (mem.stage === 'skim') {
      const F = A.flight || {}, K = F.skim || {}, S = mem.skim, Q = L.skim;
      const up = F.rigid && K.clearance !== undefined && K.clearance < 90 ? K.clearance : c.height;
      Q.lowestM = Math.min(Q.lowestM, +up.toFixed(2));
      if (F.sea && F.sea.points) Q.seaPoints = F.sea;
      if (K.touching && S.tTouch < 0) { S.tTouch = t; Q.touched = true; Q.afterS = +(t - S.t0).toFixed(1); Q.kmhAtTouch = Math.round(c.kmh); Q.metMs = K.hit ?? null; }
      if (S.tTouch >= 0) { Q.contacts = Math.max(Q.contacts, K.contacts || 0); Q.pushMostW = Math.max(Q.pushMostW, K.peak || 0, K.load || 0); Q.deepestCm = Math.max(Q.deepestCm, Math.round((K.depth || 0) * 100)); Q.metMs = Math.max(Q.metMs ?? 0, K.hit || 0); }
      Q.damage = F.damage ? F.damage.airframe : 0; Q.crash = K.crash || '';
      // ten times a second, for whoever reads the water: seconds, her lowest point over the water, km/h, vertical speed,
      // the stick, touching, the water's push in weights, how far under, contacts, the sink it was met at, airframe damage
      if (t - S.last >= 0.1 && S.rows.length < 700) { S.last = t; S.rows.push([+(t - S.t0).toFixed(2), +up.toFixed(2), Math.round(c.kmh), +(c.vs ?? 0).toFixed(2), -goal.skim, K.touching ? 1 : 0, +(K.load || 0).toFixed(2), +(K.depth || 0).toFixed(3), K.contacts || 0, +(K.hit || 0).toFixed(2), +(Q.damage || 0).toFixed(3), +(K.clear ?? -1).toFixed(2)]); }
      S.low.push(up); if (S.low.length > 300) S.low.shift();   // (the last ten seconds or so: where she was held, if she was)
      const end = (why) => { Q.endedBy = why; if (S.low.length) Q.heldAtM = +(S.low.reduce((a, b) => a + b, 0) / S.low.length).toFixed(1); L.skimRows = S.rows; go('out'); return out({ tag: 'standing up', note: Q.touched ? `touched the sea ${Q.afterS} s after leaning, at ${Q.kmhAtTouch} km/h, met at ${Q.metMs} m/s; ${Q.contacts} contact(s), pushed ${Q.pushMostW} of her weight at most, damage ${Q.damage}: standing up (${why})` : `never touched: lowest ${Q.lowestM} m, held ${Q.heldAtM} m up at the end: standing up (${why})` }); };
      if (S.tTouch >= 0 && t - S.tTouch > 6) return end('six seconds after the first touch');
      if (S.tTouch < 0 && t - S.t0 > 75) return end('seventy-five seconds and no touch');
      const pw = power(newcomer ? (mem.cruise ? 2 : 3) : 2);
      return out({ tag: Q.touched ? 'leaning forward (on the water)' : 'leaning forward (for the water)', pose: { ...(pw || {}), ...stick(steer(wrap(c.chi - 0), 2, 0.5), -goal.skim) } });
    }
    if (mem.stage === 'out') {
      // out to sea. A regular comes back to cruise power and turns for home at a set distance; a newcomer flies on until the prompt says to turn back
      // (a regular turns when there is room to come round and stop: what the read-outs say she needs, plus the width of her turn)
      const turnBack = newcomer ? /turn back/i.test(prompt) : dHome > Math.max(goal.outM, c.room || 0) && c.z > 600;
      if (turnBack) { go('back'); L.farthestM = Math.round(dHome); mem.turn = Math.sign(toRight(REST.x, REST.z)) || 1; return out({ tag: 'turning back', note: `${L.farthestM} m out at ${Math.round(c.kmh)} km/h and ${Math.round(c.height)} m: turning back` }); }
      if (since > 200) return stuck('never turned back');
      // (a newcomer eases to cruise power when the prompt suggests it, and not before)
      if (newcomer && /cruise power/i.test(prompt)) mem.cruise = true;
      const pw = power(newcomer ? (mem.cruise ? 2 : 3) : dHome > goal.outM * 0.5 ? 2 : 3);
      // straight out, away from the island (south)
      return out({ tag: 'flying out', pose: { ...(pw || {}), ...stick(steer(wrap(c.chi - 0), 2, 0.7), newcomer ? 0 : clamp((goal.climbTo - c.height) * 0.02, -0.3, 0.4)) } });
    }
    if (mem.stage === 'back') {
      // round, and in along the lane to the resting place; the throttle is closed where the game says she will glide in from
      // a regular flies onto the line up the bay and along it; a newcomer just points her at the "alight here" mark
      const a = newcomer ? REST : laneAim(c.z > REST.z + 1500 ? 900 : 500);
      let e = toRight(a.x, a.z);
      // keep turning the way the turn began until the lane is in the front half
      if (Math.abs(e) > 1.6) e = mem.turn * Math.abs(e);
      // a newcomer closes when the prompt says to (it comes a body's reaction time early); a regular reads the
      // game's own estimate of where she would stop and closes when that reaches the resting place
      const told = newcomer && /Dip and stay down to close/i.test(prompt);
      if (told && mem.toldClose === undefined) mem.toldClose = t;
      const close = newcomer ? told && t - mem.toldClose >= (goal.slow || 0) : c.toStop < c.stopM + 40 && c.toStop > c.stopM - 190 && Math.abs(toRight(REST.x, REST.z)) < 0.45 && Math.cos(c.chi - Math.PI) > 0.6;
      if (close && since > wait) { go('down'); mem.tDown = t; L.closedAtM = Math.round(dHome); L.closedKmh = Math.round(c.kmh); L.closedH = Math.round(c.height); return out({ tag: 'closing the throttle', note: `${L.closedAtM} m out at ${L.closedKmh} km/h and ${L.closedH} m: closing the throttle (the game says she will stop ${c.stopM} m on; the resting place is ${c.toStop} m away)` }); }
      if (c.cue === 'over' && c.toStop < 900 && Math.abs(e) < 0.5) { go('goround'); L.goRounds++; return out({ tag: 'going round', note: `too close to alight (${c.toStop} m to the resting place, she needs ${c.stopM} m): going round` }); }
      // (2026-12-25) a newcomer coming at the mark from the side is told so, and does what the line says: out to sea, and in again
      if (newcomer && /Not lined up to alight/i.test(prompt) && since > wait) { go('goround'); L.goRounds++; L.notLinedUp = (L.notLinedUp || 0) + 1; return out({ tag: 'not lined up', note: `the prompt says she is not lined up to alight (${Math.round(dHome)} m from the float, heading ${(c.chi * 57.3).toFixed(0)}°): turning out to sea to come in again` }); }
      if (since > 260) return stuck('never got into position to alight');
      if (newcomer && /cruise power/i.test(prompt)) mem.cruise = true;
      const pw = power(newcomer ? (mem.cruise ? 2 : 3) : 2);
      return out({ tag: Math.abs(e) > 0.5 ? 'banking round' : 'flying home', pose: { ...(pw || {}), ...stick(steer(e), newcomer ? 0 : clamp((goal.climbTo - c.height) * 0.02, -0.3, 0.4)) } });
    }
    if (mem.stage === 'goround') {
      // away to the south-west (clear of the island), then out again
      const e = -wrap(0.5 - c.chi);
      if (Math.abs(e) < 0.3 && c.z > 700) { go('out'); return out({ tag: 'round again' }); }
      if (since > 120) return stuck('could not go round');
      const pw = power(3);
      return out({ tag: 'going round', pose: { ...(pw || {}), ...stick(steer(e), newcomer || c.height > goal.climbTo ? 0 : 0.5) } });
    }
    if (mem.stage === 'down') {
      const a = newcomer ? REST : laneAim(400), e = toRight(a.x, a.z);
      if (c.mode === 'water') { go('runout'); mem.tWater = t; L.downS = +(t - mem.tDown).toFixed(1); L.alightKmh = Math.round(c.kmh); L.alightAtM = Math.round(dHome); return out({ tag: 'on the water', note: `alighted ${L.downS} s after closing the throttle, at ${L.alightKmh} km/h, ${L.alightAtM} m from the float` }); }
      if (c.cue === 'over' && c.height > 8 && c.notch === 0 && !newcomer) { go('goround'); L.goRounds++; return out({ tag: 'going round', note: `she will not stop in time (${c.stopM} m needed, ${c.toStop} m to the resting place): going round` }); }
      if (/will not stop/i.test(prompt) && newcomer && c.height > 8) { go('goround'); L.goRounds++; return out({ tag: 'going round', note: 'the prompt says she will not stop before the float: going round' }); }
      if (since > 200) return stuck(`still ${Math.round(c.height)} m up 200 s after closing the throttle`);
      // stay down until the lever is closed, then stand and let her glide; small corrections toward the lane
      const pw = power(0);
      return out({ tag: pw ? 'staying down (throttle)' : c.height > 15 ? 'gliding in' : 'wings level (settling)', pose: { ...(pw || {}), ...stick(steer(e, 2, 0.5), 0) } });
    }

    // ---------------------------------------------------------------- on the water again
    const B = { x: home.x, z: home.z + 20 }; // twenty metres straight off the berth
    const dB = Math.hypot(B.x - c.x, B.z - c.z);
    if (mem.stage === 'runout') {
      const a = dHome > 400 ? laneAim(300) : B;
      if (c.kmh < 30) { go('taxi'); mem.tTaxi = t; return out({ tag: 'running on' }); }
      if (since > 120) return stuck('still running on after 120 s');
      return out({ tag: 'running on', pose: stick(steer(toRight(a.x, a.z), 2, 0.6), 0) });
    }
    if (mem.stage === 'taxi') {
      // (mem.short: she has already stopped once within reach of the point off the berth and yet beyond the 34 m of the
      // berth itself where the game offers the step-off. From then on she is steered at the berth and "there" is 30 m
      // from it. Without this the two stages handed her to each other thirty times a second until the run's time was
      // up, while the game said, rightly, "Arms out for taxi power, and lean to steer for the float":
      // nc-T5-m33-moanara-01 and nc-A-m33-moanara-01, a newcomer stopped 41 m out, 2026-12-25.)
      const a = mem.short ? home : dHome > 300 ? laneAim(200) : B;
      const e = toRight(a.x, a.z);
      if (mem.short ? dHome < 30 : (dB < (c.notch >= 2 ? 70 : 34) || (dHome < 32 && c.kmh < 12))) { go('stop'); L.taxiS = +(t - mem.tTaxi).toFixed(1); return out({ tag: 'at the float', note: `taxied in for ${L.taxiS} s; closing the throttle to stop` }); }
      if (since > 420) return stuck(`still ${Math.round(dB)} m from the float after 420 s of taxiing`);
      if (since < wait) return out({ tag: 'reading the prompt' });
      // a long way: cruise power (a fast taxi, off the step); the last 200 m at taxi power
      const pw = power(dB > 220 && !newcomer ? 2 : 1);
      return out({ tag: pw ? 'taxiing in (throttle)' : 'taxiing in', pose: { ...(pw || {}), ...stick(steer(e, 2.2), 0) } });
    }
    if (mem.stage === 'stop') {
      const pw = power(0);
      if (!pw && c.notch === 0 && c.kmh < 8) {
        // stopped short or drifted past: the step-off prompt only appears near the float
        if (dHome > 33 && c.kmh < 3) { mem.short = true; go('taxi'); mem.tTaxi = mem.tTaxi ?? t; return out({ tag: 'short of the float', note: `stopped ${Math.round(dHome)} m from the berth: taxiing closer` }); }
        if (dHome <= 33) { go('leave'); return out({ tag: 'stopped at the float' }); }
      }
      if (since > 90) return stuck(`could not stop at the float (${Math.round(dHome)} m away, ${Math.round(c.kmh)} km/h, notch ${c.notch})`);
      return out({ tag: pw ? 'staying down (throttle)' : 'letting her stop', pose: { ...(pw || {}), ...stick(steer(toRight(B.x, B.z), 2, 0.5), 0) } });
    }
    if (mem.stage === 'leave') {
      if (since > 25) return stuck(`raised both arms for 25 s and was not put ashore (${Math.round(dHome)} m from the berth, ${Math.round(c.kmh)} km/h, ${c.phase})`);
      if (since < 1) return { tag: 'arms down' };
      // the breeze can carry her off the float while the arms are up (nothing holds her until she is ashore): the
      // step-off is only offered near the float, so a player who is not put ashore taxis back in
      if (since > 3 && dHome > 34 && (mem.backs = (mem.backs || 0) + 1) <= 4) { go('taxi'); return out({ tag: 'drifted off the float', note: `drifted to ${Math.round(dHome)} m from the berth with the arms up: taxiing back in` }); }
      return { tag: 'both arms up (step off)', pose: ARMS_UP };
    }
    return { tag: mem.stage };
  }),
  score({ mem, samples }) {
    const L = mem.log || {};
    const last = samples.at(-1)?.s?.arcade;
    const ashore = !!last && last.mode !== 'arcade';
    const sess = last?.session ?? {};
    const flew = sess.distanceM?.fly ?? 0;
    const sortie = !!L.runS && !!L.alightKmh && ashore;
    const clean = sortie && !L.mishaps && !L.unplanned;
    const erratic = L.persona === 'erratic';
    const laps = L.laps || [];
    const wantLaps = this.goal?.laps ?? 0;
    // an event card begun on boarding (FLY_EVENT): what it had come to when it was last seen
    const ev = [...samples].reverse().find((x) => x.s?.arcade?.flyCourse?.event)?.s.arcade.flyCourse.event ?? null;
    const lapsOk = !wantLaps || (laps.length >= wantLaps && laps.every((l) => l.clean) && (laps.length < 2 || (laps[1].seconds < laps[0].seconds && laps[1].ghost)));
    // an erratic player passes by never being stuck: ashore at the end, whether by flying home or by a tow
    const pass = !L.stuck && ashore && (erratic || clean) && lapsOk;
    return {
      aircraft: L.plane, player: L.persona, 'flying aid': L.assist,
      'swim to the aircraft (s)': L.swimS ?? 'not reached', 'engine running after (s)': L.startS ?? '-', 'cast off after (s)': L.castS ?? '-', 'full power after (s)': L.throttleS ?? '-',
      'take-off run': L.runS ? `${L.runS} s, ${L.runM} m, off at ${L.unstickKmh} km/h, swung ${L.swingDeg}° at most` : 'did not leave the water',
      'top height (m)': Math.round(mem.top || 0), 'top speed (km/h)': Math.round(mem.fast || 0), 'steepest bank (deg)': Math.round((mem.bank || 0) * 57.3), 'lowest in cruise (m)': mem.low === undefined ? '-' : Math.round(mem.low),
      'farthest from the float (m)': L.farthestM ?? '-',
      'throttle closed': L.closedAtM ? `${L.closedAtM} m out, ${L.closedKmh} km/h, ${L.closedH} m up` : '-',
      alighting: L.alightKmh ? `${L.alightKmh} km/h, ${L.alightAtM} m from the float${L.unplanned ? ' (unplanned)' : ''}` : 'did not alight',
      ...(wantLaps ? { laps: laps.map((l, i) => `lap ${i + 1}: ${l.seconds} s, ${l.clean ? 'clean' : 'pylon cut'}, mark ${l.mark}, ${l.line}${l.ghost ? ', flown against the ghost of the lap before' : ''}`).join(' · ') || 'none', 'a better line gave a better time': laps.length >= 2 ? (laps[1].seconds < laps[0].seconds ? `yes, by ${(laps[0].seconds - laps[1].seconds).toFixed(1)} s` : 'no') : '-' } : {}),
      ...(L.skim ? { 'a lean forward for the water': L.skim.touched ? `a lean of ${L.skim.lean} from ${L.skim.fromM} m at ${L.skim.atKmh} km/h: touched after ${L.skim.afterS} s at ${L.skim.kmhAtTouch} km/h, met at ${L.skim.metMs} m/s, ${L.skim.contacts} contact(s), pushed ${L.skim.pushMostW} W at most, ${L.skim.deepestCm} cm under at most, damage ${L.skim.damage}${L.skim.crash ? ', CRASH ' + L.skim.crash : ''}; ${L.skim.endedBy}` : `a lean of ${L.skim.lean} from ${L.skim.fromM} m at ${L.skim.atKmh} km/h: NEVER TOUCHED, lowest ${L.skim.lowestM} m, held ${L.skim.heldAtM} m up; ${L.skim.endedBy}`, 'the skim\'s water-query points': L.skim.seaPoints ? JSON.stringify(L.skim.seaPoints) : 'not said by this build', skim: L.skim, 'skim trace': { columns: ['s', 'overWaterM', 'kmh', 'vs', 'stickY', 'touching', 'pushW', 'underM', 'contacts', 'metMs', 'damage', 'openWater'], rows: L.skimRows || (mem.skim ? mem.skim.rows : []) } } : {}),
      ...(ev ? { event: `${ev.id}: ${ev.number === null || ev.number === undefined ? 'no number yet' : Math.round(ev.number) + (ev.id.startsWith('pylon') ? ' s' : ' m')}${ev.done ? ', done' : ''}${ev.touched ? ', touched' : ''}${ev.flewOn ? ', flew on' : ''}` } : {}),
      'go-rounds': L.goRounds ?? 0, 'taxi back (s)': L.taxiS ?? '-', mishaps: L.mishaps ?? 0, 'tows back': L.tows ?? 0, 'times lost by the tracker': L.lost ?? 0,
      mistakes: (L.mistakes || []).length ? L.mistakes.join('; ') : 'none',
      stuck: L.stuck ?? 'never', 'stepped off at the end': ashore ? 'yes' : 'no', 'whole sortie (s)': L.totalS ?? '-',
      'distance in the aircraft (m)': Math.round(flew), 'active seconds counted in the whole run': Math.round(sess.activeSec ?? 0),
      'prompts the player was shown': (L.prompts || []).length,
      verdict: pass ? (wantLaps ? `PASS: a whole sortie with ${laps.length} clean laps of the island, the second on a better line and faster, flown beside the ghost of the first` : clean ? 'PASS: boarded, cast off, took off, flew out and back, alighted, taxied in and stepped off, by body, with no mishap' : `PASS (erratic): never stuck; ${L.mishaps} mishap(s), ${L.tows} tow(s), ashore at the end`) : `FAIL${L.stuck ? ': stuck in ' + L.stuck : !ashore ? ': not ashore at the end' : L.mishaps ? ': a mishap' : !lapsOk ? ': the laps' : ''}`,
    };
  },
};
