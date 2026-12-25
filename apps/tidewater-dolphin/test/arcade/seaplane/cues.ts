// The cues a newcomer alights by (04 Seaplanes, 2026-12-25; F003): the cue to close the throttle comes a second and a
// half before the moment, not three, so she comes to rest nearer the mark and taxis less; and a player who comes at the
// mark from the side is told so (nothing was said before, and a newcomer flew on over the mark into the island).
//   npx tsx test/arcade/seaplane/cues.ts [--table]
import { ok, done } from '../_t';
import { BERTHS, ground, flySortie, type Policy, type RunResult } from './_headless';
// @ts-expect-error plain JS policies of the playtest harness
import sortiePolicy from '../../../../../tools/playtest/policies/fly-sortie.mjs';

{
  const { Sortie, ALIGHT_AT, CLOSE_LEAD_S } = await import('../../../src/arcade/craft/seaplane/Sortie');
  const F = await import('../../../src/arcade/craft/seaplane/FlightPhysics');
  const P = await import('../../../src/arcade/craft/seaplane/Pilot');
  const table = process.argv.includes('--table');
  const SPEC: Record<string, { draft: number; ride: number }> = { m33: { draft: 0.45, ride: 0.45 * 0.85 }, s6b: { draft: 0.5, ride: 0.5 * 0.85 }, mc72: { draft: 0.52, ride: 0.52 * 0.85 } };
  ok('the cue to close the throttle leads by a second and a half (it was three)', CLOSE_LEAD_S === 1.5);

  // ---- coming at the mark: from the sea, and from the side
  /** an aircraft in the air at cruise, `d` metres from the mark on the bearing `from` (0: due south of it, out to sea; π/2: to its east…), flying straight at it */
  const at = (id: string, d: number, from: number, o: { racing?: boolean; assist?: 'full' | 'standard'; shut?: boolean } = {}) => {
    const c = new Sortie(id, BERTHS[id], SPEC[id]);
    c.assist = o.assist ?? 'full'; c.enter(); c.phase = 'free';
    const s = c.s, A = F.aero(c.a);
    s.mode = 'air'; s.x = ALIGHT_AT.x + Math.sin(from) * d; s.z = ALIGHT_AT.z + Math.cos(from) * d; s.y = 60;
    s.chi = Math.atan2(ALIGHT_AT.x - s.x, ALIGHT_AT.z - s.z); s.gamma = 0; s.phi = 0; s.v = 2 * A.stall; s.airspeed = s.v; s.alpha = A.alphaStall / 4; s.engine = true; s.power = 0.4; s.startT = 0;
    c.pilot.lever = c.notches[2]; c.pilot.notch = 2;
    if (o.shut) { c.pilot.lever = 0; c.pilot.notch = 0; s.power = 0; }
    if (o.racing) (c as unknown as { racing: boolean }).racing = true;
    for (let t = 0; t < 1.2; t += 1 / 60) c.step(1 / 60, { body: null, keys: { ...P.NO_KEYS }, wind: { x: 0, z: 0 }, waterH: 0, ground }, true);
    return { c, hint: c.hint('body')?.text ?? '', keys: c.hint('keyboard')?.text ?? '', cue: (c.telemetry() as { cue: string }).cue };
  };
  for (const id of ['m33', 's6b', 'mc72']) {
    const east = at(id, 1500, Math.PI / 2), west = at(id, 1500, -Math.PI / 2), south = at(id, 1500, 0);
    ok(`${id}: flying at the mark from 1.5 km to its east or its west she is told she is not lined up, and what to do; from the sea she is not told that`, east.c.cue.wide && west.c.cue.wide && /Not lined up to alight: lean to turn out to sea/.test(east.hint) && /Not lined up to alight: turn out to sea/.test(east.keys) && east.cue === 'wide' && !south.c.cue.wide && !/Not lined up/.test(south.hint), { east: east.hint, south: south.hint || '(nothing)', cue: [east.cue, south.cue] });
  }
  ok('from 6 km to the east nothing is said yet: she has room to line up; and nothing while she is racing', !at('m33', 6000, Math.PI / 2).c.cue.wide && !at('mc72', 9000, Math.PI / 2).c.cue.wide && !at('m33', 1500, Math.PI / 2, { racing: true }).c.cue.wide);
  ok('with the throttle already shut she is gliding in to alight where she is: she is not told to turn out to sea (seen for 0.9 s in a page, one metre up)', !at('m33', 1500, Math.PI / 2, { shut: true }).c.cue.wide && (at('m33', 1500, Math.PI / 2, { shut: true }).c.telemetry() as { cue: string }).cue !== 'wide' && at('m33', 1500, Math.PI / 2).c.cue.wide);
  ok('the line fits a pill: under 90 characters by body and by keys', at('m33', 1500, Math.PI / 2).hint.length < 90 && at('m33', 1500, Math.PI / 2).keys.length < 90, at('m33', 1500, Math.PI / 2).hint.length);

  // ---- a newcomer's alighting by the cues alone: where she comes to rest, with the lead as it was and as it is
  const pol = sortiePolicy as Policy;
  interface Rest { short: number; taxiS: number; ok: boolean; goRounds: number; seconds: number }
  const newcomer = (plane: string, lead: number | null): Rest => {
    let touched = false, rest: number | null = null;
    const step = Sortie.prototype.step;
    Sortie.prototype.step = function (this: InstanceType<typeof Sortie>, dt, input, active) {
      if (lead !== null) this.closeLeadS = lead;
      const wasAir = this.s.mode === 'air';
      const o = step.call(this, dt, input, active);
      if (wasAir && this.s.mode === 'water' && this.pilot.lever < 0.02) touched = true;
      if (touched && rest === null && this.s.mode === 'water' && (this.s.v < 3 || this.pilot.lever > 0.02)) rest = this.s.z - ALIGHT_AT.z;
      return o;
    };
    let r: RunResult;
    try { r = flySortie(pol, { plane, persona: 'newcomer' }); } finally { Sortie.prototype.step = step; }
    return { short: Math.round(rest ?? 9999), taxiS: Number(r.score['taxi back (s)']), ok: String(r.score.verdict).startsWith('PASS') && r.score.mishaps === 0, goRounds: Number(r.score['go-rounds']), seconds: Math.round(r.seconds) };
  };
  for (const plane of ['m33', 's6b', 'mc72']) {
    const was = newcomer(plane, 3), now = newcomer(plane, null);
    if (table) console.log(`     ${plane}: lead 3 s: at rest ${was.short} m short of the mark, taxi ${was.taxiS} s, ${was.seconds} s in all · lead 1.5 s: ${now.short} m short, taxi ${now.taxiS} s, ${now.seconds} s in all`);
    ok(`${plane}, a newcomer by the cues alone (04's point mass): with the lead at 1.5 s she comes to rest at least 50 m nearer the mark than with 3 s, short of it still (she never overruns), and taxis for less; no mishap, no go-round either way`, was.ok && now.ok && now.short < was.short - 50 && now.short > -60 && now.taxiS < was.taxiS && now.goRounds === 0 && was.goRounds === 0, { lead3: was, lead1_5: now });
  }
}
done();
