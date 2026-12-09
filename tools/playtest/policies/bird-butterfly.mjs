// The butterfly by body, a regular player standing: open the wings on its flower, lift off with a lift of the arms, fly in
// bursts and glides, change heading by a lean, go to another flower and settle on it, rest, bask, lift off, come down on
// the ground, leave it with both arms up. (The player is bird-fly.mjs with another goal.)
//   node tools/playtest/play.mjs tidewater --policy=bird-butterfly --inject [--capture]
import base, { policy, score } from './bird-fly.mjs';
export default {
  ...base,
  name: 'bird-butterfly',
  describe: 'The butterfly by body, standing: bask, lift off a flower, bursts and glides, a new heading by a lean, settle on another flower, rest and bask, lift off, come down on the ground, leave by both arms.',
  seconds: 420,
  flags: 'animal=butterfly&birdDebug',
  goal: { animal: 'butterfly', persona: 'regular', plan: 'flight' },
  policy,
  score(o) {
    const { out, fails, F, n, has, need } = score(o);
    need(F.openBest > 0.8 && has('bird:rest', (e) => e.state === 'basking'), `arms wide did not open its wings on the flower (${F.openBest})`);
    need(F.closed < 0.25, `arms down did not close them (${F.closed})`);
    need(has('bird:takeoff', (e) => e.from === 'flower'), 'it did not lift off its flower');
    need(n('flap') >= 3, `the body's lifts were not counted (${n('flap')})`);
    need(Math.abs((F.beatHz || 0) - 9.8) < 0.3, `its wings did not beat at the insect's rate (${F.beatHz})`);
    need(F.vmax > 1.5 && F.vmax < 8, `it did not fly at a few metres a second (${F.vmax})`);
    need(F.glide && F.glide.gliding, 'arms wide in the air was not a glide');
    need(Math.abs(F.turned || 0) > 120, `a lean did not give it a new heading (${F.turned}°)`);
    // (the plant it flew at: a heliconia has several bracts within a metre of each other, and it takes the one most nearly ahead)
    need(F.landedOn && F.landedOn.on === 'flower' && F.landedOn.off < 1.5, `it did not settle on the plant it aimed at (${JSON.stringify(F.landedOn)})`);
    need(has('bird:rest', (e) => e.state === 'feeding'), 'no rest on the flower');
    need(F.groundOn === 'ground' && has('bird:land', (e) => e.on === 'ground'), 'it did not come down on the ground');
    need(F.left !== undefined, 'could not leave it by body');
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : `PASS: basked, lifted off its flower, flew at up to ${F.vmax.toFixed(1)} m/s on bursts with its wings at ${F.beatHz} a second, glided, turned ${F.turned}° by a lean, settled on a ${F.landedOn.plant} ${F.landedOn.off} m from where it aimed after ${F.landedOn.after} s, rested, basked, came down on the ground, left by both arms`;
    return out;
  },
};
