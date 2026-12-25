// The current's soundings of the sea (src/arcade/director/soundings.ts): it takes what water-query
// points there are (nine, or as few as one), shares them in time, and still knows where the water
// stands along the light and under Luma. In a build with every lane only two of the engine's 64
// points are left when the director installs: asking for nine or nothing got nothing.
//   npx tsx test/arcade/current/soundings.ts
import { ok, done } from '../_t';
import { Soundings, SOUNDING_SIZES, type QueryLike } from '../../../src/arcade/director/soundings';

/** a sea that stands up to a metre either way, moving: a long swell and a shorter chop (as Tidewater's default sea does, 0.4 to 1 m) */
const seaAt = (x: number, z: number, t: number): number => 0.7 * Math.sin(x / 38 + z / 51 + t * 0.9) + 0.25 * Math.sin(x / 9 - z / 13 + t * 2.1);

/** Tidewater's water query as the director meets it: 64 points, throws when they are spent, answers
 *  every `lag` frames for the points as they stood when it was asked, and says where those were. */
function query(used: number, lag = 3): QueryLike & { count: number; frame(t: number): void; allocations: string[] } {
  const MAX = 64;
  const q = {
    count: used, cpu: new Float32Array(MAX * 4), cpuValid: false, resultInputs: new Float32Array(MAX * 4), version: 0,
    inputs: new Float32Array(MAX * 4), allocations: [] as string[],
    pending: null as { at: number; inputs: Float32Array; t: number } | null, n: 0,
    allocate(name: string, n: number): number { if (q.count + n > MAX) throw new Error('WaterQuery: out of slots'); const start = q.count; q.count += n; q.allocations.push(`${name}:${n}`); return start; },
    setPoint(i: number, x: number, z: number): void { q.inputs[i * 4] = x; q.inputs[i * 4 + 1] = z; },
    frame(t: number): void {
      q.n++;
      if (q.pending && q.n - q.pending.at >= lag) {
        const p = q.pending;
        for (let i = 0; i < MAX; i++) q.cpu[i * 4] = seaAt(p.inputs[i * 4], p.inputs[i * 4 + 1], p.t);
        q.resultInputs.set(p.inputs); q.cpuValid = true; q.version++; q.pending = null;
      }
      if (!q.pending) q.pending = { at: q.n, inputs: q.inputs.slice(), t };
    },
  };
  return q as never;
}

/** a swimmer going down the bay at 5 m/s with Luma nine metres ahead; eight places wanted along the way, as the director asks */
function swim(used: number, seconds: number, lag = 3): { s: Soundings; q: ReturnType<typeof query>; worst: number; mean: number; lumaWorst: number; none: number; read: number } {
  const q = query(used, lag), s = new Soundings();
  s.claim(q);
  let worst = 0, sum = 0, read = 0, none = 0, lumaWorst = 0;
  for (let f = 0; f < seconds * 60; f++) {
    const t = f / 60, px = 20 + t * 1.2, pz = 60 + t * 5;
    const luma = { x: px + 2, z: pz + 9 };
    const pts = Array.from({ length: 8 }, (_, j) => ({ x: px + (6 + j * 15) * 0.23, z: pz + (6 + j * 15) * 0.97 }));
    s.take(q);
    s.want(luma, pts);
    s.issue(q);
    q.frame(t);
    if (t < 1.5) continue;   // (the first second and a half: the soundings are still being gathered)
    // every mote of the light, four metres apart for 110 m, as the ribbon draws them
    for (let m = 6; m <= 110; m += 4) {
      const x = px + m * 0.23, z = pz + m * 0.97, h = s.at(x, z);
      if (h === null) { none++; continue; }
      const e = Math.abs(h - seaAt(x, z, t));
      worst = Math.max(worst, e); sum += e; read++;
    }
    if (s.lumaH !== null) lumaWorst = Math.max(lumaWorst, Math.abs(s.lumaH - seaAt(luma.x, luma.z, t)));
  }
  return { s, q, worst, mean: read ? sum / read : 0, lumaWorst, none, read };
}
const r2 = (v: number): number => Math.round(v * 100) / 100;

// ------------------------------------------------------------------ taking what there is
{
  const free = (used: number): number => { const s = new Soundings(); return s.claim(query(used)); };
  ok('with the whole query to itself the director takes nine points', free(35) === 9);
  ok('with six left it takes six, with four four, with three three, with two two, with one one', free(58) === 6 && free(60) === 4 && free(61) === 3 && free(62) === 2 && free(63) === 1, [free(58), free(60), free(61), free(62), free(63)]);
  ok('with five left it takes four (it never takes a size it did not ask for)', free(59) === 4 && SOUNDING_SIZES.join() === '9,6,4,3,2,1');
  const full = new Soundings(), fq = query(64);
  ok('with none left it has none, nothing is thrown, and it says the sea is not known anywhere', full.claim(fq) === 0 && full.at(0, 0) === null && (() => { full.want({ x: 1, z: 1 }, [{ x: 2, z: 2 }]); full.issue(fq); return full.take(fq) === false; })());
  ok('with no query at all, the same', new Soundings().claim(null) === 0);
  const twice = new Soundings(), tq = query(35);
  twice.claim(tq); twice.claim(tq);
  ok('it asks once', tq.allocations.join() === 'current:9', tq.allocations);
}

