// Ghosts and rivals (src/arcade/progress/ghost.ts, rivals.ts): the format of a recorded run, how
// it is replayed, and the ladder of authored rivals.   npx tsx test/arcade/current/ghosts.ts
import { ok, done } from '../_t';
import {
  GHOST_HZ, GHOST_STRIDE, GHOST_MAX_S, GhostRecorder, fromLegacyPath, validGhost, sampleGhost, ghostSeconds,
  type GhostRun,
} from '../../../src/arcade/progress/ghost';
import { routeKey, ladder, beats, nextRival, holder, newlyBeaten, buoyLine, type Rival } from '../../../src/arcade/progress/rivals';
import { deepEqual, clone } from './fixtures/_h';

const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) < eps;

ok('the format: four samples a second, five numbers to a sample', GHOST_HZ === 4 && GHOST_STRIDE === 5 && GHOST_MAX_S === 300);

// ---- recording
{
  const rec = new GhostRecorder();
  // ten seconds at sixty frames a second, swimming a quarter circle and descending
  for (let i = 0; i <= 600; i++) { const t = i / 60; rec.add(t, 10 + t * 3.123456, -1 - t * 0.2345, 100 + t * 1.98765, t * 0.157079); }
  const n = rec.samples.length / GHOST_STRIDE;
  ok('ten seconds of frames keep four samples a second', rec.samples.length % GHOST_STRIDE === 0 && n === 41, n);
  const ts = Array.from({ length: n }, (_, i) => rec.samples[i * GHOST_STRIDE]);
  ok('the samples are a quarter second apart, from the start', ts[0] === 0 && ts.every((t, i) => i === 0 || near(t - ts[i - 1], 0.25, 0.02)) && near(ts[n - 1], 10, 0.02), ts.slice(0, 5));
  const dp = (v: number, d: number): boolean => Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-6;
  ok('time and heading are kept to two decimals, metres to one', rec.samples.every((v, i) => (i % 5 === 0 || i % 5 === 4 ? dp(v, 2) : dp(v, 1))), rec.samples.slice(5, 10));
  ok('the fifth sample is where the swimmer was a second in', near(rec.samples[20], 1) && near(rec.samples[21], 13.1) && near(rec.samples[22], -1.2) && near(rec.samples[23], 102) && near(rec.samples[24], 0.16), rec.samples.slice(20, 25));
  const run = rec.finish({ on: 'event:pod-run', kind: 'swim', seconds: 10.004, number: 8.6, unit: 's', date: '2026-12-06', by: 'you' });
  ok('a finished run says what it was', !!run && run.v === 1 && run.hz === 4 && run.on === 'event:pod-run' && run.kind === 'swim' && run.seconds === 10 && run.number === 8.6 && run.unit === 's' && run.by === 'you' && run.date === '2026-12-06' && validGhost(run), run && { ...run, samples: run.samples.length });
  ok('the run is a copy: recording on does not change it', (() => { const len = run!.samples.length; rec.add(10.5, 0, 0, 0, 0); return run!.samples.length === len && rec.samples.length === len + 5; })());
  ok('a minute of run is about 1,200 numbers', (() => { const r = new GhostRecorder(); for (let i = 0; i <= 3600; i++) r.add(i / 60, i, 0, i, 0); return r.samples.length === 241 * 5; })());
  const late = new GhostRecorder();
  for (let i = 0; i <= 5 * 60 * 30 + 600; i++) late.add(i / 30, i * 0.1, 0, 0, 0);
  ok('a run is kept for five minutes and no longer', late.samples[late.samples.length - GHOST_STRIDE] <= GHOST_MAX_S && late.samples.length <= (GHOST_MAX_S * GHOST_HZ + 1) * GHOST_STRIDE, late.samples[late.samples.length - GHOST_STRIDE]);
  const short = new GhostRecorder();
  short.add(0, 0, 0, 0, 0); short.add(0.25, 1, 0, 0, 0); short.add(0.5, 2, 0, 0, 0);
  ok('a run of under a second is not worth replaying', short.finish({ on: 'event:x', kind: 'swim', seconds: 0.5 }) === null);
  const uneven = new GhostRecorder();
  for (const t of [0, 0.016, 0.05, 0.3, 0.31, 0.9, 0.91, 1.2]) uneven.add(t, t, 0, 0, 0);
  ok('uneven frames still give samples at least a quarter second apart', uneven.samples.filter((_, i) => i % 5 === 0).join() === '0,0.3,0.9,1.2');
}

