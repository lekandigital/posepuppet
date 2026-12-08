// The rowing stroke, read from the body (packages/body-input/src/stroke.ts, detector v2) — 03 Oars' area.
//   npx tsx test/arcade/row/stroke.ts
//
// Two kinds of evidence:
//   REAL TAPES (when present on this machine; they are private and live outside the repository):
//     row-performer-full   a performer standing, legs straight, six pulls with rests, a five second
//                          hold of the hands forward while she leans, both arms raised at the end.
//                          The detector at game-keel-v1 counted TEN and reported 45 to 59 a minute.
//     rowing_fast-full     a man framed from the knees up, about 24 quick strokes at about 50 a minute.
//   The truth for both was counted from contact sheets of the source clips (2026-12-06).
//   SYNTHETIC BODIES (tools/playtest/lib/synth.mjs): steady strokes from 18 to 36 a minute, half-length
//   strokes, a hinge, a seated framing, side-on, and movements that are not strokes.
import { existsSync, readFileSync } from 'node:fs';
import { ok, done } from '../_t';
import { landmarksToSignals } from '../../../../../tools/playtest/src/offline';
// @ts-expect-error plain JS module shared with the harness
import { synthesize } from '../../../../../tools/playtest/lib/synth.mjs';
import type { BodySignal } from '@bodyarcade/body-input';

const TAPES = process.env.PLAYTEST_TAPES ?? '/Users/lekan/Dev/posepuppet-playtest/.local/playtest/tapes';
import { rowBodyConfig } from '../../../src/arcade/craft/row/boats';
/** the rowing profile's core configuration, exactly as the craft sets it when the player boards */
const ROW = rowBodyConfig() as never;

interface Counted { t: number; spm: number; length: number; hinge: number; quality: number }
function strokes(signals: BodySignal[]): Counted[] {
  const out: Counted[] = [];
  let prev = 0;
  for (const s of signals) {
    const st = s.stroke!;
    if (st.count > prev) { out.push({ t: s.ts / 1000, spm: st.rate * 60, length: st.length ?? 0, hinge: st.hinge ?? 0, quality: st.quality ?? 0 }); prev = st.count; }
  }
  return out;
}
const r2 = (x: number): number => Math.round(x * 100) / 100;
const mean = (a: number[]): number => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

