// The boarding rule (src/arcade/kernel/boarding.ts) against the float as it is laid out: three
// seaplanes alongside the seaward edge, two rowing boats behind the float on the shore side.
//   npx tsx test/arcade/kernel/boarding.ts
import { ok, done } from '../_t';
import { ArmsUpGesture, Boarding, OfferHistory, chooseCraft, craftInReach, hullDistance, nextCraft, type BoardCandidate } from '../../../src/arcade/kernel/boarding';

// world/DockSite.js on 2026-12-06 (metres; +z is out to sea; the float lies along x from 14 to 53.45,
// z from −2.85 to −0.35). Seaplanes are boarded at their dock-side float; every hull points west.
const WEST = -Math.PI / 2;
const swim = 2; // a swimmer's extra reach
const at = (id: string, x: number, z: number, span: number, radius: number): BoardCandidate => ({ id, x, y: 0, z, psi: WEST, span, radius });
const FLEET = (extra = swim): BoardCandidate[] => [
  at('rowboat', 41.5, -3.8, 1.8, 10 + extra),
  at('scull', 27, -3.35, 3, 10 + extra),
  at('m33', 44, 0.18, 1, 7 + extra),
  at('mc72', 32.5, 0.16, 2.5, 7 + extra),
  at('s6b', 21, 0.17, 2.5, 7 + extra),
];
const SOUTH = Math.PI, NORTH = 0, EAST = Math.PI / 2;
const ALL = [SOUTH, EAST, WEST, NORTH, null];
const who = (x: number, z: number, heading: number | null, prev: string | null = null, fleet = FLEET()): string | null => chooseCraft({ x, y: -1, z, heading }, fleet, prev)?.id ?? null;
const always = (x: number, z: number, id: string, fleet = FLEET()): boolean => ALL.every((h) => who(x, z, h, null, fleet) === id);

{
  const h = hullDistance(FLEET()[1], 24.2, -1.6), e = hullDistance(FLEET()[1], 20, -3.35);
  ok('the hull is a line: 2.8 m from amidships a swimmer is still alongside the scull (1.75 m abeam, nothing off the end)', Math.abs(h.d - 1.75) < 0.01 && h.along === 0 && Math.abs(h.across - 1.75) < 0.01);
  ok('four metres past her stern is four metres off the end', Math.abs(e.d - 4) < 0.01 && Math.abs(e.along - 4) < 0.01 && e.across < 0.01);
}

// ---- the Dec 5 regression: a swimmer who wanted a boat was only ever offered a seaplane.
// The dolphin cannot reach the boats' side of the float (water under 1.8 m is shore to the swim
// simulation), so it comes in from the sea and is held a few metres off the seaward edge.
ok('off the seaward edge, level with the scull, between the S.6B and the M.C.72: the scull, whichever way the swimmer faces', always(27, 2.5, 'scull') && always(25.5, 4, 'scull') && always(28.5, 1, 'scull'), ALL.map((h) => who(27, 2.5, h)));
ok('off the seaward edge, level with the rowboat, under the M.33\'s bow: the rowboat', always(41.5, 2, 'rowboat') && always(41, 0.5, 'rowboat'), ALL.map((h) => who(41.5, 2, h)));
ok('under the float beside either boat: that boat', always(27, -1.5, 'scull') && always(41.3, -1.4, 'rowboat'));
ok('level with each seaplane\'s dock-side float: that seaplane', always(44, 2, 'm33') && always(32.5, 2.2, 'mc72') && always(21, 2.2, 's6b') && always(33.5, 6, 'mc72'), [who(44, 2, SOUTH), who(32.5, 2.2, SOUTH), who(21, 2.2, SOUTH)]);
for (const c of FLEET()) ok(`a swimmer 1.5 m off the ${c.id}, facing it, is offered the ${c.id}`, who(c.x, c.z + 1.5, SOUTH) === c.id, who(c.x, c.z + 1.5, SOUTH));
ok('where one hull ends and the next begins the offer changes within about a metre (a seaplane\'s float that close is nearer than a boat across the float)', who(28.9, 2, SOUTH) === 'scull' && who(30, 2, SOUTH, 'scull') === 'mc72' && who(24.6, 2, SOUTH) === 'scull' && who(23.6, 2, SOUTH, 'scull') === 's6b', [who(28.9, 2, SOUTH), who(30, 2, SOUTH, 'scull'), who(24.6, 2, SOUTH), who(23.6, 2, SOUTH, 'scull')]);

