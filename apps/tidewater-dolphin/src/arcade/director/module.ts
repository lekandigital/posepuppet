// The director in the running game (02 The Current): today's current on the water, Luma at its
// head, gates and events, the hand-over at the float, and the ending when the outing is done.
//
//   compose.ts   what the outing is made of         Outing.ts   the outing in play (a state machine)
//   bay.ts       where it goes                       Luma.ts     how Luma and the other swimmers move
//   events.ts    how an event card is run            ribbon.ts   where the light goes
//   Swimmers.js  Luma, the pod, the ghosts (engine)  Lights.js   the light itself (engine)
//
// This file only connects them to the game: it reads where the player is, feeds the state machine,
// poses the swimmers, places the light, says the cue and the number through the interface slots,
// publishes what happened on the bus, and hands the ending its data. With ?noCurrent none of it is
// constructed.
import { defineModule, mulberry32, type Kernel } from '../kernel';
import type { Arcade } from '../index';
import { getBook } from '../core/book';
import { showEnding } from '../core/ending';
import { parOf, thresholds, markFor, MARK_NAMES, ownPar as isOwnPar } from '../progress/marks';
import { GhostRecorder, sampleGhost } from '../progress/ghost';
import { courseKey, ghostFits } from '../progress/course';
import { stage } from './stage';
import { LAST_READABLE_HOUR, monthKey, lastMonthKey } from '../progress/calendar';
import { Bay, RouteLayer, anchorsFor, dist, facingTheLighthouse, pointAlong, stoneKeepOuts, worldOf, type AnchorDef, type Pt, type Water } from './bay';
import { compose, timeline, type EventChoice, type Length, type OutingPlan } from './compose';
import { Outing, type EndedBy } from './Outing';
import { Luma } from './Luma';
import { Pod } from './pod';
import { whaleAheadOf, whalePose, type WhaleLike, type WhalePose } from './whale';
import { CALM_SWELL, better, choiceOf, courseNeeds, cueCoveredBy, formatNumber, isFreeBody, otherBodyChance, suitsTheSea, type Companion, type OutingContext, type OutingEvent, type PlayerNow } from './events';
import { ribbon } from './ribbon';
import { Postcard } from './postcard';
import { Soundings } from './soundings';
import { Lights } from './Lights.js';
import { loadSwimmers } from './Swimmers.js';
import { breachLineStandIn, crossingStandIn, deepHoldStandIn, porpoiseSprintStandIn } from '../events/current/standins';
import { FLOAT } from '../world/DockSite.js';
import { FLYER_ID, standInFlyerDef } from './standin-flyer';

interface SwimmerView { visible: boolean; apply(dt: number, pose: unknown, lift?: number): void; look(o: { tint?: number[]; glow?: number[]; ghost?: number }): void }
const built: { lights: InstanceType<typeof Lights> | null; swimmers: Map<string, SwimmerView> | null } = { lights: null, swimmers: null };

/** Where the sea's height is wanted: under Luma, and at eight places along the ribbon (the motes
 *  between them take a height filled in from those). Tidewater has 64 water-query points in all,
 *  shared by everyone: the director takes what there is, down to two or one, and shares them in time
 *  (soundings.ts). */
const Q_MOTES = 8;
/** where along the current the ribbon's eight heights are read: the first, and the spacing, metres */
const Q_FIRST = 6, Q_STEP = 15;
/** higher than this over the sea is out of the water (Luma does not follow there) */
const OUT_OF_WATER_M = 2.5;
/** a body that flies counts as in the water only this close to it */
const ON_THE_WATER_M = 0.8;
/** the key shown beside the director's line when it is mirrored into Tidewater's own prompt pill (the verb's is '≈') */
const CUE_KEY = '~';

const CUES = {
  offered: 'Luma is waiting. The light on the water is today\'s current.',
  welcome: 'Luma is here. An easy one today.',
  warm: 'Easy water first. Follow Luma out.',
  rest: ['Easy now. Let the water carry you.', 'Drift with her. The bay is yours for a minute.', 'Slow water. Look about you.'],
  steady: 'A pace you could hold all day.',
  gathering: 'The water ahead is gathering. Stay with Luma.',
  ashore: 'Bring her home to the float, and raise both arms to step off.',
};

/** What a gate offers, in the words of the body it is for: nobody rowing is told to swim. */
export const offerLine = (ev: { name: string; body: string }): string =>
  `${ev.name}. Through the gate to take it; ${ev.body === 'dolphin' ? 'swim' : 'go'} by to leave it.`;
/** A gate that is not open yet. (Luma bides while the player is in a craft: only a swimmer is told to stay with her.) */
export const gathering = (ev: { body: string }): string => (ev.body === 'dolphin' ? CUES.gathering : 'The water ahead is gathering. Easy for a moment.');

export default defineModule({
  id: 'director',
  order: 80,
  register(k) {
    // a stand-in for a body that asks nothing, only when asked for (05 builds the real flying animals)
    if (k.flags.get('standin') === 'flyer' && !k.flags.has('noCurrent') && !k.registry.craft.get(FLYER_ID)) k.registry.craft.add(standInFlyerDef());
  },
  async preload(k, world) {
    if (k.flags.has('noCurrent')) return;
    built.lights = new Lights(world as never);
    try {
      const s = await loadSwimmers(`${world.baseUrl}models/dolphin/dolphin.glb`, world.scene, [
        // Luma: a little smaller and paler than the player's dolphin, with a faint light of her own
        { id: 'luma', scale: 0.9, tint: [1.3, 1.34, 1.4], glow: [0.05, 0.12, 0.15], ghost: 1 },
        { id: 'pod1', scale: 0.96, tint: [0.92, 0.95, 1.0], glow: [0, 0, 0], ghost: 1 },
        { id: 'pod2', scale: 0.86, tint: [1.02, 1.0, 0.96], glow: [0, 0, 0], ghost: 1 },
        // ghosts: see-through, lit from within (your best run; a rival's)
        { id: 'ghost', scale: 1.0, tint: [0.75, 1.0, 1.1], glow: [0.05, 0.12, 0.13], ghost: 0.42 },
        { id: 'rival', scale: 1.0, tint: [1.15, 1.0, 0.8], glow: [0.13, 0.09, 0.04], ghost: 0.42 },
      ]);
      built.swimmers = s.byId as Map<string, SwimmerView>;
    } catch (e) {
      console.warn('[arcade director] companions not loaded (the current still runs, without Luma)', e);
    }
  },
  install(k, a) {
    // (a fault here must never take the rest of the arcade layer down with it)
    try { startDirector(k, a as Arcade); } catch (e) { console.error('[arcade director] not started: the game runs without today\'s current', e); }
  },
});