// ------------------------------------------------------------------ in a build with every lane: two points left (10 First Light, 2026-12-25)
{
  const was = (() => { const q = query(62); try { q.allocate('current', 9); return 'given'; } catch { return 'refused'; } })();
  ok('(as it was: nine asked for with 62 of 64 taken is refused, and the light rode at the mean level of the sea)', was === 'refused');
  const r = swim(62, 30);
  ok('now two are taken, and nothing is thrown', r.s.slots === 2 && r.q.allocations.join() === 'current:2');
  ok('with those two, every mote of the light for 110 m ahead has a sounding near it once a second and a half has gone by', r.none === 0 && r.read > 40000, { none: r.none, read: r.read });
  ok('the light lies within 30 cm of the sea on average and never a metre from it (riding at the mean level it was up to 0.95 m out, 0.47 on average, in this sea)', r.mean < 0.3 && r.worst < 1, { mean: r2(r.mean), worst: r2(r.worst) });
  ok('Luma has a point of her own: the sea under her is known to within 25 cm', r.lumaWorst < 0.25, { lumaWorst: r2(r.lumaWorst) });
  // the mean-level alternative, measured on the same sea, for the comparison in the line above
  let w = 0, sum = 0, n = 0;
  for (let f = 90; f < 1800; f++) { const t = f / 60, px = 20 + t * 1.2, pz = 60 + t * 5; for (let m = 6; m <= 110; m += 4) { const e = Math.abs(seaAt(px + m * 0.23, pz + m * 0.97, t)); w = Math.max(w, e); sum += e; n++; } }
  ok('(the same sea with no soundings: the mean level is 0.47 m out on average and 0.95 at worst)', Math.abs(sum / n - 0.47) < 0.05 && w > 0.9, { mean: r2(sum / n), worst: r2(w) });
}

// ------------------------------------------------------------------ more points are better, one is still something
{
  const nine = swim(35, 30), six = swim(58, 30), one = swim(63, 30);
  ok('with nine points the light is closer still to the sea than with two', nine.s.slots === 9 && nine.mean < swim(62, 30).mean && nine.mean < 0.15, { nine: r2(nine.mean), six: r2(six.mean), two: r2(swim(62, 30).mean), one: r2(one.mean) });
  ok('with one, Luma and the light take turns: both are still better than the mean level', one.s.slots === 1 && one.mean < 0.47 && one.lumaWorst < 0.6 && one.read > 0, { mean: r2(one.mean), luma: r2(one.lumaWorst), none: one.none });
  // a slow query (an answer every eight frames, as on a loaded machine)
  const slow = swim(62, 30, 8);
  ok('with the query answering only every eighth frame (a loaded machine) two points still keep the light under 45 cm from the sea on average', slow.mean < 0.45 && slow.worst < 1.3, { mean: r2(slow.mean), worst: r2(slow.worst), none: slow.none });
}

// ------------------------------------------------------------------ what it keeps, and forgets
{
  const q = query(62), s = new Soundings();
  s.claim(q);
  for (let f = 0; f < 120; f++) { s.take(q); s.want({ x: 0, z: 0 }, [{ x: 10, z: 0 }, { x: 20, z: 0 }]); s.issue(q); q.frame(f / 60); }
  const st = s.state();
  ok('it says how many points it holds and how many soundings are in hand, and keeps no more than forty', st.slots === 2 && st.soundings > 0 && st.soundings <= 40 && st.answers > 20 && st.luma !== null, st);
  ok('it knows nothing of the sea far from anywhere it has asked', s.at(500, 500) === null && s.at(10, 0) !== null);
  // Luma is not about (the free camera is out): both points go to the light
  for (let f = 0; f < 60; f++) { s.take(q); s.want(null, [{ x: 10, z: 0 }, { x: 20, z: 0 }]); s.issue(q); q.frame(2 + f / 60); }
  ok('with Luma not about, her point goes to the light too', s.at(20, 0) !== null);
  // a damaged answer is not kept
  const bad = query(62), b = new Soundings();
  b.claim(bad);
  b.want({ x: 5, z: 5 }, [{ x: 9, z: 9 }]); b.issue(bad);
  bad.cpuValid = true; bad.version = 7; bad.cpu.fill(Number.NaN); bad.resultInputs!.fill(5);
  ok('an answer that is not a number is not taken for a height', b.take(bad) === true && b.at(5, 5) === null && b.lumaH === null);
}
done();
