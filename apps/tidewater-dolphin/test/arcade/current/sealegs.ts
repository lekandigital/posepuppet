// Sea legs (src/arcade/progress/sealegs.ts): a level from active minutes only, with a choice of
// one look at each step that never expires.   npx tsx test/arcade/current/sealegs.ts
import { ok, done } from '../_t';
import {
  secondsForLevel, levelFor, seaLegsView, choiceAt, choose, CHOICES, WELCOME_BACK_BONUS_SEC,
  type SeaLegsData,
} from '../../../src/arcade/progress/sealegs';
import { deepEqual, clone } from './fixtures/_h';

const MIN = 60;
const fresh = (): SeaLegsData => ({ level: 0, bonusSec: 0, choices: {} });

// ---- how much active time each level asks
ok('levels come at 10, 30, 60 and 100 active minutes', secondsForLevel(0) === 0 && secondsForLevel(1) === 10 * MIN && secondsForLevel(2) === 30 * MIN && secondsForLevel(3) === 60 * MIN && secondsForLevel(4) === 100 * MIN, [1, 2, 3, 4].map((n) => secondsForLevel(n) / MIN));
ok('each level asks ten minutes more than the last', [1, 2, 3, 4, 5, 6, 7, 8, 9].every((n) => secondsForLevel(n + 1) - secondsForLevel(n) === (n + 1) * 10 * MIN));
ok('a level is a whole number: fractions and negatives are taken down', secondsForLevel(2.9) === secondsForLevel(2) && secondsForLevel(-4) === 0);

// ---- the level from active time
{
  const a = levelFor(0), b = levelFor(599.9), c = levelFor(600), d = levelFor(1799), e = levelFor(1800), f = levelFor(6000);
  ok('nobody starts with a level', a.level === 0 && a.intoSec === 0 && a.needSec === 600);
  ok('a second short of ten minutes is still level 0', b.level === 0 && Math.abs(b.intoSec - 599.9) < 1e-9 && b.needSec === 600);
  ok('ten active minutes is level 1, with twenty more to the next', c.level === 1 && c.intoSec === 0 && c.needSec === 1200, c);
  ok('the boundary at thirty minutes', d.level === 1 && d.intoSec === 1199 && e.level === 2 && e.intoSec === 0 && e.needSec === 1800, [d, e]);
  ok('a hundred minutes is level 4', f.level === 4 && f.intoSec === 0 && f.needSec === 3000);
  let prev = 0, okUp = true;
  for (let s = 0; s <= 40000; s += 137) { const l = levelFor(s).level; if (l < prev) okUp = false; prev = l; }
  ok('the level never goes down as time is added, and a first level comes inside a first week of dips', okUp && levelFor(7 * 150).level >= 1);
  ok('an enormous total still answers', levelFor(1e9).level >= 100 && Number.isFinite(levelFor(1e9).needSec));
}

// ---- the view: the bar, and choices not yet made
{
  const d = fresh();
  const v0 = seaLegsView(d, 300);
  ok('halfway to the first level: the bar is half full, nothing to choose', v0.level === 0 && v0.frac === 0.5 && v0.pending.length === 0, v0);
  const v1 = seaLegsView(d, 700);
  ok('at level 1 a look is waiting to be chosen', v1.level === 1 && v1.pending.join() === '1' && Math.abs(v1.frac - 100 / 1200) < 1e-9, v1);
  const v3 = seaLegsView(d, 3700);
  ok('unanswered choices simply wait: at level 3, levels 1, 2 and 3 are all still on offer', v3.level === 3 && v3.pending.join() === '1,2,3');
  ok('the bar stays between 0 and 1', [0, 1, 599, 600, 601, 5999, 6000, 123456].every((s) => { const f = seaLegsView(d, s).frac; return f >= 0 && f <= 1; }));
  const before = clone(d);
  seaLegsView(d, 5000);
  ok('looking does not change the data', deepEqual(d, before));
}

