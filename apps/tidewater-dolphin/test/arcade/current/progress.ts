// The progress document, version 2 (src/arcade/core/Progress.ts) — 02 The Current's area: the
// weekly tide as the document keeps it, the migration from version 1 with real version 1
// documents, export and import as a file, ?noSave, sections, chapters, results and marks.
//   npx tsx test/arcade/current/progress.ts
import { ok, done } from '../_t';
import { Progress, weekKey, TIDE_KEEP_SEC, EXPORT_APP, PROGRESS_KEYS, emptyData, normalize, migrateV1, longestRun, type ProgressData, type StorageLike } from '../../../src/arcade/core/Progress';
import { Clock } from '../../../src/arcade/kernel/clock';
import { validGhost, GhostRecorder } from '../../../src/arcade/progress/ghost';
import { mem, fixtureRaw, deepEqual, firstDiff, clone, V1_KEY, V2_KEY } from './fixtures/_h';

type AnyRec = Record<string, unknown>;
const D = (y: number, m: number, d: number, h = 9): Date => new Date(y, m, d, h);

ok('ISO weeks: Monday starts the week, and the year boundary is right', weekKey(new Date(2026, 10, 15)) === '2026-W46' && weekKey(new Date(2026, 10, 16)) === '2026-W47' && weekKey(new Date(2027, 0, 1)) === '2026-W53', [weekKey(new Date(2026, 10, 15)), weekKey(new Date(2026, 10, 16)), weekKey(new Date(2027, 0, 1))]);
ok('the document lives under the version 2 key; version 1 keeps its own', PROGRESS_KEYS.v2 === V2_KEY && PROGRESS_KEYS.v1 === V1_KEY);

// ---- the tide, as the document keeps it
{
  let now = new Date(2026, 10, 2, 9); // Monday
  const store = mem();
  const p = new Progress(store, () => now);
  ok('a fresh player has no tide and no days away', p.tideWeeks() === 0 && p.daysAway() === null && p.origin === 'fresh' && p.tide().state === 'new');
  ok('a fresh document is version 2, and nothing is written until something is saved', p.data.v === 2 && store.sets === 0 && deepEqual(p.data, emptyData()));
  p.addActive(TIDE_KEEP_SEC - 10);
  ok('just under five active minutes does not keep the tide', p.tideWeeks() === 0);
  p.addActive(20);
  ok('five active minutes keeps this week', p.tideWeeks() === 1 && p.tide().state === 'in');
  now = new Date(2026, 10, 10, 9); p.addActive(400); // next week
  now = new Date(2026, 10, 18, 9); p.addActive(400); // week after
  ok('three weeks running', p.tideWeeks() === 3);
  now = new Date(2026, 10, 24, 9); // a new week, nothing done yet
  ok('a new week that is not kept yet does not break the run (it counts from last week)', p.tideWeeks() === 3 && p.tide().state === 'holding');
  ok('days away is counted from the last active day', p.daysAway() === 6, p.daysAway());
  now = new Date(2026, 11, 1, 9); // the week after: last week (W48) went by quiet
  ok('one quiet week is absorbed: the run still stands', p.tideWeeks() === 3 && p.tide().absorbed === 1 && p.tide().state === 'holding', p.tide());
  now = new Date(2026, 11, 8, 9); // and the week after that: two quiet weeks (W48, W49) lie behind
  ok('two quiet weeks in a row let the run rest, with nothing else taken', p.tideWeeks() === 0 && p.tide().state === 'resting' && p.tide().best === 3 && p.data.totals.activeSec === TIDE_KEEP_SEC + 10 + 800, p.tide());
  p.addActive(TIDE_KEEP_SEC);
  ok('and the next kept week starts a new one, beside the old best', p.tideWeeks() === 1 && p.tide().best === 3 && p.data.tide.best === 3);
  p.save();
  const q = new Progress(store, () => now);
  ok('progress survives a reload (read from the version 2 key)', q.origin === 'v2' && q.tideWeeks() === 1 && q.tide().best === 3 && q.data.totals.activeSec === p.data.totals.activeSec && deepEqual(q.data, p.data), firstDiff(q.data, p.data));
  ok('what is stored is a version 2 document under the version 2 key only', (JSON.parse(store.m.get(V2_KEY)!) as AnyRec).v === 2 && !store.m.has(V1_KEY));
  const bad = mem({ [V1_KEY]: '{not json' });
  ok('unreadable version 1 storage starts fresh instead of throwing', new Progress(bad, () => now).tideWeeks() === 0);
  const bad2 = mem({ [V2_KEY]: '{"v":2,"weeks":{' });
  const fresh = new Progress(bad2, () => now);
  ok('unreadable version 2 storage starts fresh instead of throwing', fresh.origin === 'fresh' && deepEqual(fresh.data, emptyData()) && bad2.sets === 0);
  const thin = mem({ [V2_KEY]: JSON.stringify({ v: 2, weeks: { '2026-W49': { activeSec: 400, days: ['2026-12-01'], sessions: 1 } }, totals: { sessions: 3, activeSec: 400 } }) });
  const t = new Progress(thin, () => now);
  ok('a version 2 document missing its newer fields is filled in, keeping what it has', t.origin === 'v2' && t.data.totals.sessions === 3 && t.data.totals.kicks === 0 && t.data.totals.outings === 0 && deepEqual(t.data.marks, {}) && deepEqual(t.data.log, { entries: {}, opened: {} }) && deepEqual(t.data.records.events, {}) && deepEqual(t.data.records.passages, {}) && t.data.tide.best === 0 && deepEqual(t.data.sealegs, { level: 0, bonusSec: 0, choices: {} }) && Array.isArray(t.data.outings) && t.data.calibration === null, t.data);
  ok('… and can be played on at once', t.tideWeeks() === 1 && t.result('event:pod-run', 30).mark === 1 && t.seaLegs().level === 0 && t.chapter() === 2);
  const odd = normalize({ v: 2, weeks: [], totals: 'x', records: { passages: 4 }, log: { entries: 7 }, sealegs: { choices: null }, outings: {}, feelings: 'no' } as never);
  ok('a hand-edited document with the wrong shapes is made safe', deepEqual(odd.weeks, {}) && odd.totals.sessions === 0 && deepEqual(odd.records.passages, {}) && deepEqual(odd.log.entries, {}) && deepEqual(odd.sealegs.choices, {}) && Array.isArray(odd.outings) && Array.isArray(odd.feelings), odd);
}

