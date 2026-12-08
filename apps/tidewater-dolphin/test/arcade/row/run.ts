// Run and the power ten (src/arcade/craft/row/run.ts) — 03 Oars' area.
//   npx tsx test/arcade/row/run.ts
import { ok, done } from '../_t';
import { Run, RUN } from '../../../src/arcade/craft/row/run';

/** row `n` strokes of a quality at a rate (strokes a minute); returns the tier changes seen */
function row(run: Run, n: number, quality: number, spm: number, length = quality >= 0.85 ? 1 : quality, speed = 3): string[] {
  const seen: string[] = [];
  const T = 60 / spm;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < Math.round(T * 60); k++) { const c = run.update(1 / 60, true); if (c.tier) seen.push(`${c.tier.direction}${c.tier.tier}`); if (c.tenAbandoned) seen.push('abandoned'); }
    const c = run.stroke({ quality, length, rate: spm / 60, speed });
    if (c.tier) seen.push(`${c.tier.direction}${c.tier.tier}`);
    if (c.armed) seen.push('armed');
    if (c.tenBegan) seen.push('ten');
    if (c.tenDone) seen.push('done');
  }
  return seen;
}
const r3 = (x: number): number => Math.round(x * 1000) / 1000;

{
  const whole = new Run();
  const seen = row(whole, 14, 1, 24);
  ok('whole, steady strokes climb through the three tiers in order and settle in the top one', seen.join(' ').startsWith('up1 up2 up3') && whole.tier === 3, { seen, run: r3(whole.run) });
  const n1 = new Run(); let k = 0; while (n1.tier < 3 && k < 40) { row(n1, 1, 1, 24); k++; }
  ok('the top tier takes between five and twelve whole strokes (a first reward inside half a minute)', k >= 5 && k <= 12, k);
  const slow = new Run(); row(slow, 20, 1, 18);
  ok('at 18 a minute the top tier is still held (long strokes, not quick ones, build run)', slow.tier === 3, r3(slow.run));
}
{
  const arms = new Run(); row(arms, 30, 0.7, 26, 1);
  ok('full-length strokes with the arms alone (quality 0.7) settle in the second tier, never the third', arms.tier === 2, { tier: arms.tier, run: r3(arms.run) });
  const lazy = new Run(); row(lazy, 30, 0.4, 26, 0.55);
  ok('half-length strokes (quality 0.4) never pass the first tier', lazy.tier <= 1, { tier: lazy.tier, run: r3(lazy.run) });
  const poor = new Run(); row(poor, 30, 0.2, 30, 0.3);
  ok('poor strokes (quality 0.2) build nothing', poor.tier === 0, r3(poor.run));
  ok('neither is ever offered a power ten', !arms.armed && !lazy.armed);
}
{
  const run = new Run(); row(run, 14, 1, 24);
  let t = 0; while (run.tier > 0 && t < 30) { run.update(1 / 60, false); t += 1 / 60; }
  ok('stop rowing and the run drains away in six to twelve seconds', t > 6 && t < 12, r3(t));
  const one = new Run(); row(one, 14, 1, 24); const before = one.run; row(one, 3, 0.2, 24, 0.3);
  ok('three poor strokes cost a good deal of run (a tier or more)', one.run < before - 0.3 && one.tier < 3, [r3(before), r3(one.run)]);
  ok('the hull runs easier with run: resistance falls to 86 % at full run, and is untouched with none', Math.abs(new Run().dragScale() - 1) < 1e-9 && (() => { const r = new Run(); r.run = 1; return Math.abs(r.dragScale() - RUN.dragAtFull) < 1e-9; })());
  const e = new Run();
  ok('a whole stroke is given a person\'s whole force, an arms-only one about half, a half-length one a fifth', Math.abs(e.effort(1, 1) - 1) < 1e-9 && e.effort(0.7, 1) > 0.45 && e.effort(0.7, 1) < 0.6 && e.effort(0.35, 0.5) < 0.25, [e.effort(1, 1), e.effort(0.7, 1), e.effort(0.35, 0.5)].map(r3));
}
{
  // the power ten: armed by the top tier, begun by lifting the rate
  const run = new Run();
  const up = row(run, 12, 1, 24);
  ok('reaching the top tier arms a power ten', up.includes('armed') && run.armed && !run.ten);
  const steady = row(run, 4, 1, 24);
  ok('rowing on at the same rate does not begin it', !steady.includes('ten') && !run.ten && run.armed);
  const nudge = row(run, 1, 1, 26);
  ok('one stroke a little quicker (26 after 24) does not', !nudge.includes('ten') && !run.ten);
  const lift = row(run, 1, 1, 28);
  ok('a second quicker stroke does (two strokes averaging a tenth over the settled rate), and that stroke is the first of the ten', lift.includes('ten') && !!run.ten && run.ten!.strokes.length === 1, run.ten && run.ten.strokes.length);
  const sharp = new Run(); row(sharp, 12, 1, 24);
  ok('one stroke a fifth quicker begins it at once', row(sharp, 1, 1, 29).includes('ten') && sharp.ten!.strokes.length === 1);
  ok('full-length strokes in a ten are given more of the rower\'s force; short ones are not', run.effort(1, 1) > 1.15 && Math.abs(run.effort(0.6, 0.6) - new Run().effort(0.6, 0.6)) < 1e-9, [r3(run.effort(1, 1)), r3(run.effort(0.6, 0.6))]);
  let doneAt = -1;
  for (let i = 2; i <= 12 && doneAt < 0; i++) { const c = run.stroke({ quality: 1, length: i === 4 ? 0.7 : 1, rate: 30 / 60, speed: 3 + i * 0.12 }); run.update(2, true); if (c.tenDone) doneAt = i; }
  ok('it is ten strokes long', doneAt === 10, doneAt);
  ok('its number is the boat\'s speed at the tenth, and each stroke was scored on its length (nine of ten full)', !!run.lastTen && Math.abs(run.lastTen.speed - 4.2) < 1e-9 && run.lastTen.full === 9 && run.lastTen.strokes.length === 10, run.lastTen && { speed: run.lastTen.speed, full: run.lastTen.full });
  ok('afterwards the run is spent (the first tier at most) and another cannot be armed at once', run.tier <= 1 && !run.armed && run.cooldown > 10, { tier: run.tier, cooldown: run.cooldown });
  row(run, 10, 1, 24);
  ok('but it can be, after a quarter of a minute of good rowing', run.armed);
}
{
  const run = new Run();
  run.beginTen();
  run.stroke({ quality: 1, length: 1, rate: 0.5, speed: 3 });
  let gone = false;
  for (let i = 0; i < 60 * 6; i++) if (run.update(1 / 60, false).tenAbandoned) gone = true;
  ok('a ten is let go when no stroke comes for five seconds', gone && !run.ten);
  const quiet = new Run(); quiet.noTen = true; row(quiet, 14, 1, 24);
  ok('an event that wants steady rowing (the crossing) can keep the top tier from arming one', quiet.tier === 3 && !quiet.armed);
  const forced = new Run();
  ok('an event can begin a ten whatever the run', !!forced.beginTen().tenBegan && !!forced.ten);
}

done();
