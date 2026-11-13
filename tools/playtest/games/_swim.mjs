// Shared adapter shape for the three dolphin games (Tidewater, the standalone Dolphin pool, the
// retired Shared World): same sim, same eval-state shape (Tidewater adds source / swimLevel).
// Convention (sim.ts): lean right → roll + → yaw + = right turn (same as the D key); pitch + = nose down.

export function swimAdapter({ id, label, base, path, handle, readyExtra = '', begin, flags = '' }) {
  return {
    id, label, defaultChoreo: 'dolphin', base,
    url(b, extra = '') { const q = [flags, extra].filter(Boolean).join('&'); return `${b}${path}${q ? (path.includes('?') ? '&' : '?') + q : ''}`; },
    readyExpr: `!!(window.${handle} && window.${handle}.state && window.${handle}.state())${readyExtra}`,
    readyTimeoutMs: 15 * 60 * 1000,
    begin,
    caption: (s) => `${s.speed.toFixed(1)} m/s · ${(-s.y).toFixed(1)} m deep · ${s.tracking}`,
    sampler: `() => { const d = window.${handle}; if (!d) return null; const s = d.state();
      return { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, roll: s.roll, speed: s.speed, kicks: s.kickCount,
        breaches: s.breachCount, phase: s.phase, tracking: s.tracking, source: s.source ?? 'body', gfps: s.fps,
        depthHere: s.depthHere, shore: s.shoreDist, wl: s.waterlineM ?? 0 }; }`,
    channels: {
      heading: (s) => s.yaw, rightSign: +1, speed: (s) => s.speed, depth: (s) => -s.y, pitchDown: (s) => s.pitch,
      tracking: (s) => s.tracking, source: (s) => s.source,
    },
    highlight(s, prev) {
      let score = 0; const tags = [];
      if (prev && s.breaches > prev.breaches) { score += 6; tags.push('breach'); }
      if (s.phase === 'air') { score += 3; tags.push('airborne'); }
      if (s.speed > 7) { score += 1.5; tags.push('fast'); }
      if (Math.abs(s.y - (s.wl ?? 0)) < 0.6 && s.speed > 3.5) { score += 1; tags.push('skimming the surface'); }
      if (prev && Math.abs(s.yaw - prev.yaw) > 0.02) { score += 1; tags.push('carving'); }
      if (s.depthHere != null && s.depthHere + s.y < 1.5 && s.speed > 3) { score += 1; tags.push('close to the floor'); }
      return { score, tags };
    },
    summary(samples) {
      const S = samples.filter((x) => x.s); if (!S.length) return {};
      let dist = 0;
      for (let i = 1; i < S.length; i++) { const a = S[i - 1].s, b = S[i].s; dist += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); }
      return {
        'distance swum (m)': dist.toFixed(1), 'kicks registered by the game': S.at(-1).s.kicks - S[0].s.kicks,
        breaches: S.at(-1).s.breaches - S[0].s.breaches,
        'top speed (m/s)': Math.max(...S.map((x) => x.s.speed)).toFixed(2), 'max depth (m)': Math.max(...S.map((x) => -x.s.y)).toFixed(1),
      };
    },
  };
}