// ---- sections: another owner's corner of the document (progress.section)
{
  const store = mem();
  const p = new Progress(store, () => new Date(2026, 11, 6, 9));
  const row = p.section('row', { crossings: 0, bestRunM: 0 });
  row.data.crossings += 2; row.data.bestRunM = 14.5; row.save();
  const bird = p.section('bird', { plunges: 0 });
  bird.data.plunges = 3; bird.save();
  const q = new Progress(store, () => new Date(2026, 11, 7, 9));
  ok('a section keeps its owner\'s data across a reload', q.section('row', { crossings: 0, bestRunM: 0 }).data.crossings === 2 && q.section('row', { crossings: 0, bestRunM: 0 }).data.bestRunM === 14.5);
  ok('sections do not see each other', q.section('bird', { plunges: 0 }).data.plunges === 3 && !('crossings' in q.section('bird', { plunges: 0 }).data));
  ok('a field added later takes its default from an older save', q.section('row', { crossings: 0, bestRunM: 0, powerTens: 7 }).data.powerTens === 7 && q.section('row', { crossings: 0, bestRunM: 0, powerTens: 7 }).data.crossings === 2);
  const old = mem({ [V1_KEY]: JSON.stringify({ v: 1, weeks: {}, totals: { sessions: 4 }, records: {}, places: {}, feelings: [] }) });
  const o = new Progress(old, () => new Date(2026, 11, 6, 9));
  ok('a version 1 save from before sections existed loads, and can take a section', o.origin === 'v1' && o.data.totals.sessions === 4 && o.section('verb', { best: 0 }).data.best === 0);
  ok('with no storage (?noSave) a section still works for the visit', new Progress(null).section('ui', { seen: false }).data.seen === false);
}

