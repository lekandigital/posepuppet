// The pilot layer (src/arcade/craft/seaplane/Pilot.ts): a body, or the keys, turned into a stick
// and a throttle lever. First with the axes given directly, then with a synthetic body run through
// the real tracker chain (continuity + body-input, with the game's own "no arms-out recentre"
// setting), because two of this layer's rules exist only because of how the tracker behaves.
//   npx tsx test/arcade/seaplane/pilot.ts
import { ok, done } from '../_t';
import { createBodyInputCore } from '../../../../../packages/body-input/src/index';
import { PoseContinuity } from '../../../../../packages/pose-runtime/src/continuity';
// @ts-expect-error plain JS module of the playtest harness (read-only use)
import { createPerformer } from '../../../../../tools/playtest/lib/performer.mjs';

{
  const P = await import('../../../src/arcade/craft/seaplane/Pilot');
  const { pilotState, pilotStep, NOTCHES, NO_KEYS } = P;
  const still = { leanX: 0, leanY: 0, crouch: 0, armsOut: 0, armsRaised: 0 };
  const dt = 1 / 60;
  const run = (p: ReturnType<typeof pilotState>, secs: number, body: typeof still | null, keys = NO_KEYS, opts = {}): string[] => {
    const seen: string[] = [];
    for (let i = 0; i < Math.round(secs / dt); i++) { pilotStep(p, dt, body, keys, { notches: NOTCHES.m33, ...opts }); seen.push(...p.events.splice(0)); }
    return seen;
  };

  // ---- arms spread: a notch at a time
  {
    const p = pilotState();
    const a = run(p, 0.3, { ...still, armsOut: 1 });
    ok('arms spread for 0.3 s: nothing yet (a passing gesture is not the throttle)', a.length === 0 && p.notch === 0);
    const b = run(p, 0.1, { ...still, armsOut: 1 });
    ok('arms spread for 0.4 s: the taxi notch', b.join() === 'notch:1' && p.notch === 1, b);
    const c = run(p, 0.85, { ...still, armsOut: 1 });
    ok('still out 0.85 s later: cruise', c.join() === 'notch:2', c);
    const d = run(p, 0.85, { ...still, armsOut: 1 });
    ok('and again: full', d.join() === 'notch:3', d);
    const e = run(p, 3, { ...still, armsOut: 1 });
    ok('held out at full: nothing more', e.length === 0 && p.notch === 3);
    run(p, 3, still);
    ok('arms dropped: the lever stays at full', Math.abs(p.lever - 1) < 1e-6 && p.notch === 3, p.lever);
  }
  {
    const p = pilotState();
    const a = run(p, 4, { ...still, armsOut: 0.07, armsRaised: 1 });
    ok('both arms straight up (boarding, stepping off) never moves the lever', a.length === 0 && p.lever === 0);
    // arms passing through "spread" on the way up or down
    const b = [...run(p, 0.2, { ...still, armsOut: 1, armsRaised: 0.2 }), ...run(p, 1, { ...still, armsOut: 0.3, armsRaised: 1 }), ...run(p, 0.2, { ...still, armsOut: 1, armsRaised: 0.2 }), ...run(p, 1, still)];
    ok('arms passing through horizontal on the way up and down: no notch', b.length === 0, b);
    const c = run(p, 3, { ...still, armsOut: 1 }, NO_KEYS, { maxNotch: 1 });
    ok('while she is being cast off the lever stops at taxi however long the arms are out', p.notch === 1 && c.join() === 'notch:1', c);
    const d = run(p, 1, { ...still, armsOut: 1 });
    ok('and goes on up when she is free, the arms still out', p.notch >= 2, d);
    const q = pilotState();
    const e = run(q, 3, { ...still, armsOut: 1 }, NO_KEYS, { throttle: false });
    ok('in the first second aboard the throttle gestures are not live', e.length === 0 && q.notch === 0);
  }
  // ---- a dip: a notch less; held: closed
  {
    const p = pilotState(); p.notch = 3; p.lever = 1;
    const a = [...run(p, 0.5, { ...still, crouch: 0.9 }), ...run(p, 1, still)];
    ok('a quick dip (half a second) from full: one notch less, cruise', a.join() === 'notch:2' && p.notch === 2, a);
    ok('the lever has travelled to the cruise notch', Math.abs(p.lever - NOTCHES.m33[2]) < 1e-6, p.lever);
    const b = [...run(p, 1.3, { ...still, crouch: 0.9 }), ...run(p, 1, still)];
    ok('a dip held 1.3 s: the throttle closes', b.join() === 'notch:1,closed' && p.notch === 0, b);
    const c = [...run(p, 0.5, { ...still, crouch: 0.9 }), ...run(p, 0.5, still)];
    ok('a dip with the throttle already closed: nothing', c.length === 0 || c.join() === 'closed', c);
  }
  {
    // the tracker's seated state: a crouch held 1.5 s stops reading as a crouch (stature is re-referenced)
    const p = pilotState(); p.notch = 3; p.lever = 1;
    const a = [...run(p, 0.9, { ...still, crouch: 0.9 }), ...run(p, 1.5, { ...still, crouch: 0, seated: true })];
    ok('a dip that the tracker turns into "seated" still closes the throttle', p.notch === 0 && a.includes('closed'), a);
    const b = [...run(p, 4, { ...still, crouch: 0, seated: true }), ...run(p, 1, { ...still, armsOut: 1 })];
    ok('and does not latch: sitting on, the arms still open the throttle', p.notch >= 1, b);
  }
  // ---- the stick
  {
    const p = pilotState();
    run(p, 1.5, { ...still, leanX: 0.62 });
    ok('a full lean to the right (10°, 0.62 on the tracker) is nearly full stick', p.x > 0.88, +p.x.toFixed(2));
    const q = pilotState(); run(q, 1.5, { ...still, leanX: 0.05 });
    ok('standing loosely (a lean under 1°) is no stick at all', q.x === 0, q.x);
    const r = pilotState(); run(r, 1.5, { ...still, leanY: -0.55 });
    ok('a full lean back (8°, 0.55) is full stick back', r.y > 0.97, +r.y.toFixed(2));
    const u = pilotState(); run(u, 1.5, { ...still, leanY: 0.3 });
    ok('a lean forward is stick forward', u.y < -0.3, +u.y.toFixed(2));
    run(p, 0.15, still);
    ok('the stick moves like a hand, not a switch: 0.15 s after letting go it is still partly over', p.x > 0.2 && p.x < 0.7, +p.x.toFixed(2));
    // the tracker loses the player: the stick centres, the lever stays
    const v = pilotState(); v.notch = 3; v.lever = 1; run(v, 1, { ...still, leanX: 0.62 }); run(v, 1.5, null);
    ok('the tracker loses the player: wings level within a second and a half, the lever where it was', Math.abs(v.x) < 0.01 && v.lever === 1, { x: +v.x.toFixed(3), lever: v.lever });
  }
  // ---- keys
  {
    const p = pilotState();
    run(p, 1, still, { ...NO_KEYS, more: true });
    ok('E held for a second moves the lever by 0.45 (continuous, as before)', Math.abs(p.lever - 0.45) < 0.02 && p.source === 'keyboard', p.lever);
    run(p, 1, { ...still, leanX: 0.62 }, { ...NO_KEYS, right: true });
    ok('a key held wins over the body', p.source === 'keyboard' && p.x > 0.9);
    run(p, 2, { ...still, armsOut: 1 });
    ok('after the keys are let go the body takes over, from the notch the lever is nearest above', p.source === 'body' && p.notch >= 2, { notch: p.notch, lever: +p.lever.toFixed(2) });
    const q = pilotState(); run(q, 1, still, { ...NO_KEYS, full: true });
    ok('Shift held: full power inside a second', q.lever === 1);
  }
  // ---- per aircraft
  for (const id of ['m33', 's6b', 'mc72']) {
    const n = NOTCHES[id];
    ok(`${id}: four notches, rising, from closed to everything`, n.length === 4 && n[0] === 0 && n[3] === 1 && n[1] > 0.02 && n[2] > n[1] && n[2] < 0.5, n);
  }

  // ================================================================ through the real tracker
  // (the game's body layer switches the arms-out recentre off: BASE_CONFIG in body/BodyLayer.ts)
  const viaTracker = (script: [Record<string, number>, number][], start = { notch: 0, lever: 0 }): { events: string[]; p: ReturnType<typeof pilotState>; seated: boolean; x: number[]; y: number[] } => {
    const perf = createPerformer({ seed: 5 });
    const core = createBodyInputCore();
    core.setConfig({ events: { recenter: { armsOutMin: 2 } } });
    const cont = new PoseContinuity(); cont.enabled = true;
    const p = pilotState(); p.notch = start.notch; p.lever = start.lever;
    const events: string[] = [], x: number[] = [], y: number[] = [];
    let t = 0, seated = false, calibrated = false;
    for (const [pose, secs] of [[{}, 4] as [Record<string, number>, number], ...script]) {
      for (let i = 0; i < Math.round(secs * 30); i++) {
        const { frame } = perf.step(1 / 30, { pose });
        t += 1000 / 30; frame.tsMs = Math.round(t);
        const c = cont.apply(frame.world, frame.norm, frame.tsMs);
        const tracking: Record<string, string> = {};
        for (const s of cont.states()) tracking[s.name] = s.state.toLowerCase();
        const sig = core.push({ tsMs: frame.tsMs, world: c ? c.world : null, norm: c ? c.norm : null, tracking: tracking as never });
        if (!calibrated && t > 3000) { core.recenter(); calibrated = true; continue; } // the standing start
        if (!calibrated) continue;
        seated = seated || !!sig.seated;
        pilotStep(p, 1 / 30, { leanX: sig.axes.leanX, leanY: sig.axes.leanY, crouch: sig.axes.crouch, armsOut: sig.axes.armsOut, armsRaised: sig.axes.armsRaised, seated: !!sig.seated }, NO_KEYS, { notches: NOTCHES.m33 });
        events.push(...p.events.splice(0)); x.push(p.x); y.push(p.y);
      }
    }
    return { events, p, seated, x, y };
  };
  {
    const a = viaTracker([[{ armsOut: 1 }, 0.75], [{}, 1.5]]);
    ok('a body spreads its arms for three quarters of a second: exactly one notch', a.events.join() === 'notch:1', a.events);
    const b = viaTracker([[{ armsOut: 1 }, 3], [{}, 1]]);
    ok('a body holds its arms out for three seconds: taxi, cruise, full', b.events.join() === 'notch:1,notch:2,notch:3', b.events);
    const c = viaTracker([[{ armsOut: 1, armsUp: 1 }, 3], [{}, 1.5]]);
    ok('a body raises both arms for three seconds and lowers them (boarding): no notch', c.events.length === 0, c.events);
    const d = viaTracker([[{ crouch: 0.85 }, 0.4], [{}, 2]], { notch: 3, lever: 1 });
    ok('a body dips for 0.4 s: one notch less', d.events.join() === 'notch:2', d.events);
    const e = viaTracker([[{ crouch: 0.85 }, 3.5], [{}, 3]], { notch: 3, lever: 1 });
    ok('a body sits low and stays there for three and a half seconds: the throttle closes, once', e.p.notch === 0 && e.events.filter((x) => x === 'closed').length === 1, { events: e.events, seated: e.seated });
    const f = viaTracker([[{ crouch: 0.85 }, 3.5], [{}, 3], [{ armsOut: 1 }, 0.75], [{}, 1]], { notch: 3, lever: 1 });
    ok('and after standing up again the arms open it', f.p.notch === 1, f.events);
    const g = viaTracker([[{ leanX: 11 }, 2]]);
    ok('a body leans 11° to the right: nearly full stick', g.p.x > 0.85, +g.p.x.toFixed(2));
    const h = viaTracker([[{ leanY: -8.5 }, 2]]);
    ok('a body leans back 8.5°: full stick back', h.p.y > 0.95, +h.p.y.toFixed(2));
    const i = viaTracker([[{ armsOut: 1, leanX: 11 }, 3], [{}, 2]]);
    ok('arms out while leaning (the take-off run) does not re-zero the lean: upright afterwards reads as no stick', Math.abs(i.p.x) < 0.02 && Math.max(...i.x) > 0.6, { after: +i.p.x.toFixed(3), during: +Math.max(...i.x).toFixed(2) });
    const j = viaTracker([[{ crouch: 0.85, leanX: 11 }, 0.4], [{ leanX: 11 }, 1.5]], { notch: 3, lever: 1 });
    ok('a dip while banking keeps the bank and takes one notch', j.events.join() === 'notch:2' && j.p.x > 0.8, { events: j.events, x: +j.p.x.toFixed(2) });
  }
}

done();
