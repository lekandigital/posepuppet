// The racer: a cold start raced (Tidewater 19, 2026-12-25). NOT a policy itself (as deep-personas.mjs is not).
//
// 19's solid volumes are built a little a frame after the page starts; until a structure's volume is there its
// category's height field stands in for it as a block (an arch shut, nothing to swim under). 08's routes wait for
// `deep.ready` before they swim. This one does not: from wherever the page puts the dolphin (the spawn, or one of 08's
// named starts beside the stone) it leaves AT ONCE on the burst (Shift held from the first look, by real keys) and
// goes straight for the opening, through it at the burst's pace, and out:
//   arch    the drowned bridge's middle arch
//   slab    the roof stone on its four columns, between the colonnade and the temple
//   stack   the sea stack at the surface, held six seconds (the stone that stands out of the water)
// It says, for each: whether the opening was threaded (the body inside it, under its roof), how high it was carried
// inside its plan (a block lifts it over the top), how many of the volumes were built when it was 30 m and 10 m off
// and when it was in the opening, how near it came to a structure that had no volume yet, and the least water
// between the body and stone. A miss (the opening never entered, with no block met) is a SKIP, never a pass.
// G.burnMs: milliseconds the page is kept busy at every look of the racer (thirty a second): a page that draws slowly.
//
// racerFor(goal) returns the policy function (self-contained source: the harness sends it to the page as text).

const R = { leanX: 40, leanY: 40, crouch: 2, tall: 2, armsOut: 2.5, armsUp: 2.5, handsFwd: 2.5, yaw: 90, stepX: 0.8 };
export const KEYS = { seed: 1, rates: R };

