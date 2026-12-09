// A rival in the making (09 Playtest Lab): swim every timed passage the build has, one after
// another, as fast as this body goes, by the shortest way. The harness cuts each passage out of
// the run's record as a ghost in 02 The Current's format (ghosts.json); tools/playtest/rivals.mjs
// plays this at five skills and turns the pile into a ladder for every route.
//
//   node tools/playtest/play.mjs tidewater --policy=tw-rival --inject --persona=skill:3
//
// The places and passages are read from the game itself (the kernel's places registry and the
// passage definitions), so a world that moves a place moves the route. Order: to the pier; out to
// the wall; the colonnade run; home to the pier; and round the point to the lighthouse when the
// build has that place within reach.
export default {
  name: 'tw-rival',
  describe: 'Swim each timed passage (pier to wreck, wreck to temple, temple to pier, and pier to lighthouse where it exists) at this body\'s pace. Each completed passage is kept as a ghost.',
  seconds: 420,
  flags: 'noCurrent',
  state: ['passage'],
  goal: { order: ['pier', 'wreck', 'temple', 'pier', 'lighthouse'], legTimeoutS: 110, farthestM: 700 },
  policy: function (s, t, mem, goal) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const W = window.__ARCADE;
    if (!W) return { tag: 'no arcade layer', done: true };
    if (s.body && s.body.source !== 'none' && !s.body.calibrated) return { tag: 'standing start' };
    if (mem.r === undefined) {
      let places = {}; try { for (const p of W.kernel.registry.places.list()) places[p.id] = { x: p.x, y: p.y ?? 0, z: p.z, r: p.radius ?? 10, name: p.name }; } catch { /* no registry */ }
      const route = goal.order.filter((id) => places[id]).filter((id, i, a) => i === 0 || Math.hypot(places[id].x - places[a[i - 1]].x, places[id].z - places[a[i - 1]].z) <= goal.farthestM);
      mem.r = { places, route, i: 0, legAt: t, done: [], skipped: [], t0: t };
      return { tag: 'setting off', note: `route: ${route.join(' → ') || 'no places in this build'}` };
    }
    const R = mem.r;
    if (!R.route.length) return { tag: 'no route', done: true };
    if (R.i >= R.route.length) { const first = !R.said; R.said = true; return { tag: 'done', done: true, note: first ? `swam ${R.done.length} legs in ${(t - R.t0).toFixed(0)} s${R.skipped.length ? `; gave up on ${R.skipped.join(', ')}` : ''}` : undefined }; }
    const id = R.route[R.i], p = R.places[id];
    const depthWanted = clamp(-p.y, 1, 16);
    const d = Math.hypot(p.x - s.x, p.z - s.z), depth = -s.y;
    // arrived: inside the place's own radius (in three dimensions, as the game counts it)
    if (Math.hypot(p.x - s.x, (p.y ?? 0) - s.y, p.z - s.z) < p.r * 0.8) { R.done.push(id); R.i++; R.legAt = t; return { tag: `at ${id}`, note: `reached ${p.name || id} after ${(t - R.t0).toFixed(1)} s` }; }
    if (t - R.legAt > goal.legTimeoutS) { R.skipped.push(id); R.i++; R.legAt = t; return { tag: `gave up on ${id}` }; }
    let e = Math.atan2(p.x - s.x, p.z - s.z) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
    let wantPitch = clamp((depthWanted - depth) * (d < 25 ? 0.2 : 0.12), -0.6, 0.6);
    if (d > 40 && depthWanted > 4) wantPitch = clamp((2.5 - depth) * 0.2, -0.4, 0.4); // travel near the surface, go down at the end
    if (s.depthHere != null && s.depthHere - depth < 1.6 && wantPitch > 0) wantPitch = -0.1;
    return { tag: `to ${id}`, pose: { leanX: clamp((s.steer ?? 1) * e * 20, -12, 12), leanY: clamp((wantPitch - s.pitch) * 25, -8, 10) }, kick: { hz: 1.2, amp: 0.25 } };
  },
  score({ mem, ghosts }) {
    const R = mem.r || {}, G = (ghosts || []).filter((g) => g.on.startsWith('passage:'));
    return { route: (R.route || []).join(' → '), 'legs swum': (R.done || []).length, 'gave up on': (R.skipped || []).join(', ') || 'none', passages: G.map((g) => `${g.on.slice(8)} ${g.number} s`).join(', ') || 'none',
      verdict: G.length >= 3 ? `PASS: ${G.length} passages timed and kept as ghosts` : `FAIL: only ${G.length} passages were timed` };
  },
};
