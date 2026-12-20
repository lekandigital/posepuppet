// The Hubs lens's figures and the liquid toggle's shape (07 Glass, Astra Reference): the numbers the sources give,
// kept where a change to them would be noticed.
import { ok, done } from '../_t';
import { HUBS, LIQUID, bounce } from '../../../src/arcade/ui/reference/hubs';
import { DEPTH, WELL } from '../../../src/arcade/ui/reference/depth';
import { FLEX } from '../../../src/arcade/ui/astra/regions';

ok('the Hubs lens: 46 high, 8 wider than its label, a spring of 170 and 20, 0.020 at rest and 0.042 held, 0.18 a frame, 4 px before a press is a drag',
  HUBS.height === 46 && HUBS.pad === 8 && HUBS.stiffness === 170 && HUBS.damping === 20 && HUBS.rest === 0.02 && HUBS.held === 0.042 && HUBS.ease === 0.18 && HUBS.dragSlop === 4);
ok('the liquid toggle: 1.65 pressed, 0.025 a pixel of travel, never more than 12, 600 ms to its pressed shape, 50 ms after landing',
  LIQUID.scale === 1.65 && LIQUID.perDelta === 0.025 && LIQUID.deltaCap === 12 && LIQUID.press === 0.6 && LIQUID.linger === 0.05);
// style.css `linear()`: it starts at 0, passes 1 early, peaks at 1.4014 (16.03 %), dips to 0.9505 (45.08 %) and ends at 1
const near = (a: number, b: number, e = 1e-4): boolean => Math.abs(a - b) <= e;
ok('its bounce is the demo\'s curve, point for point', bounce(0) === 0 && bounce(1) === 1 && near(bounce(0.1603), 1.4014) && near(bounce(0.4508), 0.9505) && near(bounce(0.0369), 0.6091) && near(bounce(0.7824), 1.0061));
let peak = 0, low = 2, crossings = 0, was = 0;
for (let i = 0; i <= 1000; i++) { const v = bounce(i / 1000); if (v > peak) peak = v; if (i > 300 && v < low) low = v; if (i > 0 && (was - 1) * (v - 1) < 0) crossings++; was = v; }
ok('it overshoots once (to 1.40), comes back under once (to 0.95) and settles: no ringing', near(peak, 1.4014, 1e-3) && near(low, 0.9505, 1e-3) && crossings >= 2 && crossings <= 4, { peak, low, crossings });
ok('before it starts and after it ends it holds still', bounce(-1) === 0 && bounce(2) === 1);
// at the cap the lens is 18 % longer and 18 % thinner than held still (0.025 x 12 = 0.3 of 1.65)
ok('at its fastest it is 18 % longer along its way and 18 % thinner across', near(LIQUID.perDelta * LIQUID.deltaCap / LIQUID.scale, 0.1818, 1e-3));
// letting go: one overshoot of about an eighth
const over = Math.exp(-Math.PI * LIQUID.releaseDamping / Math.sqrt(1 - LIQUID.releaseDamping * LIQUID.releaseDamping));
ok('let go, it overshoots once by about an eighth of the swell (restrained), and the next swing is under 2 %', over > 0.08 && over < 0.16 && over * over < 0.02, { over });
ok('the swell is a margin of at most 8 px a side, never more than the 0.325 of its thickness the demo adds', LIQUID.margin === 8 && near(LIQUID.share, (LIQUID.scale - 1) / 2));
ok('a control\'s glass deepens as the Web Glass demo\'s does: by 0.75 pointed at and 1.33 in use (index 1.4, 2, 3), on a spring of 300 and 30',
  DEPTH.stiffness === 300 && DEPTH.damping === 30 && near(DEPTH.hover, (1 / 2) / (0.4 / 1.4) - 1, 0.01) && near(DEPTH.focus, (2 / 3) / (0.4 / 1.4) - 1, 0.01) && WELL.hover < WELL.focus && WELL.focus === 1);
ok('a moving piece of the play display gives a little, never more than 0.8, and lets go more slowly than it takes up', FLEX.most <= 0.8 && FLEX.release > FLEX.attack && FLEX.fullAt >= 200);
done();
