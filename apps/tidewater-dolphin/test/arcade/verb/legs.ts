// The legs detector (packages/body-input/src/legs.ts) through the real chain: a synthetic body's
// landmarks → Predictive Pose Continuity → the body-input core. 01 The Verb's area.
//   npx tsx test/arcade/verb/legs.ts
import { ok, done } from '../_t';
import { createBodyInputCore, canonicalStreamJSON } from '../../../../../packages/body-input/src/index';
import type { BodySignal } from '../../../../../packages/body-input/src/index';
import { PoseContinuity } from '../../../../../packages/pose-runtime/src/continuity';
// @ts-expect-error plain JS module shared with the playtest harness
import { createPerformer, HUMAN_RATES } from '../../../../../tools/playtest/lib/performer.mjs';

type Seg = { dur: number; cmd?: Record<string, unknown> };
function play(script: Seg[], config: Record<string, unknown>, perf: Record<string, unknown> = {}): { t: number; seg: number; sig: BodySignal }[] {
  const p = createPerformer({ seed: 1, ...perf });
  const core = createBodyInputCore(config as never);
  const cont = new PoseContinuity();
  cont.enabled = true;
  const out: { t: number; seg: number; sig: BodySignal }[] = [];
  let i = 0, recentred = false;
  for (const [si, seg] of script.entries()) {
    for (let k = 0; k < Math.round(seg.dur * 30); k++, i++) {
      const t = i / 30;
      const { frame } = p.step(1 / 30, seg.cmd ?? {});
      frame.tsMs = Math.round(t * 1000);
      const c = cont.apply(frame.world, frame.norm, frame.tsMs);
      const tracking: Record<string, string> = {};
      for (const s of cont.states()) tracking[s.name] = s.state.toLowerCase();
      const sig = JSON.parse(JSON.stringify(core.push({ tsMs: frame.tsMs, world: c ? c.world : null, norm: c ? c.norm : null, tracking: tracking as never }))) as BodySignal;
      if (!recentred && t > 3) { core.recenter(); recentred = true; } // the standing start
      out.push({ t, seg: si, sig });
    }
  }
  return out;
}
const V2 = { swim: { v2: { source: 'either' } } };
const ON = { ...V2, legs: { on: true } };
const bursts = (run: ReturnType<typeof play>) => run.filter((x) => x.sig.legs && x.sig.legs.burst > 0);
const lastLegs = (run: ReturnType<typeof play>) => run.at(-1)!.sig.legs!;
const peakDepth = (run: ReturnType<typeof play>, seg: number) => Math.max(...run.filter((x) => x.seg === seg).map((x) => x.sig.legs!.squatDepth));
const rates = (crouch: number) => ({ rates: { ...HUMAN_RATES, crouch } });

// ---- off is off
{
  const run = play([{ dur: 5 }, { dur: 1.5, cmd: { pose: { crouch: 0.6 } } }, { dur: 1 }], V2);
  ok('with cfg.legs absent the signal has no legs block and no swim.quality', run.every((x) => x.sig.legs === undefined && x.sig.swim!.quality === undefined));
  const off = play([{ dur: 5 }, { dur: 1.5, cmd: { pose: { crouch: 0.6 } } }, { dur: 1 }], { ...V2, legs: { on: false } });
  ok('legs: { on: false } is byte for byte the same stream as no legs config', canonicalStreamJSON(off.map((x) => x.sig)) === canonicalStreamJSON(run.map((x) => x.sig)));
}

