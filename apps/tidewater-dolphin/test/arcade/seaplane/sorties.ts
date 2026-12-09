// Whole sorties by body, without a screen (see _headless.ts for exactly what is real here and what
// is a stand-in): the playtest policies fly each aircraft as three kinds of player through the
// real tracker chain and the real craft logic, over the bay's own terrain, in the bay's own breeze
// (7 m/s off the land: every take-off down the bay has it on the tail).
//   npx tsx test/arcade/seaplane/sorties.ts            every check (about twenty seconds)
//   npx tsx test/arcade/seaplane/sorties.ts --table    also print one line per sortie
//
// These are level 1 evidence that the pieces fit (docs/arcade/design/GAMEPLAY_VALIDATION.md). They
// are not the browser playtests: the swim to the float, the fleet's boarding rule, colliders, waves
// and everything drawn are not in them.
import { ok, done } from '../_t';
import { flySortie, type Policy, type RunResult } from './_headless';
// @ts-expect-error plain JS policies of the playtest harness
import sortiePolicy from '../../../../../tools/playtest/policies/fly-sortie.mjs';
// @ts-expect-error plain JS policies of the playtest harness
import lapPolicy from '../../../../../tools/playtest/policies/fly-lap.mjs';

{
  const table = process.argv.includes('--table');
  const pol = sortiePolicy as Policy, lap = lapPolicy as Policy;
  const NAMES: Record<string, string> = { m33: 'Macchi M.33', s6b: 'Supermarine S.6B', mc72: 'Macchi-Castoldi M.C.72' };
  const planes = ['m33', 's6b', 'mc72'];
  const pass = (r: RunResult): boolean => String(r.score.verdict).startsWith('PASS');
  const clean = (r: RunResult): boolean => pass(r) && r.score.mishaps === 0 && r.score['tows back'] === 0 && !String(r.score.verdict).includes('erratic');
  const line = (what: string, r: RunResult): void => { if (table) console.log(`     ${what}: ${Math.round(r.seconds)} s · run ${r.score['take-off run']} · closed ${r.score['throttle closed']} · alighted ${r.score.alighting} · go-rounds ${r.score['go-rounds']} · mishaps ${r.score.mishaps} · lost ${r.score['times lost by the tracker']}`); };
  const brief = (r: RunResult): Record<string, unknown> => ({ verdict: String(r.score.verdict).slice(0, 60), seconds: Math.round(r.seconds), run: r.score['take-off run'], alighting: r.score.alighting, stuck: r.score.stuck, last: r.notes.slice(-2).map((n) => n.note) });
  let wall = 0, flown = 0;
  const fly = (p: Policy, o: Parameters<typeof flySortie>[1]): RunResult => { const r = flySortie(p, o); wall += r.wallMs; flown++; return r; };

  // ================================================================ the regular player, standard aid
  const regular: Record<string, RunResult> = {};
  for (const plane of planes) {
    const r = regular[plane] = fly(pol, { plane, persona: 'regular' });
    line(`${plane} regular`, r);
    ok(`${NAMES[plane]}, regular player, standard aid: a whole sortie by body (board, start, cast off, take off, climb, out, back, alight, taxi in, step off) with no mishap`, clean(r) && r.seconds < 320, brief(r));
  }
  ok('the three are not one aircraft in a body\'s hands: the M.33 is off the water slowest and closes her throttle nearest home', Number(String(regular.m33.score['take-off run']).match(/off at (\d+)/)![1]) < 150 && Number(String(regular.s6b.score['take-off run']).match(/off at (\d+)/)![1]) > 195 && Number(String(regular.m33.score['throttle closed']).match(/^(\d+)/)![1]) < 0.7 * Number(String(regular.s6b.score['throttle closed']).match(/^(\d+)/)![1]), { m33: regular.m33.score['take-off run'], s6b: regular.s6b.score['take-off run'], mc72: regular.mc72.score['take-off run'] });
  ok('the S.6B swings on her run and is held by a lean; the M.C.72 does not swing', Number(String(regular.s6b.score['take-off run']).match(/swung (\d+)/)![1]) >= 4 && Number(String(regular.mc72.score['take-off run']).match(/swung (\d+)/)![1]) <= 4, { s6b: regular.s6b.score['take-off run'], mc72: regular.mc72.score['take-off run'] });

  // ================================================================ the newcomer, full aid: only what the prompt says
  for (const plane of planes) {
    const r = fly(pol, { plane, persona: 'newcomer' });
    line(`${plane} newcomer`, r);
    ok(`${NAMES[plane]}, newcomer (does only what the prompt says, leans two thirds, never leans back or forward), full aid: the whole sortie with no mishap`, clean(r) && r.seconds < 420, brief(r));
    const prompts = ((r.mem.log as { prompts: string[] }).prompts ?? []).join(' | ');
    ok(`${NAMES[plane]}, newcomer: the prompts alone carried them: start, full power, cruise power, turn back, close the throttle, taxi in, close it at the float, step off`,
      /Spread both arms to start/.test(prompts) && /Hold both arms out for full power/.test(prompts) && /cruise power/.test(prompts) && /turn back/i.test(prompts) && /Dip and stay down to close the throttle: she will glide in/.test(prompts) && /taxi power/.test(prompts) && /step off/.test(prompts), { shown: (r.mem.log as { prompts: string[] }).prompts.length });
  }

  // ================================================================ the erratic player: every mistake ends somewhere
  {
    const all: RunResult[] = [];
    let mistakes = 0, lost = 0, mishaps = 0, tows = 0;
    for (const plane of planes) for (const seed of [1, 2, 3]) {
      const r = fly(pol, { plane, persona: 'erratic', seed });
      line(`${plane} erratic ${seed}`, r);
      all.push(r);
      mistakes += ((r.mem.log as { mistakes: string[] }).mistakes ?? []).length; lost += Number(r.score['times lost by the tracker']); mishaps += Number(r.score.mishaps); tows += Number(r.score['tows back']);
    }
    const bad = all.filter((r) => !pass(r));
    ok(`an erratic player (tracking drop-outs, out of frame, leans held too long, leaning forward too long, arms out or sitting down at the wrong moment), three times in each aircraft: never stuck, ashore at the end every time`, bad.length === 0, bad.length ? bad.map(brief) : { sorties: all.length, mistakes, 'times lost by the tracker': lost, mishaps, tows });
    ok('and every mishap ended in a tow back to the mooring', mishaps === tows, { mishaps, tows });
    ok('the mistakes were real ones: over forty of them, and the tracker lost the player more than ten times', mistakes > 40 && lost > 10, { mistakes, lost });
  }

  // ================================================================ ten in a row, in ten winds
  {
    // the way the air moves, m/s (x east, z out to sea): calm, Tidewater's breeze, on shore, off shore, along the coast both ways, the quarters
    const winds = [{ x: 0, z: 0 }, { x: 6.34, z: 2.96 }, { x: 0, z: -6 }, { x: 0, z: 5 }, { x: 7, z: 0 }, { x: -7, z: 0 }, { x: 4, z: -4 }, { x: -4, z: 4 }, { x: -5, z: -3 }, { x: 2, z: 6.7 }];
    for (const plane of planes) {
      const runs = winds.map((wind, i) => fly(pol, { plane, persona: 'regular', seed: i + 1, wind }));
      const bad = runs.map((r, i) => ({ r, i })).filter(({ r }) => !clean(r));
      if (table) runs.forEach((r, i) => line(`${plane} regular, wind ${winds[i].x}/${winds[i].z}`, r));
      const secs = runs.map((r) => Math.round(r.seconds));
      ok(`${NAMES[plane]}, regular player: ten sorties in a row, each in a different wind (calm to 7 m/s, from every side), without a mishap`, bad.length === 0, bad.length ? bad.map(({ r, i }) => ({ wind: winds[i], ...brief(r) })) : { seconds: `${Math.min(...secs)} to ${Math.max(...secs)}`, 'go-rounds': runs.reduce((n, r) => n + Number(r.score['go-rounds']), 0) });
    }
  }

  // ================================================================ the pylon course
  for (const plane of planes) {
    const r = fly(lap, { plane, persona: 'regular', laps: 2, seconds: 900 });
    const laps = ((r.mem.log as { laps?: { seconds: number; clean: boolean; ghost: boolean; mark: number }[] }).laps ?? []);
    if (table) console.log(`     ${plane} laps: ${r.score.laps}`);
    ok(`${NAMES[plane]}: two laps of the island inside a whole sortie: both clean, the second (turns begun early, close to the pylons) faster than the first (wide), and flown beside the first lap's ghost`, pass(r) && laps.length === 2 && laps.every((l) => l.clean) && laps[1].seconds < laps[0].seconds - 3 && laps[1].ghost && !laps[0].ghost, laps.length ? { laps: laps.map((l) => `${l.seconds} s, mark ${l.mark}`), better: r.score['a better line gave a better time'] } : brief(r));
  }

  // ================================================================ the Moanara Isles
  // The world of branch bodyarcade-tidewater-archipelago, on its own terrain (moanara-heights.json) and its own
  // course, before that branch is merged: the home cove kept its place, so the same sortie has to work unchanged.
  for (const plane of planes) {
    const r = fly(pol, { plane, persona: 'regular', world: 'moanara' });
    line(`moanara ${plane} regular`, r);
    ok(`Moanara, ${NAMES[plane]}, regular player: the same whole sortie by body from the same berth, with no mishap`, clean(r) && r.seconds < 330, brief(r));
    const nw = fly(pol, { plane, persona: 'newcomer', world: 'moanara' });
    line(`moanara ${plane} newcomer`, nw);
    ok(`Moanara, ${NAMES[plane]}, newcomer at the full aid, doing only what the prompt says: a whole sortie with no mishap and no tow`, clean(nw) && nw.seconds < 480, brief(nw));
    const er = fly(pol, { plane, persona: 'erratic', world: 'moanara' });
    line(`moanara ${plane} erratic`, er);
    ok(`Moanara, ${NAMES[plane]}, a player who makes mistakes on a schedule: every one ends in a recovery, a tow or a completed sortie, never a stuck state`, pass(er) && er.score.stuck === 'never', brief(er));
    const lp = fly(lap, { plane, persona: 'regular', laps: 2, world: 'moanara', seconds: 1100 });
    const laps = ((lp.mem.log as { laps?: { seconds: number; clean: boolean; ghost: boolean; mark: number }[] }).laps ?? []);
    if (table) console.log(`     moanara ${plane} laps: ${lp.score.laps}`);
    ok(`Moanara, ${NAMES[plane]}: two laps round both islands inside a whole sortie, at full power: both clean, the second (turns begun early) faster than the first (wide) and beside its ghost, no mishap`, pass(lp) && laps.length === 2 && laps.every((l) => l.clean) && laps[1].seconds < laps[0].seconds - 3 && laps[1].ghost && lp.score.mishaps === 0, { verdict: String(lp.score.verdict).slice(0, 50), laps: lp.score.laps });
  }

  console.log(`     ${flown} sorties flown without a screen in ${(wall / 1000).toFixed(1)} s`);
}

done();
