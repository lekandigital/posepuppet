// A record, a par, a mark and a ghost belong to the course they were made over and the body they
// were made in (src/arcade/progress/course.ts): the same passage in another body, in the other
// world, or with an end that has moved is another course, with a record of its own BESIDE the old
// one. A ghost is shown only over its own course. Nothing kept is renamed, moved or deleted.
//   npx tsx test/arcade/current/course.ts
import { ok, done } from '../_t';
import { COURSE_RULES, courseKey, courseTag, ghostFits, passageBase, pathFits, recordKeyFor, type CourseNow } from '../../../src/arcade/progress/course';
import { GhostRecorder, fromLegacyPath, sampleGhost, validGhost, type GhostRun } from '../../../src/arcade/progress/ghost';
import { Progress } from '../../../src/arcade/core/Progress';
import { Passages, TIDEWATER_PASSAGES } from '../../../src/arcade/play/Passages';
import { RIVALS } from '../../../src/arcade/progress/rivals.data';
import { ladder, newlyBeaten, nextRival } from '../../../src/arcade/progress/rivals';
import { clone, mem } from './fixtures/_h';

// two places 120 m apart, as a passage's ends (the wreck and the temple, say), and the same passage with its far end somewhere else
const WRECK = { x: 60, z: 118, radius: 14 }, TEMPLE = { x: 6, z: 148, radius: 16 }, TEMPLE_MOVED = { x: 140, z: 260, radius: 16 };
const course = (o: Partial<CourseNow> & { on?: string } = {}): CourseNow => {
  const body = o.body ?? 'dolphin', world = o.world ?? 'original', from = o.from ?? WRECK, to = o.to ?? TEMPLE;
  return { key: courseKey({ on: o.on ?? 'passage:wreck-temple', body, world, route: [from, to] }), body, kind: o.kind ?? 'swim', from, to, world };
};
/** a path from just outside one place to just inside another, as the passages module records it: [t, x, y, z, …] four a second */
const path = (from: { x: number; z: number; radius: number }, to: { x: number; z: number; radius: number }, seconds: number): number[] => {
  const d = Math.hypot(to.x - from.x, to.z - from.z), ux = (to.x - from.x) / d, uz = (to.z - from.z) / d;
  const a = { x: from.x + ux * (from.radius + 1), z: from.z + uz * (from.radius + 1) }, b = { x: to.x - ux * (to.radius - 1), z: to.z - uz * (to.radius - 1) };
  const out: number[] = [];
  for (let t = 0; t <= seconds + 1e-9; t += 0.25) { const k = t / seconds; out.push(Math.round(t * 100) / 100, Math.round((a.x + (b.x - a.x) * k) * 10) / 10, -1.5, Math.round((a.z + (b.z - a.z) * k) * 10) / 10); }
  return out;
};
const NOW = new Date(2027, 2, 1, 12);

// ------------------------------------------------------------------ the key
{
  const k = course().key;
  ok('a course key says what was run, the body, the world, the route to the metre and the rules', k === `passage:wreck-temple|dolphin|original|60,118>6,148|r${COURSE_RULES}`, k);
  const others = [course({ body: 'scull', kind: 'row' }).key, course({ world: 'moanara' }).key, course({ to: TEMPLE_MOVED }).key, course({ on: 'passage:temple-pier' }).key];
  ok('another body, the other world, a moved end or another passage each give another key', new Set([k, ...others]).size === 5, others);
  ok('an end that has not moved a metre gives the same key (places are found afresh each time the game starts)', course({ to: { x: 6.4, z: 147.6, radius: 16 } }).key === k);
  ok('a key\'s tag is short, stable, and differs between courses', courseTag(k) === courseTag(course().key) && courseTag(k) !== courseTag(others[2]) && courseTag(k).length <= 7, courseTag(k));
}

// ------------------------------------------------------------------ does a path run this course
{
  const p = path(WRECK, TEMPLE, 30);
  ok('a path from the one place to the other runs the course', pathFits(p, 4, WRECK, TEMPLE));
  ok('it does not run the course whose far end is somewhere else, nor the course the other way', !pathFits(p, 4, WRECK, TEMPLE_MOVED) && !pathFits(p, 4, TEMPLE, WRECK));
  ok('no path, a path of one sample, or a ragged one runs nothing', !pathFits(null, 4, WRECK, TEMPLE) && !pathFits([0, 1, 2, 3], 4, WRECK, TEMPLE) && !pathFits(p.slice(0, 9), 4, WRECK, TEMPLE));
}

