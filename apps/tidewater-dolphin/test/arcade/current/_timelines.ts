// The outing as composed and laid, for any dates: a timeline of each (segment, event, seconds,
// effort) beside the template it is made from, and the way it takes through the bay. No browser:
// the real composer, the real event cards, and the bay's recorded depths.
//   npx tsx test/arcade/current/_timelines.ts 2026-12-20 2026-12-21 2026-12-22 [--mood=steady] [--hour=15.2]
// (Not a test: the runner skips files that begin with an underscore. Evidence for docs/arcade/02-current.md.)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compose, checkPlan, timeline, type Length, type Mood } from '../../../src/arcade/director/compose';
import { Bay, layRoute, type Water } from '../../../src/arcade/director/bay';
import { choiceOf, courseNeeds, type OutingEvent } from '../../../src/arcade/director/events';
import { againstTheTide, escort, narrows, podRun } from '../../../src/arcade/events/current/pace';
import { breachLineStandIn, deepHoldStandIn, porpoiseSprintStandIn } from '../../../src/arcade/events/current/standins';
import { dayConditions, LAST_READABLE_HOUR } from '../../../src/arcade/progress/calendar';
import { mulberry32 } from '../../../src/arcade/kernel/clock';

const here = dirname(fileURLToPath(import.meta.url));
const F = JSON.parse(readFileSync(join(here, 'fixtures', 'bay-depth-8m.json'), 'utf8')) as { x0: number; z0: number; step: number; nx: number; nz: number; depth: number[][]; water: string[] };
const cell = (x: number, z: number): { i: number; j: number } | null => { const i = Math.round((x - F.x0) / F.step), j = Math.round((z - F.z0) / F.step); return i < 0 || j < 0 || i >= F.nx || j >= F.nz ? null : { i, j }; };
const water: Water = { inWater: (x, z) => { const c = cell(x, z); return !!c && F.water[c.j][c.i] === '1'; }, depthAt: (x, z) => { const c = cell(x, z); return c ? F.depth[c.j][c.i] : 0; } };
const bay = new Bay(water);

const args = process.argv.slice(2);
const opt = (k: string, d: string): string => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const dates = args.filter((a) => !a.startsWith('--'));
const mood = opt('mood', 'steady') as Mood;
const cards: OutingEvent[] = [podRun(), againstTheTide(), escort(), narrows(), breachLineStandIn(() => 0), deepHoldStandIn(), porpoiseSprintStandIn()];
const byId = new Map(cards.map((c) => [c.id, c]));
const TEMPLATE: Record<Length, string> = {
  dip: 'warm 0:45 · 1 event + the peak (the second event) · glide home 1:10 · 4 minutes',
  swim: 'warm 1:30 · skill 1:30 · 3 events of 40 to 75 s with rests at least as long · the peak at about 70 % · glide home 2:00 · 10 minutes',
  voyage: 'warm 2:00 · skill 1:30 · 3 events, a steady middle of 2 to 3 min, the peak at about 65 %, 1 easy event after · glide home 2:30 · 18 minutes',
};
const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

console.log(`# Outings as composed, by date (mood ${mood})\n`);
console.log('Composed by `director/compose.ts` from the date alone, with the pace events and the stand-ins on offer, a player past their first two weeks who has asked for nothing, and laid through the bay\'s recorded depths by `director/bay.ts` from the spawn at an easy pace of 3.3 m/s. The game lays each stretch afresh from where the player is, so the way a played outing takes can differ; the segments, events and times do not.\n');
for (const date of dates) {
  const [y, m, d] = date.split('-').map(Number);
  const cond = dayConditions(new Date(y, m - 1, d, 12));
  const hour = Number(opt('hour', String(Math.min(cond.hour, LAST_READABLE_HOUR))));
  console.log(`## ${date}: ${cond.words} (hour ${hour}${cond.longSwell ? ', long swell' : ''}${cond.whale ? ', the whale\'s weekend' : ''})\n`);
  for (const length of ['dip', 'swim', 'voyage'] as Length[]) {
    const plan = compose({ date, length, mood, events: cards.map(choiceOf), newPlayer: false, allOut: true });
    const chk = checkPlan(plan);
    const route = layRoute(bay, { plan, start: { x: 0, z: 66 }, hour, rnd: mulberry32((plan.seed ^ 0x5bd1e995) >>> 0), needs: (id, sec) => courseNeeds(byId.get(id)!, sec, 4.2) });
    console.log(`### ${length} · ${mmss(plan.totalSec)} planned · peak at ${Math.round(chk.peakAt * 100)} % · ends at ${route.finish.name} · ${Math.round(route.length)} m of route · rules ${chk.ok ? 'hold' : 'BROKEN: ' + chk.broken.join('; ')}\n`);
    console.log(`Template: ${TEMPLATE[length]}.${plan.skill ? ` The day's skill: "${plan.skill.cue}"` : ''}\n`);
    console.log('| at | segment | event | seconds | effort | way |');
    console.log('|---|---|---|---|---|---|');
    timeline(plan).forEach((r, i) => {
      const leg = route.legs[i];
      const ev = r.event && !r.event.startsWith('skill:') ? `${byId.get(r.event)!.name}${r.peak ? ' (the peak)' : ''}` : '';
      const wayTo = leg ? `${Math.round(leg.length)} m ${leg.course ? 'course toward' : leg.gate ? 'at' : 'to'} ${bay.byId(leg.to)?.name ?? leg.to}` : '';
      console.log(`| ${mmss(r.at)} | ${r.kind} | ${ev} | ${r.seconds} | ${r.effort} | ${wayTo} |`);
    });
    if (route.notes.length) console.log(`\nNotes: ${route.notes.join('; ')}`);
    console.log('');
  }
}
