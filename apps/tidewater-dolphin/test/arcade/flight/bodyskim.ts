// A whole sortie by body with a lean forward for the water in it (04 Seaplanes, 2026-12-25; F006): 04's own sortie
// policy (tools/playtest/policies/fly-sortie.mjs, FLY_SKIM), its synthetic body, the tracker chain, the Pilot, the
// flying aid, the rigid aircraft and its contact with the water, without a screen. What the page run on the box flies.
//   npx tsx test/arcade/flight/bodyskim.ts [--table]
// A regular player leans forward on the way out, at cruise power: 0.4 of a full lean at the standard level, 0.8 at the
// fullest (a newcomer's level, where a lean must be meant). Each must touch the sea gently, fly on, and bring the WHOLE
// sortie home with no mishap, as before. With the skim left out of the flight layer (?flyWithout=skim) and in 04's
// point mass, the same lean never touches.
import { ok, done } from '../_t';
import { flySortie, type Policy, type RunResult } from '../seaplane/_headless';
import { Sortie } from '../../../src/arcade/craft/seaplane/Sortie';
import { Flyer } from '../../../src/arcade/flight/flyer';
import { PRESETS, type PresetId } from '../../../src/arcade/flight/modes';

const table = process.argv.includes('--table');
let mode: { preset: PresetId; rigid: boolean; skim: boolean } = { preset: 'arcade', rigid: true, skim: true };
// every Sortie made from here on is given a flyer on its first step (what flight/module.ts does in the page)
const step = Sortie.prototype.step;
Sortie.prototype.step = function (this: Sortie, dt, input, active) {
  if (!this.flyer) { const f = new Flyer(this.id); f.bodyRigid = mode.rigid; f.skimOn = mode.skim; f.preset = PRESETS[mode.preset]; f.cmd.source = 'body'; this.flyer = f; }
  const f = this.flyer as Flyer;
  if (this.phase !== 'free' || this.wreck > 0) f.reset();
  return step.call(this, dt, input, active);
};
const NAMES: Record<string, string> = { m33: 'M.33', s6b: 'S.6B', mc72: 'M.C.72' };
interface Skim { lean: number; touched: boolean; afterS: number | null; kmhAtTouch: number | null; metMs: number | null; contacts: number; pushMostW: number; lowestM: number; heldAtM: number | null; damage: number; crash: string; endedBy: string }
const fly = async (lean: number, plane: string, persona: 'regular' | 'newcomer', assist?: 'full' | 'standard'): Promise<{ r: RunResult; k: Skim }> => {
  process.env.FLY_SKIM = String(lean);
  // (the policy reads FLY_SKIM when it is loaded: a fresh copy for each lean)
  const pol = (await import(`../../../../../tools/playtest/policies/fly-sortie.mjs?skim=${lean}`)).default as Policy;
  const r = flySortie(pol, { plane, persona, ...(assist ? { assist } : {}) });
  const k = (r.score as unknown as { skim: Skim }).skim;
  if (table) console.log(`     ${NAMES[plane]} ${persona} lean ${lean} ${mode.rigid ? (mode.skim ? '' : '(skim left out)') : '(point mass)'}: ${String(r.score['a lean forward for the water']).slice(0, 210)} | ${Math.round(r.seconds)} s | ${String(r.score.verdict).slice(0, 40)}`);
  return { r, k };
};
const pass = (r: RunResult): boolean => String(r.score.verdict).startsWith('PASS') && r.score.mishaps === 0 && r.score['tows back'] === 0;

for (const preset of ['arcade', 'realistic'] as PresetId[]) {
  mode = { preset, rigid: true, skim: true };
  for (const plane of ['m33', 's6b', 'mc72']) {
    const { r, k } = await fly(0.4, plane, 'regular');
    ok(`${NAMES[plane]}, ${preset}, a regular player by body (standard level): leans forward 0.4 on the way out, touches the sea at under a metre and a half a second with no damage, stands up, and brings the whole sortie home with no mishap`, !!k && k.touched && (k.metMs ?? 9) < 1.5 && k.damage === 0 && !k.crash && pass(r), k ? { afterS: k.afterS, kmh: k.kmhAtTouch, metMs: k.metMs, contacts: k.contacts, pushW: +k.pushMostW.toFixed(2), seconds: Math.round(r.seconds), verdict: String(r.score.verdict).slice(0, 30) } : r.score.verdict);
    const n = await fly(0.8, plane, 'regular', 'full');
    ok(`${NAMES[plane]}, ${preset}, the same player at the fullest level (a newcomer's): a lean of 0.8 is meant, and she too touches gently (under a metre and a half a second, no damage) and comes home`, !!n.k && n.k.touched && (n.k.metMs ?? 9) < 1.5 && n.k.damage === 0 && !n.k.crash && pass(n.r), n.k ? { afterS: n.k.afterS, kmh: n.k.kmhAtTouch, metMs: n.k.metMs, contacts: n.k.contacts, seconds: Math.round(n.r.seconds), verdict: String(n.r.score.verdict).slice(0, 30) } : n.r.score.verdict);
  }
}
// ---- a newcomer's small lean changes nothing: the floor holds
{
  mode = { preset: 'arcade', rigid: true, skim: true };
  const { r, k } = await fly(0.3, 'm33', 'newcomer');
  ok('a newcomer leaning forward 0.3 (a slouch) is not let down: never under 11 m in 75 s, and the sortie comes home', !!k && !k.touched && k.lowestM > 11 && pass(r), k ? { lowestM: k.lowestM, heldAtM: k.heldAtM } : r.score.verdict);
}
// ---- as it was: with the skim left out, and in 04's point mass, the same lean never touches
{
  mode = { preset: 'arcade', rigid: true, skim: false };
  const a = await fly(0.4, 'm33', 'regular');
  ok('AS IT WAS, by body in a whole sortie: with the skim left out of the flight layer (?flyWithout=skim) a lean of 0.4 held for 75 s never touches: held 3 to 6 m up; the sortie comes home', !!a.k && !a.k.touched && (a.k.heldAtM ?? 0) > 3 && (a.k.heldAtM ?? 99) < 6 && pass(a.r), a.k ? { lowestM: a.k.lowestM, heldAtM: a.k.heldAtM } : a.r.score.verdict);
  mode = { preset: 'arcade', rigid: false, skim: true };
  const b = await fly(0.4, 'm33', 'regular');
  ok('...and in 04\'s point mass (?flyBody=classic) it never touches either, with the skim on: held off as before', !!b.k && !b.k.touched && b.k.lowestM > 2.5 && pass(b.r), b.k ? { lowestM: b.k.lowestM, heldAtM: b.k.heldAtM } : b.r.score.verdict);
}
done();