/** The player. G = goal. Runs in the page; must not close over anything. */
const RACER = function (s, t, mem, G) {
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const A = s.arcade;
  if (!A) return { tag: 'no arcade layer', done: true };
  const D = A.deep;
  if (!D) { mem.said = mem.said || {}; mem.said.none = 'the build has no underwater layer (deep=off, or not a merge with game/19-underwater)'; return { tag: 'no underwater layer', done: true }; }
  const now = typeof performance !== 'undefined' ? performance.now() : 0;
  if (mem.i === undefined) {
    Object.assign(mem, {
      i: 0, t0: t, legAt: t, legs: [], seq: 0, leapt: 0, said: {}, threads: {}, tops: {}, marks: {}, blocked: [], minStone: 99, minBodyBed: 99,
      touches0: D.touches || 0, pushes0: D.pushes || 0, atBlockS: 0, nearBlockS: 0, leastUnbuilt: 999, lastT: t, yawPrev: s.yaw, lastNow: now, frameMsMax: 0, lookMsSum: 0, looks: 0, fpsMin: 999, fpsSum: 0, fpsN: 0,
      first: { ready: !!D.ready, built: D.built ?? null, of: D.of ?? null, readyS: D.readyS ?? null, nearUnbuilt: D.nearUnbuilt ?? null, x: +s.x.toFixed(1), y: +s.y.toFixed(1), z: +s.z.toFixed(1), speed: +s.speed.toFixed(1) },
    });
  }
  // a page that draws slowly: kept busy at every look
  if (G.burnMs && typeof performance !== 'undefined') { const b0 = performance.now(); while (performance.now() - b0 < G.burnMs) { /* busy */ } }
  if (!mem.map) mem.map = A.bayMap || (typeof window !== 'undefined' && window.__ARCADE && window.__ARCADE.state ? window.__ARCADE.state(['bayMap']).bayMap : null) || null;
  const M = mem.map;
  if (!M) { mem.said.none = 'the build publishes no bayMap: it is not a merge with game/08-bay'; return { tag: 'no bay layer in this build', done: true }; }
  const S = M.sites || {};
  for (const e of A.bus || []) { if (e.seq <= mem.seq) continue; mem.seq = e.seq; if (e.type === 'air:start' && !e.data.hop) mem.leapt++; }

  // ---- the race, laid once from where the dolphin is put
  if (!mem.route) {
    const legs = [];
    const want = [G.route];
    let cx = s.x, cz = s.z;
    for (const w of want) {
      if (w === 'arch' && S.bridge) {
        const B = S.bridge, fx = Math.sin(B.psi), fz = Math.cos(B.psi), mid = (B.floor + B.crown) / 2;
        const along = (cx - B.x) * fx + (cz - B.z) * fz, side = along >= 0 ? 1 : -1, off = Math.abs((cx - B.x) * fz - (cz - B.z) * fx);
        // (from far off or from the side: first onto the line through the arch, forty metres out, so that it is met end on)
        if (Math.abs(along) > 48 || off > 8) legs.push({ tag: 'onto the line of the arch', x: B.x + side * fx * 40, z: B.z + side * fz * 40, y: Math.max(mid, -6), r: 7, limit: 120, site: 'bridge', far: true });
        legs.push({ tag: 'to the arch', x: B.x + side * fx * 18, z: B.z + side * fz * 18, y: mid, r: 4.5, limit: 90, site: 'bridge' });
        legs.push({ tag: 'through the arch', x: B.x - side * fx * 1.5, z: B.z - side * fz * 1.5, y: mid, r: 2.4, limit: 25, site: 'bridge', thread: true });
        legs.push({ tag: 'out of the arch', x: B.x - side * fx * 14, z: B.z - side * fz * 14, y: mid, r: 4.5, limit: 25, site: 'bridge' });
        cx = B.x - side * fx * 14; cz = B.z - side * fz * 14;
      }
      if (w === 'slab' && S.roof) {
        const Rf = S.roof, mid = (Rf.bed + Rf.under) / 2;
        // (from far off or from the side: first to the head of the colonnade, so that the roof stone is met along the aisle)
        if (Math.abs(cz - (Rf.z - 44)) > 6 || Math.abs(cx - Rf.x) > 6) legs.push({ tag: 'to the head of the colonnade', x: Rf.x, z: Rf.z - 44, y: -4, r: 6, limit: 120, site: 'roof', far: true });
        legs.push({ tag: 'down the colonnade', x: Rf.x, z: Rf.z - 22, y: Math.max(mid, -12), r: 3.5, limit: 90, site: 'roof' });
        legs.push({ tag: 'under the roof stone', x: Rf.x, z: Rf.z + 0.5, y: mid, r: 2.0, limit: 25, site: 'roof', thread: true });
        legs.push({ tag: 'up and away from under it', x: Rf.x - 16, z: Rf.z + 1, y: Math.max(mid + 8, -8), r: 5, limit: 30, site: 'roof' });
        cx = Rf.x - 16; cz = Rf.z + 1;
      }
      if (w === 'stack' && S.stack) {
        const St = S.stack, d = Math.hypot(St.x - cx, St.z - cz) || 1;
        legs.push({ tag: 'line up on the stack', x: St.x - ((St.x - cx) / d) * 26, z: St.z - ((St.z - cz) / d) * 26, y: -1.4, r: 6, limit: 120, site: 'stack' });
        legs.push({ tag: 'straight at the stack', x: St.x, z: St.z, y: -1.4, r: 0.1, press: G.seconds || 6, site: 'stack' });
        cx = St.x; cz = St.z;
      }
    }
    mem.route = legs; mem.want = want.filter((w) => (w === 'arch' ? S.bridge : w === 'slab' ? S.roof : S.stack));
    if (!legs.length) { mem.said.none = `this world has no '${G.route}' (its site found no bed)`; return { tag: 'nothing to race to', done: true }; }
  }

  // (2026-12-25) In a captured run on a machine that presents no canvas (the box), Astra's frame is given the harness's
  // frame mirror as its scene, once: without it the film is the interface over a black bay (every captured play of
  // this day's queue 3 was). As 08's swimmer, 04's mirrorToAstra and 02's cur-frame do. Nothing of the game changes.
  if (typeof window !== 'undefined' && !mem.sceneAsked && window.__FLY_MIRROR && !window.__FLY_MIRROR.toAstra && window.__GLASS && window.__GLASS.astra && typeof window.__GLASS.astra.remount === 'function') {
    const m = document.querySelector('#fly-mirror');
    if (m) { mem.sceneAsked = true; window.__FLY_MIRROR.toAstra = true; try { Promise.resolve(window.__GLASS.astra.remount(m)).catch(() => {}); } catch (e) { /* the film is then the interface over black, as before */ } }
  }
  // ---- what this look shows
  const dl = Math.min(0.25, Math.max(0, t - mem.lastT)); mem.lastT = t;
  if (now && mem.lastNow) { const ms = now - mem.lastNow; mem.looks++; mem.lookMsSum += ms; if (ms > mem.frameMsMax) mem.frameMsMax = ms; }
  mem.lastNow = typeof performance !== 'undefined' ? performance.now() : 0;
  if (typeof s.gfps === 'number' && s.gfps > 0) { mem.fpsMin = Math.min(mem.fpsMin, s.gfps); mem.fpsSum += s.gfps; mem.fpsN++; }
  if (!D.ready && typeof D.nearUnbuilt === 'number') { mem.leastUnbuilt = Math.min(mem.leastUnbuilt, D.nearUnbuilt); if (D.nearUnbuilt <= 0) mem.atBlockS += dl; if (D.nearUnbuilt < 5) mem.nearBlockS += dl; }
  if (D.ready && mem.readyAt === undefined) { mem.readyAt = +(t - mem.t0).toFixed(2); }
  mem.readyS = D.readyS ?? null; mem.buildMs = D.buildMs ?? null; mem.sliceMs = D.sliceMs ?? null;
  if (typeof D.stone === 'number') mem.minStone = Math.min(mem.minStone, D.stone);
  if (typeof D.bodyBed === 'number') mem.minBodyBed = Math.min(mem.minBodyBed, D.bodyBed);
  if (D.min) mem.cum = D.min;
  mem.touches = (D.touches || 0) - mem.touches0; mem.pushes = (D.pushes || 0) - mem.pushes0; mem.worstPen = D.worstPen || 0; mem.arcRefused = D.arcRefused ?? null;
  // (how high it was carried inside an opening's plan counts on the way IN: the leg to it and the leg through it)
  const onWayIn = (site) => { const L = mem.route[mem.i]; return !!L && L.site === site && !L.far && !/^out|^up/.test(L.tag); };
  // each structure: what was built when the dolphin was 30 m and 10 m from it, and when it was in its opening
  const mark = (name, x, z, inside) => {
    const d = Math.hypot(s.x - x, s.z - z), K = mem.marks[name] || (mem.marks[name] = {});
    const at = () => ({ t: +(t - mem.t0).toFixed(2), built: D.built ?? null, of: D.of ?? null, ready: !!D.ready, nearUnbuilt: D.nearUnbuilt ?? null, speed: +s.speed.toFixed(2), depth: +(-s.y).toFixed(1) });
    if (d < 30 && !K.m30) K.m30 = at();
    if (d < 10 && !K.m10) K.m10 = at();
    if (inside && !K.inside) K.inside = at();
    if (d < 10) K.fastest = Math.max(K.fastest || 0, s.speed);
  };
  if (S.bridge) {
    const B = S.bridge, d = Math.hypot(s.x - B.x, s.z - B.z);
    const inside = d < 2.6 && s.y > B.floor && s.y < B.crown - 0.2;
    if (inside) mem.threads.bridge = (mem.threads.bridge || 0) + 1;
    if (d < 1.8 && onWayIn('bridge')) mem.tops.bridge = Math.max(mem.tops.bridge ?? -999, s.y - B.floor);
    mark('bridge', B.x, B.z, inside);
  }
  if (S.roof) {
    const Rf = S.roof, d = Math.hypot(s.x - Rf.x, s.z - Rf.z);
    const inside = d < 2.6 && s.y > Rf.bed && s.y < Rf.under - 0.2;
    if (inside) mem.threads.roof = (mem.threads.roof || 0) + 1;
    if (d < 2.2 && onWayIn('roof')) mem.tops.roof = Math.max(mem.tops.roof ?? -999, s.y - Rf.bed);
    mark('roof', Rf.x, Rf.z, inside);
  }
  if (S.stack) mark('stack', S.stack.x, S.stack.z, D.touching && Math.hypot(s.x - S.stack.x, s.z - S.stack.z) < 14);

  const leg = mem.route[mem.i];
  if (!leg) { if (!mem.said.done) mem.said.done = `raced in ${(t - mem.t0).toFixed(1)} s`; return { tag: 'done', done: true, keys: [], noBody: true }; }
  const next = (why) => { mem.legs.push({ tag: leg.tag, s: +(t - mem.legAt).toFixed(1), why, speed: +s.speed.toFixed(1) }); mem.i++; mem.legAt = t; mem.press0 = null; };
  const el = t - mem.legAt;
  const dx = leg.x - s.x, dz = leg.z - s.z, dist = Math.hypot(dx, dz);
  if (leg.press !== undefined) {
    if (mem.press0 === null || mem.press0 === undefined) { if (dist < 10) mem.press0 = t; }
    if (mem.press0 !== null && mem.press0 !== undefined && t - mem.press0 > leg.press) { next('pressed'); return { tag: leg.tag, keys: [], noBody: true }; }
    if (el > 90) { mem.blocked.push({ leg: leg.tag, dist: +dist.toFixed(1) }); next('TIMED OUT'); return { tag: leg.tag, keys: [], noBody: true }; }
  } else if (dist < leg.r && Math.abs(leg.y - s.y) < 3.2) { next('reached'); return { tag: leg.tag, keys: ['Space', 'ShiftLeft'], noBody: true }; }
  else if (el > leg.limit) { mem.blocked.push({ leg: leg.tag, x: +s.x.toFixed(1), y: +s.y.toFixed(1), z: +s.z.toFixed(1), dist: +dist.toFixed(1), nearUnbuilt: D.nearUnbuilt ?? null, built: D.built ?? null }); next('TIMED OUT'); return { tag: leg.tag, keys: [], noBody: true }; }

  // ---- steering: the turn key is let go as the nose comes round (the yaw's own rate is led by a fifth of a second)
  const turn = wrap(Math.atan2(dx, dz) - s.yaw);
  const rate = dl > 0 ? wrap(s.yaw - mem.yawPrev) / dl : 0; mem.yawPrev = s.yaw;
  const lead = wrap(turn - rate * 0.2);
  // depth: the rate of descent is what is ordered (a metre a second for each metre still to go, six at the most), so the
  // nose comes level as the depth is reached at any pace (a nose angle in proportion to the depth, as a slower diver
  // holds, swings three metres either side of it at nine metres a second)
  const sink = clamp((s.y - leg.y) * 1.0, -6, 6);
  let pitchWant = Math.asin(clamp(sink / Math.max(s.speed, 2.5), -0.8, 0.8));
  // near the surface the climb is eased off, so that coming up is not a leap (a leap is not what is being raced)
  if (pitchWant < 0 && s.y > -6) pitchWant = Math.max(pitchWant, -0.2 * Math.min(1, Math.max(0, (-s.y - 1.4) / 4.6)));
  const k = [];
  const tr = lead * (s.steer ?? 1);
  if (Math.abs(lead) > 0.05) k.push(tr > 0 ? 'KeyD' : 'KeyA');
  const e = pitchWant - s.pitch;
  if (e > 0.07) k.push('KeyW'); else if (e < -0.07) k.push('KeyS');
  // the burst, all the way: only a turn of more than a right angle is taken without it (a dolphin does not turn round at nine metres a second)
  k.push('Space');
  if (Math.abs(turn) < 1.6) k.push('ShiftLeft');
  return { tag: leg.tag, keys: k, noBody: true };
};