// ---- the tide follows the game's clock, so a test (or ?date=) can walk through weeks
{
  const clock = new Clock(() => new Date(2026, 10, 2, 9));
  const p = new Progress(mem(), () => clock.now());
  p.addActive(TIDE_KEEP_SEC);
  clock.advance(7); p.addActive(TIDE_KEEP_SEC);
  clock.advance(7); p.addActive(TIDE_KEEP_SEC);
  ok('three kept weeks, walked through with the clock', p.tideWeeks() === 3 && p.thisWeek().days[0] === clock.dayKey());
  clock.advance(14);
  ok('a fortnight on, one quiet week behind: the run is absorbed and stands, with nothing lost', p.tideWeeks() === 3 && p.tide().absorbed === 1 && p.data.totals.activeSec === 3 * TIDE_KEEP_SEC && p.daysAway() === 14, p.tide());
  clock.advance(7);
  ok('three weeks on, two quiet weeks behind: the run rests, and the best is remembered', p.tideWeeks() === 0 && p.tide().state === 'resting' && p.tide().best === 3 && p.data.totals.activeSec === 3 * TIDE_KEEP_SEC && p.daysAway() === 21, p.tide());
}

// ---- the marks of the week's bar, as addActive passes them
{
  let now = D(2026, 10, 2);
  const p = new Progress(mem(), () => now);
  const j = (x: string[]): string => x.join();
  ok('adding active time says which marks of the bar it passed', j(p.addActive(200)) === '' && j(p.addActive(150)) === 'kept' && j(p.addActive(100)) === '' && j(p.addActive(4100)) === 'lighthouse' && j(p.addActive(4600)) === 'harbour' && j(p.addActive(600)) === '');
  ok('nothing, or less than nothing, adds nothing', j(p.addActive(0)) === '' && j(p.addActive(-5)) === '' && p.thisWeek().activeSec === 9750 && p.data.totals.activeSec === 9750, p.thisWeek());
  now = D(2026, 10, 9);
  ok('a new week has its own bar: one long outing can pass all three marks', j(p.addActive(9000)) === 'kept,lighthouse,harbour' && p.tide().week.harbour && p.tideWeeks() === 2);
  ok('the day is recorded once however often time is added', p.thisWeek().days.length === 1 && p.data.weeks['2026-W45'].days.length === 1);
}

// ---- chapters: one for each kept week BEFORE this one, never above six
{
  const clock = new Clock(() => D(2026, 10, 3));
  const p = new Progress(mem(), () => clock.now());
  ok('a new player is in chapter one', p.chapter() === 1);
  p.addActive(TIDE_KEEP_SEC);
  ok('keeping the tide does not open a chapter in the same week', p.chapter() === 1 && p.tideWeeks() === 1);
  clock.advance(4);
  ok('… nor later that week', weekKey(clock.now()) === '2026-W45' && p.chapter() === 1);
  clock.advance(3);
  ok('the next week, chapter two is open before anything is done', weekKey(clock.now()) === '2026-W46' && p.chapter() === 2 && p.thisWeek().activeSec === 0);
  const seen = [p.chapter()];
  for (let i = 0; i < 8; i++) { p.addActive(TIDE_KEEP_SEC); clock.advance(7); seen.push(p.chapter()); }
  ok('a chapter for each kept week, and never past the sixth', seen.join() === '2,3,4,5,6,6,6,6,6', seen);
  const q = new Progress(mem(), () => clock.now());
  q.addActive(100); clock.advance(7);
  ok('a week that was played but not kept opens nothing', q.chapter() === 1);
  // weeks count however far apart they are: it is weeks of play, not the calendar
  const c2 = new Clock(() => D(2026, 5, 2));
  const r = new Progress(mem(), () => c2.now());
  r.addActive(TIDE_KEEP_SEC); c2.advance(70); r.addActive(TIDE_KEEP_SEC); c2.advance(70);
  ok('kept weeks open chapters however far apart they were (the run may rest; the log does not go back)', r.tideWeeks() === 0 && r.chapter() === 3);
  ok('days since the first active day', r.daysSinceFirst() === 140 && new Progress(null).daysSinceFirst() === null, r.daysSinceFirst());
}