// ---- the welcome back bonus counts toward the level
{
  const d = fresh();
  ok('420 active seconds alone is level 0', seaLegsView(d, 420).level === 0);
  d.bonusSec = WELCOME_BACK_BONUS_SEC;
  const v = seaLegsView(d, 420);
  ok('a welcome back of three minutes on top makes it level 1', WELCOME_BACK_BONUS_SEC === 180 && v.level === 1 && v.intoSec === 0 && v.pending.join() === '1', v);
  d.bonusSec = 2 * WELCOME_BACK_BONUS_SEC;
  ok('bonuses add up', seaLegsView(d, 420).intoSec === 180);
}

// ---- the looks on offer
{
  ok('levels 1 to 8 each offer one look, of at least three options', [1, 2, 3, 4, 5, 6, 7, 8].every((n) => { const c = choiceAt(n); return !!c && c.level === n && c.options.length >= 3 && c.title.length > 5; }) && CHOICES.length === 8);
  ok('a level with nothing to offer offers nothing', choiceAt(0) === null && choiceAt(9) === null && choiceAt(50) === null);
  const all = CHOICES.flatMap((c) => c.options.map((o) => o.id));
  ok('option ids are unique and stable in form (slot:name)', new Set(all).size === all.length && all.every((id) => /^[a-z0-9-]+:[a-z0-9-]+$/.test(id)), all.length);
  ok('glasses are the first thing offered', choiceAt(1)!.slot === 'glasses');
  ok('no look is a body for the dolphin: the player dolphin is never altered', CHOICES.every((c) => !/dolphin/i.test(c.slot) && !/dolphin/i.test(c.title) && c.options.every((o) => !/dolphin/i.test(o.id + o.name))));
  ok('past the last look, a higher level leaves nothing pending once all are chosen', (() => { const d = fresh(); const cos: Record<string, string> = {}; for (let n = 1; n <= 8; n++) choose(d, cos, n, choiceAt(n)!.options[0].id); return seaLegsView(d, secondsForLevel(12)).pending.length === 0 && seaLegsView(d, secondsForLevel(12)).level === 12; })());
}

// ---- choosing
{
  const d = fresh(), cos: Record<string, string> = {};
  const slot = choose(d, cos, 1, 'glasses:wire-gold');
  ok('choosing fills the slot and records the choice at that level', slot === 'glasses' && cos.glasses === 'glasses:wire-gold' && d.choices['1'] === 'glasses:wire-gold');
  ok('… and it is no longer pending', seaLegsView(d, 700).pending.length === 0 && seaLegsView(d, 2000).pending.join() === '2');
  const snap = clone({ d, cos });
  ok('an option from another level is refused, and nothing changes', choose(d, cos, 2, 'glasses:round-tortoise') === null && deepEqual({ d, cos }, snap));
  ok('an option that does not exist is refused', choose(d, cos, 2, 'blades:neon') === null && choose(d, cos, 2, '') === null && deepEqual({ d, cos }, snap));
  ok('a level that offers nothing is refused', choose(d, cos, 0, 'glasses:wire-gold') === null && choose(d, cos, 40, 'glasses:wire-gold') === null && deepEqual({ d, cos }, snap));
  ok('a choice can be changed later', choose(d, cos, 1, 'glasses:round-tortoise') === 'glasses' && cos.glasses === 'glasses:round-tortoise' && d.choices['1'] === 'glasses:round-tortoise');
  ok('each slot is its own', choose(d, cos, 2, 'blades:oxblood') === 'blades' && cos.blades === 'blades:oxblood' && cos.glasses === 'glasses:round-tortoise');
  const keep = choose(d, cos, 8, 'glasses:keep');
  ok('"keep the ones I have" answers the choice and leaves the slot as it was', keep === 'glasses' && d.choices['8'] === 'glasses:keep' && cos.glasses === 'glasses:round-tortoise' && !seaLegsView(d, secondsForLevel(8)).pending.includes(8), cos);
  ok('a later pair replaces the earlier one', choose(d, cos, 8, 'glasses:aviator') === 'glasses' && cos.glasses === 'glasses:aviator');
  ok('"none, thank you" is a choice like any other', choose(d, cos, 1, 'glasses:none') === 'glasses' && cos.glasses === 'glasses:none');
}

done();
