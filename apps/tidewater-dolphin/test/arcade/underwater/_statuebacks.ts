import { makeStage } from './_play';
import { headTries } from './_statue';
const st = await makeStage();
const rs = headTries(st, ['full', 'standard', 'expert']);
rs.sort((a, b) => b.backs - a.backs);
console.log(st.w.name);
for (const r of rs.slice(0, 14)) console.log(JSON.stringify(r));
console.log('with any back-off:', rs.filter((r) => r.backs > 0).length, 'of', rs.length, '; by height', JSON.stringify([1.8, 2.6, 3.2].map((h) => [h, rs.filter((r) => r.h === h).reduce((a, r) => a + r.backs, 0)])));