// ---- MIGRATION from version 1, with documents written by version 1's own code (fixtures/)
for (const name of ['progress-v1-first-week', 'progress-v1-rich']) {
  const raw = fixtureRaw(name);
  const v1 = JSON.parse(raw) as AnyRec & { totals: AnyRec; records: AnyRec & { passages: Record<string, { bestS: number; date: string; runs: number; ghost?: number[] }> }; places: Record<string, { first: string; visits: number }>; weeks: AnyRec };
  const now = D(2026, 11, 6, 10);
  const store = mem({ [V1_KEY]: raw });
  const p = new Progress(store, () => now);
  const tag = name.replace('progress-v1-', 'v1 "') + '"';
  ok(`${tag}: read as version 1 and migrated to version 2`, p.origin === 'v1' && p.data.v === 2 && deepEqual(p.data.migratedFrom, { v: 1, on: '2026-12-06' }), p.data.migratedFrom);
  ok(`${tag}: the version 1 document is left in place, byte for byte`, store.m.get(V1_KEY) === raw);
  const saved = JSON.parse(store.m.get(V2_KEY) ?? 'null') as ProgressData | null;
  ok(`${tag}: the version 2 document is written at once, under its own key`, !!saved && saved.v === 2 && deepEqual(saved, p.data), saved ? firstDiff(saved, p.data) : 'nothing stored');
  // nothing is lost: every field version 1 had is there unchanged, in memory and in what was stored
  for (const [where, d] of [['in the document', p.data], ['in what was stored', saved ?? emptyData()]] as [string, ProgressData][]) {
    const lost: string[] = [];
    for (const k of ['weeks', 'places', 'feelings']) { const diff = firstDiff(v1[k], (d as unknown as AnyRec)[k], k); if (diff) lost.push(diff); }
    for (const [k, v] of Object.entries(v1.totals)) { const diff = firstDiff(v, (d.totals as unknown as AnyRec)[k], `totals.${k}`); if (diff) lost.push(diff); }
    for (const [k, v] of Object.entries(v1.records)) { const diff = firstDiff(v, (d.records as unknown as AnyRec)[k], `records.${k}`); if (diff) lost.push(diff); }
    const diff = firstDiff(v1.sections ?? {}, d.sections, 'sections'); if (diff) lost.push(diff);
    ok(`${tag}: every version 1 value is unchanged ${where} (weeks, totals, records with ghost paths, places, feelings, sections)`, lost.length === 0, lost.length ? lost : null);
  }
  const ghosts = Object.values(v1.records.passages).filter((r) => r.ghost).length;
  ok(`${tag}: each passage's ghost path came across whole`, Object.entries(v1.records.passages).every(([k, r]) => deepEqual(p.data.records.passages[k].ghost, r.ghost) && (!r.ghost || r.ghost.length > 100)), ghosts);
  ok(`${tag}: passages cleared in version 1 hold low water, dated when their best was set`, Object.entries(v1.records.passages).every(([k, r]) => { const m = p.data.marks[`passage:${k}`]; const par = p.data.par[`passage:${k}`]; return !!m && m.mark === 1 && m.date === r.date && m.count[0] === r.runs && !!par && par.better === 'lower' && par.results.join() === String(r.bestS); }), p.data.marks);
  ok(`${tag}: places already found are in the log, with the day they were found`, Object.entries(v1.places).every(([id, pl]) => p.data.log.entries[`place:${id}`] === pl.first) && Object.keys(v1.places).length > 0, p.data.log.entries);
  ok(`${tag}: a breach already made is in the log`, typeof p.data.log.entries['skill:breach'] === 'string');
  ok(`${tag}: what is new starts empty`, deepEqual(p.data.records.events, {}) && deepEqual(p.data.rivals, { beaten: {} }) && deepEqual(p.data.sealegs, { level: 0, bonusSec: 0, choices: {} }) && deepEqual(p.data.cosmetics, {}) && deepEqual(p.data.settings, {}) && p.data.outings.length === 0 && deepEqual(p.data.monthly, {}) && deepEqual(p.data.ghosts, {}) && p.data.calibration === null && p.data.totals.outings === 0);
  ok(`${tag}: the tide's best run is worked out from the version 1 weeks`, p.data.tide.best === longestRun(v1.weeks as never) && p.data.tide.best === (name.endsWith('rich') ? 4 : 1), p.data.tide.best);

  // a second load reads version 2 and never goes back to version 1
  const changed = { ...v1, totals: { ...v1.totals, sessions: 999 } };
  store.m.set(V1_KEY, JSON.stringify(changed));
  const sets = store.sets;
  const q = new Progress(store, () => now);
  ok(`${tag}: a second load reads version 2 and does not migrate again`, q.origin === 'v2' && q.data.totals.sessions === v1.totals.sessions && deepEqual(q.data, p.data) && store.sets === sets && store.m.get(V1_KEY) === JSON.stringify(changed), { sessions: q.data.totals.sessions, diff: firstDiff(q.data, p.data) });

  // and it plays on from where version 1 left it
  const before = q.data.totals.activeSec;
  q.addActive(60); q.visit('pier'); q.save();
  const again = new Progress(store, () => now);
  ok(`${tag}: play carries on from the migrated document`, Math.abs(again.data.totals.activeSec - before - 60) < 1e-6 && again.data.places.pier.visits === v1.places.pier.visits + 1 && store.m.get(V1_KEY) === JSON.stringify(changed));
}
{
  const now = D(2026, 11, 6, 10);
  const rich = new Progress(mem({ [V1_KEY]: fixtureRaw('progress-v1-rich') }), () => now);
  const t = rich.tide();
  ok('the rich version 1 document: W40 W41, a quiet W42 absorbed, W43 W44 was the best run (four); now two weeks stand', t.best === 4 && t.weeks === 2 && t.state === 'holding' && t.keptTotal === 6 && rich.chapter() === 6, t);
  let later = now;
  const first = new Progress(mem({ [V1_KEY]: fixtureRaw('progress-v1-first-week') }), () => later);
  ok('the first-week document: the tide is in for this week (2026-W49), and the log is still in chapter one', first.tide().weeks === 1 && first.tide().state === 'in' && first.chapter() === 1 && first.daysAway() === 3, first.tide());
  later = D(2026, 11, 8);
  ok('… and the Tuesday after, chapter two is open and the tide holds', first.tide().weeks === 1 && first.tide().state === 'holding' && first.chapter() === 2 && first.daysAway() === 5, first.tide());
  const g = rich.passageGhost('swim:wreck-temple');
  ok('a version 1 ghost path plays as a ghost run', !!g && validGhost(g) && g.on === 'passage:wreck-temple' && g.kind === 'swim' && g.seconds === 41.3 && g.samples.length === (rich.data.records.passages['swim:wreck-temple'].ghost!.length / 4) * 5, g && { on: g.on, n: g.samples.length });
  ok('a passage never swum has no ghost', rich.passageGhost('swim:nowhere') === null && first.passageGhost('swim:wreck-temple') === null);
  // fields version 1 never had, but a document might: carried, not dropped
  const extra = { v: 1, weeks: {}, totals: { sessions: 2 }, records: {}, places: {}, feelings: [], somethingLater: { a: [1, 2, 3] } };
  const st = mem({ [V1_KEY]: JSON.stringify(extra) });
  const e = new Progress(st, () => now);
  ok('a field this version does not know is carried across, not dropped', deepEqual((e.data as unknown as AnyRec).somethingLater, { a: [1, 2, 3] }) && deepEqual((JSON.parse(st.m.get(V2_KEY)!) as AnyRec).somethingLater, { a: [1, 2, 3] }));
  const m = migrateV1({ v: 1, weeks: {}, totals: {}, records: {}, places: {}, feelings: [] }, now);
  ok('an empty version 1 document migrates to an empty version 2 one', deepEqual({ ...m, migratedFrom: undefined }, emptyData()), firstDiff({ ...m, migratedFrom: undefined }, emptyData()));
  const wk = (sec: number) => ({ activeSec: sec, days: [], sessions: 1 });
  ok('the longest run is found across a new year, with a quiet week absorbed and a short week not counted', longestRun({ '2026-W51': wk(300), '2026-W52': wk(900), '2026-W53': wk(10), '2027-W01': wk(300), '2027-W02': wk(301), '2027-W05': wk(4000), '2027-W06': wk(299) }) === 4 && longestRun({}) === 0 && longestRun({ '2026-W10': wk(299) }) === 0 && longestRun({ 'not-a-week': wk(999), '2026-W10': wk(300) }) === 1);
  const notV1 = mem({ [V1_KEY]: JSON.stringify({ v: 7, weeks: {}, totals: { sessions: 5 } }) });
  ok('something under the version 1 key that is not version 1 is left alone', new Progress(notV1, () => now).origin === 'fresh' && notV1.sets === 0);
}

