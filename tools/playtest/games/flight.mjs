// BodyArcade Flight (apps/flight: TinySkies by Danny Limanseta, used with permission), /flight/ on the box
// server. ?autostart clicks the lobby's GO with the default plane; ?pp=companion consumes the harness's signals.
// Body profile: --profile=superman|pilot-lean|head-pilot (head-pilot is what the live site calls "Shoulders",
// its default since Oct 16). Set through the game's own setting (the gear-sheet equivalent), never by keys.
// Convention (bodyControls.ts): "right lean maps to negative turnRate" → heading decreases on a right turn.
export default {
  id: 'flight', label: 'BodyArcade Flight (TinySkies)', defaultChoreo: 'flight',
  base: () => process.env.PP_URL ?? 'http://127.0.0.1:5260',
  url(b, extra = '') { return `${b}/flight/?pp=companion&hud=0&autostart${extra ? '&' + extra : ''}`; },
  readyExpr: `!!(window.__FLIGHT && window.__FLIGHT.state() && window.__FLIGHT.state().phase === 'flying' && !window.__FLIGHT.state().introActive)`,
  readyTimeoutMs: 180000,
  async begin(page, { opt }) {
    const profile = opt('profile', 'superman');
    const ok = await page.evaluate((p) => window.__FLIGHT.setProfile(p), profile);
    if (!ok) throw new Error(`unknown flight profile ${profile}`);
    this.label = `BodyArcade Flight (TinySkies) · profile ${profile}`;
    await page.waitForTimeout(400);
  },
  sampler: `() => { const f = window.__FLIGHT; if (!f) return null; const s = f.state(); if (!s) return null; const b = f.body();
    return { heading: s.heading, hr: s.headingRateDegS, speed: s.speed, alt: s.altitude, bank: s.bankAngle, phase: s.phase, vehicle: s.vehicle,
      pos: s.pos, mode: b && (b.mode ?? b.reason ?? b.status), src: b && (b.source ?? b.transport ?? null) }; }`,
  channels: {
    heading: (s) => s.heading, turnRateDeg: (s) => s.hr, rightSign: -1, speed: (s) => s.speed, altitude: (s) => s.alt,
    tracking: (s) => String(s.mode ?? 'n/a'),
  },
  highlight(s, prev) {
    let score = 0; const tags = [];
    if (Math.abs(s.bank) > 0.6) { score += 1.5; tags.push('steep bank'); }
    if (prev && s.alt < prev.alt - 0.0005) { score += 0.5; tags.push('diving'); }
    if (s.phase !== 'flying') { score += 4; tags.push(s.phase); }
    return { score, tags };
  },
  summary(samples) {
    const S = samples.filter((x) => x.s); if (!S.length) return {};
    const phases = [...new Set(S.map((x) => x.s.phase))].join(', ');
    return { 'phases seen': phases, 'altitude range': `${Math.min(...S.map((x) => x.s.alt)).toFixed(3)}–${Math.max(...S.map((x) => x.s.alt)).toFixed(3)}`,
      'speed range': `${Math.min(...S.map((x) => x.s.speed)).toFixed(3)}–${Math.max(...S.map((x) => x.s.speed)).toFixed(3)}` };
  },
};
