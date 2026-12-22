// Scratch: which approach to the carved head has the largest one-step jump, and at which step
import { makeStage } from './_play';
import { headTries } from './_statue';
const st = await makeStage();
const rs = headTries(st, ['full', 'standard', 'expert']);
rs.sort((a, b) => b.jump - a.jump);
for (const r of rs.slice(0, 8)) console.log(JSON.stringify(r));
console.log('cases with a jump over 0.05:', rs.filter((r) => r.jump > 0.05).length, 'of', rs.length, '; by height', JSON.stringify([1.8, 2.6, 3.2].map((h) => [h, Math.max(...rs.filter((r) => r.h === h).map((r) => r.jump))])));
