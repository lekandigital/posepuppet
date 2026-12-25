// The flying animals (05 Bird owns this directory): bodies the player becomes and flies by body or
// by keyboard, on one flight core. Registered with `chapter: 0`: open to every player from their
// first minute (02's gate leaves chapter 0 open), with nothing to earn and nothing asked in the air.
//
//   pteranodon   a soarer; lives on a ledge over the sea at the mouth of the home bay
//   butterfly    the monarch; lives among the flowers by the village
//   (the murre   is not built: its scan cannot open its wings. murre/README.md says what it needs.)
//
// Where they live is found in the world the app built, so it holds in the original island and in
// the Moanara Isles alike (shared/home.ts). Until 07's menu exists a player can also become either
// from the water seaward of the float's west end (CHOOSE below: the fleet's own prompt, Enter or both
// arms up); or with ?animal=<id>; or by arcade.fleet.board(id), which has no gate.

import { defineModule } from '../../kernel';
import type { CraftWorld } from '../../kernel/craft';
import type { Arcade } from '../../index';
import { FLOAT } from '../../world/DockSite.js';
import { WORLD } from '../../../../vendor/tidewater/src/world/WorldLayout.js';
import { findThermals, type Thermal } from './core/air';
import { ButterflyCraft, MODELS } from './butterfly/Butterfly';
import { Perches, type Perch } from './butterfly/flowers';
import { houseCorners, insideWalls, lighthouseHome, lighthousePlaced, type Placed } from './butterfly/lighthouse';
import { Plants } from './butterfly/plants';
import { PteranodonCraft } from './pteranodon/Pteranodon';
import { SCALE as PTERANODON_SCALE } from './pteranodon/species';
import { FlyingAnimal, type AnimalHost, type Home } from './shared/FlyingAnimal';
import { MousePointer } from './shared/pointer';
import { defaultSettings, sanitize, type BirdSettings } from './shared/settings';
import { chooseSpots } from './shared/choose';
import type { CourseEnd, CourseKind } from './shared/course';
import { findLedge, findPatch } from './shared/home';
import { animals } from './shared/roster';
import './shared/events';
import { Trace } from './shared/trace';

/** `arcade.animals`: the animals' side of a control on the screen (07 Glass). See shared/course.ts */
export interface AnimalsApi {
  /** ask the animal in hand to climb ('climb': at rest, lift off and climb) or come down ('descend') for the player */
  course(kind: CourseKind, o?: { seconds?: number }): { ok: boolean; why?: string };
  /** let go of it: the next frame is the player's own */
  release(): void;
  /** what is held now, how the last one ended, and whether a card is holding the bay (null: no flying animal in hand) */
  state(): { craft: string; species: string; flying: boolean; course: CourseKind | null; left: number; ended: { kind: CourseKind; why: CourseEnd } | null; held: boolean } | null;
}

const SEAWARD = 0; // heading: out to sea (+z)
const CHOOSE = chooseSpots(FLOAT);

let thermals: Thermal[] | null = null;

/** thermals stand over the warmest ground near the home bay: the same for every animal */
function thermalsOf(host: AnimalHost): Thermal[] {
  if (thermals) return thermals;
  const site = host.vegetation?.site, c: Record<string, number> = {};
  const g = (x: number, z: number) => host.terrainData.heightAt(x, z);
  const warmth = (x: number, z: number): number => {
    if (!site) return 0.5;
    try { site.cover(x, z, c); } catch { return 0.5; }
    // open sand, rock and trodden ground heat fastest; forest hardly at all
    // (under the canopy the air still rises a little: a forest is not cold, only slow)
    return Math.min(1, Math.max(0.14, 0.3 + 0.5 * (c.sand ?? 0) + 0.45 * Math.max(c.rock ?? 0, 0.6 * (c.bare ?? 0)) + 0.3 * (c.path ?? 0) - 0.45 * (c.forest ?? 0)));
  };
  thermals = findThermals(g, warmth, { x0: -900, x1: 900, z0: -1100, z1: 350 }, { spacing: 220 });
  return thermals;
}

