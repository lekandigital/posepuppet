// Arcade layer — headless unit tests of the pure logic (no GPU, no DOM): the weekly tide, the
// session's honest "active" time, places, timed passages with ghosts, the breach game.
//   npx tsx test/arcade.ts
import { Progress, weekKey, dayKey, TIDE_KEEP_SEC, type StorageLike } from '../src/arcade/core/Progress';
import { Session } from '../src/arcade/core/Session';
import { Places, type Place } from '../src/arcade/play/Places';
import { Passages } from '../src/arcade/play/Passages';
import { Breach } from '../src/arcade/play/Breach';

let failed = 0;
function ok(name: string, cond: boolean, detail: unknown = null): void {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail !== null ? ' — ' + JSON.stringify(detail) : ''}`);
  if (!cond) failed++;
}
const mem = (): StorageLike & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };
const sig = (ts: number, swim = 0, stroke = 0, gait = 0) => ({ ts, swim: { count: swim }, stroke: { count: stroke }, gait: { count: gait } }) as never;

// ---------------------------------------------------------------- weeks
ok('ISO weeks: Monday starts the week, and the year boundary is right', weekKey(new Date(2026, 10, 15)) === '2026-W46' && weekKey(new Date(2026, 10, 16)) === '2026-W47' && weekKey(new Date(2027, 0, 1)) === '2026-W53', [weekKey(new Date(2026, 10, 15)), weekKey(new Date(2026, 10, 16)), weekKey(new Date(2027, 0, 1))]);

{
  let now = new Date(2026, 10, 2, 9); // Monday
  const store = mem();
  const p = new Progress(store, () => now);
  ok('a fresh player has no tide and no days away', p.tideWeeks() === 0 && p.daysAway() === null);
  p.addActive(TIDE_KEEP_SEC - 10);
  ok('just under five active minutes does not keep the tide', p.tideWeeks() === 0);
  p.addActive(20);
  ok('five active minutes keeps this week', p.tideWeeks() === 1);
  now = new Date(2026, 10, 10, 9); p.addActive(400); // next week
  now = new Date(2026, 10, 18, 9); p.addActive(400); // week after
  ok('three weeks running', p.tideWeeks() === 3);
  now = new Date(2026, 10, 24, 9); // a new week, nothing done yet
  ok('a new week that is not kept yet does not break the run (it counts from last week)', p.tideWeeks() === 3);
  ok('days away is counted from the last active day', p.daysAway() === 6, p.daysAway());
  now = new Date(2026, 11, 8, 9); // two weeks later, one week missed entirely
  ok('a missed week ends the run, without any penalty beyond that', p.tideWeeks() === 0);
  p.addActive(TIDE_KEEP_SEC);
  ok('and the next kept week starts a new one', p.tideWeeks() === 1);
  p.save();
  const q = new Progress(store, () => now);
  ok('progress survives a reload', q.tideWeeks() === 1 && q.data.totals.activeSec === p.data.totals.activeSec);
  const bad = mem(); bad.m.set('bodyarcade.tidewater.progress.v1', '{not json');
  ok('unreadable storage starts fresh instead of throwing', new Progress(bad, () => now).tideWeeks() === 0);
}

// ---------------------------------------------------------------- session
{
  const p = new Progress(mem(), () => new Date(2026, 10, 15, 10));
  const s = new Session(p);
  // 10 s of keyboard swimming: play time, distance, no active time
  for (let i = 0; i < 600; i++) s.update(1 / 60, { kind: 'swim', x: i * 0.05, y: -2, z: 0, speed: 3 });
  ok('keyboard play is play time and distance, never active time', Math.abs(s.playSec - 10) < 0.01 && s.activeSec === 0 && Math.abs(s.distanceM.swim - 29.95) < 0.1, { play: s.playSec, active: s.activeSec, dist: s.distanceM.swim });
  // 10 s of kicking at 1.5 a second
  let kicks = 0;
  s.onSignal(sig(0, 0));
  for (let i = 0; i < 600; i++) {
    if (i % 40 === 0) s.onSignal(sig(1000 + i * 16, ++kicks));
    s.update(1 / 60, { kind: 'swim', x: 30 + i * 0.05, y: -2, z: 0, speed: 3 });
  }
  ok('kicking counts as active for as long as it lasts', s.kicks === 15 && s.activeSec > 9.5 && s.activeSec < 11.3, { kicks: s.kicks, active: s.activeSec });
  for (let i = 0; i < 300; i++) s.update(1 / 60, { kind: 'swim', x: 60, y: -2, z: 0, speed: 0 });
  ok('active time stops about a second after the last kick', s.activeSec < 11.3, s.activeSec);
  s.onSignal(sig(99999, 500)); // producer restart: counter jumps
  ok('a counter jump (producer restart) is not movement', s.kicks === 15);
  s.update(1 / 60, { kind: 'swim', x: 900, y: -2, z: 0, speed: 0 });
  ok('a teleport is not distance', s.distanceM.swim < 61);
  s.breach(1.4); s.breach(2.6); s.breach(0.8);
  const first = s.place('wreck'), again = s.place('wreck');
  const sum = s.finish();
  ok('breaches keep the best height', sum.breaches === 3 && sum.bestBreachM === 2.6);
  ok('a place is new once', first && !again && sum.newPlaces.length === 1 && sum.places.length === 1);
  ok('finishing feeds the week and the totals', p.thisWeek().activeSec > 9.5 && p.data.totals.kicks === 15 && p.data.totals.sessions === 1 && p.thisWeek().days[0] === dayKey(new Date(2026, 10, 15)), p.thisWeek());
  const s2 = new Session(p); s2.breach(3.1);
  ok('a higher breach in a later session is reported as a record', s2.finish().records.some((r) => r.includes('3.1')));
}

// ---------------------------------------------------------------- places and passages
{
  const list: Place[] = [
    { id: 'pier', name: 'The pier', blurb: '', x: 0, y: 0, z: 0, r: 10 },
    { id: 'wreck', name: 'The wreck', blurb: '', x: 100, y: -10, z: 0, r: 10 },
    { id: 'temple', name: 'The temple', blurb: '', x: 100, y: -15, z: 100, r: 10 },
  ];
  const places = new Places(list);
  const rec: Record<string, { bestS: number; ghost?: number[] }> = {};
  const passages = new Passages([{ id: 'pier-wreck', from: 'pier', to: 'wreck', name: 'Out' }, { id: 'wreck-temple', from: 'wreck', to: 'temple', name: 'Run' }], places, (k) => rec[k]);
  const log: string[] = [];
  let pos = { x: 0, y: 0, z: 0 };
  const step = (dt: number): void => {
    const ev = places.update(pos);
    for (const a of ev.arrived) log.push('arrive ' + a.id);
    const pe = passages.update(dt, pos, 'swim', ev);
    if (pe.started) log.push('start ' + pe.started.def.id);
    if (pe.finished) { log.push(`finish ${pe.finished.run.def.id} ${pe.finished.seconds}`); const k = passages.key(pe.finished.run.def, 'swim'); if (!rec[k] || pe.finished.seconds < rec[k].bestS) rec[k] = { bestS: pe.finished.seconds, ghost: pe.finished.run.path }; }
  };
  step(0.1);
  for (let i = 0; i < 400; i++) { pos = { x: Math.min(100, pos.x + 0.5), y: Math.max(-10, pos.y - 0.05), z: 0 }; step(0.1); }
  ok('arriving is an event, once', log.filter((l) => l === 'arrive pier').length === 1 && log.filter((l) => l === 'arrive wreck').length === 1, log);
  ok('the passage starts on leaving and stops on arriving', log.includes('start pier-wreck') && log.some((l) => l.startsWith('finish pier-wreck')), log);
  const t1 = rec['swim:pier-wreck'].bestS;
  ok('the timed stretch is the travel between the two radii', t1 > 12 && t1 < 18, t1);
  // back to the pier, then the same passage again: a ghost exists and runs ahead of a slower swimmer
  pos = { x: 0, y: 0, z: 0 }; places.resync(pos); passages.cancel(); step(0.1);
  const ev0 = places.update({ x: 0, y: 0, z: 0 }); void ev0;
  // re-arm: leave and re-enter the pier
  pos = { x: 40, y: 0, z: 0 }; step(0.1); pos = { x: 0, y: 0, z: 0 }; step(0.1);
  let ghostAhead = false;
  for (let i = 0; i < 300; i++) { pos = { x: Math.min(100, pos.x + 0.25), y: Math.max(-10, pos.y - 0.025), z: 0 }; step(0.1); const g = passages.ghostAt(); if (g && g.x > pos.x + 3) ghostAhead = true; }
  ok('the ghost of the best run plays back, ahead of a slower swimmer', ghostAhead);
  ok('a slower run does not replace the best', rec['swim:pier-wreck'].bestS === t1);
  ok('records are kept per kind of travel', passages.key({ id: 'pier-wreck', from: 'pier', to: 'wreck', name: '' }, 'fly') === 'fly:pier-wreck');
}

// ---------------------------------------------------------------- breach
{
  let best = 0;
  const b = new Breach(0, (h) => { const isBest = h > best; if (isBest) best = h; return isBest; });
  ok('idle until started', !b.active);
  b.start();
  let st = b.state();
  const base = { phase: 'swim' as const, y: -2, waterline: 0, speed: 3, depth: 2, kickRate: 1.2, kicks: 0, floor: 9 };
  for (let i = 0; i < 60 * 9; i++) st = b.update(1 / 60, base);
  ok('ten seconds to find a rhythm', st.phase === 'rhythm' && st.left < 1.2);
  for (let i = 0; i < 90; i++) st = b.update(1 / 60, base);
  ok('then the sprint, with a cue that asks for depth first', st.phase === 'sprint' && /dive/i.test(st.cue), st.cue);
  st = b.update(1 / 60, { ...base, depth: 5, y: -5, speed: 7 });
  ok('at speed and depth the cue says climb', /climb/i.test(st.cue), st.cue);
  for (const y of [0.4, 1.3, 2.2, 2.7, 2.4, 1.2, 0.3]) st = b.update(1 / 60, { ...base, phase: 'air', y, speed: 8 });
  ok('in the air the height is the rise above the waterline', st.phase === 'air' && Math.abs(st.height - 2.7) < 1e-9);
  st = b.update(1 / 60, { ...base, y: -0.5 });
  ok('landing scores the peak, in metres', st.phase === 'result' && st.result === 2.7 && st.isBest && best === 2.7, st);
  for (let i = 0; i < 120; i++) st = b.update(1 / 60, { ...base, kicks: 1 });
  ok('one kick does not restart', st.phase === 'result');
  st = b.update(1 / 60, { ...base, kicks: 2 });
  ok('two kicks start the next round, no button', st.phase === 'rhythm');
  for (let i = 0; i < 60 * 27; i++) st = b.update(1 / 60, base);
  ok('a sprint that never leaves the water scores no jump, and says how', st.phase === 'result' && st.result === 0 && /dive first/i.test(st.cue), st.cue);
}

{
  const b = new Breach(0, () => false);
  b.start();
  const shallow = { phase: 'swim' as const, y: -1, waterline: 0, speed: 3, depth: 1, kickRate: 1.2, kicks: 0, floor: 2.2 };
  let st = b.state();
  for (let i = 0; i < 60 * 14; i++) st = b.update(1 / 60, shallow);
  ok('in shallow water the game waits and says where to go, instead of starting a sprint that cannot work', st.phase === 'rhythm' && st.shallow && /deep-water/i.test(st.cue), st.cue);
  st = b.update(1 / 60, { ...shallow, floor: 8 });
  ok('reaching deep water starts the sprint at once', st.phase === 'sprint' && !st.shallow);
}

// ---------------------------------------------------------------- rowing
{
  const { SCULL, ROWBOAT, rowState, rowStep, makeRower, rowerStep } = await import('../src/arcade/craft/RowPhysics');
  type Hull = typeof SCULL;
  const row = (h: Hull, seconds: number, it: Partial<{ rate: number; ampL: number; ampR: number; steer: number; hold: boolean }>, s = rowState(), r = makeRower()) => {
    const intent = { rate: 0, ampL: 1, ampR: 1, steer: 0, hold: false, finishNow: false, ...it };
    let peak = 0, low = 1e9;
    for (let i = 0; i < seconds * 120; i++) { rowerStep(h, r, intent, 1 / 120); rowStep(h, s, r.oars, 1 / 120); if (i > (seconds - 6) * 120) { peak = Math.max(peak, s.u); low = Math.min(low, s.u); } }
    return { s, r, peak, low };
  };
  const a = row(SCULL, 60, { rate: 20 / 60 });
  const b = row(SCULL, 60, { rate: 28 / 60 });
  const c = row(SCULL, 60, { rate: 36 / 60 });
  const mean = (x: { peak: number; low: number }) => (x.peak + x.low) / 2;
  ok('single scull: a steady 20 strokes a minute settles between 2.5 and 4 m/s', mean(a) > 2.5 && mean(a) < 4, { mean: +mean(a).toFixed(2) });
  ok('rowing faster is faster: 20 < 28 < 36 strokes a minute', mean(a) < mean(b) && mean(b) < mean(c), [mean(a), mean(b), mean(c)].map((v) => +v.toFixed(2)));
  ok('even flat out the scull stays under a world-class 5.5 m/s', c.peak < 5.5, +c.peak.toFixed(2));
  ok('the boat surges on every stroke (speed is higher after the drive than before the catch)', a.peak - a.low > 0.25, +(a.peak - a.low).toFixed(2));
  const short = row(SCULL, 60, { rate: 28 / 60, ampL: 0.4, ampR: 0.4 });
  ok('short strokes are slower than long ones at the same rate', mean(short) < mean(b) - 0.3, [+mean(short).toFixed(2), +mean(b).toFixed(2)]);
  const rb = row(ROWBOAT, 60, { rate: 26 / 60 });
  ok('the rowboat is a different boat: slower than the scull, and held near its hull speed (2.4 m/s)', mean(rb) < mean(b) - 0.8 && rb.peak < 2.9 && mean(rb) > 1.2, { mean: +mean(rb).toFixed(2), peak: +rb.peak.toFixed(2) });
  // run on, then hold water
  const run = row(SCULL, 30, { rate: 28 / 60 });
  const u0 = run.s.u;
  const glide = row(SCULL, 4, { rate: 0 }, run.s, run.r);
  ok('stop rowing and she runs on: still above half speed after four seconds', glide.s.u > 0.5 * u0 && glide.s.u < u0, [+u0.toFixed(2), +glide.s.u.toFixed(2)]);
  const run2 = row(SCULL, 30, { rate: 28 / 60 });
  const held = row(SCULL, 4, { hold: true }, run2.s, run2.r);
  ok('holding water stops her much sooner than gliding', held.s.u < 0.45 * glide.s.u, [+glide.s.u.toFixed(2), +held.s.u.toFixed(2)]);
  // steering: more pressure on one side
  const right = row(SCULL, 12, { rate: 26 / 60, steer: 1 });
  const left = row(SCULL, 12, { rate: 26 / 60, steer: -1 });
  ok('leaning right turns the boat to the right of the screen (heading ψ decreases), left the other way', right.s.psi < -0.4 && left.s.psi > 0.4, [+right.s.psi.toFixed(2), +left.s.psi.toFixed(2)]);
  ok('a straight pull keeps her straight', Math.abs(a.s.psi) < 0.02 && Math.abs(a.s.x) < 1, [+a.s.psi.toFixed(3), +a.s.x.toFixed(2)]);
  const run3 = row(SCULL, 30, { rate: 28 / 60 });
  const u3 = run3.s.u;
  const drag = row(SCULL, 5, { rate: 0, steer: 1 }, run3.s, run3.r);
  ok('not rowing and leaning right trails the right blade: she slows and swings right', drag.s.psi < -0.5 && drag.s.u < 0.6 * u3, { psi: +drag.s.psi.toFixed(2), u: [+u3.toFixed(2), +drag.s.u.toFixed(2)] });
  ok('nothing blows up: finite state after a minute of sprinting with hard steering', Number.isFinite(row(ROWBOAT, 60, { rate: 40 / 60, steer: 1 }).s.x));
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