// ------------------------------------------------------------------ a ghost is shown only over its own course
{
  const legacy = fromLegacyPath(path(WRECK, TEMPLE, 30), { on: 'passage:wreck-temple', kind: 'swim', seconds: 30, date: '2026-12-10' })!;
  ok('a swimmer\'s run kept before there were keys is shown over the course its own path runs', ghostFits(legacy, course()).ok, ghostFits(legacy, course()));
  ok('and is not sent down the same passage once its far end has moved', !ghostFits(legacy, course({ to: TEMPLE_MOVED })).ok, ghostFits(legacy, course({ to: TEMPLE_MOVED })).why);
  const rec = new GhostRecorder();
  path(WRECK, TEMPLE, 30).forEach((_, i, a) => { if (i % 4 === 0) rec.add(a[i], a[i + 1], a[i + 2], a[i + 3], 0); });
  const keyed = rec.finish({ on: 'passage:wreck-temple', kind: 'swim', seconds: 30, by: 'you', body: 'dolphin', course: course().key })!;
  ok('a run kept with its course is a valid ghost and is shown over that course', validGhost(keyed) && keyed.body === 'dolphin' && ghostFits(keyed, course()).ok);
  ok('not in the other world, though the places there have the same coordinates', !ghostFits(keyed, course({ world: 'moanara' })).ok);
  const rowed: GhostRun = { ...keyed, kind: 'row', body: 'scull', course: course({ body: 'scull', kind: 'row' }).key };
  ok('a run rowed in the scull is shown to a rower in the scull', ghostFits(rowed, course({ body: 'scull', kind: 'row' })).ok);
  ok('never to a rower in the rowboat (another body), and never to a swimmer', !ghostFits(rowed, course({ body: 'rowboat', kind: 'row' })).ok && !ghostFits(rowed, course()).ok, [ghostFits(rowed, course({ body: 'rowboat', kind: 'row' })).why, ghostFits(rowed, course()).why]);
  const oldRow: GhostRun = { ...legacy, kind: 'row' };
  ok('a craft\'s run kept before bodies were is shown to nobody: which craft it was is not known', !ghostFits(oldRow, course({ body: 'scull', kind: 'row' })).ok, ghostFits(oldRow, course({ body: 'scull', kind: 'row' })).why);
  ok('no run is no ghost', !ghostFits(null, course()).ok);
  // a ghost is a separate thing from the player: it is sampled from its own run, by its own clock
  const at = sampleGhost(keyed, 15)!;
  ok('a ghost is where its own run was at that second, whatever the player is doing', Math.abs(at.x - (keyed.samples[1] + keyed.samples[keyed.samples.length - 4]) / 2) < 2 && keyed.by === 'you');
}

// ------------------------------------------------------------------ which record a run belongs to
{
  type Rec = { bestS: number; ghost?: number[]; course?: string; body?: string };
  const recs: Record<string, Rec> = {};
  const base = passageBase('swim', 'wreck-temple', 'dolphin');
  ok('the dolphin\'s record has the name it always had; a craft\'s names the craft', base === 'swim:wreck-temple' && passageBase('row', 'pier-wreck', 'scull') === 'row:pier-wreck:scull' && passageBase('fly', 'pier-lighthouse', 'mc72') === 'fly:pier-lighthouse:mc72');
  ok('with nothing kept, a run belongs to the plain name', recordKeyFor(recs, base, course()).key === base);
  recs[base] = { bestS: 30, ghost: path(WRECK, TEMPLE, 30) };
  ok('a record kept before there were keys, whose path runs this course, is this course\'s', recordKeyFor(recs, base, course()).key === base && recordKeyFor(recs, base, course()).own);
  const moved = recordKeyFor(recs, base, course({ to: TEMPLE_MOVED }));
  ok('with the far end moved, the run belongs to a record of its own beside it', moved.key === `${base}~${courseTag(course({ to: TEMPLE_MOVED }).key)}` && !moved.own, moved);
  recs[base].course = course().key;
  ok('a record that says its course is that course\'s and no other\'s', recordKeyFor(recs, base, course()).key === base && recordKeyFor(recs, base, course({ world: 'moanara' })).key !== base);
  const bare: Record<string, Rec> = { [base]: { bestS: 41 } };
  ok('a record with no path and no course (the oldest saves) is the original world\'s, and not the other\'s', recordKeyFor(bare, base, course()).key === base && recordKeyFor(bare, base, course({ world: 'moanara' })).key !== base);
}