// ---- replaying
{
  const g: GhostRun = { v: 1, on: 'passage:wreck-temple', kind: 'swim', seconds: 2, hz: 4, samples: [0, 0, -1, 0, 0, 1, 4, -3, 0, 0.4, 2, 4, -3, 6, 1.0] };
  const mid = sampleGhost(g, 0.5)!;
  ok('between two samples the ghost is on the line between them', near(mid.x, 2) && near(mid.y, -2) && near(mid.z, 0) && near(mid.yaw, 0.2), mid);
  ok('it knows how fast it was going, and that it was heading down', near(mid.speed, Math.hypot(4, 2, 0)) && near(mid.pitch, Math.atan2(2, 4)), mid);
  const at = sampleGhost(g, 1)!;
  ok('at a sample it is exactly there', near(at.x, 4) && near(at.y, -3) && near(at.z, 0) && near(at.yaw, 0.4));
  const lvl = sampleGhost(g, 1.5)!;
  ok('swimming level, the pitch is nothing', near(lvl.pitch, 0) && near(lvl.z, 3) && near(lvl.speed, 6));
  ok('at its first and last instants it is at its ends', near(sampleGhost(g, 0)!.x, 0) && near(sampleGhost(g, 2)!.z, 6));
  ok('before it starts and once it has arrived there is no ghost', sampleGhost(g, -0.01) === null && sampleGhost(g, 2.01) === null && sampleGhost(g, 99) === null);
  ok('the ghost\'s own clock is its last sample', ghostSeconds(g) === 2 && ghostSeconds({ ...g, samples: [] }) === 0);
  ok('a run of one sample cannot be replayed', sampleGhost({ ...g, samples: [0, 1, 2, 3, 0] }, 0) === null);

  // heading: the short way round across ±pi
  const turn: GhostRun = { ...g, samples: [0, 0, 0, 0, 3.1, 1, 0, 0, -5, -3.1] };
  const h = sampleGhost(turn, 0.5)!;
  ok('a heading that crosses ±pi turns the short way (through south), not back round through north', Math.abs(Math.cos(h.yaw) - -1) < 0.01 && Math.abs(Math.sin(h.yaw)) < 0.05, h.yaw);
  const steps = [0.1, 0.3, 0.5, 0.7, 0.9].map((t) => Math.cos(sampleGhost(turn, t)!.yaw));
  ok('… the whole way across', steps.every((c) => c < -0.99), steps);
  const other: GhostRun = { ...g, samples: [0, 0, 0, 0, -3.0, 1, 0, 0, 5, 3.0] };
  ok('… in either direction', Math.cos(sampleGhost(other, 0.5)!.yaw) < -0.98);
  const plain: GhostRun = { ...g, samples: [0, 0, 0, 0, -1, 1, 0, 0, 5, 1] };
  ok('an ordinary turn passes through the headings between', near(sampleGhost(plain, 0.5)!.yaw, 0) && near(sampleGhost(plain, 0.25)!.yaw, -0.5));

  // a long run: the search finds the right pair anywhere
  const rec = new GhostRecorder();
  for (let i = 0; i <= 2400; i++) rec.add(i / 20, i / 20 * 4, -2, 50, 1.57);
  const long = rec.finish({ on: 'passage:x', kind: 'swim', seconds: 120 })!;
  ok('anywhere in a two-minute run the ghost is where it was then', [0.1, 7.33, 59.99, 60, 88.125, 119.9].every((t) => { const p = sampleGhost(long, t)!; return Math.abs(p.x - t * 4) < 0.11 && near(p.speed, 4, 0.5); }), sampleGhost(long, 88.125));
}