// ---- ?noSave: with no storage, nothing is read and nothing is written, anywhere
{
  const calls: string[] = [];
  const spy = { getItem: (k: string) => { calls.push(`get ${k}`); return null; }, setItem: (k: string) => { calls.push(`set ${k}`); }, removeItem: (k: string) => { calls.push(`remove ${k}`); }, clear: () => { calls.push('clear'); }, key: () => { calls.push('key'); return null; }, get length() { calls.push('length'); return 0; } };
  const had = { l: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), s: Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage') };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: spy });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: spy });
  const now = D(2026, 11, 6);
  const p = new Progress(null, () => now);
  p.addActive(400); p.visit('wreck'); p.passage('swim:wreck-temple', 40, [0, 1, 2, 3, 1, 2, 3, 4, 2, 3, 4, 5, 3, 4, 5, 6]); p.result('event:pod-run', 30); p.feeling(4, 2);
  p.outing({ date: '2026-12-06', length: 'dip', mood: 'steady', finished: true, playSec: 240, activeSec: 150, events: [], declined: 0 });
  p.finish({ date: '2026-12-06', playSec: 240, activeSec: 150, distanceM: { swim: 600 }, kicks: 180, strokes: 0, steps: 0, flaps: 0, breaches: 1, bestBreachM: 1.2, topSpeed: { swim: 5 }, places: ['wreck'], newPlaces: ['wreck'], passages: [], records: [] });
  const sec = p.section('row', { n: 0 }); sec.data.n = 1; sec.save();
  p.save();
  const text = p.exportText();
  const r = p.importText(text);
  p.save();
  ok('with no storage nothing is read or written (a spy on the page\'s own storage saw no call)', calls.length === 0 && r.ok, calls);
  ok('… and the visit still has its progress in memory', p.tideWeeks() === 1 && p.data.places.wreck.visits === 1 && p.data.marks['event:pod-run'].mark === 1 && p.origin === 'v2');
  if (had.l) Object.defineProperty(globalThis, 'localStorage', had.l); else delete (globalThis as AnyRec).localStorage;
  if (had.s) Object.defineProperty(globalThis, 'sessionStorage', had.s); else delete (globalThis as AnyRec).sessionStorage;
  const s = mem();
  new Progress(s, () => now);
  ok('with storage, opening the game reads and does not write', s.gets > 0 && s.sets === 0);
  const full: StorageLike = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
  const f = new Progress(full, () => now);
  let threw = false;
  try { f.addActive(400); f.save(); } catch { threw = true; }
  ok('storage that is full or blocked never throws into the game', !threw && f.tideWeeks() === 1);
}

