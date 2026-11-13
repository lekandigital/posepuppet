// Walking graybox (apps/walking, V3 locomotion): march in place or sway to walk, lean to turn. Own vite (box :5261).
// Convention (locomotion model.ts): targetYawDps = leanX × leanTurnDps → yaw + on a right lean.
export default {
  id: 'walking', label: 'Walking graybox', defaultChoreo: 'walk',
  base: () => process.env.WALK_URL ?? 'http://127.0.0.1:5261',
  url(b, extra = '') { return `${b}/?pp=companion&hud=0${extra ? '&' + extra : ''}`; },
  readyExpr: `!!(window.__WALK && window.__WALK.pose())`,
  speed: { eps: 0.3, cruise: 0.8, unit: 'm/s' },
  caption: (s) => `${s.speed.toFixed(1)} m/s · ${s.tracking}`,
  sampler: `() => { const w = window.__WALK; if (!w) return null; const p = w.pose(); const h = w.hud();
    return { x: p.x, z: p.z, yaw: p.yawDeg * Math.PI / 180, speed: p.speed, mode: p.mode, vignette: p.vignette,
      tracking: h && (h.tracking ?? h.state ?? 'n/a') }; }`,
  channels: { heading: (s) => s.yaw, rightSign: +1, speed: (s) => s.speed, tracking: (s) => String(s.tracking) },
  summary(samples) {
    const S = samples.filter((x) => x.s); if (!S.length) return {};
    let dist = 0;
    for (let i = 1; i < S.length; i++) dist += Math.hypot(S[i].s.x - S[i - 1].s.x, S[i].s.z - S[i - 1].s.z);
    return { 'distance walked (m)': dist.toFixed(1), 'top speed (m/s)': Math.max(...S.map((x) => x.s.speed)).toFixed(2) };
  },
};