function startDirector(k: Kernel, arcade: Arcade): void {
  const book = getBook();
  const app = arcade.app as unknown as HostApp;
  if (k.flags.has('noCurrent') || !book || !app.dolphin) return;
  const D = app.dolphin;
  const water: Water = { inWater: (x, z) => D.sampler.inWater(x, z), depthAt: (x, z) => D.sampler.depthAt(x, z) };
  // (the same bay in either world: the Moanara Isles put the lighthouse elsewhere, and so the point: bay.ts)
  const world = worldOf(app.terrainData ? app.terrainData.size : null);
  // Stone that 08 The Bay stood in the water after these anchors were written (the sea stack, at the
  // east head): the ways keep clear of it, and Luma and the pod do not swim into it.
  const keepOut = stoneKeepOuts((arcade as unknown as { bay?: { sites?: { stack?: { x: number; z: number } | null } } }).bay?.sites ?? null);
  // The finishing places other owners have authored on their places (08's five: the meadow, the
  // mooring field, the far buoy, under the sea stack, over the deep bowl; play/Places.ts on
  // game/08-bay, `finish { hours, face, line }`). Each is put to the bay's own tests in THIS world
  // (in the water, deep enough, a clear way to it) and is a place an outing may end and nothing else.
  // Until 2026-12-24 this list was empty: 08 offered them and the director never looked.
  const authored: AnchorDef[] = (k.registry.places.list as unknown as { id: string; name: string; x: number; z: number; follow?: unknown; finish?: AnchorDef['finish'] }[])
    .filter((pl) => pl.finish && !pl.follow && Array.isArray(pl.finish.hours) && Number.isFinite(pl.finish.face))
    .map((pl) => ({ id: `place:${pl.id}`, name: pl.name.charAt(0).toLowerCase() + pl.name.slice(1), x: pl.x, z: pl.z, finish: pl.finish, leaf: true }));
  // (the point's view is the lighthouse, where this world has it: the place registry says)
  const lighthouse = (() => { const pl = k.registry.places.byId('lighthouse'); const at = pl ? k.registry.places.pos(pl) : null; return at ? { x: at.x, z: at.z } : null; })();
  const bay = new Bay(water, authored, facingTheLighthouse(anchorsFor(world), lighthouse), { keepOut });
  if (bay.rejected.length) console.info('[arcade director] finishing places not taken in this world:', bay.rejected.map((r) => `${r.id} (${r.why})`).join(', '));
  const mine = arcade.progress.section('current', { pace: 4.2, finishes: [] as string[], day: '', nth: 0 });
  const lights = built.lights, swimmers = built.swimmers;
  // The sea's height along the light and under Luma: nine points if they can be had, else as few as
  // one, shared in time. (In a build with every lane only two are left when the director installs:
  // asking for nine or nothing, as this did until 2026-12-24, got nothing on every load.)
  const soundings = new Soundings();
  const slots = soundings.claim(app.query as never);
  if (slots === 0) console.warn('[arcade director] no water-query points left: the current rides at mean sea level');
  else if (slots < 1 + Q_MOTES) console.info(`[arcade director] ${slots} water-query point${slots === 1 ? '' : 's'} for the current (nine were asked for): shared in time`);
  const sea = (): number => app.cameraWaterHeight ?? 0;
  /** the sea's height at a place: from the soundings near it, when they are sane; else the mean level */
  const seaAt = (x: number, z: number): number => { const h = soundings.at(x, z), level = sea(); return h !== null && Math.abs(h - level) < 3 ? h : level; };
  const lumaSea = (): number => { const h = soundings.lumaH, level = sea(); return h !== null && Math.abs(h - level) < 3 ? h : seaAt(luma.body.x, luma.body.z); };
  const wanted: Pt[] = [];
  // (a companion keeps out of the stone itself: six metres inside the ways' own margin)
  const canGo = (x: number, z: number): boolean => water.inWater(x, z) && !keepOut.some((c) => Math.hypot(x - c.x, z - c.z) < c.r - 6);

  // ---- who and where the player is
  const body = (): string => (app.playerMode === 'arcade' && arcade.fleet.active ? arcade.fleet.active.id : app.playerMode === 'dolphin' ? 'dolphin' : 'ashore');
  // A body that asks nothing: a craft registered with chapter 0 is open to everyone from the first
  // minute (05's flying animals). While the player is one and has taken no event on, the director
  // leaves them alone: today's current does not start because they moved, an outing in hand is set
  // aside (Outing.aside), and there is no cue, number, gate or ending that they did not ask for.
  const freeBody = (): boolean => isFreeBody(app.playerMode === 'arcade' && arcade.fleet.active ? k.registry.craft.get(arcade.fleet.active.id) : null);
  const now = (): PlayerNow => {
    if (app.playerMode === 'dolphin') { const s = D.state(); return { x: s.x, y: s.y, z: s.z, kind: 'swim', speed: s.speed, yaw: s.yaw, depth: Math.max(0, s.waterlineM - s.y), airborne: s.phase === 'air' }; }
    const s = arcade.sample(), c = arcade.fleet.active;
    return { x: s.x, y: s.y, z: s.z, kind: s.kind, speed: s.speed, yaw: c ? c.pose().psi : 0, depth: 0, airborne: false, free: freeBody() };
  };
  /** nothing is said to a player in a body that asks nothing, unless an event they took on is running */
  const quiet = (): boolean => freeBody() && !(outing && outing.phase === 'event');
  // In the water, or out of it. Luma keeps to the sea: when the player is in the air or over land
  // she bides about where they left the water (a dolphin's leap is not leaving it).
  // (A body that flies is in the water only when it is sitting on it. Boarding one puts the player at
  // its perch, a few metres up; with the looser rule that perch was taken for the last place they
  // were in the water, and she bided there, 240 m from where they had left it.)
  const wet = (p: PlayerNow): boolean => p.kind === 'swim' || (water.inWater(p.x, p.z) && p.y < sea() + (p.free || p.kind === 'bird' || p.kind === 'fly' ? ON_THE_WATER_M : OUT_OF_WATER_M));
  let leftAt: Pt | null = null, lastWet: Pt | null = null, outT = 0, inT = 0;
  // (her place is her brain's: Tidewater never moves her group. whale.ts says how that was found.)
  const whale = (): WhalePose | null => whalePose(app.whale);

  /** where the humpback will be in `sec` seconds, along her own route (null: she is not about) */
  const whaleAhead = (sec: number): Pt | null => whaleAheadOf(app.whale, sec);

  // ---- the swimmers: Luma, the pod (only out while an event has stationed them), the ghost
  const luma = new Luma();
  const start0 = now();
  luma.place(start0.x + 9, start0.z - 6, Math.PI);
  // (the pod's two, and who has them: an event of the current, or 08's bay at the surge's second tier. pod.ts has the rule)
  const pod = new Pod(2);
  const podSolid = [1, 1];
  const lumaCompanion: Companion = { station: (x, z, yaw, speed, depth) => luma.station(x, z, yaw, speed, depth), release: () => luma.release(), pose: () => luma.body.pose() };
  const podCompanions: Companion[] = pod.forEvents;

  // ---- leaps and strokes, counted from the bus (what the stand-in events read)
  let airTotal = 0, strokeTotal = 0;
  k.bus.on('jump', (d) => { airTotal += d.metres; });
  k.bus.on('air:apex', (d) => { airTotal += d.metres; });
  k.bus.on('stroke', () => { strokeTotal++; });
  // what a card says for itself (so the director does not say it twice)
  const said = new Set<string>();
  let speaking = false;
  k.bus.on('event:tick', (d) => { if (!speaking) said.add(`event:tick|${d.event}`); });
  k.bus.on('event:end', (d) => { if (!speaking) said.add(`event:end|${d.event}`); });
  const emit = (type: string, data: Record<string, unknown>): void => { speaking = true; try { k.bus.emit(type as never, data as never); } finally { speaking = false; } };

  const card = (id: string): OutingEvent | null => (k.registry.events.get(id) as OutingEvent | undefined) ?? null;
  const escortCard = card('escort') as (OutingEvent & { bind?(fn: () => Pt | null): void }) | null;
  if (escortCard && escortCard.bind) escortCard.bind(() => { const w = whale(); return w ? { x: w.x, z: w.z } : null; });

  const postcard = new Postcard(() => (app.engine ? app.engine.domElement : null));
  let outing: Outing | null = null;
  let plan: OutingPlan | null = null;
  let nth = Math.max(0, Math.floor(k.flags.number('nth', mine.data.day === k.clock.dayKey() ? mine.data.nth : 0)));
  let pendingEnd: { finished: boolean; by: EndedBy } | null = null;
  let resultUntil = -1;
  let recorder: GhostRecorder | null = null;
  /** the course of the fixed event being recorded (progress/course.ts) */
  let fixedCourse: import('../progress/course').CourseNow | null = null;
  let cueText = '', cueUntil = -1;
  let standInsDone = false;
  let timeSet = false, worldOwnsTime = false;
  let worldHour: number | null = null;
  k.bus.on('world:time', (d) => { worldOwnsTime = true; worldHour = d.hour; });
  /** the sea as the world last said it was (08 publishes world:weather); null until it does */
  let worldSwell: number | null = null;
  k.bus.on('world:weather', (d) => { worldSwell = Number.isFinite(d.swell) ? d.swell : null; });
  /** outings that have ended on this visit (?welcome, for looking, is the first of them only) */
  let endedN = 0;
  /** the day and number of the outing `current:day` was last said for (it is said once per outing, not again when one is composed anew for another length) */
  let daySaid = '';

  const eventPar = (ev: OutingEvent, seconds: number, pace: number): number | null => {
    const rec = arcade.progress.data.par[`event:${ev.id}`];
    return parOf(rec ? rec.results : [], better(ev), ev.par0 ? ev.par0(seconds, pace) : null);
  };

  /** the par shown is the player's own (three results or more), not the figure an event starts from */
  const ownPar = (ev: OutingEvent): boolean => isOwnPar(arcade.progress.data.par[`event:${ev.id}`]);

  // The plan Start would begin (the length, the mood, whether it is the first current or a welcome
  // back, and whether the player chose it) is the book's ONE rule: core/book.ts planNow(). Today
  // reads the same rule, so what is shown and what is composed cannot differ.
  book.outingNo = () => ({ nth, composed: endedN });
  book.runningNow = () => (outing && plan && outing.started && !outing.over ? { length: plan.length, mood: plan.mood, totalSec: plan.totalSec, elapsedSec: Math.round(outing.t), remainingSec: Math.round(outing.remaining), state: api.clock().state } : null);
  book.offeredNow = () => (outing && plan && outing.phase === 'offered' ? { length: plan.length, mood: plan.mood, totalSec: plan.totalSec } : null);

  /** the events that could be offered now: registered, their body at the float, their chapter open */
  const usable = (length: Length, rnd: () => number): EventChoice[] => {
    const only = (k.flags.get('events') ?? '').split(',').filter(Boolean);
    const fleet = new Set(arcade.fleet.crafts.map((c) => c.id));
    // another body in an outing now and then, never in a dip
    const pn = book.planNow();
    const gentle = pn.first || pn.welcomeBack;
    // (a card may ask for a calm sea: offered only while the world says it is, and on such a day a boat comes in more often)
    const cards = k.registry.events.list() as OutingEvent[];
    const calmDay = worldSwell !== null && worldSwell <= CALM_SWELL && cards.some((c) => c.conditions === 'calm' && fleet.has(c.body));
    const bodies = gentle || length === 'dip' ? false : rnd() < otherBodyChance(length, calmDay);
    const out: EventChoice[] = [];
    for (const c of cards) {
      if (only.length && !only.includes(c.id)) continue;
      if (!suitsTheSea(c, worldSwell)) continue;
      if (!book.available(book.eventChapter(c))) continue;
      if (c.body !== 'dolphin') {
        const def = k.registry.craft.get(c.body);
        if (!fleet.has(c.body) || !def || !book.available(def.chapter)) continue;
        if (!bodies && !only.length) continue;
        // A body that asks nothing (a flying animal) is never asked for by today's current: its events
        // are its own to begin (05's ?birdEvent=), unless one is asked for here by name (?events=). The
        // current would have led the player to the float for an animal that lives on the lighthouse rail,
        // and counted an animal soaring a kilometre from a gate as having left the event (05's entry of
        // 2026-12-09 18:05 said both; Lekan, 2026-12-20: "neither animal needs an outing").
        if (isFreeBody(def) && !only.includes(c.id)) continue;
      }
      if (c.accept === 'near' && !(c.target && c.target())) continue;
      out.push(choiceOf(c));
    }
    return out;
  };

  /** Compose the current that is on offer. `anew`: the one already on offer is composed again for a
   *  plan that has changed (another length or mood chosen before setting off): the same outing of the
   *  day, so the day is not said again. */
  const newOuting = (anew = false): void => {
    const pn = book.planNow();
    const length = pn.length, mood = pn.mood;
    const rnd = mulberry32((k.clock.seed() ^ (nth * 0x9e3779b1)) >>> 0);
    const events = usable(length, rnd);
    const gentle = pn.first || pn.welcomeBack;
    const monthlyOk = !gentle && book.monthlyDue() && length !== 'dip' && events.some((e) => e.id === 'lighthouse-run');
    const recent = arcade.progress.data.outings.slice(-2).flatMap((o) => o.events.map((e) => e.id));
    plan = compose({
      date: k.clock.dayKey(), nth, length, mood, events, ratings: book.ratings(), recent,
      newPlayer: book.newPlayer(), allOut: k.flags.has('allout') || !!arcade.progress.data.settings.allOut,
      welcomeBack: pn.welcomeBack, first: pn.first, explicit: pn.explicit,
      monthly: monthlyOk ? 'lighthouse-run' : null, features: book.sources().features,
    });
    const p = now();
    const pace = mine.data.pace;
    const layer = new RouteLayer(bay, {
      // (the finishing place is chosen for the hour the world is actually showing)
      plan, start: p, hour: worldHour ?? Math.min(book.conditions().hour, LAST_READABLE_HOUR), rnd: mulberry32((plan.seed ^ 0x5bd1e995) >>> 0),
      needs: (id, seconds) => {
        const c = card(id);
        if (!c) return {};
        const n = courseNeeds(c, seconds, pace);
        // something that moves (the humpback): about where she will be when the way there has been swum
        return c.accept === 'near' ? { ...n, near: whaleAhead(45) ?? undefined } : n;
      },
      recentFinishes: mine.data.finishes,
      finishAt: k.flags.get('finish') || null,
      // places not found yet draw the way toward them: a little on any day, strongly on a welcome back
      prefer: k.registry.places.list.filter((pl) => !arcade.progress.data.places[pl.id] && !pl.follow && water.inWater(pl.x, pl.z)).map((pl) => ({ x: pl.x, z: pl.z })),
      preferWeight: plan.welcomeBack ? 2 : 0.5,
    });
    outing = new Outing(plan, layer, {
      card,
      context(ev, seg, leg): OutingContext {
        const seconds = seg.seconds, pc = outing ? outing.pace : pace;
        const par = eventPar(ev, seconds, pc);
        const site = leg.gate ?? { x: leg.pts[0].x, z: leg.pts[0].z, psi: 0 };
        return {
          random: k.clock.stream(`event:${ev.id}:${nth}`),
          player: () => { const q = now(); return { x: q.x, y: q.y, z: q.z, kind: q.kind, speed: q.speed }; },
          calibration: arcade.progress.data.calibration,
          seconds, site, course: leg.course ? leg.pts : [{ x: site.x, z: site.z }, { x: site.x + Math.sin(site.psi), z: site.z + Math.cos(site.psi) }],
          par, marks: thresholds(par, better(ev)), markFor: (n) => markFor(n, par, better(ev)),
          pace: pc, now, kernel: k, luma: swimmers ? lumaCompanion : null, pod: swimmers ? podCompanions : [], whale, depthAt: water.depthAt,
        };
      },
      body,
      alongside(id) {
        const b = arcade.fleet.world.berths[id] as { x: number } | undefined;
        // level with her along the float, a few metres off its seaward edge (the dolphin cannot come nearer)
        return b ? { x: b.x, z: FLOAT.z + FLOAT.halfW + 5 } : null;
      },
      ashore: () => ({ x: 30, z: FLOAT.z + FLOAT.halfW + 4 }),
      result(ev, seg, number, mark, seconds, finished) {
        // a card that hands back no mark did not finish (a sprint that never reached its line, a crossing with no strokes in it)
        const done = finished && mark > 0;
        const pc = outing ? outing.pace : pace;
        const usual = ownPar(ev);
        const out = arcade.progress.result(`event:${ev.id}`, number, { better: better(ev), finished: done, seedPar: ev.par0 ? ev.par0(seg.seconds, pc) : null, unit: ev.unit, mark: mark > 0 ? mark : undefined });
        const m = out.mark;
        if (done) {
          arcade.session.event({ id: ev.id, name: ev.name, number, unit: ev.unit, mark: m, seconds: Math.round(seconds * 10) / 10, record: out.record, newMark: out.newMark });
          book.mark(`event:${ev.id}`, ev.name, m, out.newMark);
          postcard.offer(3 + m, `${MARK_NAMES[m]} on ${ev.name.toLowerCase()}`, number, ev.unit, 'event');
          if (ev.id === 'lighthouse-run') arcade.progress.data.monthly[monthKey(k.clock.now())] = { seconds: number, date: k.clock.dayKey() };
          // a run over a course that is the same every time is kept to swim beside (the monthly run: last month's)
          // (kept with the body it was swum in and the course it was swum over: it is shown again only over that course)
          if (ev.ghost && recorder) arcade.progress.keepGhost(`event:${ev.id}:${ev.id === 'lighthouse-run' ? monthKey(k.clock.now()) : 'best'}`, recorder.finish({ on: `event:${ev.id}`, kind: 'swim', seconds, number, unit: ev.unit, date: k.clock.dayKey(), by: 'you', body: 'dolphin', course: fixedCourse ? fixedCourse.key : undefined }));
          arcade.log('event', `${ev.id} ${number} ${ev.unit} mark ${m}`);
        } else arcade.log('event', `${ev.id} left`);
        if (recorder) { recorder = null; stage.own = null; }
        arcade.progress.save();
        // the result stays up for a few seconds
        if (done) {
          k.hud.number.set('event', {
            style: 'big', phase: 'result', label: `${ev.name} · ${MARK_NAMES[m]}`, value: formatNumber(ev, number), unit: ev.unit, meter: 1,
            cue: m === 3 ? 'Better than you could before.' : m === 2 ? 'Your usual best.' : out.first ? 'That is the one to beat.' : 'Done.',
            // ("your usual" only once it is theirs: three results or more. Before that the mark is against a starting figure, and is not called theirs)
            foot: out.record ? 'a bay record' : usual && out.par !== null ? 'your usual {}' : '', footStrong: usual && out.par !== null ? `${formatNumber(ev, out.par)} ${ev.unit}` : '', tone: m >= 2 ? 'ahead' : '',
          });
          resultUntil = k.time.t + 5.5;
        } else { k.hud.number.set('event', null); resultUntil = -1; }
        return m;
      },
      emit,
      ended(finished, by) { pendingEnd = { finished, by: by ?? 'arrived' }; },
      cardSaid(type, id) { const key = `${type}|${id}`; const had = said.has(key); said.delete(key); return had; },
    }, pace);
    outing.facing = p.yaw;
    outing.offer(p);
    if (!anew) postcard.reset();
    mine.data.day = k.clock.dayKey();
    mine.data.nth = nth;
    const c = book.conditions();
    if (daySaid !== `${c.date}#${nth}`) { daySaid = `${c.date}#${nth}`; emit('current:day', { date: c.date, hour: c.hour, sky: c.sky, swell: c.swell, moonlit: c.moonlit, whale: c.whale, words: c.words }); }
    say(plan.welcomeBack ? CUES.welcome : CUES.offered, 12);
    arcade.log('outing', `${anew ? 'composed anew: ' : ''}${plan.length} ${plan.mood}${pn.explicit.length ? ' (chosen)' : pn.first ? ' (first)' : pn.welcomeBack ? ' (welcome back)' : ''} ${plan.segments.filter((s) => s.kind === 'event').map((s) => s.event!.id).join(',')}`);
  };
  // The plan changed (a length or a mood was chosen): a current that is still only on offer is
  // composed again for it, at once. One that has begun keeps the plan it began with: the choice is
  // for the NEXT outing (book.today().running says what is in hand, .plan what comes next).
  book.onPlan = () => {
    if (!outing || !plan || outing.phase !== 'offered' || !standInsDone) return;
    const pn = book.planNow();
    if (pn.length !== plan.length || pn.mood !== plan.mood || pn.explicit.length !== plan.explicit.length || pn.explicit.mood !== plan.explicit.mood) newOuting(true);
  };

  const say = (text: string, hold = 7): void => {
    if (text && quiet()) return;
    if (text === cueText && cueUntil > k.time.t) return;
    cueText = text;
    cueUntil = hold > 0 ? k.time.t + hold : Infinity;
    k.hud.cue.set(text ? { text } : null);
  };

  // The default cue line is drawn underneath Tidewater's own prompt pill ("Body input live") and
  // cannot be read there (looked at 2026-12-08; 01 found the same of its own cue). While the default
  // prompt renderer is in use the director's line is shown in that pill too, whenever nothing else
  // has it (a boarding prompt, a craft's hint, the verb's cue). 07's renderers draw `cue` themselves
  // and turn this off by setting arcade.promptInVendorPill = false.
  // And while somebody else's prompt is in the pill (the fleet's "Tie up and step off", beside the
  // float) the line beneath is taken away until the pill is free again: the pill covered the middle
  // of it, and neither could be read (seen in the captured hand-over of 2026-12-09).
  let cueCovered = false;
  const mirrorCue = (): void => {
    const pr = k.hud.prompt.get();
    const mineNow = !!pr && pr.key === CUE_KEY;
    const theirs = arcade.promptInVendorPill && cueCoveredBy(pr, CUE_KEY);
    if (theirs !== cueCovered) { cueCovered = theirs; k.hud.cue.set(theirs || !cueText ? null : { text: cueText }); }
    else if (theirs && k.hud.cue.get()) k.hud.cue.set(null);
    if (arcade.promptInVendorPill && cueText) { if (!pr || (mineNow && pr.text !== cueText)) k.hud.prompt.set({ key: CUE_KEY, text: cueText }); }
    else if (mineNow) k.hud.prompt.set(null);
  };

  /** Where the game's camera is and which way it looks, this frame (the camera the player sees
   *  through, whoever is driving it): heading as the game's own (forward = (sin, cos)), pitch up. */
  const cameraNow = (): { x: number; y: number; z: number; yaw: number; pitch: number } | null => {
    const c = app.camera;
    if (!c || !c.matrixWorldInverse) return null;
    const e = c.matrixWorldInverse.elements;
    const fx = -e[2], fy = -e[6], fz = -e[10];
    return { x: r1(c.position.x), y: r1(c.position.y), z: r1(c.position.z), yaw: r2(Math.atan2(fx, fz)), pitch: r2(Math.asin(Math.max(-1, Math.min(1, fy)))) };
  };

  const endOuting = (finished: boolean, by: EndedBy = 'arrived'): void => {
    const o = outing, pl = plan;
    if (!o || !pl) return;
    endedN++;
    const finish = o.legs[o.legs.length - 1] ? bay.byId(o.legs[o.legs.length - 1]!.to) : null;
    // ---- the ending as it actually was: the place chosen, how the player came to it, and what the camera showed
    {
      const q = now(), cam = cameraNow();
      const face = finish && finish.finish ? finish.finish.face : null;
      const off = (a: number | null): number | null => (a === null || face === null ? null : Math.round(Math.abs(Math.atan2(Math.sin(a - face), Math.cos(a - face))) * 57.2958));
      endView = {
        place: finish ? finish.id : null, name: finish ? finish.name : null, authoredBy: finish ? (finish.leaf ? 'place' : 'director') : null,
        at: finish ? { x: r1(finish.x), z: r1(finish.z) } : null, hours: finish && finish.finish ? finish.finish.hours : null, face: face === null ? null : r2(face),
        hour: r2(worldHour ?? (app.settings ? app.settings.timeOfDay : book.conditions().hour)), hourFrom: worldHour !== null ? 'world:time' : 'director',
        suitsHour: finish && finish.finish ? finish.finish.hours.some(([lo, hi]) => { const h = worldHour ?? (app.settings ? app.settings.timeOfDay : book.conditions().hour); return h >= lo && h <= hi; }) : null,
        arrived: finished && !!finish && dist({ x: q.x, z: q.z }, finish) < 14, fromPlaceM: finish ? r1(dist({ x: q.x, z: q.z }, finish)) : null,
        player: { x: r1(q.x), z: r1(q.z), yaw: r2(q.yaw), kind: q.kind }, headingOffDeg: off(q.yaw),
        camera: cam, cameraOffDeg: cam ? off(cam.yaw) : null,
        // (how far under the surface the camera's eye was: a view of something above the water is not seen from there)
        cameraUnderM: cam ? r1(sea() - cam.y) : null,
      };
    }
    if (finished) {
      book.note('creature:luma');
      const s = arcade.session;
      postcard.offer(4, finish && finish.finish ? finish.finish.line : 'The end of the current', Math.round((s.activeSec / 60) * 10) / 10, 'active minutes', 'finish');
      if (finish) { mine.data.finishes.push(finish.id); if (mine.data.finishes.length > 6) mine.data.finishes.shift(); }
    }
    mine.data.pace = Math.round(o.pace * 100) / 100;
    // today's current has been swum: opening the page again today finds the day's next one (the same for everyone, like the first)
    if (finished) { mine.data.day = pl.date; mine.data.nth = pl.nth + 1; }
    k.markers.clearAll('cur:');
    k.hud.cue.set(null); cueText = '';
    k.hud.number.set('event', null);
    const moment = postcard.moment();
    if (moment) emit('postcard:taken', { what: moment.what, number: moment.number, unit: moment.unit });
    outing = null;
    showEnding(k, arcade, book, {
      // (what the outing was: the length and mood it was composed with, how it ended, its planned time and the time it really ran)
      outing: { length: pl.length, mood: pl.mood, finished, declined: o.declined, finishPlace: finish ? finish.id : undefined, by, plannedSec: pl.totalSec, ranSec: Math.round(o.ran), chosen: pl.explicit.length, first: pl.first, welcomeBack: pl.welcomeBack },
      moment, plan: timeline(pl), actual: o.actual,
      onChoice(id) {
        arcade.progress.save();
        if (id === 'again') { nth++; newOuting(); }
        // 'keep' and 'done': the bay is still there to swim in, and Luma keeps company
      },
    });
    // the plan and what happened stay readable after the ending (the harness reads them)
    lastOuting = { plan: timeline(pl), actual: o.actual, results: o.results, finished, declined: o.declined,
      // the clock: how it ended, what was left on it then, the plan's time against the time it really ran, and how the stretches were laid to keep it
      by, clockLeft: o.endedWith, plannedSec: pl.totalSec, ranSec: Math.round(o.ran * 10) / 10, stretched: o.stretched, dropped: o.dropped, homeTrim: o.homeTrim, explicit: pl.explicit, first: pl.first, welcomeBack: pl.welcomeBack, waitMax: o.waitMax, waitAll: o.waitAll, finish: finish ? finish.id : null, view: endView, notes: [...pl.notes, ...o.layer.notes], length: pl.length, mood: pl.mood, date: pl.date, nth: pl.nth };
  };
  let lastOuting: Record<string, unknown> | null = null;
  /** the last ending's place and view: what was chosen, and what the camera actually showed (for the record and the harness) */
  let endView: Record<string, unknown> | null = null;

  // Finish, on the bar: with a current in hand it is put down, and the ending comes all the same
  const plainFinish = arcade.finish;
  arcade.finish = () => { if (outing && outing.started && !outing.over) outing.finishNow(); else plainFinish(); };

  // both arms up is "yes" to the ending (after it has been up a moment, and the arms have been down)
  let armsT = 0, armsWereDown = false, cardSince = -1;

  k.registry.systems.add({
    id: 'director', order: 60,
    queueQueries() {
      soundings.issue(app.query as never);
    },
    drive(dt, freeCam) {
      // ---- the sea's height where it was last asked
      soundings.take(app.query as never);
      wanted.length = 0;
      const paused = freeCam || k.hud.card.pauses;
      const p = now();
      const here: Pt = { x: p.x, z: p.z };
      if (!standInsDone) {
        // (every module has installed by the first frame: an owner's own card always wins)
        standInsDone = true;
        const ev = k.registry.events;
        if (!ev.get('breach-line')) ev.add(breachLineStandIn(() => airTotal));
        if (!ev.get('deep-hold')) ev.add(deepHoldStandIn());
        if (!ev.get('porpoise-sprint')) ev.add(porpoiseSprintStandIn());
        const boat = arcade.fleet.crafts.find((c) => c.kind === 'row');
        if (!ev.get('crossing') && boat) ev.add(crossingStandIn(boat.id, () => strokeTotal));
        newOuting();
      }
      // ---- the hour of the day (a stand-in: 08 The Bay owns how the world looks, and takes over by publishing world:time)
      if (!timeSet && !worldOwnsTime && app.settings) { timeSet = true; app.settings.timeOfDay = Math.min(book.conditions().hour, LAST_READABLE_HOUR); }
      if (!paused && outing) {
        if (outing.phase === 'offered') {
          // the clock starts when the player sets off: with the body, once the standing start has taken "upright"
          const bodyOn = arcade.body.active();
          const origin = outing.legs[0] ? outing.legs[0]!.pts[0] : here;
          // (choosing a flying animal is not starting today's current: it waits on the water until
          // they are in it again, or until it is asked for: arcade.director.begin())
          if (!p.free && (bodyOn ? arcade.body.state().calibrated : dist(origin, here) > 5 && p.speed > 1.2)) outing.begin(here);
        } else outing.update(dt, p);
      }
      const o = outing;
      const line = o ? o.line(here) : null;
      const run = o ? o.run : null;
      // a run over a fixed course is recorded, and the last one swims it again beside the player
      if (run && run.ev.ghost) {
        if (!recorder) {
          recorder = new GhostRecorder();
          const key = run.ev.id === 'lighthouse-run' ? `event:lighthouse-run:${lastMonthKey(k.clock.now())}` : `event:${run.ev.id}:best`;
          const g = arcade.progress.data.ghosts[key];
          // The course as it is laid today, in this world: its every point. A run kept over another (the
          // other world's point; an anchor since moved clear of stone) is not sent down this one.
          const pts = run.ctx.course, a = pts[0], b = pts[pts.length - 1];
          fixedCourse = { key: courseKey({ on: `event:${run.ev.id}`, body: 'dolphin', world, route: pts }), body: 'dolphin', kind: 'swim', world, from: { x: a.x, z: a.z, radius: 12 }, to: { x: b.x, z: b.z, radius: 40 } };
          const fit = ghostFits(g, fixedCourse);
          if (g && !fit.ok) arcade.log('ghost', `${run.ev.id}: the kept run is not shown (${fit.why})`);
          stage.own = g && fit.ok ? { run: g, t: 0, label: run.ev.id === 'lighthouse-run' ? 'last month' : 'your best' } : null;
        }
        recorder.add(run.t, p.x, p.y, p.z, p.yaw);
        if (stage.own) stage.own.t = run.t;
      }
      // ---- Luma and the other swimmers
      if (swimmers && !freeCam) {
        const resting = !!o && o.phase === 'easy' && (o.seg.kind === 'rest' || o.seg.kind === 'glide');
        // she keeps to one side of the way for a whole stretch, and changes with the next
        if (o) luma.sideSign = o.i % 2 === 0 ? 1 : -1;
        // Out of the water: she bides where they left it. At once when a body that flies was taken
        // (boarding one from the menu puts the player at its perch, far away: for the moment and a
        // half she would otherwise wait she dashed after them, 23 m in the first play of it); after a
        // moment and a half for anything else (a boat lifted by a swell is not out of the water).
        // Back in it for a second: she comes.
        if (wet(p)) { inT += dt; outT = 0; lastWet = here; if (inT > 1) leftAt = null; }
        else { outT += dt; inT = 0; if ((outT > 1.5 || p.free || p.kind === 'bird' || p.kind === 'fly') && !leftAt) leftAt = lastWet ?? { x: luma.body.x, z: luma.body.z }; }
        luma.update({ dt: k.hud.card.pauses ? 0 : dt, player: p, line, waterH: lumaSea(), canGo, resting, holdAtEnd: !!o && ((o.phase === 'gate' && !o.gateOpen) || (!!o.sight && !o.sight.open)), waitAt: leftAt });
        const L = swimmers.get('luma');
        if (L) { L.visible = true; L.apply(dt, luma.body.pose()); }
        // the pod: at its stations, or swimming away after being let go (it fades as it goes, and is then taken in)
        pod.update(k.hud.card.pauses ? 0 : dt, lumaSea(), canGo).forEach((m, i) => {
          const S = swimmers.get(`pod${i + 1}`);
          if (!S) return;
          S.visible = m.visible;
          if (!m.visible) return;
          if (m.solid !== podSolid[i]) { podSolid[i] = m.solid; S.look({ ghost: m.solid }); }
          S.apply(dt, m.pose);
        });
        // the ghosts on the stage (a best run, a rival's): translucent swimmers, when the run was swum
        for (const [id, st] of [['ghost', stage.own], ['rival', stage.rival]] as const) {
          const G = swimmers.get(id);
          if (!G) continue;
          const gp = st && st.run.kind === 'swim' ? sampleGhost(st.run, st.t) : null;
          G.visible = !!gp;
          if (gp) G.apply(dt, { x: gp.x, y: gp.y, z: gp.z, yaw: gp.yaw, pitch: gp.pitch, roll: 0, speed: gp.speed, airborne: gp.y > 0.4, kickRate: Math.min(2, gp.speed / 3.2) });
        }
      }
      // ---- the light
      if (lights) {
        lights.begin();
        if (o && !o.over && k.flags.get('ribbon') !== 'off') {
          // (the gate in hand, or the one that has come into sight ahead)
          const seen = o.sight;
          const gate = o.gate && o.phase === 'gate' && !o.aside && !(card(o.seg.event!.id)?.accept === 'near') ? { ...o.gate, open: o.gateOpen, gather: o.restNeed > 0 ? Math.min(1, o.restT / o.restNeed) : 1 } : seen ? { ...seen.gate, open: seen.open, gather: seen.gather } : null;
          const ev = run ? run.ev : null;
          // the water's height at eight places up the current: asked for in turn, and read from what was answered near each mote
          if (line && line.length >= 2) for (let j = 0; j < Q_MOTES; j++) { const at = pointAlong(line, Q_FIRST + j * Q_STEP); wanted.push({ x: at.x, z: at.z }); }
          const level = sea();
          ribbon({
            line, t: k.time.t, sea: level, gate, s0: o.lineS0, fromEnd: o.lineFromEnd,
            height: (s) => { if (!line) return level; const at = pointAlong(line, s); return seaAt(at.x, at.z); },
            flow: ev && ev.id === 'against-the-tide' ? -1 : 1, resting: o.phase === 'easy' && o.seg.kind === 'rest', racing: !!run,
          }, (x, y, z, size, r, g, b, soft) => lights.mote(x, y, z, size, r, g, b, soft));
        }
        lights.end();
      }
      // where the sea's height is asked for next: under Luma, and along the light
      soundings.want(swimmers && !freeCam ? { x: luma.body.x, z: luma.body.z } : null, wanted);
    },
    update(f) {
      const o = outing;
      // ---- the still: the top of a leap is the best there is
      if (app.playerMode === 'dolphin' && !f.paused) {
        const s = D.state();
        if (s.phase === 'air') {
          const h = s.y - s.waterlineM;
          if (h < airPrev - 0.02 && !airTaken && airPeak > 0.6) { airTaken = true; postcard.offer(10 + airPeak, 'The top of your highest leap', Math.round(airPeak * 10) / 10, 'm', 'leap'); }
          airPeak = Math.max(airPeak, h); airPrev = h;
        } else { airPeak = 0; airPrev = -1; airTaken = false; }
      }
      if (firstSeen) { postcard.offer(5, `First sight of ${firstSeen.toLowerCase()}`, Object.keys(arcade.progress.data.places).length, 'places found', 'place'); firstSeen = ''; }
      // End, on the keyboard, is Finish (the button on the bar is the same thing)
      if (app.input && app.input.hit('End')) arcade.finish();
      // ---- the ending (after this frame is drawn, so that the arrival is the still when nothing beat it)
      if (pendingEnd !== null) { const fin = pendingEnd; pendingEnd = null; endOuting(fin.finished, fin.by); }
      // ---- both arms up closes the ending
      if (k.hud.card.open === 'ending') {
        if (cardSince < 0) { cardSince = performance.now(); armsT = 0; armsWereDown = false; }
        const sig = arcade.body.latestSignal();
        const up = !!sig && sig.axes.armsRaised > 0.7 && sig.confidence > 0.5;
        if (sig && sig.axes.armsRaised < 0.3) armsWereDown = true;
        armsT = up && armsWereDown ? armsT + f.dt : 0;
        if (armsT > 0.8 && performance.now() - cardSince > 3500) k.hud.card.act('done', {});
      } else cardSince = -1;
      if (!o) { if (resultUntil >= 0 && f.t > resultUntil) { resultUntil = -1; k.hud.number.set('event', null); } mirrorCue(); return; }

      // ---- markers: the gate, where it is, and the way home
      const seg = o.seg;
      const ev = seg && seg.event ? card(seg.event.id) : null;
      const sight = o.sight, sightEv = sight ? card(sight.event) : null;
      if (o.phase === 'gate' && o.gate && ev && ev.accept !== 'near' && !o.aside) {
        k.markers.set({ id: 'cur:gate', kind: 'gate', x: o.gate.x, y: 0, z: o.gate.z, psi: o.gate.psi, width: o.gate.width });
        k.markers.set({ id: 'cur:gate:l', kind: 'label', x: o.gate.x, y: 5.2, z: o.gate.z, label: o.gateOpen ? ev.name : 'gathering', clamp: true });
      } else if (sight && sightEv) {
        // the next gate, seen from well before it: where it will stand, named if it is already open
        k.markers.set({ id: 'cur:gate', kind: 'gate', x: sight.gate.x, y: 0, z: sight.gate.z, psi: sight.gate.psi, width: sight.gate.width });
        k.markers.set({ id: 'cur:gate:l', kind: 'label', x: sight.gate.x, y: 5.2, z: sight.gate.z, label: sight.open ? sightEv.name : 'gathering', clamp: true });
      } else { k.markers.clear('cur:gate'); k.markers.clear('cur:gate:l'); }
      if (o.phase === 'easy' && seg.kind === 'glide' && o.leg && !o.aside) {
        const end = o.leg.pts[o.leg.pts.length - 1], fin = bay.byId(o.leg.to);
        k.markers.set({ id: 'cur:home', kind: 'label', x: end.x, y: 2, z: end.z, label: fin ? fin.name : 'home', clamp: true });
      } else k.markers.clear('cur:home');

      // ---- one line of cue (while 01's sea trial is running the slot is the trial's, and no gate opens)
      const verb = (arcade as unknown as { verb?: { trialActive?(): boolean } }).verb;
      const trial = !!(verb && verb.trialActive && verb.trialActive());
      o.hold = trial;
      if (trial) { if (cueText) { cueText = ''; } }
      // free flight asks nothing: no line at all, and what was up comes down
      else if (quiet()) { if (cueText) { cueText = ''; k.hud.cue.set(null); } shown = false; }
      else if (o.phase === 'easy') {
        if (o.segT < 0.5) {
          if (seg.kind === 'warm') say(plan && plan.welcomeBack ? CUES.welcome : CUES.warm, 9);
          else if (seg.kind === 'skill') { say(plan && plan.skill ? plan.skill.cue : CUES.warm, 14); if (plan && plan.skill) { if (plan.skill.demo === 'leap') luma.show('leap'); else if (plan.skill.demo === 'dive') luma.show('dive'); } }
          else if (seg.kind === 'rest') say(CUES.rest[o.i % CUES.rest.length], 7);
          else if (seg.kind === 'steady') say(CUES.steady, 8);
          else if (seg.kind === 'glide') { const fin = o.leg ? bay.byId(o.leg.to) : null; say(fin && fin.finish ? `The way home. ${fin.finish.line}` : 'The way home.', 10); }
        }
        // the gate ahead has come into sight: say what it is while there is time to choose
        else if (sight && sightEv) say(sight.open ? offerLine(sightEv) : gathering(sightEv), 0);
        // Luma shows the day's skill again part of the way through
        if (seg.kind === 'skill' && plan && plan.skill && Math.abs(o.segT - seg.seconds * 0.45) < f.dt * 0.6) { if (plan.skill.demo === 'leap') luma.show('leap'); else if (plan.skill.demo === 'dive') luma.show('dive'); }
      } else if (o.phase === 'gate' && ev) {
        if (!o.gateOpen) say(gathering(ev), 0);
        else if (ev.accept === 'near') say('The humpback is close. Come up beside her, or let her pass.', 0);
        else say(offerLine(ev), 0);
        // she shows the move as the gate opens
        if (o.gateOpen && !shown && ev.demo) { shown = true; if (ev.demo === 'leap') luma.show('leap'); else if (ev.demo === 'dive') luma.show('dive'); }
        if (!o.gateOpen) shown = false;
      } else if (o.phase === 'board' && ev) {
        const def = k.registry.craft.get(ev.body);
        const name = def ? def.name.toLowerCase() : 'boat';
        // (aboard something else: the float's craft lie side by side, and both arms board whichever is on
        // offer when they go up. The first hand-over played by body boarded a seaplane and sat in her.)
        const other = app.playerMode === 'arcade' && arcade.fleet.active && arcade.fleet.active.id !== ev.body ? arcade.fleet.active : null;
        say(other ? `This is the ${other.name.toLowerCase()}. The current is waiting for the ${name}: step off, and come alongside her.` : `The ${name} lies at the float. Come alongside and raise both arms.`, 0);
      } else if (o.phase === 'ashore') say(CUES.ashore, 0);
      else if (o.phase === 'event') { if (cueText) { cueText = ''; k.hud.cue.set(null); } shown = false; }
      if (cueText && cueUntil !== Infinity && f.t > cueUntil) { cueText = ''; k.hud.cue.set(null); }
      mirrorCue();

      // ---- the one number
      const r = o.run;
      if (r) {
        // (a card that draws its own number is left to it)
        const own = k.hud.number.entries().some(([key, n]) => key !== 'event' && key !== 'passage' && n.style === 'big');
        if (!own) {
          const par = r.ctx.par;
          k.hud.number.set('event', {
            style: 'big', phase: 'event', label: r.seg.peak ? `${r.ev.name} · the peak` : r.ev.name, value: formatNumber(r.ev, r.ev.number()), unit: r.ev.unit,
            // (the two marks on the bar are shown once they are the player's own to beat)
            meter: Math.min(1, r.t / Math.max(r.seconds, 1)), cue: r.ev.cue ? r.ev.cue() ?? '' : '', marks: ownPar(r.ev) ? r.ctx.marks ?? undefined : undefined,
            foot: par !== null && ownPar(r.ev) ? 'your usual {}' : '', footStrong: par !== null && ownPar(r.ev) ? `${formatNumber(r.ev, par)} ${r.ev.unit}` : '',
          });
        }
        resultUntil = -1;
      } else if (resultUntil >= 0 && f.t > resultUntil) { resultUntil = -1; k.hud.number.set('event', null); }
    },
  });
  let airPeak = 0, airPrev = -1, airTaken = false, firstSeen = '', shown = false;
  k.bus.on('place:first', (d) => { firstSeen = d.name; });

  // ---- what the harness reads. `current` is sampled thirty times a second by a playtest and is
  // kept small; `outing` (the plan, and what the last outing actually was) is read when wanted.
  k.registry.state.add('current', () => {
    const o = outing;
    const lp = luma.body;
    return {
      ...(o ? o.state() : { phase: 'none' }),
      length: plan ? plan.length : null, skill: plan && plan.skill ? plan.skill.id : null,
      to: o && o.leg ? o.leg.to : null,
      // the next point to steer for: the gate, or a little way up the current
      aim: (() => { if (!o) return null; const q = now(); const l = o.line({ x: q.x, z: q.z }); if (!l || l.length < 2) return null; const t = l[1]; const far = dist(l[0], t) < 14 && l.length > 2 ? l[2] : t; return { x: Math.round(far.x * 10) / 10, z: Math.round(far.z * 10) / 10 }; })(),
      luma: { x: Math.round(lp.x * 10) / 10, y: Math.round(lp.y * 10) / 10, z: Math.round(lp.z * 10) / 10, mode: luma.mode, airborne: lp.airborne, pace: Math.round(luma.pace * 100) / 100 },
      // what an event that is taken by coming near something is near (the humpback), with her heading
      target: (() => { const e2 = o && o.seg && o.seg.event ? card(o.seg.event.id) : null; if (!o || !e2 || e2.accept !== 'near' || (o.phase !== 'gate' && o.phase !== 'event')) return null; const w = whale(); return w ? { x: Math.round(w.x * 10) / 10, y: Math.round(w.y * 10) / 10, z: Math.round(w.z * 10) / 10, yaw: Math.round(w.yaw * 100) / 100, speed: Math.round(w.speed * 10) / 10 } : null; })(),
      cue: cueText, body: body(), motes: lights ? lights.n : 0,
      // the water-query points the current holds (nine at most; two are enough), and the soundings in hand
      sea: soundings.state(),
      // a body that asks nothing (chapter 0), and whether the player is out of the water (Luma bides where they left it)
      free: freeBody(), out: !!leftAt,
      // the body the current is waiting for the player to board (while it leads to the float)
      want: o && o.phase === 'board' && o.seg.event ? (card(o.seg.event.id)?.body ?? null) : null,
      // the gate of the next event, once it can be seen from the easy stretch before it
      sight: (() => { const g = o ? o.sight : null; return g ? { x: Math.round(g.gate.x * 10) / 10, z: Math.round(g.gate.z * 10) / 10, psi: Math.round(g.gate.psi * 100) / 100, width: g.gate.width, open: g.open, event: g.event } : null; })(),
      moment: postcard.best ? postcard.best.kind : null,
      // the pod's two: how many are in the picture, who has each ('event', 'bay' or null), how many are swimming away
      pod: pod.state(),
    };
  });
  k.registry.state.add('outing', () => ({
    plan: plan ? { date: plan.date, nth: plan.nth, length: plan.length, mood: plan.mood, totalSec: plan.totalSec, eased: plan.eased, welcomeBack: plan.welcomeBack, first: plan.first, explicit: plan.explicit, offer: plan.offer, skill: plan.skill ? plan.skill.id : null, events: plan.segments.filter((s) => s.kind === 'event').map((s) => s.event!.id), notes: plan.notes, timeline: timeline(plan) } : null,
    actual: outing ? outing.actual : null,
    // the rule Today and the director share (what Start would begin now, and why), and the clock
    planNow: book.planNow(), clock: api.clock(),
    hour: app.settings ? app.settings.timeOfDay : null,
    conditions: book.conditions(),
    moment: postcard.best ? { what: postcard.best.what, number: postcard.best.number, unit: postcard.best.unit, kind: postcard.best.kind, image: !!postcard.best.image } : null,
    anchors: bay.anchors.length, world,
    // the places an outing may end at in this world, the ones not taken and why, and what was moved clear of stone
    finishes: bay.anchors.filter((a) => a.finish).map((a) => ({ id: a.id, x: r1(a.x), z: r1(a.z), face: r2(a.finish!.face), hours: a.finish!.hours, authored: !!a.leaf })),
    rejected: bay.rejected, moved: bay.moved, keepOut: bay.keepOut,
    last: lastOuting,
  }));
  // for looking, and for a policy that plays a week: move the date on and take up the new day's current
  const api = {
    get outing() { return outing; }, get plan() { return plan; }, luma, bay, lights, postcard,
    /** the still as a data URL (the ending card is given it too) */
    still: () => (postcard.best ? postcard.best.image : null),
    /** the next day's (or a later day's) current, as if the page had been opened then */
    nextDay(days = 1) { k.clock.advance(days); book.arrive(); nth = 0; endedN = 0; timeSet = false; newOuting(); return k.clock.dayKey(); },
    /** Another current. With one RUNNING it does nothing and answers false: a plan changed while an
     *  outing is in hand is for the next one, and an outing is never dropped without its ending. With
     *  one still only on offer it is that same current, composed again for the plan the interface is
     *  showing (07 calls this when the length or mood on Today differs from the one composed): what
     *  the player was shown is what they get. Otherwise it is the day's next current. */
    again(): boolean {
      if (outing && outing.started && !outing.over) return false;
      if (outing && outing.phase === 'offered') {
        const st = arcade.progress.data.settings;
        // (the interface shows the saved length and mood where there are any: those are what the player is looking at)
        book.choose({ length: k.flags.get('length') ?? st.length, mood: k.flags.get('mood') ?? st.mood }, false);
        book.onPlan?.();
        return true;
      }
      nth++; newOuting();
      return true;
    },
    /** Compose the current on offer for a length and a mood the player has chosen (07's Today). It is
     *  kept as their setting, and it wins over the first current's and the welcome back's Dip. With
     *  an outing running it is for the next one. Answers the plan Start would now begin. */
    compose(c: { length?: string; mood?: string }) { book.choose(c); return book.planNow(); },
    /** Start today's current now (07's Start). True if it began. In a body that asks nothing (a flying
     *  animal) it does not begin: it stays on the water, on offer, until the player is in it, so a
     *  player who only flies has no outing to their name (09's question of 2026-12-21). */
    begin(): boolean { if (!outing || outing.phase !== 'offered') return false; const q = now(); if (q.free) return false; outing.begin({ x: q.x, z: q.z }); return true; },
    /** THE CLOCK, for whoever shows it (07's countdown). `remainingSec` is the truth: the plan's time
     *  less what has gone by; it never rises and is nought only when the outing is over.
     *  state: none · offered (not begun) · running · waiting (it is standing still for the player) ·
     *  held (a card holds the bay) · aside (a body that asks nothing) · ended. */
    clock(): { state: 'none' | 'offered' | 'running' | 'waiting' | 'held' | 'aside' | 'ended'; totalSec: number; elapsedSec: number; remainingSec: number; ranSec: number; homeward: boolean; endedBy: EndedBy | null; length: string | null; mood: string | null } {
      if (!outing || !plan) return { state: lastOuting ? 'ended' : 'none', totalSec: 0, elapsedSec: 0, remainingSec: 0, ranSec: 0, homeward: false, endedBy: (lastOuting?.by as EndedBy | undefined) ?? null, length: (lastOuting?.length as string | undefined) ?? null, mood: (lastOuting?.mood as string | undefined) ?? null };
      const c = outing.clock();
      return { ...c, state: c.state !== 'offered' && c.state !== 'ended' && k.hud.card.pauses ? 'held' : c.state, length: plan.length, mood: plan.mood };
    },
    /** The pod, for 08's bay (world/bay/BayLife.js): two companions to station and release. An event
     *  of the current has first call on them: `station` answers false while one has that companion,
     *  and a `release` of one the bay no longer has does nothing (pod.ts). */
    pod: swimmers ? pod.forBay : [],
    /** true while no event of the current has a companion out (the bay's own calling of them does not count) */
    podFree: (): boolean => pod.free(),
  };
  // the director, on the arcade: `arcade.director` (what other owners' stand-in runners look for: they
  // stand down when it is there) and `arcade.current` (the same object)
  (arcade as unknown as { current: unknown; director: unknown }).current = api;
  (arcade as unknown as { director: unknown }).director = api;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;

interface HostApp {
  playerMode: string;
  camera?: { position: { x: number; y: number; z: number }; matrixWorldInverse?: { elements: ArrayLike<number> } };
  input?: { hit(code: string): boolean };
  cameraWaterHeight?: number;
  settings?: { timeOfDay: number };
  terrainData?: { size?: number };
  engine?: { domElement: HTMLCanvasElement };
  query?: { allocate(name: string, n: number): number; setPoint(i: number, x: number, z: number): void; cpu: Float32Array; cpuValid: boolean };
  whale?: WhaleLike | null;
  dolphin: {
    sampler: { inWater(x: number, z: number): boolean; depthAt(x: number, z: number): number };
    state(): { x: number; y: number; z: number; yaw: number; speed: number; phase: 'swim' | 'air'; waterlineM: number };
  } | null;
}