// ------------------------------------------------------------------ the two real tapes
function tape(name: string): BodySignal[] | null {
  const f = `${TAPES}/${name}.json`;
  if (!existsSync(f)) return null;
  const j = JSON.parse(readFileSync(f, 'utf8')) as { frames: { tsMs: number; world: never; norm: never }[] };
  const t0 = j.frames[0].tsMs;
  return landmarksToSignals(j.frames.map((fr) => ({ ...fr, tsMs: fr.tsMs - t0 })), { mirror: true, ppc: true, config: ROW }).signals;
}
{
  const sig = tape('row-performer-full');
  if (!sig) console.log('skip the performer tape (not on this machine)');
  else {
    const st = strokes(sig);
    ok('performer tape: six pulls are counted as six (the detector at the tag counted ten)', st.length === 6, st.map((s) => r2(s.t)));
    ok('performer tape: every reported rate is a plausible one (18 to 40 a minute; the tag reported 45 to 59)', st.every((s) => s.spm >= 18 && s.spm <= 40), st.map((s) => Math.round(s.spm)));
    ok('performer tape: each pull is a full-length one against her own reach', st.every((s) => s.length >= 0.9), st.map((s) => r2(s.length)));
    ok('performer tape: her legs stay straight, and no hinge is credited', st.every((s) => s.hinge <= 0.1), st.map((s) => r2(s.hinge)));
    ok('performer tape: so an arms-only stroke is worth less than a whole one (quality 0.5 to 0.75)', st.every((s) => s.quality >= 0.5 && s.quality <= 0.75), st.map((s) => r2(s.quality)));
    // 8.4 to 13.9 s she holds her hands forward and leans to steer; the last 0.9 s both arms are up
    const hold = sig.filter((s) => s.ts > 9000 && s.ts < 13800);
    ok('performer tape: nothing is counted while she holds her hands forward and leans', hold.at(-1)!.stroke!.count === hold[0].stroke!.count);
    ok('performer tape: raising both arms at the end is not a stroke', sig.at(-1)!.stroke!.count === 6 && !sig.at(-1)!.stroke!.active);
    // the dolphin's profile (knee dips on) is what stays in force unless the rowing profile turns it off
    const asDolphin = landmarksToSignals((JSON.parse(readFileSync(`${TAPES}/row-performer-full.json`, 'utf8')) as { frames: { tsMs: number; world: never; norm: never }[] }).frames, { mirror: true, ppc: true, config: { swim: { v2: { source: 'either' } } } as never }).signals.at(-1)!.swim!.count;
    ok('performer tape: the knee-dip kick source is off while rowing (2 kicks from the trunk are still counted in 21 s; a request to 01 and 02)', sig.at(-1)!.swim!.count <= 2 && sig.at(-1)!.swim!.count <= asDolphin, { rowing: sig.at(-1)!.swim!.count, withKneeDips: asDolphin });
    const legacy = landmarksToSignals((JSON.parse(readFileSync(`${TAPES}/row-performer-full.json`, 'utf8')) as { frames: { tsMs: number; world: never; norm: never }[] }).frames, { mirror: true, ppc: true }).signals;
    ok('performer tape: with v2 off the original detector is what it was (ten, no length)', legacy.at(-1)!.stroke!.count === 10 && legacy.at(-1)!.stroke!.length === undefined, legacy.at(-1)!.stroke);
  }
}
{
  const sig = tape('rowing_fast-full');
  if (!sig) console.log('skip the fast rowing tape (not on this machine)');
  else {
    const st = strokes(sig);
    ok('fast tape: about 24 strokes are counted (23 to 25)', st.length >= 23 && st.length <= 25, st.length);
    const settled = st.slice(3);
    ok('fast tape: the rate settles at what he rows, 44 to 56 a minute', settled.every((s) => s.spm >= 44 && s.spm <= 56), [Math.round(Math.min(...settled.map((s) => s.spm))), Math.round(Math.max(...settled.map((s) => s.spm)))]);
    ok('fast tape: the first counted stroke already carries a rate', st[0].spm > 15, Math.round(st[0].spm));
    ok('fast tape: his legs are out of the picture, so no hinge is asked for; his short quick strokes (fists to the chest) average 0.8 to 0.95', mean(settled.map((s) => s.quality)) >= 0.8 && mean(settled.map((s) => s.quality)) <= 0.95 && settled.every((s) => s.hinge === 0), r2(mean(settled.map((s) => s.quality))));
    ok('fast tape: with the knee-dip source off, at most 4 kicks from the trunk in 33 s (the tape that counted 18 with it on)', sig.at(-1)!.swim!.count <= 4, sig.at(-1)!.swim!.count);
  }
}

// ------------------------------------------------------------------ synthetic bodies
const run = (segments: unknown[], opts: Record<string, unknown> = {}, config: unknown = ROW): BodySignal[] =>
  landmarksToSignals(synthesize({ name: 't', noise: 0.001, ...opts, segments }).frames, { mirror: false, ppc: true, config: config as never }).signals;
const still = { label: 'stand', dur: 3, pose: {} };

