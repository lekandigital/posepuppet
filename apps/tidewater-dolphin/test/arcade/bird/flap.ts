// The flap detector (packages/body-input/src/flap.ts) through the real chain: a synthetic body's
// landmarks → Predictive Pose Continuity → the body-input core. 05 Bird's area.
//   npx tsx test/arcade/bird/flap.ts
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ok, done } from '../_t';
import { createBodyInputCore, canonicalStreamJSON, armSpread } from '../../../../../packages/body-input/src/index';
import type { BodySignal } from '../../../../../packages/body-input/src/index';
import { PoseContinuity } from '../../../../../packages/pose-runtime/src/continuity';
// @ts-expect-error plain JS module shared with the playtest harness
import { createPerformer } from '../../../../../tools/playtest/lib/performer.mjs';
// @ts-expect-error plain JS module shared with the playtest harness
import { synthesize } from '../../../../../tools/playtest/lib/synth.mjs';
// @ts-expect-error plain JS module shared with the playtest harness
import { CHOREOS } from '../../../../../tools/playtest/lib/choreo.mjs';

type Seg = { dur: number; cmd?: Record<string, unknown> };
type Row = { t: number; seg: number; sig: BodySignal };
type Frame = { tsMs: number; world: unknown; norm: unknown };

function feed(frames: Frame[], config: Record<string, unknown>, segOf: (i: number) => number = () => 0, recentreAt = 3): Row[] {
  const core = createBodyInputCore(config as never);
  const cont = new PoseContinuity();
  cont.enabled = true;
  const out: Row[] = [];
  let recentred = false;
  frames.forEach((frame, i) => {
    const t = frame.tsMs / 1000;
    const c = cont.apply(frame.world as never, frame.norm as never, frame.tsMs);
    const tracking: Record<string, string> = {};
    for (const s of cont.states()) tracking[s.name] = s.state.toLowerCase();
    const sig = JSON.parse(JSON.stringify(core.push({ tsMs: frame.tsMs, world: c ? c.world : null, norm: c ? c.norm : null, tracking: tracking as never }))) as BodySignal;
    if (!recentred && t > recentreAt) { core.recenter(); recentred = true; } // the standing start
    out.push({ t, seg: segOf(i), sig });
  });
  return out;
}

function play(script: Seg[], config: Record<string, unknown>, perf: Record<string, unknown> = {}): Row[] {
  const p = createPerformer({ seed: 1, ...perf });
  const frames: Frame[] = [], segs: number[] = [];
  let i = 0;
  for (const [si, seg] of script.entries()) for (let k = 0; k < Math.round(seg.dur * 30); k++, i++) {
    const { frame } = p.step(1 / 30, seg.cmd ?? {});
    frame.tsMs = Math.round((i / 30) * 1000);
    frames.push(frame); segs.push(si);
  }
  return feed(frames, config, (j) => segs[j]);
}

const ON = { flap: { on: true } };
const last = (run: Row[]) => run.at(-1)!.sig.flap!;
const countIn = (run: Row[], seg: number) => { const r = run.filter((x) => x.seg === seg); return r.at(-1)!.sig.flap!.count - r[0].sig.flap!.count; };
const meanIn = (run: Row[], seg: number, f: (s: BodySignal) => number, from = 0.5) => { const r = run.filter((x) => x.seg === seg); const t0 = r[0].t + from; const u = r.filter((x) => x.t >= t0); return u.reduce((a, x) => a + f(x.sig), 0) / Math.max(1, u.length); };
const r2 = (x: number) => Math.round(x * 100) / 100;

// ---- off is off
{
  const script: Seg[] = [{ dur: 5 }, { dur: 4, cmd: { flap: { hz: 1.5, amp: 0.6 } } }, { dur: 1 }];
  const run = play(script, {});
  ok('with cfg.flap absent the signal has no flap block', run.every((x) => x.sig.flap === undefined));
  const off = play(script, { flap: { on: false } });
  ok('flap: { on: false } is byte for byte the same stream as no flap config', canonicalStreamJSON(off.map((x) => x.sig)) === canonicalStreamJSON(run.map((x) => x.sig)));
  const on = play(script, ON);
  const strip = (s: BodySignal) => { const o = { ...s } as Record<string, unknown>; delete o.flap; return o as unknown as BodySignal; };
  ok('switching it on changes nothing else in the signal', canonicalStreamJSON(on.map((x) => strip(x.sig))) === canonicalStreamJSON(run.map((x) => x.sig)));
}

