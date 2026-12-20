// Scratch: what a held forward lean of X degrees does, per body, in 20 m of open water (the offline player).
import { makeStage } from './_play';
import { playOffline } from '../verb/_loop';
// @ts-expect-error plain JS
import { BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';
const st = await makeStage();
const deepOn = process.argv[3] !== 'off';
for (const body of (process.argv[2] || 'lean,point').split(',')) {
  const P = BODIES[body];
  console.log(`\n== ${body} (${P.performer.framing || 'full'} framing), deep layer ${deepOn ? 'on' : 'OFF (parent)'}: a forward lean held 7 s, then upright 4 s`);
  for (const deg of [2, 4, 6, 8, 10, 12, 15, 20, 30]) {
    const pol = {
      name: 'sweep', seconds: 80, flags: 'assist=full', performer: P.performer,
      policy: new Function('s', 't', 'mem', `const P = ${JSON.stringify(P)}; const DEG = ${deg};
        const V = s.arcade.verb;
        if (!s.body || !s.body.calibrated) return { tag: 'start', pose: {} };
        if (mem.calT === undefined) mem.calT = t;
        if (t - mem.calT < 1.3 && !V.trial) return { tag: 'settle' };
        if (V.trial) { const stp = V.trial.step, fold = P.fold !== undefined; const squat = fold ? { leanY: P.fold } : { crouch: P.squat };
          if (stp === 'lean-a') return { pose: { leanX: P.lean } }; if (stp === 'lean-b') return { pose: { leanX: -P.lean } };
          if (stp === 'swim') return { pose: {}, kick: P.kick }; if (stp === 'squat-1' || stp === 'squat-2') return { pose: squat };
          if (stp === 'up-2') return { pose: fold ? { armsUp: 1 } : {} }; if (stp === 'arms') return { pose: V.trial.t < 1.3 ? { armsUp: 1 } : {} }; return {}; }
        if (mem.t0 === undefined) mem.t0 = t + 6; // settle after the trial's leap
        const el = t - mem.t0;
        if (el < 0) return { tag: 'rest', pose: {}, kick: P.kick };
        mem.maxDepth = Math.max(mem.maxDepth || 0, -s.y); mem.maxPitch = Math.max(mem.maxPitch || 0, s.pitch); mem.maxSquat = Math.max(mem.maxSquat || 0, V.squat); if (V.diving) mem.dived = true; if (V.squatting) mem.squatted = true;
        if (el < 7) { mem.depth7 = -s.y; return { tag: 'lean', pose: { leanY: DEG }, kick: P.kick }; }
        if (el < 11) { mem.depth11 = -s.y; return { tag: 'upright', pose: {}, kick: P.kick }; }
        return { done: true };`),
    };
    const r = playOffline(pol as never, { world: st.world({ deep: deepOn, start: { x: -35, y: -1.3, z: 150, yaw: 0 } }) });
    const m = r.mem as Record<string, number | boolean>;
    console.log(`  lean ${String(deg).padStart(2)}°: deepest ${(m.maxDepth as number).toFixed(1)} m, nose-down at most ${(m.maxPitch as number).toFixed(2)} rad, squat read ${(m.maxSquat as number).toFixed(2)}${m.squatted ? ' (squat cue)' : ''}${m.dived ? ' (DIVE: coil)' : ''}; depth when the lean ended ${(m.depth7 as number).toFixed(1)} m, 4 s after ${(m.depth11 as number).toFixed(1)} m; bursts ${r.events.filter((e) => e.type === 'burst').length - 1}`);
  }
}
