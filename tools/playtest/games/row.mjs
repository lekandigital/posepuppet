// BodyArcade Rowing (/flight/?row): the TinySkies boat, rowed by stroke rhythm, steered by lean (coxswain).
// Profile --profile=row-lean|row-asym (row-lean = "Shoulders", the default). Boat heading follows the
// same sign as the plane (Boat.ts: heading += turnInput; right lean → negative turn).
export default {
  id: 'row', label: 'BodyArcade Rowing', defaultChoreo: 'row',
  base: () => process.env.PP_URL ?? 'http://127.0.0.1:5260',
  url(b, extra = '') { return `${b}/flight/?row&pp=companion&hud=0${extra ? '&' + extra : ''}`; },
  readyExpr: `!!(window.__FLIGHT && window.__FLIGHT.state() && window.__FLIGHT.row && window.__FLIGHT.row())`,
  readyTimeoutMs: 180000,
  async begin(page, { opt }) {
    const profile = opt('profile', 'row-lean');
    await page.evaluate((p) => window.__FLIGHT.setRowProfile(p), profile);
    this.label = `BodyArcade Rowing · profile ${profile}`;
    await page.waitForTimeout(400);
  },
  speed: { eps: 0.04, cruise: 0.18, unit: 'game units' },
  caption: (s) => `speed ${s.speed.toFixed(2)} · ${Math.round(s.spm)} spm · ${s.reason}`,
  sampler: `() => { const f = window.__FLIGHT; if (!f) return null; const s = f.state(); if (!s) return null; const r = f.row();
    return { heading: s.heading, hr: s.headingRateDegS, speed: s.speed, phase: s.phase, vehicle: s.vehicle, pos: s.pos,
      reason: r && r.reason, spm: r ? r.strokeRate * 60 : 0, turn: r && r.turnRate, cruise: r && r.cruiseArmed }; }`,
  // the boat heading is integrated only from turn input (Boat.ts:259); headingRateDegS stays 0 for boats
  channels: { heading: (s) => s.heading, rightSign: -1, speed: (s) => s.speed, tracking: (s) => String(s.reason) },
  highlight(s) { return s.speed > 0 ? { score: s.speed * 50, tags: ['pulling'] } : { score: 0, tags: [] }; },
  summary(samples) {
    const S = samples.filter((x) => x.s); if (!S.length) return {};
    let dist = 0;
    for (let i = 1; i < S.length; i++) { const a = S[i - 1].s.pos, b = S[i].s.pos; if (a && b) dist += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); }
    return { 'distance (world units)': dist.toFixed(3), 'top speed (game units)': Math.max(...S.map((x) => x.s.speed)).toFixed(4),
      'stroke rate seen by the game (spm, max)': Math.max(...S.map((x) => x.s.spm)).toFixed(1) };
  },
};