// ---- beats from one to four a second are counted, one for one
for (const hz of [1, 1.5, 2, 3, 4]) {
  const secs = 8;
  const run = play([{ dur: 5 }, { dur: secs, cmd: { flap: { hz, amp: 0.5 } } }, { dur: 2, cmd: { pose: { armsOut: 1 } } }], ON, hz >= 3 ? { rates: { leanX: 40, leanY: 40, crouch: 2, tall: 2, armsOut: 2.5, armsUp: 12, handsFwd: 2.5, yaw: 90, stepX: 0.8 } } : {});
  const made = hz * secs, got = last(run).count;
  ok(`${hz} beats a second for ${secs} s: ${made} made, counted within one`, Math.abs(got - made) <= 1.5, { made, got });
  const rate = meanIn(run, 1, (s) => s.flap!.rate, 3);
  ok(`  and the rate reads ${hz} (within 12 %)`, Math.abs(rate - hz) / hz < 0.12, r2(rate));
  ok('  a steady rhythm is active', run.filter((x) => x.seg === 1 && x.t > 5 + 3).every((x) => x.sig.flap!.active));
}

// ---- lazy movement is worth little
{
  // (the synthetic body's amp is in right angles either side of level: 0.5 is 45 degrees up to 45 down)
  const full = play([{ dur: 5 }, { dur: 8, cmd: { flap: { hz: 1.2, amp: 0.5 } } }], ON);
  const half = play([{ dur: 5 }, { dur: 8, cmd: { flap: { hz: 1.2, amp: 0.25 } } }], ON);
  const tiny = play([{ dur: 5 }, { dur: 8, cmd: { flap: { hz: 2.5, amp: 0.1 } } }], ON);
  const qf = last(full).quality, qh = last(half).quality;
  ok('a full beat scores well', qf > 0.75, r2(qf));
  ok('a half-height beat is worth under 45 % of a full one', qh < 0.45 * qf && last(half).count >= 8, { full: r2(qf), half: r2(qh), counted: last(half).count });
  ok('a flutter of the hands (a tenth of the range) is not a beat at all', last(tiny).count === 0, last(tiny).count);
  ok('the two arms beating together read as symmetric', last(full).symmetry > 0.85, r2(last(full).symmetry));
}

// ---- posture: spread, and the tuck
{
  const run = play([{ dur: 5 }, { dur: 4, cmd: { pose: { armsOut: 1 } } }, { dur: 4 }, { dur: 4, cmd: { pose: { armsOut: 1, armsUp: 0.5 } } }, { dur: 4, cmd: { pose: { armsOut: 0.5 } } }], ON);
  ok('arms held wide and level: full span, no tuck, no beat', meanIn(run, 1, (s) => s.flap!.span, 2) > 0.9 && meanIn(run, 1, (s) => s.flap!.tuck, 2) < 0.1 && countIn(run, 1) === 0, { span: r2(meanIn(run, 1, (s) => s.flap!.span, 2)), tuck: r2(meanIn(run, 1, (s) => s.flap!.tuck, 2)) });
  ok('arms at the sides: no span, tucked', meanIn(run, 2, (s) => s.flap!.span, 2) < 0.12 && meanIn(run, 2, (s) => s.flap!.tuck, 2) > 0.85, { span: r2(meanIn(run, 2, (s) => s.flap!.span, 2)), tuck: r2(meanIn(run, 2, (s) => s.flap!.tuck, 2)) });
  ok('arms wide and raised in a V: still spread', meanIn(run, 3, (s) => s.flap!.span, 2) > 0.8, r2(meanIn(run, 3, (s) => s.flap!.span, 2)));
  const halfSpan = meanIn(run, 4, (s) => s.flap!.span, 2);
  ok('arms half out read as about half spread', halfSpan > 0.3 && halfSpan < 0.75, r2(halfSpan));
  ok('raising and lowering the arms once to change posture is at most one beat', last(run).count <= 2, last(run).count);
  ok('armSpread: level 1, hanging 0, overhead 0', armSpread(0.6, 0, 0.6) > 0.98 && armSpread(0.05, -0.6, 0.6) < 0.02 && armSpread(0.02, 0.6, 0.6) < 0.05);
}