// ---- version 1 passage paths still play
{
  const path: number[] = [];
  for (let i = 0; i <= 20; i++) path.push(i * 0.25, 10 + i * 1.0, -2, 100); // due east (+x)
  const g = fromLegacyPath(path, { on: 'passage:wreck-temple', kind: 'swim', seconds: 5, date: '2026-10-20' })!;
  ok('a [t, x, y, z] path becomes a run of five numbers a sample', !!g && validGhost(g) && g.samples.length === 21 * 5 && g.on === 'passage:wreck-temple' && g.kind === 'swim' && g.seconds === 5 && g.number === 5 && g.unit === 's' && g.by === 'you' && g.date === '2026-10-20');
  ok('positions and times are carried across', [0, 7, 20].every((i) => g.samples[i * 5] === path[i * 4] && g.samples[i * 5 + 1] === path[i * 4 + 1] && g.samples[i * 5 + 2] === path[i * 4 + 2] && g.samples[i * 5 + 3] === path[i * 4 + 3]));
  ok('the heading is taken from the motion: due east is a quarter turn', g.samples.filter((_, i) => i % 5 === 4).every((y) => near(y, 1.57)), g.samples.slice(0, 10));
  const north: number[] = [];
  for (let i = 0; i <= 8; i++) north.push(i * 0.25, 0, 0, 5 + i * 1.2); // +z is yaw 0
  ok('… and swimming along +z is heading 0', fromLegacyPath(north, { on: 'p', kind: 'swim', seconds: 2 })!.samples.filter((_, i) => i % 5 === 4).every((y) => y === 0));
  ok('it replays', near(sampleGhost(g, 2.5)!.x, 20) && near(sampleGhost(g, 2.5)!.yaw, 1.57));
  ok('a path too short, of the wrong shape, or not a list is no ghost', fromLegacyPath([0, 1, 2, 3, 1, 2, 3, 4], { on: 'p', kind: 'swim', seconds: 1 }) === null && fromLegacyPath([...path, 1], { on: 'p', kind: 'swim', seconds: 1 }) === null && fromLegacyPath(null as never, { on: 'p', kind: 'swim', seconds: 1 }) === null && fromLegacyPath(undefined as never, { on: 'p', kind: 'swim', seconds: 1 }) === null);
  const before = [...path];
  fromLegacyPath(path, { on: 'p', kind: 'swim', seconds: 5 });
  ok('the old path itself is left as it was', deepEqual(path, before));
}

// ---- what counts as a ghost (a file from 09, an import, a hand-edited save)
{
  const good: GhostRun = { v: 1, on: 'passage:wreck-temple', kind: 'swim', seconds: 41.3, hz: 4, samples: [0, 1, 2, 3, 0, 0.25, 2, 2, 3, 0.1] };
  ok('a well-formed run is a ghost', validGhost(good) && validGhost({ ...good, number: 41.3, unit: 's', date: '2026-12-06', by: 'wren' }));
  const bad: [string, unknown][] = [
    ['nothing', null], ['undefined', undefined], ['a string', 'ghost'], ['a number', 7], ['an array', [1, 2, 3]], ['an empty object', {}],
    ['another version', { ...good, v: 2 }], ['no version', { ...good, v: undefined }],
    ['no "on"', { ...good, on: undefined }], ['no kind', { ...good, kind: 5 }],
    ['seconds that are not a number', { ...good, seconds: NaN }], ['seconds as text', { ...good, seconds: '41.3' }],
    ['samples that are not a list', { ...good, samples: 'x' }], ['no samples', { ...good, samples: undefined }],
    ['a single sample', { ...good, samples: [0, 1, 2, 3, 0] }], ['an empty run', { ...good, samples: [] }],
    ['a ragged list (not fives)', { ...good, samples: [0, 1, 2, 3, 0, 0.25, 2, 2, 3] }],
    ['a sample that is not a number', { ...good, samples: [0, 1, 2, 3, 0, 0.25, NaN, 2, 3, 0.1] }],
    ['a sample that is text', { ...good, samples: [0, 1, 2, 3, 0, 0.25, '2', 2, 3, 0.1] }],
    ['an infinite sample', { ...good, samples: [0, 1, 2, 3, 0, 0.25, Infinity, 2, 3, 0.1] }],
  ];
  const wrong = bad.filter(([, g]) => validGhost(g)).map(([n]) => n);
  ok(`${bad.length} malformed runs are all refused`, wrong.length === 0, wrong);
}