async function makePteranodon(world: CraftWorld): Promise<PteranodonCraft> {
  const host = world.app as AnimalHost;
  const g = (x: number, z: number) => host.terrainData.heightAt(x, z);
  const village = WORLD.village.center as { x: number; z: number };
  const L = findLedge(g, { x: 30, z: 60 }, { avoid: [{ x: village.x, z: village.z, r: 130 }] });
  // (no ledge: the top of the beach, facing the sea; it can still vault from flat ground)
  const home: Home = L ? { x: L.x, y: L.y, z: L.z, psi: L.psi, on: 'rock' } : { x: 10, y: g(10, -70), z: -70, psi: SEAWARD, on: 'ground' };
  const model = await FlyingAnimal.loadModel(`${world.baseUrl}models/arcade/bird/pteranodon/pteranodon.glb`, PTERANODON_SCALE);
  const c = new PteranodonCraft('pteranodon', model, host, home);
  c.thermals.push(...thermalsOf(host));
  finish(world, c);
  return c;
}

async function makeButterfly(world: CraftWorld): Promise<ButterflyCraft> {
  const host = world.app as AnimalHost;
  const g = (x: number, z: number) => host.terrainData.heightAt(x, z);
  const rec = host.vegetation?.records ?? {};
  // The flowers. Tidewater's own are the vegetation's records. 08's (the keeper's flowers, the lee bed, the stand) are
  // appended to those same lists when the scenery is built, marked `bay`, IF their category started switched on; and
  // the scenery says which of them are in the page and on at this moment (`additions.flowers()`: 08's request of
  // 2026-12-21). So: Tidewater's own from the records, 08's from what the scenery says now, and where a build has no
  // `flowers()` (05 alone, or an older 08) the appended ones as they stand. Looked at again every couple of seconds
  // (`lookAgain`): a category switched off in the Play tab takes its perches and its shelter with it, at once.
  type Rec = { x: number; y: number; z: number; s: number; yaw: number; bay?: boolean };
  const own = (list: unknown): Rec[] => ((list as Rec[] | undefined) ?? []).filter((p) => !p.bay);
  const appended = (list: unknown): Rec[] => ((list as Rec[] | undefined) ?? []).filter((p) => !!p.bay);
  const bayFlowers = (): { heliconias: Rec[]; strelitzias: Rec[] } => {
    const f = typeof host.additions?.flowers === 'function' ? host.additions.flowers() : null;
    return f ? { heliconias: f.heliconias as Rec[], strelitzias: f.strelitzias as Rec[] } : { heliconias: appended(rec.heliconias), strelitzias: appended(rec.strelitzias) };
  };
  const flowersNow = (): { heliconias: Rec[]; strelitzias: Rec[]; key: string } => {
    const b = bayFlowers(), sum = (l: Rec[]) => l.reduce((a, p) => a + p.x * 3 + p.z, 0).toFixed(2);
    return { heliconias: [...own(rec.heliconias), ...b.heliconias], strelitzias: [...own(rec.strelitzias), ...b.strelitzias], key: `${b.heliconias.length}:${b.strelitzias.length}:${sum(b.heliconias)}:${sum(b.strelitzias)}` };
  };
  let flowers = flowersNow();
  const perches = new Perches(flowers.heliconias, flowers.strelitzias);
  // (the village's buildings keep the wind off as well: its footprints, as the plant scatter knows them)
  const site = host.vegetation?.site as unknown as { footprints?: { x: number; z: number; r: number }[] } | undefined;
  const houses = (site?.footprints ?? []).map((f) => ({ x: f.x, y: g(f.x, f.z), z: f.z, s: f.r }));
  const plantRecords = () => ({ ...(rec as Record<string, never>), heliconias: flowers.heliconias, strelitzias: flowers.strelitzias, houses }) as never;
  const plants = new Plants(plantRecords());
  const village = WORLD.village.center as { x: number; z: number };
  // its home: the flower with the most flowers round it, near the village
  const patch = findPatch(perches.all, village, { maxR: 170, patch: 12 });
  const hp: Perch | null = patch ? perches.all[patch.index] : null;
  const home: Home = hp ? { x: hp.x, y: hp.y, z: hp.z, psi: hp.psi, on: 'flower', plant: hp.plant } : { x: village.x - 14, y: g(village.x - 14, village.z + 40), z: village.z + 40, psi: SEAWARD, on: 'ground' };
  // Where it lives is asked each time it goes home. While the headland's lighthouse stands (it is one of the scenery
  // additions, and a player can switch that category off) it lives on the gallery's rail, on the side that looks
  // toward the nearest flowers; the rail's eight sides are then places it can settle, like any flower. Without the
  // lighthouse: the flower it lived on before (`home`), and the rail is nowhere.
  let at: { key: string; placed: Placed; perch: Perch } | null = null;
  const findHome = (): { home: Home; perch: Perch | null; lighthouse: Placed | null } => {
    const placed = lighthousePlaced(host.additions);
    if (!placed) { at = null; perches.setExtras([]); return { home, perch: hp, lighthouse: null }; }
    const key = `${placed.x},${placed.y},${placed.z},${placed.yaw},${placed.s}`;
    if (!at || at.key !== key) { const L = lighthouseHome(perches.all, placed); perches.setExtras(L.rail); at = { key, placed, perch: L.perch }; }
    const p = at.perch;
    return { home: { x: p.x, y: p.y, z: p.z, psi: p.psi, on: 'lighthouse', plant: p.plant }, perch: p, lighthouse: placed };
  };
  const look = MODELS.monarch;
  const model = await FlyingAnimal.loadModel(`${world.baseUrl}${look.file}`, look.scale);
  const c = new ButterflyCraft('butterfly', model, host, home, perches, plants, look, findHome);
  c.lookAgain = () => {
    const now = flowersNow();
    if (now.key === flowers.key) return false;
    flowers = now;
    perches.rebuild(now.heliconias, now.strelitzias);
    plants.replace(plantRecords());
    at = null; // (the side of the rail is chosen by the nearest flower: asked again)
    return true;
  };
  c.thermals.push(...thermalsOf(host));
  finish(world, c);
  return c;
}