// ---- movement that is not flapping makes no beats
{
  const run = play([
    { dur: 5 },
    { dur: 6, cmd: { pose: { leanX: 12 } } }, { dur: 3, cmd: { pose: { leanX: -12 } } }, { dur: 3, cmd: { pose: { leanY: 10 } } },
    { dur: 8, cmd: { kick: { hz: 1.2 } } },
    { dur: 8, cmd: { row: { spm: 26 } } },
    { dur: 6, cmd: { march: { hz: 1.8 } } },
    { dur: 4, cmd: { pose: { crouch: 0.6 } } }, { dur: 2 },
    { dur: 3, cmd: { pose: { handsFwd: 1 } } }, { dur: 2 },
  ], ON);
  ok('leaning, kicking, rowing, marching, squatting and reaching forward: no beat', last(run).count === 0, last(run).count);
  // both arms straight up and down again (the boarding gesture): arms overhead are not spread wings
  const board = play([{ dur: 5 }, { dur: 2, cmd: { pose: { armsUp: 1 } } }, { dur: 2 }, { dur: 2, cmd: { pose: { armsUp: 1 } } }, { dur: 2 }], ON);
  ok('raising both arms to board, twice, is no beat', last(board).count === 0, last(board).count);
}

// ---- the harness's own routines (the golden signals' inputs): none of them flaps except the one that says so
{
  const counts: Record<string, number> = {};
  for (const [name, ch] of Object.entries(CHOREOS as Record<string, unknown>)) {
    const tape = synthesize(ch) as { frames: Frame[] };
    const run = feed(tape.frames, ON, () => 0, 1e9);
    counts[name] = run.at(-1)!.sig.flap!.count;
  }
  const names = Object.keys(counts).filter((n) => !/bird|flap|fly|flight/i.test(n));
  ok('the swim, row and walk routines of the harness: no false beat', names.every((n) => counts[n] === 0), counts);
}

// ---- the performer's real tapes, where this machine has them (the Mac): lean and rowing must not beat
{
  const TAPES = process.env.PLAYTEST_TAPES ?? '/Users/lekan/Dev/posepuppet-playtest/.local/playtest/tapes';
  if (existsSync(TAPES)) {
    const counts: Record<string, number> = {};
    for (const f of readdirSync(TAPES).filter((x) => x.endsWith('.json')).sort()) {
      const j = JSON.parse(readFileSync(resolve(TAPES, f), 'utf8')) as { frames: Frame[] };
      const t0 = j.frames[0].tsMs;
      // the tapes are unmirrored camera landmarks: mirror as the body layer does
      const frames = j.frames.map((fr) => ({ tsMs: fr.tsMs - t0, world: mirror(fr.world), norm: mirror(fr.norm, true) }));
      counts[f.replace(/\.json$/, '')] = feed(frames, ON, () => 0, 1e9).at(-1)!.sig.flap!.count;
    }
    const quiet = Object.keys(counts).filter((n) => /lean|row|swim|kick|squat|walk|march|idle|stand/i.test(n) && !/flap|bird|arm/i.test(n));
    ok(`real tapes (${Object.keys(counts).length} here): lean, rowing, kicking and walking tapes make no beat`, quiet.every((n) => counts[n] === 0), counts);
  } else console.log('skip  the real tapes are not on this machine');
}

function mirror(pts: unknown, norm = false): unknown {
  if (!Array.isArray(pts)) return pts;
  return (pts as { x: number; y: number; z: number; visibility: number }[]).map((p) => ({ ...p, x: norm ? 1 - p.x : -p.x }));
}

done();