// ---- rivals: a ladder, gentlest first, and only ever the next one up
const run = (on: string, kind: string, seconds: number): GhostRun => ({ v: 1, on, kind, seconds, hz: 4, samples: [0, 0, 0, 0, 0, seconds, 10, 0, 10, 0] });
const timed = (id: string, name: string, skill: number, seconds: number, kind = 'swim', on = 'passage:wreck-temple'): Rival => ({ id, name, on, kind, skill, number: seconds, unit: 's', better: 'lower', run: run(on, kind, seconds) });
const scored = (id: string, name: string, skill: number, n: number): Rival => ({ id, name, on: 'event:pod-run', kind: 'swim', skill, number: n, unit: 's', better: 'higher', run: run('event:pod-run', 'swim', 60) });
const ALL: Rival[] = [
  timed('maren', 'Maren', 4, 36.5), timed('wren', 'Wren', 1, 58), timed('skerry', 'Skerry', 5, 33.1), timed('tamsin', 'Tamsin', 2, 49.2), timed('odo', 'Odo', 3, 42),
  scored('p-odo', 'Odo', 3, 38), scored('p-wren', 'Wren', 1, 21), scored('p-skerry', 'Skerry', 5, 52), scored('p-tamsin', 'Tamsin', 2, 30), scored('p-maren', 'Maren', 4, 45),
  timed('row-wren', 'Wren', 1, 75, 'row'), timed('row-odo', 'Odo', 3, 61, 'row'),
  timed('other', 'Wren', 1, 30, 'swim', 'passage:pier-wreck'),
];
{
  const L = ladder(ALL, 'swim', 'passage:wreck-temple');
  ok('a ladder holds only the rivals of that route and that kind of travel', L.length === 5 && L.every((r) => r.kind === 'swim' && r.on === 'passage:wreck-temple') && ladder(ALL, 'row', 'passage:wreck-temple').length === 2 && ladder(ALL, 'fly', 'passage:wreck-temple').length === 0 && ladder(ALL, 'swim', 'passage:pier-wreck').length === 1);
  ok('times: the gentlest is the slowest, and it climbs to the quickest', L.map((r) => r.id).join() === 'wren,tamsin,odo,maren,skerry', L.map((r) => `${r.id} ${r.number}`));
  const P = ladder(ALL, 'swim', 'event:pod-run');
  ok('scores: the gentlest is the lowest, and it climbs to the highest', P.map((r) => r.id).join() === 'p-wren,p-tamsin,p-odo,p-maren,p-skerry', P.map((r) => `${r.id} ${r.number}`));
  const tie = [timed('b', 'B', 2, 40), timed('a', 'A', 1, 40)];
  ok('equal results are ordered by skill', ladder(tie, 'swim', 'passage:wreck-temple').map((r) => r.id).join() === 'a,b');
  const before = clone(ALL);
  ladder(ALL, 'swim', 'passage:wreck-temple');
  ok('asking for a ladder does not reorder the list of rivals', deepEqual(ALL, before));
  ok('routes are keyed by kind and what is run', routeKey('swim', 'passage:wreck-temple') === 'swim:passage:wreck-temple');
}
{
  const wren = ALL.find((r) => r.id === 'wren')!, pw = ALL.find((r) => r.id === 'p-wren')!;
  ok('a quicker time beats a timed rival; equalling them does not', beats(57.9, wren) && !beats(58, wren) && !beats(60, wren));
  ok('a higher score beats a scored rival; equalling them does not', beats(21.1, pw) && !beats(21, pw) && !beats(10, pw));
}
{
  const next = (b: string[]): string | null => nextRival(ALL, 'swim', 'passage:wreck-temple', b)?.id ?? null;
  ok('the rival offered first is the gentlest', next([]) === 'wren');
  ok('beat them and the next one up comes: never the top one while a gentler one stands', next(['wren']) === 'tamsin' && next(['wren', 'tamsin']) === 'odo' && next(['wren', 'tamsin', 'odo', 'maren']) === 'skerry');
  ok('beating one out of order still offers the gentlest unbeaten', next(['odo']) === 'wren' && next(['skerry', 'wren']) === 'tamsin');
  ok('with the whole ladder beaten there is nobody left to offer', next(['wren', 'tamsin', 'odo', 'maren', 'skerry']) === null);
  ok('a route with no rivals offers nobody', nextRival(ALL, 'fly', 'passage:wreck-temple', []) === null && nextRival([], 'swim', 'passage:wreck-temple', []) === null);
  ok('rivals beaten on another route do not count here', nextRival(ALL, 'row', 'passage:wreck-temple', ['wren', 'odo'])?.id === 'row-wren');
}
{
  const nb = (b: string[], result: number): string => newlyBeaten(ALL, 'swim', 'passage:wreck-temple', b, result).map((r) => r.id).join();
  ok('a run that beats nobody', nb([], 60) === '' && nb([], 58) === '');
  ok('a run that beats the gentlest', nb([], 55) === 'wren');
  ok('one good run can pass two rivals at once, gentlest first', nb([], 45) === 'wren,tamsin' && nb(['wren'], 40) === 'tamsin,odo');
  ok('a rival already beaten is not beaten again', nb(['wren', 'tamsin'], 45) === '' && nb(['wren', 'tamsin'], 41) === 'odo');
  ok('a run quicker than everyone passes the whole ladder', nb([], 30) === 'wren,tamsin,odo,maren,skerry');
  ok('scores work the same way upward', newlyBeaten(ALL, 'swim', 'event:pod-run', ['p-wren'], 40).map((r) => r.id).join() === 'p-tamsin,p-odo');
}
{
  const H = (b: string[]) => holder(ALL, 'swim', 'passage:wreck-temple', b);
  ok('at first the gentlest rival holds the buoy, with five to pass', H([]).rival?.id === 'wren' && !H([]).you && H([]).left === 5);
  ok('part way up, the next rival holds it', H(['wren', 'tamsin']).rival?.id === 'odo' && !H(['wren', 'tamsin']).you && H(['wren', 'tamsin']).left === 3);
  ok('four of five beaten is not yet holding it', !H(['wren', 'tamsin', 'odo', 'maren']).you && H(['wren', 'tamsin', 'odo', 'maren']).left === 1);
  const all = H(['wren', 'tamsin', 'odo', 'maren', 'skerry']);
  ok('only when every rival is beaten does the player hold the buoy', all.you && all.rival === null && all.left === 0);
  const none = holder(ALL, 'fly', 'passage:wreck-temple', []);
  ok('a route with no rivals is held by nobody', !none.you && none.rival === null && none.left === 0);
  ok('the line on the buoy names the rival who holds the run', buoyLine(H([]), 'the colonnade run') === 'Wren holds the colonnade run' && buoyLine(H(['wren']), 'the colonnade run') === 'Tamsin holds the colonnade run');
  ok('… or the player, once it is theirs', buoyLine(all, 'the colonnade run') === 'You hold the colonnade run');
  ok('… or just the run\'s name where there are no rivals', buoyLine(none, 'the colonnade run') === 'the colonnade run');
}

done();
