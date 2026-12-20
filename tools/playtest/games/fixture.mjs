// The lab's fixture game (tests/fixture/game): a stand-in that is NOT Tidewater, for testing the
// harness itself end to end (tests/lab-pipeline.mjs). It reuses the Tidewater adapter's expectations
// (what answers a squat, a stand, a kick; where the player is), so the judge is exercised as it is
// for the real game. Its server is tests/fixture/server.mjs; LAB_FIXTURE_URL says where.
import tw from './tidewater.mjs';

export default {
  ...tw,
  id: 'fixture',
  label: 'Lab fixture (a stand-in game: not Tidewater)',
  needsWebGPU: false,              // a 2D page: there is no engine to need a graphics card
  base: () => process.env.LAB_FIXTURE_URL ?? 'http://127.0.0.1:5998',
  url(base, flags = '') { return `${base}/?noAudio&noCamera&noSave${flags ? '&' + flags : ''}`; },
  readyExpr: '!!(window.__FIXTURE && window.__FIXTURE.ready)',
  readyTimeoutMs: 20000,
  begin: undefined,
  samplerFor(pol = {}) {
    const keys = [...new Set(['session', 'mode', 'outing', ...(pol.state ?? [])])];
    return `() => { const d = window.__FIXTURE; if (!d) return null; const s = d.state(); const A = window.__ARCADE;
    return { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, roll: s.roll, speed: s.speed, kicks: s.kickCount, breaches: s.breachCount, phase: s.phase,
      tracking: s.tracking, source: s.source, swimLevel: 0, gfps: 60, time: s.time, depthHere: s.depthHere, shore: s.shoreDist, wl: 0, splashes: 0, anim: null, marker: s.marker,
      body: A.state(['body']).body, steer: 1, arcade: A.state(${JSON.stringify(keys)}) }; }`;
  },
  get sampler() { return this.samplerFor(); },
  /** every file of the fixture is served at its own address (lib/served.mjs asks for each and compares the bytes) */
  addressOf: (path) => ({ path: `/${path}`, raw: false }),
};