for (const spm of [18, 22, 26, 30, 36]) {
  const st = strokes(run([still, { label: 'row', dur: 40, row: { spm, amp: 1 } }]));
  const made = (40 * spm) / 60;
  const late = st.slice(3);
  ok(`synthetic ${spm} a minute: counted ${st.length} of ${made.toFixed(0)}, rate ${Math.round(mean(late.map((s) => s.spm)))}, length ${r2(mean(late.map((s) => s.length)))}`,
    Math.abs(st.length - made) <= 1.5 && late.every((s) => Math.abs(s.spm - spm) <= 2.5) && mean(late.map((s) => s.length)) >= 0.9);
}
{
  // a rower who shows a full reach, then rows at half length
  const st = strokes(run([still, { label: 'full', dur: 16, row: { spm: 24, amp: 1 } }, { label: 'half', dur: 20, row: { spm: 24, amp: 0.5 } }]));
  const half = st.filter((s) => s.t > 24);
  ok('a half-length stroke reads as about half of the same rower\'s full one', half.length >= 6 && mean(half.map((s) => s.length)) > 0.35 && mean(half.map((s) => s.length)) < 0.65, r2(mean(half.map((s) => s.length))));
  // a rower who only ever rows at half length is measured against the floor, not against themselves
  const lazy = strokes(run([still, { label: 'half', dur: 30, row: { spm: 24, amp: 0.5 } }]));
  ok('a rower who never shows a full reach cannot make half strokes count as whole ones', lazy.length >= 10 && mean(lazy.map((s) => s.length)) < 0.75, [lazy.length, r2(mean(lazy.map((s) => s.length)))]);
  // a flick: the hands swing eleven centimetres forward and back, forty times a minute
  const fl: unknown[] = [still];
  for (let i = 0; i < 14; i++) fl.push({ label: 'out', dur: 0.75, ease: 0.3, pose: { handsFwd: 0.12 } }, { label: 'in', dur: 0.75, ease: 0.3, pose: {} });
  const flick = strokes(run(fl));
  ok('a flick of the hands (eleven centimetres) is not a stroke at all', flick.length === 0, flick.length);
}
{
  // the hinge: the same arm stroke with and without the hips and knees bending
  const cycle = (crouch: number): unknown[] => {
    const seg: unknown[] = [still];
    for (let i = 0; i < 10; i++) seg.push({ label: 'catch', dur: 1.5, ease: 1.2, pose: { handsFwd: 1, crouch, leanY: crouch ? 10 : 0 } }, { label: 'finish', dur: 1.0, ease: 0.6, pose: { handsFwd: 0 } });
    return seg;
  };
  const arms = strokes(run(cycle(0))).slice(2);
  const whole = strokes(run(cycle(0.5))).slice(2);
  ok('arms only, standing: full length, no hinge', arms.length >= 6 && mean(arms.map((s) => s.length)) > 0.9 && mean(arms.map((s) => s.hinge)) < 0.15, [arms.length, r2(mean(arms.map((s) => s.length))), r2(mean(arms.map((s) => s.hinge)))]);
  ok('the same stroke with the hips and knees bending: the hinge is seen', whole.length >= 6 && mean(whole.map((s) => s.hinge)) > 0.8, [whole.length, r2(mean(whole.map((s) => s.hinge)))]);
  ok('and the whole stroke is worth more than the arms-only one', mean(whole.map((s) => s.quality)) > mean(arms.map((s) => s.quality)) + 0.15, [r2(mean(arms.map((s) => s.quality))), r2(mean(whole.map((s) => s.quality)))]);
  // seated / waist-up framing: the legs are out of view, the hinge is not asked for
  const seated = strokes(run(cycle(0), { framing: 'upper' })).slice(2);
  ok('framed from the waist up, a full steady arm stroke earns full quality', seated.length >= 6 && mean(seated.map((s) => s.quality)) > 0.88, [seated.length, r2(mean(seated.map((s) => s.quality)))]);
}
{
  // not strokes
  const count = (segments: unknown[]): number => run(segments).at(-1)!.stroke!.count;
  const arms = [still]; for (let i = 0; i < 4; i++) arms.push({ label: 'up', dur: 1.6, pose: { armsOut: 1, armsUp: 1 } } as never, { label: 'down', dur: 1.6, pose: {} } as never);
  ok('raising and lowering both arms (boarding, stepping off) four times: no stroke', count(arms) === 0, count(arms));
  const lean = [still, { label: 'fwd', dur: 2, pose: { handsFwd: 1 } }]; for (let i = 0; i < 4; i++) lean.push({ label: 'L', dur: 1.5, pose: { handsFwd: 1, leanX: 12 } } as never, { label: 'R', dur: 1.5, pose: { handsFwd: 1, leanX: -12 } } as never);
  ok('hands held forward while leaning left and right (steering): no stroke', count(lean) === 0, count(lean));
  ok('standing still for twenty seconds: no stroke', count([{ label: 'still', dur: 20, pose: {} }]) === 0);
  const squat = [still]; for (let i = 0; i < 5; i++) squat.push({ label: 'down', dur: 1.2, pose: { crouch: 0.7 } } as never, { label: 'up', dur: 1.2, pose: {} } as never);
  ok('squats with the arms at the sides: no stroke', count(squat) === 0, count(squat));
  // a hesitation in the reach (the performer's false counts): out, a pause and a small dip, on out, pull
  const hes: unknown[] = [still];
  for (let i = 0; i < 6; i++) hes.push({ label: 'half out', dur: 0.5, ease: 0.4, pose: { handsFwd: 0.6 } }, { label: 'dip', dur: 0.4, ease: 0.3, pose: { handsFwd: 0.5 } }, { label: 'out', dur: 0.6, ease: 0.4, pose: { handsFwd: 1 } }, { label: 'pull', dur: 1.0, ease: 0.5, pose: { handsFwd: 0 } });
  hes.push(still);
  ok('a hesitation and a small dip in the reach is one stroke, not two (six strokes made)', count(hes) === 6, count(hes));
  // the last stroke of a bout is counted without waiting for another reach
  const last = run([still, { label: 'out', dur: 1.2, pose: { handsFwd: 1 } }, { label: 'pull', dur: 0.8, ease: 0.5, pose: {} }, { label: 'rest', dur: 0.8, pose: {} }]);
  ok('one pull, then rest: it is counted within a second of the finish', last.at(-1)!.stroke!.count === 1, last.at(-1)!.stroke);
  // a pull in two stages with a pause between is one stroke, and it ends up full length
  const two = strokes(run([still, { label: 'out', dur: 1.2, pose: { handsFwd: 1 } }, { label: 'half', dur: 1.1, ease: 0.4, pose: { handsFwd: 0.5 } }, { label: 'rest of it', dur: 1.0, ease: 0.4, pose: {} }, still]));
  const twoLast = run([still, { label: 'out', dur: 1.2, pose: { handsFwd: 1 } }, { label: 'half', dur: 1.1, ease: 0.4, pose: { handsFwd: 0.5 } }, { label: 'rest of it', dur: 1.0, ease: 0.4, pose: {} }, still]).at(-1)!.stroke!;
  ok('a pull made in two stages with a pause is one stroke, and ends up a long one', two.length === 1 && (twoLast.length ?? 0) > 0.85, [two.length, twoLast.length]);
}
{
  // dropouts: the tracker loses the body for a fifth of a second now and then
  const seg: unknown[] = [still];
  for (let i = 0; i < 12; i++) seg.push({ label: 'row', dur: 2.3, row: { spm: 26, amp: 1 } }, { label: 'gone', dur: 0.2, row: { spm: 26, amp: 1 }, dropout: true });
  const n = run(seg).at(-1)!.stroke!.count;
  ok('short dropouts do not add or lose more than a stroke in thirty seconds (13 made)', Math.abs(n - 13) <= 1.5, n);
}
{
  // side-on to the camera: forward reach is across the picture
  const side = rowBodyConfig('side');
  const st = strokes(run([{ label: 'turn', dur: 3, pose: { yaw: 85 } }, { label: 'row', dur: 30, pose: { yaw: 85 }, row: { spm: 24, amp: 1 } }], {}, side)).slice(2);
  ok('side-on, a steady 24 a minute is read from the picture alone', st.length >= 9 && st.every((s) => Math.abs(s.spm - 24) <= 2.5) && mean(st.map((s) => s.length)) > 0.85, [st.length, Math.round(mean(st.map((s) => s.spm))), r2(mean(st.map((s) => s.length)))]);
  ok('side-on, the trunk\'s swing is in the picture and is credited as a hinge', mean(st.map((s) => s.hinge)) > 0.4, r2(mean(st.map((s) => s.hinge))));
}
{
  // phase is where the hands are: 0 at the catch, 0.5 at a full finish, on to 1 through the recovery
  const sig = run([still, { label: 'row', dur: 20, row: { spm: 24, amp: 1 } }]).filter((s) => s.ts > 9000 && s.stroke!.active);
  const ph = sig.map((s) => s.stroke!.phase);
  let falls = 0, bigJumps = 0;
  for (let i = 1; i < ph.length; i++) { if (ph[i] < ph[i - 1] - 0.3) falls++; else if (Math.abs(ph[i] - ph[i - 1]) > 0.3) bigJumps++; }
  ok('the measured phase runs once round per stroke and never jumps except at the catch', falls >= 4 && falls <= 5 && bigJumps === 0 && Math.max(...ph) > 0.9, { falls, bigJumps, max: r2(Math.max(...ph)) });
}

done();
