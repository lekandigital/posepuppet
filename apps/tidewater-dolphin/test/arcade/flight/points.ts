// The skim's water-query points (src/arcade/flight/seaPoints.ts): nothing is taken when the game loads, so the
// current's nine are there for 02's director; while the skim is live it asks through the last eight of them; with no
// current it takes its own, leaving two free. The engine's allocator is stood in for by its own few lines.
//   npx tsx test/arcade/flight/points.ts
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ok, done } from '../_t';

{
  const { SeaPoints, SEA_POINTS } = await import('../../../src/arcade/flight/seaPoints');

  /** Tidewater's WaterQuery.allocate, line for line (vendor/tidewater/src/ocean/WaterQuery.js), and its points */
  class Query {
    count = 1; // point 0 is the camera's
    slots = new Map<string, { start: number; n: number }>();
    inputs = new Float32Array(64 * 4);
    asked: string[] = [];
    allocate(name: string, n: number): number {
      this.asked.push(`${name}:${n}`);
      if (this.slots.has(name)) return this.slots.get(name)!.start;
      const start = this.count;
      if (start + n > 64) throw new Error('WaterQuery: out of slots');
      this.slots.set(name, { start, n });
      this.count += n;
      return start;
    }
    setPoint(i: number, x: number, z: number): void { this.inputs[i * 4] = x; this.inputs[i * 4 + 1] = z; }
  }
  /** the game as candidate A loads it, up to the flight layer: the engine's 43 and the camera, the dolphin, the fleet, rowing */
  const loaded = (fleet = 7, row = 2): Query => {
    const q = new Query();
    q.allocate('boatHull', 32); q.allocate('whale', 1); q.allocate('player', 1); q.allocate('dolphin', 1); q.allocate('wildlife', 8); q.allocate('bobber', 1);
    q.allocate('arcade', fleet); if (row) q.allocate('arcade:row', row);
    return q;
  };
  /** 02's director at load: nine if they can be had, else six, four, three, two or one (director/soundings.ts) */
  const director = (q: Query): number => { for (const n of [9, 6, 4, 3, 2, 1]) { try { q.allocate('current', n); return n; } catch { /* fewer */ } } return 0; };

  // ---- the build with every lane: the director is not refused, and the skim borrows
  {
    const q = loaded();
    ok('before the director installs, the flight layer has taken nothing: 54 of 64 are held (it was 62)', q.count === 54, q.count);
    const got = director(q);
    ok('so the director is given its nine (in candidate A they were refused on every load)', got === 9 && q.count === 63, { got, count: q.count });
    const cur = q.slots.get('current')!;
    const p = new SeaPoints(), before = q.count, asked = q.asked.length;
    const idx = [...p.use(q)];
    ok('the first time the skim is live it has eight points to ask through', idx.length === 8 && p.lent === 8 && p.own === 0 && p.from === 'current', p.state());
    ok('...all eight are the LAST eight of the current\'s nine; its first (Luma\'s) is never touched', idx.every((i) => i > cur.start && i < cur.start + cur.n) && !idx.includes(cur.start) && new Set(idx).size === 8, { idx, current: cur });
    ok('...and nothing was allocated for it: one point of the 64 is still free', q.count === before && q.asked.length === asked && 64 - q.count === 1);
    const again = [...p.use(q)];
    ok('a second live frame gives the same eight (nothing is claimed twice)', JSON.stringify(again) === JSON.stringify(idx) && q.asked.length === asked);
    ok('asking which points to use sets none of them (the questions are put in queueQueries, after the director\'s)', q.inputs.every((v) => v === 0));
    p.rest();
    ok('when she is not low nothing is asked through and nothing is said to be lent; low again, the same eight', p.state().points === 0 && p.state().lent === 0 && p.state().from === null && JSON.stringify([...p.use(q)]) === JSON.stringify(idx) && q.asked.length === asked);
  }
  // ---- with the fleet at five (an animal on a rail given none): the same loan, three free
  {
    const q = loaded(5); director(q);
    const p = new SeaPoints(); const idx = p.use(q);
    ok('with the fleet at five the current still has nine and the skim still borrows eight; three stay free', q.slots.get('current')!.n === 9 && idx.length === 8 && p.own === 0 && 64 - q.count === 3, { count: q.count, ...p.state() });
  }
  // ---- no current at all (a build without 02, as 18's own branch was): its own points, as it flew on 2026-12-21
  {
    const q = new Query();
    q.allocate('boatHull', 32); q.allocate('whale', 1); q.allocate('player', 1); q.allocate('dolphin', 1); q.allocate('wildlife', 8); q.allocate('bobber', 1); q.allocate('arcade', 5);
    const p = new SeaPoints(); const idx = [...p.use(q)];
    ok('with no current the skim takes ten of its own the first time it is live (the ten it was flown with on 18\'s branch), under its old name', idx.length === 10 && p.own === 10 && p.lent === 0 && q.slots.get('flight-skim')?.n === 10, p.state());
    ok('...and leaves room: four of the 64 are still free', 64 - q.count === 4, q.count);
    p.use(q); p.use(q);
    ok('...taken once only', q.asked.filter((a) => a.startsWith('flight-skim')).length === 1);
  }
  // ---- no current, and the table nearly full: never the last two
  {
    const q = loaded(); q.allocate('someone-else', 5); // 59 held, 5 free
    const p = new SeaPoints(); const idx = p.use(q);
    ok('with five free and nobody to borrow from it takes three and leaves two', idx.length === 3 && p.own === 3 && 64 - q.count === 2, { count: q.count, ...p.state() });
    const q2 = loaded(); q2.allocate('someone-else', 7); // 61 held, 3 free
    const p2 = new SeaPoints(); const idx2 = p2.use(q2);
    ok('with three free it would have one, which is no patch of sea: it takes none and asks through none, and she flies on the fleet\'s one height', idx2.length === 0 && p2.own === 0 && 64 - q2.count === 3, { count: q2.count, ...p2.state() });
  }
  // ---- a small current (the director was given fewer): the first is still left alone
  {
    const q = loaded(); q.allocate('someone-else', 4); // 58 held, 6 free
    const got = director(q); // six
    const cur = q.slots.get('current')!;
    const p = new SeaPoints(); const idx = [...p.use(q)];
    ok('a current of six lends its last five; the first is its own', got === 6 && p.lent === 5 && idx.length === 5 && !idx.includes(cur.start), { got, ...p.state() });
    const q2 = loaded(); q2.allocate('someone-else', 2); // 56 held, 8 free
    q2.allocate('current', 2); // a current of two, 6 free
    const p2 = new SeaPoints(); const idx2 = [...p2.use(q2)];
    ok('a current of two lends one, and the skim takes four of its own beside it (two left free): five points', p2.lent === 1 && p2.own === 4 && idx2.length === 5 && 64 - q2.count === 2, { count: q2.count, ...p2.state() });
  }
  // ---- no query at all
  {
    const p = new SeaPoints();
    ok('with no water query there are no points, and nothing throws', p.use(null).length === 0 && p.state().points === 0);
  }
  // ---- a frame, in the order the kernel runs it: the director asks, then the skim; an answer is read by its place
  {
    const q = loaded(); director(q);
    const cur = q.slots.get('current')!;
    const p = new SeaPoints();
    const ribbon = (i: number): [number, number] => [400 + i * 4, -300];           // the current's places, far from her
    const keel = (i: number): [number, number] => [20, 900 + i * 1.8];              // hers
    const frame = (live: boolean): void => {
      for (let i = 0; i < cur.n; i++) q.setPoint(cur.start + i, ...ribbon(i));      // the director's queueQueries (order 60)
      if (live) { const idx = p.use(q); idx.forEach((k, i) => q.setPoint(k, ...keel(i))); } // flight-sea's (order 70)
    };
    frame(true);
    const at = (i: number): [number, number] => [q.inputs[i * 4], q.inputs[i * 4 + 1]];
    const hers = [...Array(cur.n).keys()].filter((i) => at(cur.start + i)[0] === 20).length;
    ok('on a live frame eight of the nine questions are about the sea under her keel, and the first is still the current\'s own place', hers === 8 && at(cur.start)[0] === 400);
    frame(false);
    const its = [...Array(cur.n).keys()].filter((i) => at(cur.start + i)[1] === -300).length;
    ok('on the next frame she is not low all nine are the current\'s places again', its === 9);
  }
  // ---- the module itself (it needs the engine and is not imported here): nothing at load, and after the director
  {
    const here = dirname(fileURLToPath(import.meta.url));
    const src = readFileSync(join(here, '../../../src/arcade/flight/module.ts'), 'utf8');
    ok('flight/module.ts allocates no water-query point itself any more (only seaPoints.ts does, the first time the skim is live)', !/query\.allocate\(/.test(src) && /seaPts\.use\(query\)/.test(src));
    const order = Number((/id: 'flight-sea', order: (\d+)/.exec(src) || [])[1]);
    ok('its questions are put in a system that runs after the director\'s (order 60) and before the sound and the interface (96)', order > 60 && order < 96, order);
    ok('the numbers agree with the budget: eight asked through, the lender is "current", its first point kept', SEA_POINTS.want === 8 && SEA_POINTS.lender === 'current' && SEA_POINTS.keep === 1 && SEA_POINTS.spare === 2);
  }
}
done();
