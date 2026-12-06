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
  url(base, flags = '') { return `${base}/?noAudio&noCamera&noSave${flags ? '&' + flags : ''}`; },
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