// ---- the squat and the burst
{
  const run = play([{ dur: 5 }, { dur: 1.5, cmd: { pose: { crouch: 0.6 } } }, { dur: 2 }], ON);
  const b = bursts(run);
  ok('a reference squat reads as the whole calibrated depth', peakDepth(run, 1) > 0.95, peakDepth(run, 1));
  ok('one fast stand out of it is one burst', b.length === 1, b.length);
  ok('the burst fires within 150 ms of the stand beginning', b.length === 1 && b[0].t - 6.5 <= 0.15, b[0] && +(b[0].t - 6.5).toFixed(3));
  ok('a stand at the calibrated speed has power about 1', b.length === 1 && Math.abs(b[0].sig.legs!.burst - 1) < 0.12, b[0] && b[0].sig.legs!.burst);
  const t0 = run.find((x) => x.seg === 1)!.t;
  const cue = run.find((x) => x.seg === 1 && (x.sig.legs!.squatDepth >= 0.14 || (x.sig.legs!.squatDepth >= 0.08 && x.sig.legs!.crouchRate >= 0.22)))!;
  ok('the squat can be told from the signal within 150 ms of its beginning (the cue rule)', cue.t - t0 <= 0.15, +(cue.t - t0).toFixed(3));
  ok('sinking reads as a positive rate, standing as a negative one', Math.max(...run.filter((x) => x.seg === 1).map((x) => x.sig.legs!.crouchRate)) > 0.6 && Math.min(...run.filter((x) => x.seg === 2).map((x) => x.sig.legs!.crouchRate)) < -0.6);
}
{
  const fast = bursts(play([{ dur: 5 }, { dur: 1.5, cmd: { pose: { crouch: 0.6 } } }, { dur: 2 }], ON, rates(3)));
  const slow = bursts(play([{ dur: 5 }, { dur: 1.5, cmd: { pose: { crouch: 0.6 } } }, { dur: 2 }], ON, rates(1.3)));
  const crawl = bursts(play([{ dur: 5 }, { dur: 1.5, cmd: { pose: { crouch: 0.6 } } }, { dur: 3 }], ON, rates(0.4)));
  ok('a faster stand is more power, capped at 1.2', fast.length === 1 && fast[0].sig.legs!.burst === 1.2, fast[0] && fast[0].sig.legs!.burst);
  ok('a slower stand is less power', slow.length === 1 && slow[0].sig.legs!.burst < 0.8 && slow[0].sig.legs!.burst >= 0.5, slow[0] && slow[0].sig.legs!.burst);
  ok('standing up slowly is not a burst at all', crawl.length === 0, crawl.length);
}
{
  // a shallow squat stood up smartly is worth nearly as much as a deep one (depth is paid for by the coil)
  const shallow = bursts(play([{ dur: 5 }, { dur: 1.5, cmd: { pose: { crouch: 0.45 } } }, { dur: 2 }], ON));
  ok('a squat at about 60% of the calibrated depth, stood up at the same pace, keeps over 0.8 of the power', shallow.length === 1 && shallow[0].sig.legs!.burst > 0.8, shallow[0] && shallow[0].sig.legs!.burst);
  const tooShallow = bursts(play([{ dur: 5 }, { dur: 1.5, cmd: { pose: { crouch: 0.3 } } }, { dur: 2 }], ON));
  ok('a squat under half the calibrated depth is not a coil: no burst', tooShallow.length === 0);
}

// ---- kicks are not squats, and their quality is their own
{
  const full = play([{ dur: 5 }, { dur: 10, cmd: { kick: { hz: 1.2, amp: 0.25 } } }], ON);
  const half = play([{ dur: 5 }, { dur: 10, cmd: { kick: { hz: 1.2, amp: 0.125 } } }], ON);
  ok('a torso-ripple kick does not move the squat depth (leg bend only), fires no burst and no hop', peakDepth(full, 1) < 0.05 && bursts(full).length === 0 && lastLegs(full).hops === 0, peakDepth(full, 1));
  const qf = full.at(-1)!.sig.swim!.quality!, qh = half.at(-1)!.sig.swim!.quality!;
  ok('a full, steady kick at the calibrated cadence has quality about 1', qf > 0.9, qf);
  ok('a half-depth kick is worth under 15% of a full one', qh < 0.15 * qf, { half: qh, full: qf });
  const fastKick = play([{ dur: 5 }, { dur: 10, cmd: { kick: { hz: 2.3, amp: 0.25 } } }], ON);
  ok('kicking far above the cadence band costs quality', fastKick.at(-1)!.sig.swim!.quality! < 0.6, fastKick.at(-1)!.sig.swim!.quality);
  const shifted = play([{ dur: 5 }, { dur: 10, cmd: { kick: { hz: 1.8, amp: 0.25 } } }], { ...V2, legs: { on: true, bandShift: 1.5 } });
  ok('a sprint event shifts the band up: 1.8 a second is in the band at 1.5 times the cadence', shifted.at(-1)!.sig.swim!.quality! > 0.9, shifted.at(-1)!.sig.swim!.quality);
}

// ---- hops (porpoising)
{
  const hops = play([{ dur: 5 }, { dur: 8, cmd: { dip: { hz: 1.0, depth: 0.4 } } }, { dur: 1 }], ON);
  ok('quick dips of about 40% of the squat, one a second, are hops: one per dip', Math.abs(lastLegs(hops).hops - 8) <= 1 && bursts(hops).length === 0, lastLegs(hops).hops);
  const kickDips = play([{ dur: 5 }, { dur: 8, cmd: { dip: { hz: 1.5, depth: 0.3 } } }, { dur: 1 }], ON);
  ok('the knee-dip kick (shallower) is not a hop', lastLegs(kickDips).hops === 0 && bursts(kickDips).length === 0, lastLegs(kickDips).hops);
}