// ------------------------------------------------------------------ on the real document: nothing kept is touched
{
  const s = mem();
  const p = new Progress(s, () => NOW);
  // an older save: a swimmer's best with its path, and a rower's best with no word of which boat
  p.data.records.passages['swim:wreck-temple'] = { bestS: 30, date: '2026-12-10', runs: 4, ghost: path(WRECK, TEMPLE, 30) };
  p.data.records.passages['row:pier-wreck'] = { bestS: 62, date: '2026-12-09', runs: 2 };
  p.result('passage:swim:wreck-temple', 31, { better: 'lower', unit: 's' }); p.result('passage:swim:wreck-temple', 30, { better: 'lower', unit: 's' }); p.result('passage:swim:wreck-temple', 30.5, { better: 'lower', unit: 's' });
  const before = clone(p.data.records.passages), parBefore = clone(p.data.par['passage:swim:wreck-temple']);

  // the same course again: the old record is the one, and it now says its course and body
  const here = course();
  const k1 = recordKeyFor(p.data.records.passages, passageBase('swim', 'wreck-temple', 'dolphin'), here).key;
  const best = p.passage(k1, 28.5, path(WRECK, TEMPLE, 28.5), { course: here.key, body: here.body });
  const out1 = p.result(`passage:${k1}`, 28.5, { better: 'lower', unit: 's' });
  ok('a new best over the same course goes to the record that was there, which now says its course and its body', k1 === 'swim:wreck-temple' && best && p.data.records.passages[k1].bestS === 28.5 && p.data.records.passages[k1].course === here.key && p.data.records.passages[k1].body === 'dolphin' && p.data.records.passages[k1].runs === 5);
  ok('it was judged against the player\'s own par on that course (30.4 s, from their three results there): 28.5 s is at least high water, and a bay record', out1.par !== null && Math.abs(out1.par - 30.4) < 0.11 && out1.mark >= 2 && out1.record, out1);
  const g = p.passageGhost(k1)!;
  ok('its ghost carries the body and the course, and is shown over it', g.body === 'dolphin' && g.course === here.key && ghostFits(g, here).ok);

  // the far end moves (the other world, or a place re-sited): a record of its own
  const there = course({ to: TEMPLE_MOVED, world: 'moanara' });
  const k2 = recordKeyFor(p.data.records.passages, passageBase('swim', 'wreck-temple', 'dolphin'), there).key;
  const snap = clone(p.data.records.passages[k1]);
  p.passage(k2, 55, path(WRECK, TEMPLE_MOVED, 55), { course: there.key, body: there.body });
  const out2 = p.result(`passage:${k2}`, 55, { better: 'lower', unit: 's' });
  ok('a run over the changed course is kept beside the old record, not in its place', k2 !== k1 && k2.startsWith('swim:wreck-temple~') && p.data.records.passages[k2].bestS === 55 && JSON.stringify(p.data.records.passages[k1]) === JSON.stringify(snap));
  ok('it is a first time there: no par of the other course is held against it (55 s would have been nothing beside a usual 30)', out2.first && out2.par === null && out2.mark === 1 && JSON.stringify(p.data.par['passage:swim:wreck-temple'].results.slice(0, 3)) === JSON.stringify(parBefore.results), out2);
  ok('the old course\'s ghost is not sent down the new one, and the new one\'s not down the old', !ghostFits(p.passageGhost(k1), there).ok && ghostFits(p.passageGhost(k2), there).ok && !ghostFits(p.passageGhost(k2), here).ok);
  // coming back to the first course: its record is as it was
  ok('back on the first course, its record is the one found, with its best', recordKeyFor(p.data.records.passages, 'swim:wreck-temple', here).key === k1 && p.data.records.passages[k1].bestS === 28.5);

  // two boats
  const scull = course({ on: 'passage:pier-wreck', body: 'scull', kind: 'row' }), boat = course({ on: 'passage:pier-wreck', body: 'rowboat', kind: 'row' });
  const ks = recordKeyFor(p.data.records.passages, passageBase('row', 'pier-wreck', 'scull'), scull).key, kb = recordKeyFor(p.data.records.passages, passageBase('row', 'pier-wreck', 'rowboat'), boat).key;
  p.passage(ks, 48, path(WRECK, TEMPLE, 48), { course: scull.key, body: 'scull' }); p.passage(kb, 71, path(WRECK, TEMPLE, 71), { course: boat.key, body: 'rowboat' });
  for (const t of [48, 47, 49]) p.result(`passage:${ks}`, t, { better: 'lower', unit: 's' });
  const slow = p.result(`passage:${kb}`, 71, { better: 'lower', unit: 's' });
  ok('the scull and the rowboat each have a record, a par and marks of their own on the same passage', ks === 'row:pier-wreck:scull' && kb === 'row:pier-wreck:rowboat' && p.data.records.passages[ks].bestS === 48 && p.data.records.passages[kb].bestS === 71 && slow.first && slow.par === null && p.data.par[`passage:${ks}`].results.length === 3);
  ok('the rower\'s best from before bodies were kept is exactly as it was: not renamed, not merged, not judged against', JSON.stringify(p.data.records.passages['row:pier-wreck']) === JSON.stringify(before['row:pier-wreck']) && !p.data.marks['passage:row:pier-wreck']);
  p.save();
  const again = new Progress(s, () => NOW);
  ok('all of it is in the document after a save and a load, the old entries with the new', ['swim:wreck-temple', k2, 'row:pier-wreck', ks, kb].every((key) => !!again.data.records.passages[key]) && again.data.records.passages[ks].course === scull.key);
}