// ---- facing: it decides where the player is alongside nothing
ok('in the middle of the gap between the M.C.72 and the rowboat (x 35 to 39.7), facing decides', who(37.4, 1.5, EAST) === 'rowboat' && who(37.4, 1.5, WEST) === 'mc72', [who(37.4, 1.5, EAST), who(37.4, 1.5, WEST)]);
ok('with no heading known the nearer hull end wins', who(36, 1.5, null) === 'mc72' && who(39, 1.5, null) === 'rowboat');

// ---- steady: the offer does not flicker between neighbours
{
  // a swimmer carried east along the seaward edge past all five craft, weaving a little
  const offers: (string | null)[] = [];
  let prev: string | null = null;
  for (let x = 16; x <= 47; x += 0.05) { prev = who(x, 2.5 + 0.8 * Math.sin(x * 3), EAST + 0.4 * Math.sin(x * 7), prev); if (offers.at(-1) !== prev) offers.push(prev); }
  ok('carried along the float past all five craft, each is offered once, in order, and the offer never flickers back', JSON.stringify(offers) === JSON.stringify(['s6b', 'scull', 'mc72', 'rowboat', 'm33']), offers);
  ok('on the line where two craft are equally good, the one already on offer is kept', who(29.16, 2, null, 'mc72') === 'mc72' && who(29.16, 2, null, 'scull') === 'scull');
}

// ---- reach
ok('twenty metres off, nothing is offered', who(27, 20, SOUTH) === null);
ok('at the edge of reach the craft on offer is held a little farther out, so the offer does not blink', who(41.5, 8.4, SOUTH) !== 'rowboat' && who(41.5, 8.4, SOUTH, 'rowboat') === 'rowboat' && who(41.5, 10, SOUTH, 'rowboat') !== 'rowboat', [who(41.5, 8.4, SOUTH), who(41.5, 8.4, SOUTH, 'rowboat'), who(41.5, 10, SOUTH, 'rowboat')]);
ok('the boats lie behind the float: a swimmer reaches the scull from eight metres off the seaward edge (as far as a seaplane\'s float is reached from), and not from ten', who(27, 7.6, SOUTH) === 'scull' && who(27, 10, SOUTH) !== 'scull' && who(21, 8.5, SOUTH) === 's6b' && who(21, 10, SOUTH) === null, [who(27, 7.6, SOUTH), who(27, 10, SOUTH), who(21, 8.5, SOUTH), who(21, 10, SOUTH)]);
ok('on foot the reach is shorter than for a swimmer', craftInReach({ x: 41.5, y: 0.6, z: 7, heading: null }, FLEET(0)).every((s) => s.id !== 'rowboat') && craftInReach({ x: 41.5, y: -1, z: 7, heading: null }, FLEET(2)).some((s) => s.id === 'rowboat'));
ok('a craft far above or below is not offered (an aircraft overhead)', chooseCraft({ x: 44, y: -1, z: 2, heading: SOUTH }, FLEET().map((c) => (c.id === 'm33' ? { ...c, y: 40 } : c)), null)?.id !== 'm33');
ok('walking the float: level with the scull she is offered, level with the M.C.72\'s float it is', always(27, -1.6, 'scull', FLEET(0)) && always(32.5, -1.6, 'mc72', FLEET(0)) && always(41.5, -1.6, 'rowboat', FLEET(0)) && always(44, -1.6, 'm33', FLEET(0)));

// ---- N: the next craft within reach
{
  const p = { x: 29, y: -1, z: 0.5, heading: SOUTH };
  const reach = craftInReach(p, FLEET()).map((s) => s.id);
  const seen = new Set<string>();
  let cur: string | null = reach[0];
  for (let i = 0; i < reach.length; i++) { seen.add(cur!); cur = nextCraft(p, FLEET(), cur); }
  ok('N goes round every craft within reach and comes back to the first', reach.length >= 3 && seen.size === reach.length && cur === reach[0], reach);
}