// ---- waist-up: the fold, and the reach
{
  const U = { ...V2, legs: { on: true, source: 'fold', release: 'either', squatDepth: 0.5, standSpeed: 0.7 } };
  const up = { framing: 'upper' };
  const sit = bursts(play([{ dur: 5 }, { dur: 1.5, cmd: { pose: { leanY: 30 } } }, { dur: 2 }], U, up));
  ok('waist-up: a forward fold and sitting tall fast is a burst', sit.length === 1 && sit[0].sig.legs!.burst > 0.8, sit[0] && sit[0].sig.legs!.burst);
  const reach = bursts(play([{ dur: 5 }, { dur: 1.5, cmd: { pose: { leanY: 30 } } }, { dur: 2, cmd: { pose: { leanY: 30, armsUp: 1 } } }], U, up));
  ok('waist-up: both arms thrown up while folded is a burst too', reach.length === 1, reach.length);
  const noFold = bursts(play([{ dur: 5 }, { dur: 1.5 }, { dur: 2, cmd: { pose: { armsUp: 1 } } }], U, up));
  ok('arms up without a fold is not a burst (it is how you board a boat)', noFold.length === 0);
  const kick = play([{ dur: 5 }, { dur: 8, cmd: { kick: { hz: 1.2, amp: 0.25 } } }], U, up);
  ok('waist-up: a torso-ripple kick is not read as a fold', peakDepth(kick, 1) < 0.3 && bursts(kick).length === 0, peakDepth(kick, 1));
}

// ---- the kick detector can be switched off (aboard a craft: prompt 03's request)
{
  const OFF = { swim: { v2: { source: 'none' } }, legs: { on: true } };
  const off = play([{ dur: 5 }, { dur: 8, cmd: { kick: { hz: 1.2, amp: 0.25 } } }], OFF);
  ok('swim.v2.source \'none\': no kick is counted, and the rhythm reads as at rest', off.at(-1)!.sig.swim!.count === 0 && off.at(-1)!.sig.swim!.rate === 0 && off.at(-1)!.sig.swim!.active === false, off.at(-1)!.sig.swim);
  const on = play([{ dur: 5 }, { dur: 8, cmd: { kick: { hz: 1.2, amp: 0.25 } } }], ON);
  ok('(with it on the same body is counted: about nine kicks)', on.at(-1)!.sig.swim!.count >= 8, on.at(-1)!.sig.swim!.count);
}

// ---- failure modes
{
  const drop = play([{ dur: 5 }, { dur: 1.2, cmd: { pose: { crouch: 0.6 } } }, { dur: 1.0, cmd: { pose: { crouch: 0.6 }, dropout: true } }, { dur: 2 }], ON);
  ok('losing the player mid-squat fires nothing', bursts(drop).filter((x) => x.seg === 2).length === 0);
  // frames lost while the player stands (a stalled page, a dropped camera frame): nothing fires across the hole
  {
    const p2 = createPerformer({ seed: 1 });
    const core = createBodyInputCore(ON as never);
    const cont = new PoseContinuity(); cont.enabled = true;
    let fired = 0, i = 0, rec = false;
    const feed = (cmd: Record<string, unknown>, skip = false): void => {
      const t = i / 30; i++;
      const { frame } = p2.step(1 / 30, cmd); frame.tsMs = Math.round(t * 1000);
      if (skip) return; // the body moved, the frame never arrived
      const c = cont.apply(frame.world, frame.norm, frame.tsMs);
      const tracking: Record<string, string> = {};
      for (const st of cont.states()) tracking[st.name] = st.state.toLowerCase();
      const sig = core.push({ tsMs: frame.tsMs, world: c ? c.world : null, norm: c ? c.norm : null, tracking: tracking as never });
      if (!rec && t > 3) { core.recenter(); rec = true; }
      if (sig.legs && sig.legs.burst > 0) fired++;
    };
    for (let k = 0; k < 150; k++) feed({});
    for (let k = 0; k < 45; k++) feed({ pose: { crouch: 0.6 } });
    for (let k = 0; k < 9; k++) feed({}, true); // 0.3 s of frames lost: the whole stand
    for (let k = 0; k < 40; k++) feed({});
    ok('a stand that happened inside a hole in the frames is not a burst (it cannot be timed)', fired === 0, fired);
  }
  const still = play([{ dur: 12 }], ON, { noise: 0.004 });
  ok('standing still with four times the usual jitter: no squat, no burst, no hop', Math.max(...still.filter((x) => x.t > 4).map((x) => x.sig.legs!.squatDepth)) < 0.1 && bursts(still).length === 0 && lastLegs(still).hops === 0);
  const a = play([{ dur: 5 }, { dur: 1.5, cmd: { pose: { crouch: 0.6 } } }, { dur: 2 }, { dur: 4, cmd: { dip: { hz: 1, depth: 0.4 } } }], ON);
  const b = play([{ dur: 5 }, { dur: 1.5, cmd: { pose: { crouch: 0.6 } } }, { dur: 2 }, { dur: 4, cmd: { dip: { hz: 1, depth: 0.4 } } }], ON);
  ok('a stream replays byte for byte', canonicalStreamJSON(a.map((x) => x.sig)) === canonicalStreamJSON(b.map((x) => x.sig)));
}
done();
