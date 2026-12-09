// The Pteranodon by a seated body (framed from the waist up): no legs to squat with, so the vault is a full beat of the arms
// (the forelimbs do the launching); then the whole flight as a standing player flies it.
//   node tools/playtest/play.mjs tidewater --policy=bird-seated --inject
import fly from './bird-fly.mjs';
export default { ...fly, name: 'bird-seated', describe: 'The Pteranodon by a seated body (waist-up framing): vault by a beat of the arms, then the whole flight.', goal: { animal: 'pteranodon', persona: 'seated', plan: 'flight' }, performer: { framing: 'upper' },
  score(o) { const r = fly.score(o); const F = (o.mem.f || {}); if (/no vault by a squat/.test(r.verdict)) r.verdict = r.verdict.replace('no vault by a squat and a stand; ', '').replace('no vault by a squat and a stand', F.vaultBy === 'arms' ? '' : 'no vault by the arms'); if (r.verdict === 'FAIL: ') r.verdict = 'PASS: seated, vaulted by a beat of the arms and flew the whole flight'; r.vaultBy = F.vaultBy; return r; } };
