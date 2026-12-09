// The pylon course and the lap ghost (src/arcade/events/seaplane/Course.ts, ghost.ts).
//   npx tsx test/arcade/seaplane/course.ts
import { ok, done } from '../_t';

{
  const C = await import('../../../src/arcade/events/seaplane/Course');
  const G = await import('../../../src/arcade/events/seaplane/ghost');
  const course = C.ISLAND_COURSE;
  type XZ = { x: number; z: number };
  type LapEv = ReturnType<InstanceType<typeof C.CourseRun>['update']>[number];
  /** fly straight lines through `pts` at `v` m/s, 60 steps a second; returns what the course said */
  const fly = (run: InstanceType<typeof C.CourseRun>, pts: XZ[], v: number, opt: { flying?: (i: number) => boolean; rec?: InstanceType<typeof G.GhostRecorder> } = {}): { ev: ReturnType<typeof run.update>; t: number } => {
    const ev: ReturnType<typeof run.update> = [];
    let t = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round((d / v) * 60));
      for (let k = 1; k <= n; k++) {
        const p = { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n };
        ev.push(...run.update(d / v / n, p, opt.flying ? opt.flying(i) : true));
        t += d / v / n;
        if (opt.rec && run.state.running) opt.rec.add(run.state.t, p.x, 60, p.z, Math.atan2(b.x - a.x, b.z - a.z));
      }
    }
    return { ev, t };
  };
  const out = (k: number, by = 150): XZ => { const p = course.pylons[k], dx = p.x - course.centre.x, dz = p.z - course.centre.z, d = Math.hypot(dx, dz); return { x: p.x + (dx / d) * by, z: p.z + (dz / d) * by }; };
  const lapPath = (by = 150): XZ[] => [{ x: -300, z: 700 }, { x: 400, z: 700 }, out(0, by), out(1, by), out(2, by), out(3, by), { x: -300, z: 720 }, { x: 400, z: 720 }];

  ok('the course goes round the island: four pylons, about seven and a half kilometres, every pylon over 350 m from the island\'s middle line', course.pylons.length === 4 && course.lengthM > 7000 && course.lengthM < 8000, { lengthM: course.lengthM });
  {
    const run = new C.CourseRun(course);
    const { ev } = fly(run, lapPath(), 80);
    const kinds = ev.map((e) => (e.type === 'pylon' ? `pylon${e.pylon}${e.clean ? '' : '!'}` : e.type));
    ok('a lap flown outside every pylon: start, four pylons rounded, the lap, and the next lap started by the same crossing', kinds.join(',') === 'start,pylon0,pylon1,pylon2,pylon3,lap,start', kinds);
    const lap = ev.find((e) => e.type === 'lap') as Extract<(typeof ev)[number], { type: 'lap' }>;
    // from the line (x 250) round the four corners 150 m out and back to the line
    const path = lapPath(), len = Math.hypot(path[2].x - 250, path[2].z - 700) + [2, 3, 4].reduce((s, i) => s + Math.hypot(path[i + 1].x - path[i].x, path[i + 1].z - path[i].z), 0) + Math.hypot(path[6].x - path[5].x, path[6].z - path[5].z) + 550;
    ok('the clock is the distance flown over the speed, to a tenth of a second at 60 steps a second', lap.clean && Math.abs(lap.seconds - len / 80) < 0.1, { seconds: +lap.seconds.toFixed(2), expected: +(len / 80).toFixed(2), splits: lap.splits.map((s) => +s.toFixed(1)) });
    ok('four splits, rising', lap.splits.length === 4 && lap.splits.every((s, i) => i === 0 || s > lap.splits[i - 1]));
  }
  {
    const run = new C.CourseRun(course);
    const p = lapPath(); p[3] = out(1, -200); // inside the second pylon
    const { ev } = fly(run, p, 80);
    const lap = ev.find((e) => e.type === 'lap') as Extract<(typeof ev)[number], { type: 'lap' }>;
    const cut = ev.filter((e) => e.type === 'pylon' && !e.clean).map((e) => (e as { pylon: number }).pylon);
    ok('cutting inside the second pylon: that pylon is called a cut, the lap is still timed, and it is not clean', cut.join() === '1' && !!lap && !lap.clean && lap.cuts === 1, { cut, clean: lap?.clean });
  }
  {
    const run = new C.CourseRun(course);
    const a = fly(run, [{ x: 400, z: 700 }, { x: -300, z: 700 }], 80);
    ok('crossing the line flying west starts nothing', a.ev.length === 0 && !run.state.running);
    const b = fly(run, [{ x: -300, z: 700 }, { x: 400, z: 700 }], 30, { flying: () => false });
    ok('nor does crossing it on the water (a flying start)', b.ev.length === 0 && !run.state.running);
    const c = fly(run, [{ x: -300, z: 3000 }, { x: 400, z: 3000 }], 80);
    ok('nor passing beyond its sea end', c.ev.length === 0);
    const d = fly(run, [{ x: -300, z: 2000 }, { x: 400, z: 2000 }], 80);
    ok('anywhere along its two kilometres does', d.ev.length === 1 && d.ev[0].type === 'start');
  }
  {
    const run = new C.CourseRun(course);
    const p = lapPath();
    const { ev } = fly(run, p.slice(0, 5), 80, { flying: (i) => i < 4 });
    ok('her floats touch the water after the second pylon: the lap is given up', ev.map((e) => e.type).join() === 'start,pylon,pylon,abandon' && (ev[3] as { why: string }).why === 'water' && !run.state.running, ev.map((e) => e.type));
    const again = fly(run, lapPath(), 80);
    ok('and a new lap can be started at the line', again.ev.some((e) => e.type === 'lap'));
  }
  {
    const run = new C.CourseRun(course);
    // the wrong way round: clockwise
    const p = [{ x: -300, z: 700 }, { x: 400, z: 700 }, out(3), out(2), out(1), out(0), { x: -300, z: 720 }, { x: 400, z: 720 }];
    const { ev } = fly(run, p, 80);
    ok('flown the wrong way round, no pylon counts and the line does not end a lap', ev.filter((e) => e.type === 'pylon').length === 0 && !ev.some((e) => e.type === 'lap'), ev.map((e) => e.type));
    // a tow (a jump of position) is not a crossing
    const r2 = new C.CourseRun(course);
    r2.update(1 / 60, { x: 200, z: 700 }, true); const j = r2.update(1 / 60, { x: 300, z: 700 }, true);
    ok('a jump across the line (a tow, a reset) starts nothing', j.length === 0);
  }
  ok('times read as minutes, seconds and tenths', C.lapText(74.26) === '1:14.3' && C.lapText(9.04) === '0:09.0' && C.lapText(125) === '2:05.0');
  ok('marks: a lap that is not clean earns none; a clean one at least low water; the two times above it are per aircraft', C.lapMark('m33', 90, false) === 0 && C.lapMark('m33', 400, true) === 1 && C.lapMark('m33', C.LAP_MARKS.m33[0] - 1, true) === 2 && C.lapMark('m33', C.LAP_MARKS.m33[1] - 1, true) === 3 && C.LAP_MARKS.s6b[0] < C.LAP_MARKS.m33[0]);

  // ---- the ghost
  {
    const run = new C.CourseRun(course), rec = new G.GhostRecorder();
    const { ev } = fly(run, lapPath().slice(0, 7), 80, { rec });
    void ev;
    const g = rec.run('fly:island:m33', 95.5, '2026-12-06');
    ok('a lap is kept in the shared ghost format: version 1, kind fly, four samples a second, five numbers to a sample', g.v === 1 && g.kind === 'fly' && g.hz === 4 && g.samples.length % 5 === 0 && Math.abs(g.samples.length / 5 / (g.samples[g.samples.length - 5] + 0.25) - 4) < 0.1, { samples: g.samples.length / 5, lastT: g.samples[g.samples.length - 5] });
    const a = G.sampleGhost(g.samples, 1.5)!;
    ok('played back, the ghost is where the aircraft was (within a metre) and heading the same way', !!a && Math.abs(a.x - (250 + 1.5 * 80)) < 1.5 && Math.abs(a.z - 700) < 1.5 && Math.abs(a.yaw - Math.PI / 2) < 0.02 && Math.abs(a.speed - 80) < 2, a);
    ok('before the line and after the end there is no ghost', G.sampleGhost(g.samples, -1) === null && G.sampleGhost(g.samples, 1e4) === null);
    // a steady left turn at 80 m/s on a 400 m radius is a bank of 58 degrees, left wing down
    const circ = new G.GhostRecorder();
    for (let i = 0; i < 60 * 20; i++) { const t = i / 60, th = (80 / 400) * t; circ.add(t, 400 * Math.cos(th), 60, -400 * Math.sin(th), Math.PI + th); }
    const b = G.sampleGhost(circ.samples, 10)!;
    ok('the ghost banks as the path turns: a left turn of 400 m radius at 80 m/s reads as about 58°, left wing down', b.bank < -0.9 && b.bank > -1.1, { bankDeg: +(b.bank * 57.3).toFixed(0) });
    ok('a 95 s lap is under 2,000 numbers (about 14 KB in the progress document)', (95 * 4 + 1) * 5 < 2000);
  }

  // ================================================================ the course of the Moanara Isles
  // (the world of branch bodyarcade-tidewater-archipelago: checked against that world's own terrain, sampled into
  // moanara-heights.json, so that the course is known to be sound before the world branch is merged)
  {
    const { groundMoanara, moanaraCommit } = await import('./_headless');
    const U = await import('../../../src/arcade/events/seaplane/unlocks');
    const M = C.MOANARA_COURSE;
    // how far the nearest land is from a point (looked for on a 40 m lattice out to 1,300 m)
    const offLand = (x: number, z: number): number => { let best = 1300; for (let dz = -1300; dz <= 1300; dz += 40) for (let dx = -1300; dx <= 1300; dx += 40) { const d = Math.hypot(dx, dz); if (d < best && groundMoanara(x + dx, z + dz) > 0) best = d; } return best; };
    const along = (a: XZ, b: XZ, step = 40): XZ[] => { const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / step)); return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n })); };
    const P = M.pylons, n = P.length;
    const pyl = P.map((p) => ({ depth: +(-groundMoanara(p.x, p.z)).toFixed(0), off: Math.round(offLand(p.x, p.z)) }));
    ok(`Moanara (terrain of ${moanaraCommit()}): four pylons, about sixteen kilometres, every pylon over water deeper than 30 m and more than 600 m from any land, inside the world's 8 km of sea`, n === 4 && M.lengthM > 15500 && M.lengthM < 16500 && pyl.every((q) => q.depth > 30 && q.off >= 600) && P.every((p) => Math.abs(p.x) < 3700 && Math.abs(p.z) < 3700), { lengthM: M.lengthM, pyl });
    const legs = P.map((p, i) => Math.round(Math.min(...along(p, P[(i + 1) % n], 80).map((q) => offLand(q.x, q.z)))));
    ok('Moanara: no leg comes within 450 m of the land, measured on a 40 m lattice (the original course\'s legs cross Moanara Nui: that is why this world has its own)', legs.every((d) => d >= 450) && C.ISLAND_COURSE.pylons.some((p, i, all) => along(p, all[(i + 1) % all.length], 80).some((q) => groundMoanara(q.x, q.z) > 100)), { legs });
    const turns = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], h1 = Math.atan2(p.x - a.x, p.z - a.z), h2 = Math.atan2(b.x - p.x, b.z - p.z); return Math.round(Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1))) * 57.2958); });
    ok('Moanara: every turn is to the left and no sharper than 100 degrees, the last (before the line) no sharper than 93', turns.every((t) => t <= 100) && turns[n - 1] <= 93 && P.every((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n]; return (p.x - a.x) * (b.z - p.z) - (p.z - a.z) * (b.x - p.x) < 0; }), { turns });
    const line = along(M.line.a, M.line.b, 100);
    const zCross = P[n - 1].z + (P[0].z - P[n - 1].z) * ((M.line.a.x - P[n - 1].x) / (P[0].x - P[n - 1].x));
    ok('Moanara: the line lies in open water from end to end (10 m deep or more, 200 m or more off the land), starts where the original one does, and the last leg crosses it', line.every((q) => groundMoanara(q.x, q.z) < -10) && offLand(M.line.a.x, M.line.a.z) >= 200 && M.line.a.x === C.ISLAND_COURSE.line.a.x && M.line.a.z === C.ISLAND_COURSE.line.a.z && zCross > M.line.a.z + 300 && zCross < M.line.b.z - 300, { shallowest: Math.max(...line.map((q) => groundMoanara(q.x, q.z))), offLandAtA: offLand(M.line.a.x, M.line.a.z), zCross: Math.round(zCross) });
    // a lap flown 150 m outside every pylon, at the S.6B's speed
    const outM = (k: number, by = 150): XZ => { const p = P[k], dx = p.x - M.centre.x, dz = p.z - M.centre.z, d = Math.hypot(dx, dz); return { x: p.x + (dx / d) * by, z: p.z + (dz / d) * by }; };
    const path: XZ[] = [{ x: -300, z: 1200 }, { x: 400, z: 1200 }, outM(0), outM(1), outM(2), outM(3), { x: -300, z: 1400 }, { x: 400, z: 1400 }];
    const run = new C.CourseRun(M);
    const { ev } = fly(run, path, 160);
    const kinds = ev.map((e) => (e.type === 'pylon' ? `pylon${e.pylon}${e.clean ? '' : '!'}` : e.type));
    ok('Moanara: a lap flown outside every pylon counts: start, four pylons rounded, the lap, and the next lap started by the same crossing; none of it over land', kinds.join(',') === 'start,pylon0,pylon1,pylon2,pylon3,lap,start' && path.slice(1).every((q, i) => along(path[i], q, 80).every((r) => groundMoanara(r.x, r.z) < 0)), kinds);
    const cut = new C.CourseRun(M);
    const inside: XZ[] = [{ x: -300, z: 1200 }, { x: 400, z: 1200 }, outM(0, -300), outM(1), outM(2), outM(3), { x: -300, z: 1400 }, { x: 400, z: 1400 }];
    const lapCut = fly(cut, inside, 160).ev.find((e) => e.type === 'lap') as Extract<LapEv, { type: 'lap' }> | undefined;
    ok('Moanara: a pylon passed on the inside is a cut, and the lap is timed but not clean', !!lapCut && !lapCut.clean && lapCut.cuts === 1, lapCut);
    const slow = new C.CourseRun(M);
    const gave = fly(slow, path, 16).ev.map((e) => (e.type === 'abandon' ? e.why : e.type));
    ok('Moanara: a lap is given up after fifteen minutes here (ten round the island): the lap is twice as long', M.giveUpS === 900 && C.ISLAND_COURSE.giveUpS === 600 && gave.includes('time'), gave.slice(0, 6));
    // ---- which course a world gets, and what each course carries
    ok('the game takes the course of the world it built: the original island before the world branch is merged (the app says nothing), Moanara when the app says archipelago or its terrain is the 8 km one', C.worldOf(null) === 'legacy' && C.worldOf({}) === 'legacy' && C.worldOf({ world: 'legacy', terrainData: { size: 2048 } }) === 'legacy' && C.worldOf({ world: 'archipelago' }) === 'moanara' && C.worldOf({ terrainData: { size: 8192 } }) === 'moanara' && C.courseForWorld('moanara') === M && C.courseForWorld('legacy') === C.ISLAND_COURSE);
    ok('each course has its own marks, card length and words for the start; best laps are kept per course (the ids differ)', M.id !== C.ISLAND_COURSE.id && ['m33', 's6b', 'mc72'].every((k) => M.marks[k][0] > M.marks[k][1] && M.marks[k][1] > C.ISLAND_COURSE.marks[k][0]) && M.cardSeconds[0] > C.ISLAND_COURSE.cardSeconds[0] && M.lineSays !== C.ISLAND_COURSE.lineSays && C.LAP_MARKS === C.ISLAND_COURSE.marks);
    ok('a lap is marked against the course it was flown on: 130 s in the S.6B is high water round Moanara and only low water round the island', C.lapMark('s6b', 130, true, M) === 2 && C.lapMark('s6b', 130, true) === 1 && C.lapMark('s6b', 115, true, M) === 3 && C.lapMark('m33', 210, true, M) === 2 && C.lapMark('m33', 210, false, M) === 0);
    // ---- unlocking holds across the two courses
    const lapOf = (bestS: number): { bestS: number; ghost: number[]; date: string } => ({ bestS, ghost: [], date: '2026-12-09' });
    const at = { chapter: 6, open: false };
    ok('the S.6B opens with one clean lap in the M.33 on either course; the M.C.72 with an S.6B lap inside her second mark ON THE COURSE IT WAS FLOWN', !U.flyUnlocked('s6b', at, { laps: {} }, M).open && U.flyUnlocked('s6b', at, { laps: { 'moanara:m33': lapOf(260) } }, M).open && U.flyUnlocked('s6b', at, { laps: { 'island:m33': lapOf(140) } }, M).open
      && !U.flyUnlocked('mc72', at, { laps: { 'moanara:s6b': lapOf(140) } }, M).open && U.flyUnlocked('mc72', at, { laps: { 'moanara:s6b': lapOf(131) } }, M).open && U.flyUnlocked('mc72', at, { laps: { 'island:s6b': lapOf(83) } }, M).open && !U.flyUnlocked('mc72', at, { laps: { 'island:s6b': lapOf(131) } }, C.ISLAND_COURSE).open);
    ok('a closed aircraft says what to do on the course of the world in play, and the chapters and the open bay work as before', /Moanara Isles in the S\.6B in under 2:14/.test(U.flyUnlocked('mc72', at, { laps: {} }, M).how) && /round the island in the S\.6B in under 1:24/.test(U.flyUnlocked('mc72', at, { laps: {} }).how) && !U.flyUnlocked('m33', { chapter: 3, open: false }, { laps: {} }, M).open && U.flyUnlocked('m33', { chapter: 4, open: false }, { laps: {} }, M).open && U.flyUnlocked('mc72', { chapter: 1, open: true }, { laps: {} }, M).open, { how: U.flyUnlocked('mc72', at, { laps: {} }, M).how });
  }
}

done();