export function racerFor(goal) {
  return new Function('s', 't', 'mem', `const G = ${JSON.stringify(goal)}; return (${RACER.toString()})(s, t, mem, G);`);
}

const f = (v, d = 2) => (typeof v === 'number' && Math.abs(v) < 900 ? +v.toFixed(d) : null);
const at = (m) => (m ? `${m.t} s: ${m.built} of ${m.of} built${m.ready ? ' (all)' : ''}, nearest structure with no volume ${m.ready ? 'none' : f(m.nearUnbuilt, 1) + ' m'}, ${m.speed} m/s` : 'never');

/** what the racer did, as a score's rows */
export function summary(mem) {
  const K = mem.marks || {};
  const rows = {
    'legs': (mem.legs ?? []).map((l) => `${l.tag} ${l.s} s at ${l.speed} m/s${l.why === 'reached' || l.why === 'pressed' ? '' : ' ' + l.why}`).join(' → '),
    'at the first look (the page had just handed over the dolphin)': mem.first ? `${mem.first.built} of ${mem.first.of} volumes built${mem.first.ready ? ' (ALL: not a cold start)' : ''}; nearest structure with no volume ${f(mem.first.nearUnbuilt, 1)} m; the dolphin at x ${mem.first.x}, z ${mem.first.z}, ${-mem.first.y} m down, ${mem.first.speed} m/s` : null,
    'every volume whole after (s of the page\'s play / s into the race)': `${f(mem.readyS)} / ${mem.readyAt ?? 'not while it raced'}`,
    'building in all (ms) / the longest in one frame (ms)': `${mem.buildMs ?? '?'} / ${mem.sliceMs ?? '?'}`,
    'nearest the dolphin came to a structure with no volume yet (m) / seconds AT one (its stand-in a block) / within 5 m of one': `${mem.leastUnbuilt >= 999 ? 'none was unbuilt' : f(mem.leastUnbuilt, 1)} / ${f(mem.atBlockS)} / ${f(mem.nearBlockS)}`,
  };
  for (const [name, label, w] of [['bridge', 'the arch', 'arch'], ['roof', 'the roof stone', 'slab'], ['stack', 'the stack', 'stack']]) {
    if (!K[name] || (mem.want || []).indexOf(w) < 0) continue;
    rows[`${label}: 30 m off`] = at(K[name].m30);
    rows[`${label}: 10 m off`] = at(K[name].m10);
    rows[`${label}: ${name === 'stack' ? 'touching it' : 'inside the opening'}`] = at(K[name].inside);
    rows[`${label}: fastest within 10 m of it (m/s)`] = f(K[name].fastest);
  }
  Object.assign(rows, {
    'openings threaded (looks inside each)': mem.threads ?? {},
    'highest over the floor inside the arch\'s plan / under the roof stone (m)': `${f((mem.tops || {}).bridge, 1)} / ${f((mem.tops || {}).roof, 1)}`,
    'least water between the body and stone (m): as looked at / the page\'s own over every frame': `${f(mem.minStone)} / ${mem.cum ? mem.cum.stone : '?'}`,
    'least water under the body (m): as looked at / the page\'s own': `${f(mem.minBodyBed)} / ${mem.cum ? mem.cum.bodyBed : '?'}`,
    'touches of stone / corrections out of stone / deepest overlap before one (m)': `${mem.touches ?? 0} / ${mem.pushes ?? 0} / ${f(mem.worstPen ?? 0, 3)}`,
    'leaps / flights not begun because their arc met stone': `${mem.leapt ?? 0} / ${mem.arcRefused ?? '(this build does not say)'}`,
    'the page\'s frames a second while it raced: least / mean (the game\'s own meter); the racer\'s looks: mean ms apart / longest': `${mem.fpsN ? f(mem.fpsMin, 0) : '?'} / ${mem.fpsN ? f(mem.fpsSum / mem.fpsN, 0) : '?'}; ${mem.looks ? f(mem.lookMsSum / mem.looks, 0) : '?'} / ${f(mem.frameMsMax, 0)}`,
    'legs given up': (mem.blocked ?? []).length ? mem.blocked : 0,
  });
  return rows;
}