// ------------------------------------------------------------------ the passages themselves: the record's name is asked for, not assumed
{
  const places = { byId: () => null, distance: () => 0 } as never;
  const P = new Passages(TIDEWATER_PASSAGES, places, () => undefined);
  const def = TIDEWATER_PASSAGES[1];
  ok('by default a passage\'s record is named as it always was', P.key(def, 'swim') === 'swim:wreck-temple' && P.key(def, 'row') === 'row:wreck-temple');
  P.keyFor = (d, kind) => (kind === 'swim' ? `swim:${d.id}` : `${kind}:${d.id}:scull`);
  ok('and as the module says once it knows the body and the course', P.key(def, 'row') === 'row:wreck-temple:scull' && P.key(def, 'swim') === 'swim:wreck-temple');
}

// ------------------------------------------------------------------ rivals: only over the course their runs were made on
{
  const r = RIVALS[0].run, n = r.samples.length / 5;
  const a = { x: r.samples[1], z: r.samples[3], radius: 14 }, b = { x: r.samples[(n - 1) * 5 + 1], z: r.samples[(n - 1) * 5 + 3], radius: 16 };
  const home = course({ from: a, to: b }), away = course({ from: a, to: { x: b.x + 150, z: b.z + 90, radius: 16 }, world: 'moanara' });
  const fits = (c: CourseNow) => RIVALS.filter((x) => x.on === 'passage:wreck-temple' && ghostFits(x.run, { ...c, body: x.run.body ?? c.body }).ok);
  ok('the three rivals of the colonnade run are offered over the course their runs were made on', fits(home).length === 3 && ladder(fits(home), 'swim', 'passage:wreck-temple').length === 3 && nextRival(fits(home), 'swim', 'passage:wreck-temple', [])?.id === 'wren');
  ok('over a course whose end has moved none is offered, and no time there beats any of them', fits(away).length === 0 && nextRival(fits(away), 'swim', 'passage:wreck-temple', []) === null && newlyBeaten(fits(away), 'swim', 'passage:wreck-temple', [], 1).length === 0);
  ok('a rival\'s run is a swimmer\'s: it is not put beside a rower', RIVALS.every((x) => !ghostFits(x.run, { ...home, kind: 'row', body: 'scull' }).ok));
}
done();