/** into the scene; its berth becomes where it lives (the registry's berth was only a stand-in until the world existed) */
function finish(world: CraftWorld, c: FlyingAnimal): void {
  world.scene.add(c.model.root);
  const b = world.berths[c.id];
  if (b) { b.x = c.home.x; b.z = c.home.z; b.psi = c.home.psi; c.berth = b; }
  animals.push(c);
}

export default defineModule({
  id: 'craft/bird',
  order: 45,
  register(k) {
    k.registry.craft.add({
      id: 'pteranodon', kind: 'bird', name: 'Pteranodon', chapter: 0, order: 30, loadingText: 'Waking the flying animals…',
      berth: { x: CHOOSE.pteranodon.x, z: CHOOSE.pteranodon.z, psi: SEAWARD, tie: 'none' },
      create: makePteranodon,
    });
    k.registry.craft.add({
      id: 'butterfly', kind: 'bird', name: 'Butterfly', chapter: 0, order: 31, loadingText: 'Waking the flying animals…',
      berth: { x: CHOOSE.butterfly.x, z: CHOOSE.butterfly.z, psi: SEAWARD, tie: 'none' },
      create: makeButterfly,
    });
  },

  install(k, a) {
    const arcade = a as Arcade;
    const app = arcade.app as unknown as AnimalHost & { arcade?: Arcade; playerMode: string; freeCam?: boolean };
    const fleet = arcade.fleet as unknown as { active: unknown; viewer?: { mode: string }; board(id: string): boolean; leave(force?: boolean): boolean; playerPos(): { x: number; y: number; z: number }; ctx: { signal: { axes: { armsRaised: number; armsOut: number }; confidence: number } | null } };
    if (!animals.length) return;

    // ---- the player's settings (07's gear sheet will bind these); a flag overrides for the visit
    const sec = arcade.progress.section('bird', defaultSettings() as unknown as Record<string, unknown>);
    // (whatever was saved is made whole in place: an older save has three fields; the keys a player rebound are kept.
    // The aircraft's own saved keys, where this build has 18's layer, are read and never written: a "Change view" or
    // "Free look" moved there is moved here too)
    const flightSaved = (arcade.progress as unknown as { data?: { sections?: Record<string, { settings?: { bindings?: Record<string, unknown> } }> } }).data?.sections?.flight?.settings ?? null;
    const settings: BirdSettings = sanitize(sec.data as unknown as Record<string, unknown>, flightSaved);
    const flag = k.flags.get('birdRealism');
    if (flag === 'off') settings.realism = false; else if (flag === 'on') settings.realism = true;
    const aimFlag = k.flags.get('birdAim');
    if (aimFlag === 'off') settings.mouseAim = false; else if (aimFlag === 'on') settings.mouseAim = true;
    // ---- the mouse: Mouse Aim while the pointer is locked to the picture, free look while its key is held
    const input = (app as unknown as { input?: { dom?: HTMLCanvasElement } }).input;
    const pointer = new MousePointer(input?.dom ?? (typeof document !== 'undefined' ? document.querySelector('canvas') : null));
    pointer.wanted = () => fleet.active instanceof FlyingAnimal && settings.mouseAim && !app.freeCam && !arcade.modalOpen();
    pointer.looking = () => fleet.active instanceof FlyingAnimal && fleet.active.freeLook.held && !app.freeCam;
    for (const c of animals) {
      c.settings = settings;
      c.links = {
        settings,
        work: () => arcade.session.work('flap'),
        emit: (type, data) => k.bus.emit(type as never, data as never),
        pointer: () => pointer.take(),
        saved: () => sec.save(),
        held: () => k.hud.card.pauses,
      };
      // become it from its spot off the float's west end, or where it lives: whichever the player is near
      const spot = CHOOSE[c.id];
      (c as unknown as { boardAt: (o: { set(x: number, y: number, z: number): unknown }) => unknown }).boardAt = (o) => {
        const p = app.playerMode === 'arcade' ? null : fleet.playerPos();
        const nearHome = p && Math.hypot(p.x - c.home.x, p.z - c.home.z) < 45;
        return nearHome || !spot ? o.set(c.home.x, c.home.y, c.home.z) : o.set(spot.x, 0, spot.z);
      };
    }

    k.registry.state.add('bird', () => {
      const c = fleet.active;
      return c instanceof FlyingAnimal ? c.state() : null;
    });

    // ---- arcade.animals: what a control on the screen may ask of the animal in hand (07 Glass: Astra's Climb and
    // Skim). Three calls, and nothing else of an animal is reached from outside. shared/course.ts says what a course
    // is and every way it ends; DECISIONS.md, 2026-12-25.
    const inHand = (): FlyingAnimal | null => (app.playerMode === 'arcade' && fleet.active instanceof FlyingAnimal ? fleet.active : null);
    const api: AnimalsApi = {
      course(kind, o) { const c = inHand(); return c ? c.ask(kind, o) : { ok: false, why: 'No flying animal is in hand' }; },
      release() { const c = inHand(); if (c) c.release('released'); },
      state() {
        const c = inHand();
        if (!c) return null;
        const h = c.course, e = c.courseEnded;
        return { craft: c.id, species: c.species.id, flying: !c.grounded(), course: h ? h.kind : null, left: h ? Math.round(Math.max(0, h.of - h.t) * 10) / 10 : 0, ended: e ? { kind: e.kind, why: e.why } : null, held: k.hud.card.pauses };
      },
    };
    (arcade as unknown as { animals: AnimalsApi }).animals = api;
    k.registry.state.add('birds', () => animals.map((c) => ({ id: c.id, home: { x: Math.round(c.home.x * 10) / 10, y: Math.round(c.home.y * 10) / 10, z: Math.round(c.home.z * 10) / 10, on: c.home.on }, choose: CHOOSE[c.id] ?? null, mode: c.mode, aboard: c.aboard, thermals: c.thermals.length })));

    let asked = k.flags.get('animal');
    let armsDown = false, armsT = 0, wasNear: number | null = null, dryFor = 0;

    k.registry.systems.add({
      id: 'bird',
      order: 46,
      // after the fleet has run the craft and placed its own camera: this animal's view
      drive(dt, paused) {
        const c = fleet.active;
        if (!(c instanceof FlyingAnimal)) {
          if (wasNear !== null) { app.camera.near = wasNear; app.camera.updateProjectionMatrix(); wasNear = null; pointer.release(); }
          return;
        }
        // (the pointer is the picture's only while an animal is the player with Mouse Aim on, no sheet open, no free camera)
        if (pointer.isLocked && !pointer.wanted()) pointer.release();
        if (wasNear === null) { wasNear = app.camera.near; dryFor = 1.5; }
        // the dolphin's lens may be wet from the sea: this is not that lens. (Held dry for a moment, not once: the lens
        // wets itself on the frame after its camera leaves the water, which is the frame after the player became the animal)
        if (dryFor > 0) {
          dryFor -= dt;
          const lens = (app as unknown as { post?: { lens?: { wet?: { value: number } } } }).post?.lens;
          if (lens && lens.wet) lens.wet.value = 0;
        }
        if (!paused && !app.freeCam) c.view(dt);
        // Tidewater's wildlife takes every craft for a boat; a butterfly is nothing to flee
        if (c.id === 'butterfly' && fleet.viewer) fleet.viewer.mode = 'walk';
      },
      update(f) {
        // ---- ?animal=<id>: become it once the game is running (no gate, nothing to find)
        if (asked && f.mode !== 'arcade') {
          const id = asked; asked = null;
          if (animals.some((c) => c.id === id)) {
            fleet.board(id);
            const at = k.flags.get('birdAt');
            const c = fleet.active;
            if (at && c instanceof FlyingAnimal) startInAir(c, at);
          } else console.warn(`[bird] ?animal=${id}: no such animal (${animals.map((c) => c.id).join(', ')})`);
        }
        // ---- leaving by body: at rest, both arms straight up and held. (Both arms up is how every craft is
        // left; the fleet leaves it out for a bird because arms are wings. At rest they are not.)
        const c = fleet.active;
        const sig = fleet.ctx.signal;
        if (c instanceof FlyingAnimal && sig && sig.confidence > 0.5 && c.intent.source === 'body') {
          const up = sig.axes.armsRaised > 0.75;
          if (sig.axes.armsRaised < 0.3) armsDown = true;
          armsT = up && armsDown && c.grounded() && c.aboardT > 1.5 ? armsT + f.dt : 0;
          if (armsT > 1.2) { armsT = 0; armsDown = false; fleet.leave(true); }
        } else { armsT = 0; if (!(c instanceof FlyingAnimal)) armsDown = false; }
      },
    });

    if (k.flags.has('birdDebug')) {
      const trace = new Trace();
      for (const c of animals) c.trace = trace;
      (window as unknown as { __BIRD: unknown }).__BIRD = {
        animals, thermals: () => thermals, settings, CHOOSE, trace,
        /** a test's stand-in for a locked pointer: set `locked`, add counts to `dx`, `dy` (shared/pointer.ts) */
        mouse: pointer.standIn,
        lighthouse: () => lighthousePlaced(app.additions),
        /** how far a point is inside the lighthouse's walls (0 = outside, or no lighthouse) */
        insideTower: (x: number, y: number, z: number) => { const L = lighthousePlaced(app.additions); return L ? insideWalls(L, x, y, z, { x: 0, y: 0, z: 0 }) : 0; },
        /** the keeper's house from above: its four corners in the world, `margin` metres out (a route's driver goes round it) */
        house: (margin = 0) => { const L = lighthousePlaced(app.additions); return L ? houseCorners(L, margin) : null; },
      };
    }
  },
});

/** ?birdAt=x,y,z,heading°[,speed]: begin in the air there (development) */
function startInAir(c: FlyingAnimal, at: string): void {
  const [x, y, z, hdg, v] = at.split(',').map(Number);
  if (![x, y, z].every(Number.isFinite)) return;
  const s = c.s, psi = ((hdg || 0) * Math.PI) / 180, speed = Number.isFinite(v) ? v : c.polar.bestV * 1.15;
  s.x = x; s.y = y; s.z = z; s.psi = psi; s.vx = Math.sin(psi) * speed; s.vz = Math.cos(psi) * speed; s.vy = 0; s.theta = 0; s.bank = 0; s.open = 1;
  c.mode = 'air'; c.on = 'air'; c.plant = undefined;
  c.cam.reset();
}