/** the verdict: an opening counts only if the body was inside it; a block met is a FAIL; a clean miss is a SKIP */
export function verdict(mem, route) {
  if (mem.said && mem.said.none) return `SKIP: ${mem.said.none}`;
  const M = mem.map || {}, S = M.sites || {}, K = mem.marks || {}, th = mem.threads || {}, tops = mem.tops || {};
  const c = mem.cum || {};
  const stone = typeof c.stone === 'number' ? c.stone : mem.minStone, bodyBed = typeof c.bodyBed === 'number' ? c.bodyBed : mem.minBodyBed;
  const fail = [], skip = [], said = [];
  if (!mem.said || !mem.said.done) fail.push(`the race was not finished (at leg ${mem.i ?? 0}: ${(mem.route && mem.route[mem.i] && mem.route[mem.i].tag) || '?'})`);
  if (stone < 0) fail.push(`a part of the body was ${(-stone).toFixed(2)} m inside stone`);
  if (bodyBed < 0.03) fail.push(`a part of the body came within ${Number(bodyBed).toFixed(2)} m of the bed`);
  const cold = (m) => (m ? (m.ready ? 'every volume was built' : `${m.built} of ${m.of} volumes were built and the nearest unbuilt structure was ${f(m.nearUnbuilt, 1)} m off`) : '?');
  for (const w of mem.want || []) {
    if (w === 'arch' || w === 'slab') {
      const name = w === 'arch' ? 'bridge' : 'roof', label = w === 'arch' ? 'the bridge\'s middle arch' : 'the roof stone';
      const site = S[name], under = site ? (w === 'arch' ? site.crown - site.floor : site.under - site.bed) : 0, top = tops[name];
      const gaveUp = (mem.blocked || []).filter((b) => /arch|roof|colonnade/.test(b.leg) && (w === 'arch' ? /arch/.test(b.leg) : /roof|colonnade/.test(b.leg)));
      if (th[name]) {
        if (top !== undefined && top > under + 0.05) fail.push(`inside ${label}'s plan it was ${top.toFixed(1)} m over the floor (underside ${under.toFixed(1)} m): over or through the stone`);
        said.push(`${label} threaded ${K[name] && K[name].inside ? K[name].inside.t : '?'} s after the start at ${K[name] && K[name].inside ? K[name].inside.speed : '?'} m/s (fastest near it ${f(K[name] && K[name].fastest, 1)}); when it was 30 m off ${cold(K[name] && K[name].m30)}`);
      } else if ((mem.atBlockS || 0) > 0.1) fail.push(`${label} was MET AS A BLOCK: never inside its opening, and the dolphin was ${f(mem.atBlockS)} s at a structure whose volume was not built yet${top !== undefined ? ` (carried ${top.toFixed(1)} m over its floor inside its plan; underside ${under.toFixed(1)} m)` : ''}; when it was 10 m off ${cold(K[name] && K[name].m10)}`);
      else if (top !== undefined && top > under + 0.05) skip.push(`${label} was never entered: the racer's own line went OVER it (${top.toFixed(1)} m over its floor; underside ${under.toFixed(1)} m) with its volume built (${cold(K[name] && K[name].m10)} when it was 10 m off): the stone was whole and the swimmer missed the opening; nothing was tested there; play it again`);
      else skip.push(`${label} was never entered (the line missed it${gaveUp.length ? '; the leg was given up' : ''}): nothing was tested there; play it again`);
    }
    if (w === 'stack') {
      const m = K.stack || {};
      if (!m.inside) skip.push('the stack was never met (the line missed): nothing was tested there; play it again');
      else said.push(`the stack met ${m.inside.t} s after the start at ${f(m.fastest, 1)} m/s and held (${mem.leapt ?? 0} leap(s)); when it was 30 m off ${cold(m.m30)}`);
    }
  }
  const first = mem.first ? `at the first look ${mem.first.built} of ${mem.first.of} volumes were built${mem.first.ready ? ' (ALL of them: the page had finished before the dolphin was handed over, so nothing here was raced against the building)' : ''}` : '';
  const tail = `${first}; every volume whole ${f(mem.readyS)} s into the page's play; ${mem.leastUnbuilt >= 999 ? 'no structure was unbuilt at any look' : `nearest it came to a structure with no volume ${f(mem.leastUnbuilt, 1)} m (${f(mem.atBlockS)} s at one)`}; least water to stone ${Number(stone).toFixed(2)} m, under the body ${Number(bodyBed).toFixed(2)} m`;
  if (fail.length) return `FAIL: ${fail.join('; ')}${said.length ? ' · ' + said.join('; ') : ''} · ${tail}`;
  if (skip.length) return `SKIP: ${skip.join('; ')}${said.length ? ' · ' + said.join('; ') : ''} · ${tail}`;
  return `PASS: ${said.join('; ')} · ${tail}`;
}

/** a policy object for a race (the files beside this one are one line each). o.start: one of 08's named starts (?bayStart=) */
export function coldPolicy(name, route, o = {}) {
  const flags = [o.start ? `bayStart=${o.start}` : null, o.flags].filter(Boolean).join('&');
  return {
    name,
    describe: o.describe,
    seconds: o.seconds ?? 120,
    persona: 'keyboard',
    ...(flags ? { flags } : {}),
    state: ['deep', 'verb', 'bus', 'bay'],
    performer: KEYS,
    policy: racerFor({ route, seconds: o.press ?? 6, burnMs: o.burnMs ?? 0 }),
    score({ mem }) { return { ...summary(mem), verdict: verdict(mem, route) }; },
  };
}
