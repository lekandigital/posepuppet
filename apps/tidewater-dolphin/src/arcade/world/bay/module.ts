// The bay layer, wired into the page (08 The Bay).
//
// What lives where:
//   src/additions/BayScenery.js     the places made of imported models (stack, bridge, roof, wreck garden)
//   src/additions/BayFlowers.js     flowers by the lighthouse and at the hill's stand (more of Tidewater's own plants)
//   play/Places.ts                  what the sixteen places are called and say
//   world/bay/sites.ts              where 08's places are in this world (pure)
//   world/bay/route.ts              the first exploration route, laid from those sites (pure)
//   world/bay/moods.ts              what a day's conditions are made to look like, as numbers (pure)
//   world/bay/BayWorld.js           the lamp, the lanterns, the buoys, living light; the mood set on the world
//   world/bay/BayLife.js            the animals that notice: fish that part, birds over a shoal and in rising air
//   world/bay/BayMarkers.js         the look of the kernel's world markers
//   this file                       the wiring: sites, the week's lights, the day, events, state, ?bayStart
//
// Order 45: before play/places (50), which registers the places from the sites found here.
//
// Events. 08 owns three (kernel/events.ts) and publishes them from what the world was actually set to,
// read back from Tidewater's own controls:
//   world:time { hour }             the sun's hour, whenever the bay sets it (02's director stops setting the hour
//                                   itself the first time it hears this)
//   world:weather { sky, swell }    the sky by 02's own word for it, and the sea on 02's scale: 0.3 or under is
//                                   Tidewater's "Calm" really set (02 offers a calm card only then; 03's regatta wants it)
//   world:appearance { what, x?, z? }   something has come into the world: 'lighthouse-lamp', 'harbour-lanterns',
//                                   'moonlight', 'living-light', and BayLife's 'birds-diving', 'pod', 'humpback', 'boat'
// It listens for 02's `current:day` (the calendar's day: hour, sky, swell, moonlit, whale) and makes the world
// that day. No clock, calendar or count of minutes is kept here: the day is 02's, the week's minutes are the
// progress record's (core/Progress.ts), the date is the kernel clock's.

import { WORLD } from '../../../../vendor/tidewater/src/world/WorldLayout.js';
import { G } from '../../../../vendor/tidewater/src/core/Globals.js';
import { defineModule } from '../../kernel';
import type { Arcade } from '../../index';
import { WEEK_MARKS_MIN } from '../../core/Progress';
import type { BayPlace, BaySites } from '../../play/Places';
import { surveyBay, type AdditionsLike, type Lamp, type TerrainLike } from './sites';
import { layRoute, namedStarts, type BayRoute } from './route';
import { moodByName, moodFor, tune, weekLights, type Day, type Mood } from './moods';
import { BayWorld } from './BayWorld.js';
import { BayLife } from './BayLife.js';
import { BayMarkers, PALETTE } from './BayMarkers.js';

/** what other owners reach through arcade.bay */
export interface BayApi {
  /** where 08's places are in this world (a site that is not there is absent) */
  sites: BaySites;
  /** the lighthouse's lamp, or null where there is no lighthouse */
  lamp: Lamp | null;
  /** the first exploration route, or null where its places are not all there */
  route: BayRoute | null;
  /** where ?bayStart=<name> puts the dolphin */
  starts: Record<string, { x: number; z: number; psi: number }>;
  /** the mood the world is in (null: as Tidewater has it), and what was read back from its controls after setting it */
  mood(): Mood | null;
  world(): { hour: number; sky: string; swell: number; sea: string; night: number } | null;
  /** the week's lights as they are now */
  lights(): { lamp: boolean; lanterns: boolean };
  /** set the day by hand (a test, a demonstration): the same as hearing 02's current:day */
  setDay(day: Day | null): void;
  /** the colours of the bay's marks and lights (linear RGB), for anything that should agree with them: `current` is offered to 02's own light */
  palette: Record<string, number[] | number>;
}

interface Host {
  additions?: AdditionsLike & { manifest(): unknown };
  terrainData: TerrainLike;
  camera: { position: { x: number; y: number; z: number } };
  playerMode: string;
  settings: { timeOfDay: number };
  dolphin: { sim: { state: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; wvx: number; wvy: number; wvz: number } }; rig?: { snap(): void } } | null;
}

