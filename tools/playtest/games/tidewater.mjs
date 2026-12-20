// Tidewater Dolphin (apps/tidewater-dolphin) — BodyArcade's dolphin in Daniel Greenheck's
// Tidewater. Server: `npm --prefix apps/tidewater-dolphin run dev` (127.0.0.1:5199).
// Reads only the game's own eval handles, window.__TIDEWATER_DOLPHIN and window.__ARCADE.state();
// never calls a test hook during a body run (it would bypass the input path being tested).
//
// Later prompts add state and policies WITHOUT editing this file: see samplerFor() below.
//
// Conventions (from src/dolphin/sim.ts and src/input/swimControls.ts): lean right → intent.roll +
// → roll + → yaw + ("banking right (roll+) turns right", the same as the D key); lean toward the
// camera → intent.pitch + → pitch + = nose down; y is up (depth = −y).

export default {
  id: 'tidewater',
  label: 'Tidewater Dolphin',
  defaultChoreo: 'dolphin',
  base: () => process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5199',
  // noCamera: a playtest never offers the real camera; noSave: a playtest never writes the player's progress.
  // `flags` is the rest of the game's URL query: a policy's own (`flags: 'open&mood=calm'`), then
  // --flags=, then --date=YYYY-MM-DD (which sets the game's clock: the daily seed, the week).
  // (a policy that tests what the game SAVES declares `save: true`: the run then has no noSave. Every run has a
  // browser profile of its own, made for it and thrown away by the browser, so the player's real progress is never near it.)
  // (--audio, asked for by 06 Sound: the game's own sound left on, for the one path a probe run does not exercise, the two
  // soundscapes sharing one context. Nothing hears it in a headless browser; it is for a run someone listens to.)
  url(base, flags = '', { save = false, audio = false } = {}) { return `${base}/?${audio ? '' : 'noAudio&'}noCamera${save ? '' : '&noSave'}${flags ? '&' + flags : ''}`; },
  readyExpr: '!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)',
  readyTimeoutMs: 15 * 60 * 1000, // first load compiles several hundred shaders
  async begin(page) {
    // the start overlay appears after the loader fades; clicking it is what a player does
    await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
    await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
    await page.waitForTimeout(500);
  },
  caption: (s) => (s.arcade && s.arcade.craft ? `${s.arcade.craft.id} · ${s.arcade.craft.speed.toFixed(1)} m/s · ${s.arcade.craft.status} · ${s.arcade.craft.source}` : `${s.speed.toFixed(1)} m/s · ${(-s.y).toFixed(1)} m deep · ${s.tracking}`),
  // What a policy sees each step (and what samples.json keeps, 30 times a second). The dolphin's own
  // state, plus blocks of the arcade layer's state: a default set, and whatever else the policy asks
  // for by name (`state: ['verb', 'director']` on the policy). An owner registers a block in the game
  // (kernel.registry.state.add) and names it in its policy: NOBODY EDITS THIS FILE to see new state.
  // `bus` is the last events on the game's bus (seq, type, t, ms, data); `hud` is what the interface
  // was told to show (prompt, cue, number, card …).
  ARCADE_STATE: ['session', 'breach', 'passage', 'card', 'mark', 'craft', 'near', 'mode', 'berths'],
  samplerFor(pol = {}) {
    const keys = [...new Set([...this.ARCADE_STATE, ...(pol.state ?? [])])];
    return `() => { const d = window.__TIDEWATER_DOLPHIN; if (!d) return null; const s = d.state(); const A = window.__ARCADE;
    return { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, roll: s.roll, speed: s.speed, kicks: s.kickCount,
      breaches: s.breachCount, phase: s.phase, tracking: s.tracking, source: s.source, swimLevel: s.swimLevel,
      gfps: s.fps, time: s.time, depthHere: s.depthHere, shore: s.shoreDist, wl: s.waterlineM, splashes: s.splashes,
      anim: s.animation && s.animation.base, body: A ? A.state(['body']).body : null, steer: A ? A.steerSign : 1,
      arcade: A ? A.state(${JSON.stringify(keys)}) : null }; }`;
  },
  get sampler() { return this.samplerFor(); },
  channels: {
    heading: (s) => s.yaw,
    rightSign: +1,
    speed: (s) => s.speed,
    depth: (s) => -s.y,
    pitchDown: (s) => s.pitch,
    tracking: (s) => s.tracking,
    source: (s) => s.source,
  },
  // ------------------------------------------------------------------ 09 Playtest Lab
  /** where the player is, whatever they are (the dolphin, or the craft in hand) */
  position(s) { const c = s.arcade && s.arcade.mode === 'arcade' ? s.arcade.craft : null; return c && Number.isFinite(c.x) ? { x: c.x, y: c.y ?? 0, z: c.z } : { x: s.x, y: s.y, z: s.z }; },
  /**
   * What the game should answer to each of the body's moves, and how soon (lib/judge.mjs times them).
   * An answer is found on the game's bus when the build publishes the event, else in the sampled
   * state. `when` says in which situation the move means this. Limits are GAMEPLAY_VALIDATION.md's:
   * a cue within 150 ms, the dive within 0.6 s, from the stand to the surface within 1.5 s.
   * "The dolphin dives" is taken as: a quarter of a metre deeper, or the nose five degrees further down, than
   * when the body began to squat: the first moment the dive could be seen on screen. A squat or a stand made
   * while the game is running its own trial (01's sea trial) is not timed: the trial's steps answer differently.
   */
  responses: {
    squat: [
      { name: 'the cue (the dive is recognised)', events: ['dive:start'], family: ['burst', 'air:start', 'dive:end', 'coil:full', 'trial:step', 'surge:tier'], warnMs: 150, when: (s) => (!s.arcade || s.arcade.mode !== 'arcade') && !(s.arcade && s.arcade.verb && s.arcade.verb.trial) },
      { name: 'the dolphin dives (0.25 m deeper, or the nose 5 degrees down)', sample: (s, s0) => s.phase !== 'air' && ((-s.y) - (-s0.y) > 0.25 || s.pitch - s0.pitch > 0.087), warnMs: 600, when: (s) => (!s.arcade || s.arcade.mode !== 'arcade') && s.phase !== 'air' && (s.depthHere ?? 9) > 2.5 && !(s.arcade && s.arcade.verb && s.arcade.verb.trial) },
    ],
    stand: [
      { name: 'the cue (the burst is recognised)', events: ['burst'], family: ['dive:start', 'air:start', 'dive:end', 'coil:full', 'trial:step', 'surge:tier'], warnMs: 150, when: (s) => (!s.arcade || s.arcade.mode !== 'arcade') && !(s.arcade && s.arcade.verb && s.arcade.verb.trial) },
      { name: 'the dolphin is in the air', events: ['air:start'], family: ['burst', 'dive:start', 'dive:end', 'coil:full', 'trial:step', 'surge:tier'], needsFamily: true, sample: (s) => s.phase === 'air', warnMs: 1500, when: (s) => (!s.arcade || s.arcade.mode !== 'arcade') && -s.y > 1 && !(s.arcade && s.arcade.verb && s.arcade.verb.trial) },
    ],
    'arms up': [
      { name: 'boarded, or stepped off', events: ['craft:board', 'craft:leave'], windowMs: 4500, when: (s) => !!(s.arcade && (s.arcade.near || s.arcade.mode === 'arcade')) },
    ],
    kick: [
      // (no limit: a kick, a stroke or a wing beat cannot be counted before one has been made; the time is reported, not judged)
      { name: 'the first kick is counted', events: ['kick'], sample: (s, s0) => s.kicks > s0.kicks, windowMs: 4000, when: (s) => (!s.arcade || s.arcade.mode !== 'arcade') && !!(s.body && s.body.calibrated) },
    ],
    row: [
      { name: 'the first stroke is counted', events: ['stroke', 'row:catch'], windowMs: 8000, when: (s) => !!(s.arcade && s.arcade.mode === 'arcade') },
    ],
    flap: [
      { name: 'the first wing beat is counted', events: ['flap'], windowMs: 5000 },
    ],
  },
  /**
   * A keyboard player's hands: the keys that do what a body command asks, in the situation the
   * player is in (runs in the page, sent as source: it must close over nothing). Leans are held
   * for a share of each 0.3 s in proportion to their size, as a hand taps a key. What has no key
   * is listed in `unmapped`. Keys are the ones the game's own help names at the Keel tag:
   *   dolphin   Space swim · W dive / S climb · A / D turn · Shift charge
   *   rowing    W row · Shift sprint · A / D turn · S hold water
   *   seaplane  E / Q throttle · W climb / S descend · A / D turn        (04's keys; 18 Flight's are its own policy's)
   *   anywhere  Enter boards the craft on offer and steps off (both arms up, by body)
   */
  keymap: function (cmd, s) {
    const keys = [], unmapped = [];
    const p = cmd.pose || {};
    const A = s && s.arcade, craft = A && A.mode === 'arcade' ? A.craft : null;
    const kind = craft ? (/scull|rowboat|row/.test(craft.id) ? 'row' : 'fly') : 'swim';
    const tap = (size, full) => (performance.now() % 300) < 300 * Math.min(1, Math.abs(size) / full);
    const mem = (window.__LAB_KEYS = window.__LAB_KEYS || { armsWere: false, enterUntil: 0 });
    // both arms up: Enter, once for each raise
    const arms = (p.armsUp || 0) >= 0.8;
    if (arms && !mem.armsWere) mem.enterUntil = performance.now() + 120;
    mem.armsWere = arms;
    if (performance.now() < mem.enterUntil) keys.push('Enter');
    const lx = p.leanX || 0, ly = p.leanY || 0;
    if (lx > 1 && tap(lx, 8)) keys.push('KeyD');
    if (lx < -1 && tap(lx, 8)) keys.push('KeyA');
    if (kind === 'swim') {
      if (cmd.kick || cmd.dip) keys.push('Space');
      if (ly > 1 && tap(ly, 7)) keys.push('KeyW');
      if (ly < -1 && tap(ly, 7)) keys.push('KeyS');
      if ((p.crouch || 0) >= 0.3) { keys.push('KeyW'); keys.push('ShiftLeft'); }
      if (cmd.row) unmapped.push('row (not in a boat)');
    } else if (kind === 'row') {
      if (cmd.row && (cmd.row.spm || 0) > 0) { keys.push('KeyW'); if (cmd.row.spm >= 30) keys.push('ShiftLeft'); }
      if ((p.crouch || 0) >= 0.5 || (p.armsOut || 0) >= 0.8) keys.push('KeyS');
      if ((p.handsFwd || 0) > 0.5) unmapped.push('a stroke made from pose targets');
    } else {
      if ((p.armsOut || 0) >= 0.8) keys.push('KeyE');
      if ((p.crouch || 0) >= 0.3) keys.push('KeyQ');
      if (ly < -1 && tap(ly, 6)) keys.push('KeyW');
      if (ly > 1 && tap(ly, 6)) keys.push('KeyS');
    }
    if (cmd.flap || cmd.wing) unmapped.push('wing beats (05 Bird gives its animals their own keys)');
    return { keys, unmapped };
  },
  /** read once at the end of a run, in the page: what there is in this build (event cards, craft) */
  finalSrc: `() => { const A = window.__ARCADE; if (!A || !A.kernel) return null; const R = A.kernel.registry; const safe = (f) => { try { return f(); } catch { return null; } };
    return { cards: safe(() => R.events.list().map((c) => ({ id: c.id, body: c.body, name: c.name, effort: c.effort, usesLegs: !!c.usesLegs, seconds: c.seconds, unit: c.unit ?? null }))) || [],
      crafts: safe(() => R.craft.list().map((c) => ({ id: c.id, kind: c.kind, name: c.name, chapter: c.chapter ?? null }))) || [],
      places: safe(() => R.places.list().length), flags: safe(() => A.state(['flags']).flags), clock: safe(() => A.state(['clock']).clock) }; }`,

  /** per-sample "worth replaying" score and tags */
  highlight(s, prev) {
    let score = 0;
    const tags = [];
    if (prev && s.breaches > prev.breaches) { score += 6; tags.push('breach'); }
    if (s.phase === 'air') { score += 3; tags.push('airborne'); }
    if (s.speed > 7) { score += 1.5; tags.push('fast'); }
    if (Math.abs(s.y - (s.wl ?? 0)) < 0.6 && s.speed > 3.5) { score += 1; tags.push('skimming the surface'); }
    if (prev) {
      const dyaw = Math.abs(s.yaw - prev.yaw);
      if (dyaw > 0.02) { score += 1; tags.push('carving'); }
    }
    if (s.depthHere != null && s.depthHere - -s.y < 1.5 && s.speed > 3) { score += 1; tags.push('close to the floor'); }
    return { score, tags };
  },
  summary(samples) {
    const last = samples.at(-1)?.s;
    const first = samples.find((x) => x.s)?.s;
    if (!last || !first) return {};
    let dist = 0;
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1].s, b = samples[i].s;
      if (a && b) dist += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    }
    return {
      'distance swum (m)': dist.toFixed(1),
      'kicks registered by the game': last.kicks - first.kicks,
      breaches: last.breaches - first.breaches,
      'top speed (m/s)': Math.max(...samples.filter((x) => x.s).map((x) => x.s.speed)).toFixed(2),
      'max depth (m)': Math.max(...samples.filter((x) => x.s).map((x) => -x.s.y)).toFixed(1),
    };
  },
};