// ---- the arms-up gesture
{
  const g = new ArmsUpGesture();
  const dt = 1 / 60;
  let started = 0, fired = 0, firedAt = -1, t = 0;
  const step = (up: boolean, seconds: number): void => { for (let i = 0; i < Math.round(seconds / dt); i++) { const r = g.update(dt, up); t += dt; if (r.started) started++; if (r.fired) { fired++; firedAt = t; } } };
  step(false, 0.5);
  step(true, 0.4);
  ok('the gesture starts on the first frame the arms are up, and has not fired at 0.4 s', started === 1 && fired === 0 && g.active);
  step(false, 0.1); step(true, 0.5);
  ok('a dropout of a tenth of a second does not restart the hold: it fires about 0.8 s of arms-up after it began', started === 1 && fired === 1 && firedAt > 1.3 && firedAt < 1.5, { started, fired, firedAt: +firedAt.toFixed(2) });
  step(true, 4);
  ok('held up for four more seconds it does not fire again (boarding never turns into stepping straight off)', fired === 1);
  step(false, 0.2); step(true, 0.5);
  ok('the arms must come properly down before it can start again', started === 1 && fired === 1);
  step(false, 0.5); step(true, 0.9);
  ok('down, then up again: a second gesture', started === 2 && fired === 2);
  step(false, 1); step(true, 0.3); step(false, 0.5);
  ok('arms dropped before the hold completes: nothing fires and the latch is released', fired === 2 && !g.active);
}

// ---- what the player is answering
{
  const h = new OfferHistory();
  h.note(0, null); h.note(10, 's6b'); h.note(11.2, 'scull'); h.note(11.9, 'mc72');
  ok('the offer changed 0.3 s before the arms arrived up: the player was answering the one before it', h.answered(12.2) === 'scull', h.answered(12.2));
  ok('an offer that has stood for more than half a second is the answer', h.answered(12.5) === 'mc72' && h.answered(11.0) === 's6b');
  ok('nothing was on offer half a second ago: nothing is assumed', h.answered(10.3) === null);
  for (let t = 13; t < 30; t += 1 / 60) h.note(t, 'mc72');
  ok('a long-standing offer is still remembered after the record is trimmed', h.answered(30) === 'mc72');
  // the gesture says how long ago the arms began to rise: slow arms answer an older offer
  const g = new ArmsUpGesture();
  let ago = 0;
  for (let i = 0; i < 60; i++) g.update(1 / 60, false, 0.05);
  for (let i = 0; i < 54; i++) { const r = g.update(1 / 60, i >= 53, Math.min(1, 0.05 + i * 0.0125)); if (r.started) ago = r.ago; }
  ok('slow arms answer an older offer: 0.6 s from leaving the sides to arriving up, plus a reaction time, is about 0.9 s back', ago > 0.8 && ago < 0.95, +ago.toFixed(2));
}