interface BayLifeLike {
  setTier(tier: number): void;
  setWhaleDay(inshore: boolean | null): void;
  update(dt: number, camera: unknown, player: unknown, dolphin: boolean): void;
  state(): Record<string, unknown>;
}

interface BayWorldLike {
  setLit(lamp: boolean, lanterns: boolean): void;
  setMood(m: Mood | null): { hour: number; wind: number | null; swellScale: number | null };
  update(dt: number, camera: unknown, player: unknown, dolphin: boolean): void;
  lit: { lamp: boolean; lanterns: boolean };
  living: number;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;

/** made behind the loading screen (preload), used by install */
let built: { world: BayWorldLike | null; markers: { update(): void; restyled: Record<string, number> } | null; sites: BaySites; lamp: Lamp | null } | null = null;

export default defineModule({
  id: 'bay',
  order: 45,
  preload(_k, world) {
    const app = world.app as Host;
    const { sites, lamp } = surveyBay({ additions: app.additions, terrain: app.terrainData, pier: WORLD.pier, dock: WORLD.boatDock.position });
    let w: BayWorldLike | null = null;
    // (scenery is never allowed to stop the game loading)
    try { w = new BayWorld(world, { sites, lamp }) as unknown as BayWorldLike; } catch (e) { console.warn('[bay] its lights and buoys were not built', e); }
    // the look of the kernel's markers (its pool was built by the world module, which preloads before this one)
    let mk: { update(): void; restyled: Record<string, number> } | null = null;
    try { mk = new BayMarkers(world) as unknown as { update(): void; restyled: Record<string, number> }; } catch (e) { console.warn('[bay] the markers keep their plain look', e); }
    built = { world: w, markers: mk, sites, lamp };
  },
  install(k, a) {
    const arcade = a as Arcade;
    const app = arcade.app as unknown as Host;
    const T = app.terrainData;
    if (!built) { const s = surveyBay({ additions: app.additions, terrain: T, pier: WORLD.pier, dock: WORLD.boatDock.position }); built = { world: null, markers: null, sites: s.sites, lamp: s.lamp }; }
    const { sites, lamp } = built;
    const bw = built.world, markers = built.markers;
    const route = layRoute(sites, lamp, (x, z) => -T.heightAt(x, z));
    const starts = namedStarts(sites, route, (x, z) => -T.heightAt(x, z));

    // ---- the lights of the week: the progress record's own count of this week's active seconds, nothing else
    const forced = k.flags.get('bayLights'); // lamp | harbour | off (pictures and tests)
    let lights = { lamp: false, lanterns: false };
    const readLights = (): void => {
      let next = weekLights(arcade.progress.thisWeek().activeSec, WEEK_MARKS_MIN);
      if (forced === 'lamp') next = { lamp: true, lanterns: false };
      else if (forced === 'harbour') next = { lamp: true, lanterns: true };
      else if (forced === 'off') next = { lamp: false, lanterns: false };
      if (bw) bw.setLit(next.lamp, next.lanterns);
      const have = bw ? bw.lit : next;
      if (have.lamp && !lights.lamp && lamp) k.bus.emit('world:appearance', { what: 'lighthouse-lamp', x: r1(lamp.x), z: r1(lamp.z) });
      if (have.lanterns && !lights.lanterns) k.bus.emit('world:appearance', { what: 'harbour-lanterns', x: r1(WORLD.pier.x), z: r1(WORLD.pier.zEnd) });
      lights = { lamp: have.lamp, lanterns: have.lanterns };
    };
    readLights();
    // (02 says when a mark is passed; the record already holds it, so this only makes the answer prompt)
    k.bus.on('tide:lighthouse', readLights);
    k.bus.on('tide:harbour', readLights);

    // ---- the animals that notice (they need the game's own wildlife, which exists by now)
    let life: BayLifeLike | null = null;
    let lifeError = '';
    try {
      life = new BayLife(app, { sites, clock: k.clock, emit: (what: string, x: number, z: number) => k.bus.emit('world:appearance', { what, x: r1(x), z: r1(z) }) }) as unknown as BayLifeLike;
    } catch (e) { lifeError = String(e && (e as Error).stack ? (e as Error).stack : e).slice(0, 400); console.warn('[bay] its animals were not set up', e); }
    k.bus.on('surge:tier', (d) => { if (life) life.setTier(d.tier); });
    // the humpback's day, by hand (?bayWhale=inshore|offshore); else 02's calendar says, below
    const whaleFlag = k.flags.get('bayWhale');
    if (life && (whaleFlag === 'inshore' || whaleFlag === 'offshore')) life.setWhaleDay(whaleFlag === 'inshore');

    // ---- the day: 02's, when there is one; else a mood asked for by name; else the world is left as Tidewater has it
    let mood: Mood | null = null;
    let shown: { hour: number; sky: string; swell: number; sea: string } | null = null;
    const tuneSpec = k.flags.get('bayTune');
    const show = (m: Mood | null): void => {
      mood = m ? tune(m, tuneSpec) : null;
      if (!bw) return;
      const was = shown;
      const back = bw.setMood(mood);
      if (!mood) { shown = null; return; }
      // what the world was really set to: the hour from the sun's own setting, the sea from the wind the preset left
      const calm = back.wind !== null && back.wind < 5;
      const swell = calm ? Math.min(mood.swell, 0.3) : Math.max(mood.swell, 0.31);
      shown = { hour: r2(back.hour), sky: mood.sky, swell: r2(swell), sea: calm ? 'Calm' : 'Breezy' };
      if (!was || was.hour !== shown.hour) k.bus.emit('world:time', { hour: shown.hour });
      if (!was || was.sky !== shown.sky || was.swell !== shown.swell) k.bus.emit('world:weather', { sky: shown.sky, swell: shown.swell });
      if (mood.sky === 'moonlit' && (!was || was.sky !== 'moonlit')) {
        k.bus.emit('world:appearance', { what: 'moonlight' });
        if (mood.glow > 0) k.bus.emit('world:appearance', { what: 'living-light' });
      }
    };
    const setDay = (day: Day | null): void => { show(day ? moodFor(day) : null); };
    const named = k.flags.get('bayMood');
    if (named) { const m = moodByName(named); if (m) show(m); else console.warn(`[bay] ?bayMood=${named}: no such mood (noon, evening, haze, overcast, moonlit)`); }
    // 02's day, heard as it is published; and the last one already on the bus, if 02 spoke before this module listened
    const onDay = (d: unknown): void => {
      if (!d || typeof (d as Day).hour !== 'number') return;
      if (!named) setDay(d as Day);
      if (life && !whaleFlag && typeof (d as Day).whale === 'boolean') life.setWhaleDay(!!(d as Day).whale);
    };
    (k.bus as unknown as { on(t: string, fn: (d: unknown) => void): void }).on('current:day', onDay);
    for (const e of k.bus.recent(256)) if ((e.type as string) === 'current:day') onDay(e.data);

    const api: BayApi = {
      sites, lamp, route, starts,
      mood: () => mood,
      world: () => (shown ? { ...shown, night: r2(G.night.value) } : null),
      lights: () => ({ ...lights }),
      setDay,
      palette: PALETTE as unknown as Record<string, number[] | number>,
    };
    (arcade as unknown as { bay: BayApi }).bay = api;

    // ---- every frame
    let sinceLights = 0, frames = 0;
    k.registry.systems.add({
      id: 'bay', order: 35,
      // (`drive` is the first thing a frame does, before any module's `update`; among the modules' drives this one
      // is before 02's director, which is at 60. The director sets the hour of the day itself in ITS drive, once,
      // unless it has heard `world:time` by then.)
      drive() {
        frames++;
        if (frames === 1) {
          // Every module is installed by now.
          // (1) The day from the first frame. 02 publishes `current:day` when it composes an outing, which is a few
          // seconds into a visit: until then the world was Tidewater's own afternoon, and then it changed under the
          // player (seen 2026-12-21: full day on the lighthouse rail, a moonlit night two seconds after leaving it).
          // 02's own account of the day is in its `outing` state block; it is read once, here.
          if (!named && !shown) {
            try { const o = arcade.state(['outing']).outing as { conditions?: Day } | undefined; if (o && o.conditions && typeof o.conditions.hour === 'number') onDay(o.conditions); } catch { /* no such block: 02 is not in this build */ }
          }
          // (2) What the world is, said again. A mood shown at install was published before any later module listened;
          // the director, hearing no `world:time`, then set the hour itself (never later than 17.4: a moonlit night
          // asked for by name was lit as an over-exposed evening). Said here, it is heard before the director's drive.
          if (shown) { k.bus.emit('world:time', { hour: shown.hour }); k.bus.emit('world:weather', { sky: shown.sky, swell: shown.swell }); }
        } else if (frames === 4 && mood && bw && Math.abs(app.settings.timeOfDay - mood.hour) > 0.01) {
          // (3) Once, a few frames on: if something set the hour at its own first frame all the same, the mood is set
          // again and said again. Only once: after this the hour is the player's to change in Tidewater's own Sky tab.
          show(mood);
          if (shown) k.bus.emit('world:time', { hour: shown.hour });
        }
      },
      update(f) {
        sinceLights += f.dt;
        if (sinceLights > 1.5) { sinceLights = 0; readLights(); if (markers) markers.update(); }
        const dolphin = app.playerMode === 'dolphin';
        if (bw) bw.update(f.dt, app.camera, f.player, dolphin);
        if (life) life.update(f.dt, app.camera, app.dolphin ? { ...f.player, yaw: app.dolphin.sim.state.yaw } : f.player, dolphin);
      },
    });

    // ---- for the harness. `bay`: small and live. `bayMap`: the places and the route, read once by a policy.
    k.registry.state.add('bay', () => ({
      mood: mood ? mood.name : null,
      hour: r2(app.settings.timeOfDay), sky: shown ? shown.sky : null, swell: shown ? shown.swell : null, sea: shown ? shown.sea : null,
      night: r2(G.night.value), wind: r1(G.windSpeed.value),
      lamp: lights.lamp, lanterns: lights.lanterns, weekMin: r1(arcade.progress.thisWeek().activeSec / 60),
      living: bw ? bw.living : 0, sites: Object.keys(sites).length, route: route ? route.legs.length : 0,
    }));
    k.registry.state.add('bayLife', () => (life ? life.state() : lifeError ? { error: lifeError } : null));
    k.registry.state.add('bayMap', () => ({
      places: k.registry.places.list.map((p) => { const q = k.registry.places.pos(p); return { id: p.id, name: p.name, chapter: p.chapter ?? null, r: p.radius, x: q ? r1(q.x) : null, y: q ? r1(q.y) : null, z: q ? r1(q.z) : null, moves: !!p.follow }; }),
      sites, lamp, route, starts,
      // the places an outing can end at (those of 08's places that say so), for 02 and for the finishing-place policies
      finishes: (k.registry.places.list as BayPlace[]).filter((p) => p.finish).map((p) => ({ id: p.id, name: p.name, x: r1(p.x), z: r1(p.z), face: p.finish!.face, hours: p.finish!.hours, line: p.finish!.line, look: p.finish!.look ?? null })),
    }));

    // ---- ?bayStart: put the dolphin somewhere else in the bay at the start (a site by name, or a point)
    const start = k.flags.get('bayStart');
    if (start && app.dolphin) {
      let at: { x: number; z: number; psi: number } | null = starts[start] ?? null;
      if (!at && /^-?[\d.]+,-?[\d.]+/.test(start)) { const [x, z, deg] = start.split(',').map(Number); if (Number.isFinite(x) && Number.isFinite(z)) at = { x: x!, z: z!, psi: Number.isFinite(deg) ? (deg! * Math.PI) / 180 : 0 }; }
      if (at && -T.heightAt(at.x, at.z) > 2.2) {
        const s = app.dolphin.sim.state;
        s.x = at.x; s.z = at.z; s.y = -1.2; s.yaw = at.psi; s.pitch = 0; s.roll = 0; s.speed = 0; s.wvx = 0; s.wvy = 0; s.wvz = 0;
        app.dolphin.rig?.snap();
      } else console.warn(`[bay] ?bayStart=${start}: no such water in this world; the dolphin starts where it always does`);
    }
  },
});