// ---- export and import, as a file
{
  const now = D(2026, 11, 6, 10);
  const a = new Progress(mem({ [V1_KEY]: fixtureRaw('progress-v1-rich') }), () => now);
  a.result('event:pod-run', 31, { unit: 's' }); a.result('event:pod-run', 36, { unit: 's' });
  a.result('passage:swim:wreck-temple', 39.8, { better: 'lower', unit: 's' });
  a.data.settings.openBay = true; a.data.settings.mood = 'calm';
  a.data.cosmetics.glasses = 'glasses:wire-gold'; a.data.sealegs.choices['1'] = 'glasses:wire-gold';
  a.data.rivals.beaten['swim:passage:wreck-temple'] = ['wren'];
  a.data.monthly['2026-12'] = { seconds: 96.4, date: '2026-12-02' };
  a.data.calibration = { kickDepth: 0.21, cadence: 1.15 };
  a.data.log.entries['creature:luma'] = '2026-12-01'; a.data.log.opened['1'] = '2026-12-01';
  a.outing({ date: '2026-12-06', length: 'swim', mood: 'steady', finished: true, playSec: 610, activeSec: 380, events: [{ id: 'pod-run', number: 36, mark: 3 }], declined: 1, felt: 4, effort: 3 });
  const rec = new GhostRecorder();
  for (let i = 0; i <= 80; i++) rec.add(i / 4, i * 0.9, -1.5, 100 + i * 0.4, 1.1);
  a.keepGhost('event:pod-run', rec.finish({ on: 'event:pod-run', kind: 'swim', seconds: 20, number: 36, unit: 's', by: 'you' }));
  const text = a.exportText();
  const file = JSON.parse(text) as AnyRec;
  ok('an export says what it is: the app, version 2, when it was made, and the whole document', file.app === EXPORT_APP && file.v === 2 && typeof file.exported === 'string' && !Number.isNaN(Date.parse(String(file.exported))) && deepEqual(file.data, a.data) && a.exportName() === 'tidewater-progress-2026-12-06.json', a.exportName());
  const bs = mem();
  const b = new Progress(bs, () => now);
  const r = b.importText(text);
  ok('export then import in another browser gives the same document', r.ok && r.from === 2 && deepEqual(b.data, a.data), firstDiff(b.data, a.data));
  ok('… sections, ghosts, settings, looks, rivals and the log travel with it', deepEqual(b.data.sections, { row: { crossings: 3, bestRunM: 14.5 }, ui: { seenHelp: true, theme: 'dark' } }) && validGhost(b.data.ghosts['event:pod-run']) && b.data.settings.openBay === true && b.data.cosmetics.glasses === 'glasses:wire-gold' && b.data.rivals.beaten['swim:passage:wreck-temple'].join() === 'wren' && b.data.log.entries['creature:luma'] === '2026-12-01' && b.data.outings.length === 1 && deepEqual(b.data.calibration, { kickDepth: 0.21, cadence: 1.15 }));
  ok('… and the imported document is saved', deepEqual(JSON.parse(bs.m.get(V2_KEY) ?? 'null'), a.data) && b.origin === 'v2');
  const again = new Progress(mem(), () => now);
  ok('importing the import\'s own export changes nothing (a second round trip)', again.importText(b.exportText()).ok && deepEqual(again.data, a.data));
  const bare = new Progress(mem(), () => now);
  const r2 = bare.importText(JSON.stringify(a.data));
  ok('a bare version 2 document (no wrapper) imports too', r2.ok && r2.from === 2 && deepEqual(bare.data, a.data));
  const cs = mem();
  const c = new Progress(cs, () => now);
  const r1 = c.importText(fixtureRaw('progress-v1-rich'));
  const fresh = new Progress(mem({ [V1_KEY]: fixtureRaw('progress-v1-rich') }), () => now);
  ok('importing a bare version 1 document migrates it, exactly as loading it would', r1.ok && r1.from === 1 && c.origin === 'v1' && deepEqual(c.data, fresh.data) && deepEqual(JSON.parse(cs.m.get(V2_KEY) ?? 'null'), fresh.data), firstDiff(c.data, fresh.data));

  // files that are not ours: refused with a reason, and the document in hand is untouched
  const ds = mem();
  const d = new Progress(ds, () => now);
  d.importText(text);
  const hand = d.data, copy = clone(d.data), sets = ds.sets;
  const refused: [string, string][] = [
    ['text that is not JSON', '{not json'],
    ['an empty file', ''],
    ['an array', '[1,2,3]'],
    ['a bare string', '"tidewater"'],
    ['null', 'null'],
    ['a number', '42'],
    ['an object that is not a progress document', '{"hello":"world"}'],
    ['a document with no weeks', JSON.stringify({ v: 2, totals: {} })],
    ['a wrapper around something else', JSON.stringify({ app: EXPORT_APP, v: 2, data: [1, 2] })],
    ['a version this build does not know', JSON.stringify({ v: 3, weeks: {}, totals: {} })],
    ['a document with no version', JSON.stringify({ weeks: {}, totals: {} })],
  ];
  for (const [what, body] of refused) {
    const res = d.importText(body);
    ok(`import refuses ${what}, says why, and leaves the document in hand untouched`, res.ok === false && typeof res.why === 'string' && res.why.length > 12 && d.data === hand && deepEqual(d.data, copy) && ds.sets === sets, res);
  }
  const v3 = d.importText(JSON.stringify({ v: 3, weeks: {}, totals: {} }));
  ok('the reason names the version it does not know', !v3.ok && v3.why.includes('3'), v3);
  ok('no reason given to a player blames them', refused.every(([, body]) => { const res = d.importText(body); return !res.ok && !/you |your |error|invalid|failed/i.test(res.why); }));
}