// ---- the whole exchange, as the fleet runs it (Boarding): the playtest of 2026-12-06, replayed
{
  // The dolphin is carried east along the float's seaward edge at 5 m/s. Level with the scull the
  // prompt offers her; the player sees it 0.22 s later, takes 0.45 s to get both arms up and holds
  // them. By the time the hold completes they are level with the M.C.72's float.
  const run = (reactionS: number, riseS: number): { sawOffer: string | null; boarded: string | null; offerAtFire: string | null; x: number; prompts: string[] } => {
    const b = new Boarding();
    const dt = 1 / 60;
    let x = 22, decidedAt = -1, t = 0, boarded: string | null = null, sawOffer: string | null = null, offerAtFire: string | null = null;
    const prompts: string[] = [];
    while (x < 40 && !boarded) {
      x += 5 * dt; t += dt;
      const p = { x, y: -1, z: 4.2, heading: EAST };
      const offerNow = chooseCraft(p, FLEET(), prompts.at(-1) ?? null)?.id ?? null;
      if (decidedAt < 0 && offerNow === 'scull') decidedAt = t + reactionS; // the player wants the scull and has now seen her offered
      const raised = decidedAt >= 0 && t >= decidedAt ? Math.min(1, (t - decidedAt) / riseS) : 0;
      const out = b.update(dt, p, FLEET(), { up: raised > 0.7, raised });
      if (out.target && prompts.at(-1) !== out.target) prompts.push(out.target);
      if (decidedAt >= 0 && Math.abs(t - decidedAt) < dt / 2) sawOffer = out.target;
      if (out.fired) { boarded = out.target; offerAtFire = chooseCraft(p, FLEET(), null)?.id ?? null; }
    }
    return { sawOffer, boarded, offerAtFire, x: +x.toFixed(1), prompts };
  };
  const a = run(0.22, 0.45);
  ok('carried past at 5 m/s: offered the scull, arms up, and the scull is boarded although the M.C.72 has the offer by then (before the fix: the M.C.72)', a.sawOffer === 'scull' && a.boarded === 'scull' && a.offerAtFire === 'mc72', a);
  ok('while the arms are up the prompt stays on the craft being boarded', a.prompts.join('>') === 's6b>scull', a.prompts);
  const slow = run(0.4, 0.8);
  ok('a slower player (0.4 s to react, 0.8 s to raise the arms) still boards the scull', slow.boarded === 'scull', slow);
}
{
  // standing still beside a craft, arms up: boarded; the arms stay up: the same gesture does not step off again
  const b = new Boarding();
  const p = { x: 27, y: -1, z: 2, heading: SOUTH };
  let fires = 0, target: string | null = null;
  for (let i = 0; i < 300; i++) { const o = b.update(1 / 60, p, FLEET(), { up: i > 30, raised: i > 30 ? 1 : 0 }); if (o.fired) { fires++; target = o.target; } }
  ok('at rest level with the scull, arms up: boarded once, the scull', fires === 1 && target === 'scull');
  let off = 0;
  for (let i = 0; i < 300; i++) if (b.aboard(1 / 60, { up: true, raised: 1 }).fired) off++;
  ok('aboard with the arms still up: it does not step off', off === 0);
  for (let i = 0; i < 30; i++) b.aboard(1 / 60, { up: false, raised: 0 });
  for (let i = 0; i < 60; i++) if (b.aboard(1 / 60, { up: true, raised: 1 }).fired) off++;
  ok('arms down, then up again: steps off', off === 1);
  // the rowboat playtest of 2026-12-06: arms raised while she was still running in, three seconds
  // before she was near enough to step off
  for (let i = 0; i < 30; i++) b.aboard(1 / 60, { up: false, raised: 0 });
  let early = 0, at = -1;
  for (let i = 0; i < 300; i++) { const allowed = i >= 180; if (b.aboard(1 / 60, { up: true, raised: 1 }, allowed).fired) { if (!allowed) early++; if (at < 0) at = i; } }
  ok('arms held up before she is near enough to step off: nothing happens until she is, then it steps off at once', early === 0 && at === 180, { early, at });
  let again = 0;
  for (let i = 0; i < 300; i++) if (b.aboard(1 / 60, { up: true, raised: 1 }, true).fired) again++;
  ok('and having stepped off, the arms still up do nothing more', again === 0);
}
{
  // arms already up while swimming in from out of reach: boards when a craft comes within reach
  const b = new Boarding();
  let z = 16, boardedAt = -1, target: string | null = null;
  for (let i = 0; i < 400 && boardedAt < 0; i++) {
    z -= 2 / 60;
    const o = b.update(1 / 60, { x: 44, y: -1, z, heading: SOUTH }, FLEET(), { up: true, raised: 1 });
    if (o.fired) { boardedAt = z; target = o.target; }
  }
  ok('arms held up from out of reach: boarded on coming within reach of the M.33 (nine metres), not before', target === 'm33' && boardedAt < 9.2 && boardedAt > 8.8, { target, z: +boardedAt.toFixed(2) });
}
{
  // N pins the next craft; Tidewater's own prompt silences the offer; a swimmer gliding out of reach keeps the offer a moment
  const b = new Boarding();
  const p = { x: 29.5, y: -1, z: 1, heading: SOUTH };
  const idle = { up: false, raised: 0 };
  const first = b.update(1 / 60, p, FLEET(), idle).target;
  const second = b.update(1 / 60, p, FLEET(), { ...idle, next: true }).target;
  let held = true;
  for (let i = 0; i < 120; i++) held = held && b.update(1 / 60, p, FLEET(), idle).target === second;
  ok('N offers the next craft within reach and keeps it there', first !== null && second !== null && second !== first && held, [first, second]);
  ok('when the walker has a prompt of its own, nothing is offered', b.update(1 / 60, p, FLEET(), { ...idle, suppress: true }).target === null);
  const c = new Boarding();
  c.update(1 / 60, { x: 27, y: -1, z: 4.4, heading: NORTH }, FLEET(), idle);
  const away = { x: 27, y: -1, z: 16, heading: NORTH };
  ok('gliding on out of reach, the craft stays on offer for a few seconds', c.update(1 / 60, away, FLEET(), idle).target === 'scull');
  let gone = false;
  for (let i = 0; i < 300; i++) gone = c.update(1 / 60, away, FLEET(), idle).target === null;
  ok('and then is no longer offered', gone);
}

done();
