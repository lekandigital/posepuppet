// The verb's three events (src/arcade/events/verb/cards.ts): breach-line, deep-hold,
// porpoise-sprint, against stand-ins for the verb and the dolphin. 01 The Verb's area.
//   npx tsx test/arcade/verb/events.ts
import { ok, done } from '../_t';
import { makeCards, EVENTS } from '../../../src/arcade/events/verb/cards';
import { Breach } from '../../../src/arcade/play/Breach';
import { EventRegistry } from '../../../src/arcade/kernel/registry';

const DT = 1 / 60;
const view = { phase: 'swim' as 'swim' | 'air', depthM: 0.5, launching: false };
const core = { diving: false, surge: { tier: 0 }, hopRun: 0 };
let band = 1, framing: 'full' | 'waist' = 'full';
const pos = { x: 0, z: 0, speed: 5 };
const verb = { view: () => view, core, framing: () => framing, setBandShift: (k: number) => { band = k; }, calibration: () => ({}) } as never;
const breach = new Breach(0, () => false) as Breach & { external?: boolean };
const cards = makeCards({ verb, breach, dolphin: () => pos });
const ctx = { random: () => 0.5, player: () => ({ x: 0, y: 0, z: 0, kind: 'swim', speed: 5 }), calibration: {} };
const byId = (id: string) => cards.find((c) => c.id === id)!;

{
  const reg = new EventRegistry();
  for (const c of cards) reg.add(c);
  ok('three cards, the ids the director expects, all for the dolphin and all leg work', reg.list().map((c) => c.id).join() === 'breach-line,deep-hold,porpoise-sprint' && reg.for('dolphin').length === 3 && cards.every((c) => c.usesLegs));
  ok('each has one plain unit and says which way is better', cards.map((c) => `${c.unit}:${c.better}`).join() === 'm:higher,s:higher,m:higher');
  ok('the hard ones are marked hard, the hold steady', byId('breach-line').effort === 'hard' && byId('porpoise-sprint').effort === 'hard' && byId('deep-hold').effort === 'steady');
}

// ---- the deep hold
{
  const c = byId('deep-hold');
  c.begin(ctx);
  ok('before anything: zero, and a cue that says a shallow squat counts', c.number() === 0 && /shallow squat counts/i.test(c.cue()), c.cue());
  core.diving = true; view.depthM = 0.6;
  for (let i = 0; i < 120; i++) c.update(DT);
  ok('a squat only counts once the dolphin is under', c.number() === 0);
  view.depthM = 3;
  for (let i = 0; i < 60 * 7; i++) c.update(DT);
  ok('seven seconds held is seven seconds', Math.abs(c.number() - 7) < 0.1 && /holding/i.test(c.cue()), c.number());
  core.diving = false;
  for (let i = 0; i < 60; i++) c.update(DT);
  ok('standing up keeps the best and offers a rest', Math.abs(c.number() - 7) < 0.1 && /rest/i.test(c.cue()));
  core.diving = true;
  for (let i = 0; i < 60 * 30; i++) c.update(DT);
  ok('the hold is capped, and then the cue asks the player up: no reward for a long painful hold', c.number() === EVENTS.HOLD_CAP_S && /up you come/i.test(c.cue()), c.number());
  ok('twenty seconds is the top mark', c.end() === 3);
  c.begin(ctx);
  for (let i = 0; i < 60 * 7; i++) c.update(DT);
  ok('seven seconds is the first mark', c.end() === 1);
  c.begin({ ...ctx, markFor: () => 2 } as never);
  ok('when the director hands in its own marks, they are used', c.end() === 2);
  core.diving = false;
  framing = 'waist';
  c.begin(ctx);
  ok('waist-up players are asked to fold', /fold forward/i.test(c.cue()));
  framing = 'full';
}

// ---- the porpoise sprint
{
  const c = byId('porpoise-sprint');
  pos.x = 0; pos.z = 0;
  c.begin(ctx);
  ok('the sprint shifts the kick band up while it runs', band === EVENTS.SPRINT_BAND);
  ok('with no surge it asks for kicks first', /kick/i.test(c.cue()));
  core.surge.tier = 1;
  ok('at ripple it asks for skips', /skip/i.test(c.cue()), c.cue());
  for (let i = 0; i < 60 * 30; i++) { pos.z += 8 * DT; c.update(DT); }
  ok('the number is the metres covered', Math.abs(c.number() - 240) <= 1, c.number());
  pos.x += 500; c.update(DT);
  ok('being put somewhere else is not distance', Math.abs(c.number() - 240) <= 1);
  core.hopRun = 3;
  ok('while skipping the cue shows the speed', /skipping/i.test(c.cue()));
  ok('8 m/s average is the second mark, and the band is put back', c.end() === 2 && band === 1);
  c.begin(ctx); c.abandon();
  ok('abandoning it puts the band back too', band === 1);
  core.hopRun = 0; core.surge.tier = 0;
}

// ---- the breach line
{
  const c = byId('breach-line');
  c.begin(ctx);
  ok('beginning it starts the Breach game in event mode (someone else draws it; rounds follow by themselves)', breach.active && breach.external === true && breach.auto === true);
  const v = { tier: 2, coil: 0, diving: false, leaps: 0, last: null as null | { metres: number; clean: boolean; burst: boolean }, chainLeft: 0, fold: false };
  const base = { phase: 'swim' as const, y: -2, waterline: 0, speed: 3, depth: 2, kickRate: 1.2, kicks: 0, floor: 9 };
  const step = (o: Record<string, unknown> = {}, n = 1) => { for (let i = 0; i < n; i++) breach.update(DT, { ...base, ...o, verb: { ...v } }); };
  step({}, 60 * 10 + 2);
  ok('its cue is the game\'s', /squat/i.test(c.cue()), c.cue());
  step({ phase: 'air', y: 3 }, 20);
  v.leaps = 1; v.last = { metres: 3.4, clean: true, burst: true }; v.chainLeft = 8;
  step({ y: -0.5 });
  ok('the chain in hand counts as it grows', c.number() === 3.4);
  step({ phase: 'air', y: 3 }, 20);
  v.leaps = 2; v.last = { metres: 3.0, clean: false, burst: true }; v.chainLeft = 0;
  step({ y: -0.5 });
  ok('the number is the metres of air in the best chain', c.number() === 6.4, c.number());
  ok('6.4 m of air in a chain is the second mark; ending it stops the game and gives the panel back', c.end() === 2 && !breach.active && breach.external === false);
}
done();
