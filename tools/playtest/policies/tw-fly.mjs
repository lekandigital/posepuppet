// A whole flight in one of the Schneider Trophy seaplanes, by body. The player starts as the
// dolphin (standing start), swims to the aircraft's dock-facing float, raises both arms to board, spreads the
// arms to open the throttle, holds her straight on the run by leaning, leans back at flying speed,
// climbs, turns back, sits low to close the throttle, comes down, lets her settle onto the water,
// taxis back to the float and raises both arms to step off.
// (tw-fly-s6b.mjs is the same flight in the Supermarine S.6B)
export default {
  name: 'tw-fly',
  describe: 'Swim to the float, board the Macchi M.33 by raising both arms, take off, climb, turn back, alight, taxi to the float and step off.',
  seconds: 520,
  goal: { plane: 'm33', climbTo: 130 },
  policy: function (s, t, mem, goal) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const A = s.arcade;
    if (!A) return { tag: 'no arcade layer', done: true };
    if (mem.stage === undefined) { mem.stage = 'swim'; mem.t0 = t; mem.log = { plane: goal.plane }; }
    if (s.body && s.body.source !== 'none' && !s.body.calibrated) return { tag: 'standing start' };
    const L = mem.log;
    const berth = A.berths ? A.berths[goal.plane] : null;
    if (!berth) return { tag: `no ${goal.plane} in this world`, done: true };
    // the stick, as a lean: x + = to the right of the screen, y + = back (climb). Full stick is about 10° / 8°.
    const stick = (x, y) => ({ leanX: clamp(x, -1, 1) * 11, leanY: -clamp(y, -1, 1) * 8.5 });
    const ARMS_UP = { armsOut: 1, armsUp: 1 }, SPREAD = { armsOut: 1 }, LOW = { crouch: 0.85 };

    if (mem.stage === 'swim') {
      // Approach the dock-facing side, where the player steps onto the float.
      const tx = berth.x + Math.cos(berth.psi) * berth.boardSide, tz = berth.z - Math.sin(berth.psi) * berth.boardSide;
      const d = Math.hypot(tx - s.x, tz - s.z);
      if (A.near === goal.plane) { mem.stage = 'board'; mem.t1 = t; L.swimS = +(t - mem.t0).toFixed(1); return { tag: 'at the aircraft', note: `reached the ${goal.plane} after ${L.swimS} s of swimming; raising both arms to board` }; }
      if (t - mem.t0 > 100) return { tag: 'gave up swimming', done: true, note: 'could not reach the aircraft in 100 s' };
      let e = wrap(Math.atan2(tx - s.x, tz - s.z) - s.yaw);
      const depth = -s.y, wantPitch = clamp((1.2 - depth) * 0.25, -0.35, 0.35);
      return { tag: 'swimming to the float', pose: { leanX: clamp((s.steer ?? 1) * e * 22, -12, 12), leanY: clamp((wantPitch - s.pitch) * 25, -8, 10) }, kick: { hz: d > 12 ? 1.3 : 0.7, amp: 0.25 } };
    }
    if (mem.stage === 'board') {
      if (A.mode === 'arcade' && A.craft && A.craft.id === goal.plane) { const held = (t - mem.t1).toFixed(1); mem.stage = 'settle'; mem.t1 = t; return { tag: 'aboard', note: `aboard after holding the arms up for ${held} s` }; }
      if (t - mem.t1 > 14) return { tag: 'boarding failed', done: true, note: 'raised both arms for 14 s and was not taken aboard' };
      return { tag: 'both arms up (board)', pose: ARMS_UP };
    }
    const c = A.craft;
    if (!c) {
      if (mem.stage === 'leave') { const first = !mem.said; mem.said = true; return first ? { tag: 'ashore', done: true, note: 'stepped off at the float' } : { tag: 'ashore', done: true }; }
      return { tag: 'lost the aircraft', done: true };
    }
    if (c.wreck) { if (!L.mishap) { L.mishap = `${mem.stage} at ${t.toFixed(0)} s`; return { tag: 'mishap', note: `a mishap during "${mem.stage}": ${c.status}, ${Math.round(c.kmh)} km/h` }; } return { tag: 'mishap', done: t - mem.t0 > 30 }; }
    const stall = c.stallKmh;
    const home = { x: berth.x, z: berth.z };
    const dHome = Math.hypot(home.x - c.x, home.z - c.z);
    // heading error to a point: + = the point is to the right of the nose (χ must fall)
    const toRight = (x, z) => -wrap(Math.atan2(x - c.x, z - c.z) - c.chi);

    if (mem.stage === 'settle') { if (t - mem.t1 > 2.6) { mem.stage = 'taxi-out'; mem.t1 = t; } return { tag: 'settling in the cockpit' }; }
    if (mem.stage === 'taxi-out') {
      // Alongside berths need a slow left turn toward open water before the take-off run.
      const e = wrap(-0.3 - c.chi);
      if (Math.abs(e) < 0.08 && c.z > berth.z + 12) { mem.stage = 'start'; mem.t1 = t; mem.chi0 = c.chi; return { tag: 'clear of the float' }; }
      if (t - mem.t1 > 50) return { tag: 'could not taxi clear', done: true, note: 'still beside the float after 50 s' };
      return { tag: 'taxiing left toward open water', pose: { ...(c.lever < 0.15 ? SPREAD : c.lever > 0.22 ? LOW : {}), ...stick(clamp(-e * 2.5, -1, 1), 0) } };
    }
    if (mem.stage === 'start') {
      // arms spread: the throttle opens; the starter turns the engine
      if (c.lever > 0.97) { mem.stage = 'run'; mem.tRun = t; mem.run0 = { x: c.x, z: c.z }; L.throttleS = +(t - mem.t1).toFixed(1); return { tag: 'full throttle', note: `throttle fully open after ${L.throttleS} s of spread arms` }; }
      if (t - mem.t1 > 20) return { tag: 'throttle would not open', done: true, note: `spread the arms for 20 s and the throttle only reached ${Math.round(c.lever * 100)} %` };
      return { tag: 'arms spread (throttle)', pose: { ...SPREAD, ...stick(clamp((c.chi - mem.chi0) * 5, -1, 1), 0) } };
    }
    if (mem.stage === 'run') {
      const e = c.chi - mem.chi0; // + = swung left: lean right
      if (c.mode === 'air') { mem.stage = 'climb'; L.runS = +(t - mem.tRun).toFixed(1); L.runM = Math.round(Math.hypot(c.x - mem.run0.x, c.z - mem.run0.z)); L.unstickKmh = Math.round(c.kmh); return { tag: 'airborne', note: `off the water after a ${L.runS} s run of ${L.runM} m, at ${L.unstickKmh} km/h` }; }
      if (t - mem.tRun > 130) return { tag: 'never left the water', done: true, note: `still on the water after 130 s at ${Math.round(c.kmh)} km/h` };
      return { tag: c.kmh > 1.2 * stall ? 'leaning back (lift off)' : 'holding her straight', pose: stick(clamp(e * 5, -1, 1), c.kmh > 1.2 * stall ? 0.8 : 0) };
    }
    mem.top = Math.max(mem.top || 0, c.height); mem.fast = Math.max(mem.fast || 0, c.kmh);
    if (mem.stage === 'climb') {
      if (c.height > goal.climbTo) { mem.stage = 'turn'; mem.tTurn = t; L.climbS = +(t - mem.tRun - L.runS).toFixed(1); return { tag: 'levelling', note: `${goal.climbTo} m up ${L.climbS} s after leaving the water; turning back for the float` }; }
      return { tag: 'leaning back (climb)', pose: stick(0, 0.75) };
    }
    if (mem.stage === 'turn') {
      // back toward the float: bank until it lies ahead
      const e = toRight(home.x, home.z);
      if (Math.abs(e) < 0.12) { mem.stage = 'inbound'; L.turnS = +(t - mem.tTurn).toFixed(1); L.farthestM = Math.round(dHome); return { tag: 'inbound', note: `turned back in ${L.turnS} s, ${L.farthestM} m from the float` }; }
      if (t - mem.tTurn > 120) return { tag: 'could not turn back', done: true, note: 'still turning after 120 s' };
      return { tag: 'banking round', pose: stick(clamp(e * 2.5, -1, 1), 0) };
    }
    // how far out the throttle must close to be on the water and stopped about 350 m short of the float:
    // the descent, the hold-off while the speed comes off, and the run on the water
    const need = 350 + c.height * 8 + Math.max(0, c.kmh - 1.5 * stall) * 9 + stall * 4;
    if (mem.stage === 'inbound') {
      const e = toRight(home.x, home.z);
      if (dHome < need) { mem.stage = 'down'; mem.tDown = t; L.closedAtM = Math.round(dHome); return { tag: 'closing the throttle', note: `${L.closedAtM} m out at ${Math.round(c.kmh)} km/h and ${Math.round(c.height)} m: sitting low to close the throttle` }; }
      return { tag: 'flying home', pose: stick(clamp(e * 2.5, -1, 1), clamp((goal.climbTo - c.height) * 0.02, -0.3, 0.3)) };
    }
    if (mem.stage === 'down') {
      const e = toRight(home.x, home.z);
      if (c.mode === 'water') { mem.stage = 'runout'; mem.tWater = t; L.downS = +(t - mem.tDown).toFixed(1); L.alightKmh = Math.round(c.kmh); L.alightAtM = Math.round(dHome); return { tag: 'on the water', note: `alighted ${L.downS} s after closing the throttle, at ${L.alightKmh} km/h, ${L.alightAtM} m from the float` }; }
      if (dHome < 120 && c.height > 3) return { tag: 'too close: going round is not in this policy', done: true, note: `still ${Math.round(c.height)} m up ${Math.round(dHome)} m from the float` };
      // sit low until the lever is closed, then stand and hold a little forward lean to come down
      if (c.lever > 0.02) return { tag: 'sitting low (throttle)', pose: { ...LOW, ...stick(clamp(e * 2.5, -1, 1), 0) } };
      return { tag: c.height > 15 ? 'leaning forward (descend)' : 'wings level (settling)', pose: stick(clamp(e * 2.5, -0.6, 0.6), c.height > 15 ? -0.6 : 0) };
    }
    if (mem.stage === 'runout') {
      if (c.kmh < 25) { mem.stage = 'taxi'; mem.tTaxi = t; }
      return { tag: 'running on', pose: stick(clamp(toRight(home.x, home.z) * 2, -1, 1), 0) };
    }
    if (mem.stage === 'taxi') {
      // Approach from open water on the seaward side of the alongside berth.
      const tx = home.x + Math.cos(berth.psi) * 14, tz = home.z - Math.sin(berth.psi) * 14;
      const d = Math.hypot(tx - c.x, tz - c.z), e = toRight(tx, tz);
      if (d < 26 || (dHome < 30 && c.kmh < 9)) { mem.stage = 'stop'; mem.tStop = t; L.taxiS = +(t - mem.tTaxi).toFixed(1); return { tag: 'at the float', note: `taxied in for ${L.taxiS} s; closing the throttle to stop` }; }
      if (t - mem.tTaxi > 240) return { tag: 'never got back', done: true, note: `still ${Math.round(d)} m from the float after 240 s of taxiing` };
      const wantKmh = d > 150 ? 34 : d > 70 ? 22 : 11;
      const pose = stick(clamp(e * 2.2, -1, 1), 0);
      if (c.kmh < wantKmh - 5 && c.lever < 0.3) return { tag: 'taxiing in (arms spread)', pose: { ...pose, ...SPREAD } };
      if (c.kmh > wantKmh + 6 && c.lever > 0.01) return { tag: 'taxiing in (sitting low)', pose: { ...pose, ...LOW } };
      return { tag: 'taxiing in', pose };
    }
    if (mem.stage === 'stop') {
      if (c.lever > 0.01) return { tag: 'sitting low (throttle)', pose: LOW };
      if (c.kmh < 7 || t - mem.tStop > 40) { mem.stage = 'leave'; mem.tLeave = t; }
      return { tag: 'letting her stop' };
    }
    if (mem.stage === 'leave') {
      if (t - mem.tLeave > 16) return { tag: 'could not step off', done: true, note: `raised both arms for 16 s and was not put ashore (${Math.round(dHome)} m from the berth, ${Math.round(c.kmh)} km/h)` };
      return { tag: 'both arms up (step off)', pose: ARMS_UP };
    }
    return { tag: mem.stage };
  },
  score({ mem, samples }) {
    const L = mem.log || {};
    const last = samples.at(-1)?.s?.arcade;
    const ashore = last && last.mode !== 'arcade';
    const flew = last?.session?.distanceM?.fly ?? 0;
    return {
      aircraft: L.plane, 'swim to the aircraft (s)': L.swimS ?? 'not reached', 'throttle open by spread arms (s)': L.throttleS ?? '-',
      'take-off run': L.runS ? `${L.runS} s, ${L.runM} m, off at ${L.unstickKmh} km/h` : 'did not leave the water',
      'top height (m)': Math.round(mem.top || 0), 'top speed (km/h)': Math.round(mem.fast || 0), 'farthest from the float (m)': L.farthestM ?? '-',
      'throttle closed at (m out)': L.closedAtM ?? '-', alighting: L.alightKmh ? `${L.alightKmh} km/h, ${L.alightAtM} m from the float` : 'did not alight',
      'taxi back (s)': L.taxiS ?? '-', mishap: L.mishap ?? 'none', 'stepped off at the end': ashore ? 'yes' : 'no', 'distance in the aircraft (m)': Math.round(flew),
      verdict: L.runS && L.alightKmh && !L.mishap && ashore ? 'PASS: boarded, took off, flew a circuit, alighted, taxied back and stepped off, by body' : 'FAIL',
    };
  },
};