// ---- results, through the document: marks, par and bay records land where they belong
{
  const now = D(2026, 11, 6);
  const p = new Progress(mem(), () => now);
  const r1 = p.result('event:pod-run', 30, { unit: 's' });
  ok('a first result earns low water, sets the bay record without calling it one, and is dated', r1.mark === 1 && r1.par === null && r1.first && r1.newMark && !r1.record && deepEqual(p.data.marks['event:pod-run'], { mark: 1, date: '2026-12-06', count: [1, 0, 0] }) && deepEqual(p.data.records.events['event:pod-run'], { best: 30, date: '2026-12-06', runs: 1, unit: 's' }) && deepEqual(p.data.par['event:pod-run'], { results: [30], better: 'higher' }), r1);
  const r2 = p.result('event:pod-run', 30);
  const r3 = p.result('event:pod-run', 40);
  const r4 = p.result('event:pod-run', 40);
  ok('matching it is high water; clearly beating it on a third try is a bay record and still high water; once three results stand, clearly beating their own par is spring tide', r2.mark === 2 && r2.par === 30 && r2.newMark && !r2.record && r3.mark === 2 && r3.par === 30 && !r3.newMark && r3.record && r4.mark === 3 && r4.newMark && !r4.record && p.data.marks['event:pod-run'].mark === 3 && p.data.marks['event:pod-run'].count.join() === '1,2,1' && p.data.records.events['event:pod-run'].best === 40 && p.data.records.events['event:pod-run'].runs === 4, [r2, r3, r4]);
  const dn = p.result('event:narrows', 5, { finished: false });
  ok('a declined or abandoned event records nothing at all', dn.mark === 0 && !dn.newMark && !dn.record && !p.data.marks['event:narrows'] && !p.data.records.events['event:narrows'] && !p.data.par['event:narrows'], p.data.par);
  const t1 = p.result('passage:swim:wreck-temple', 45, { better: 'lower', unit: 's' });
  const t2 = p.result('passage:swim:wreck-temple', 45, { better: 'lower' });
  const t3 = p.result('passage:swim:wreck-temple', 41, { better: 'lower' });
  const t3b = p.result('passage:swim:wreck-temple', 40, { better: 'lower' });
  const t4 = p.result('passage:swim:wreck-temple', 50, { better: 'lower' });
  ok('a passage is judged the other way round: a shorter time is better (and spring tide comes with the fourth run, against their own three)', t1.mark === 1 && t2.mark === 2 && t3.mark === 2 && t3.record && t3b.mark === 3 && t3b.record && t4.mark === 1 && !t4.record && p.data.records.events['passage:swim:wreck-temple'].best === 40 && p.data.marks['passage:swim:wreck-temple'].mark === 3, [t1, t2, t3, t3b, t4]);
  p.feeling(4, 2);
  ok('the two taps are kept', deepEqual(p.data.feelings, [{ date: '2026-12-06', felt: 4, effort: 2 }]));
  p.outing({ date: '2026-12-06', length: 'dip', mood: 'steady', finished: true, playSec: 240, activeSec: 150, events: [], declined: 0 });
  p.feeling(2, 5);
  ok('the taps given after an outing are kept with that outing too (the director reads them there)', p.data.outings[0].felt === 2 && p.data.outings[0].effort === 5 && p.data.feelings.length === 2 && p.data.totals.outings === 1);
  p.feeling(5, 1);
  ok('… and a later answer does not overwrite them', p.data.outings[0].felt === 2 && p.data.feelings.length === 3);
  for (let i = 0; i < 130; i++) p.outing({ date: '2026-12-06', length: 'dip', mood: 'calm', finished: i % 2 === 0, playSec: i, activeSec: i / 2, events: [], declined: 0 });
  ok('the last 120 outings are remembered one by one; the total remembers them all', p.data.outings.length === 120 && p.data.outings[119].playSec === 129 && p.data.totals.outings === 131);
  for (let i = 0; i < 210; i++) p.feeling(3, 3);
  ok('the last 200 answers to the two taps are kept', p.data.feelings.length === 200);
  p.data.totals.activeSec = 700;
  ok('sea legs come from the document\'s active time', p.seaLegs().level === 1 && p.seaLegs().pending.join() === '1' && Math.abs(p.seaLegs().intoSec - 100) < 1e-9);
  p.keepGhost('event:pod-run', null);
  p.keepGhost('event:pod-run', { v: 1, on: 'x', kind: 'swim', seconds: 3, hz: 4, samples: [0, 1] } as never);
  ok('only a real run is kept as a ghost', !p.data.ghosts['event:pod-run']);
}

done();
