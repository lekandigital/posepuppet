// The bay layer, wired into the page (08 The Bay).
//
// What lives where:
//   src/additions/BayScenery.js     the places made of imported models (stack, bridge, roof, wreck garden)
//   play/Places.ts                  what the sixteen places are called and say
//   world/bay/sites.ts              where 08's places are in this world (pure)
//   world/bay/route.ts              the first exploration route, laid from those sites (pure)
//   this file                       the wiring: sites, the `bay` state blocks, ?bayStart
//
// Order 45: before play/places (50), which registers the places from the sites found here.

import { WORLD } from '../../../../vendor/tidewater/src/world/WorldLayout.js';
import { defineModule } from '../../kernel';
import type { Arcade } from '../../index';
import type { BayPlace, BaySites } from '../../play/Places';
import { surveyBay, type AdditionsLike, type Lamp, type TerrainLike } from './sites';
import { layRoute, namedStarts, type BayRoute } from './route';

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
}

interface Host {
  additions?: AdditionsLike & { manifest(): unknown };
  terrainData: TerrainLike;
  dolphin: { sim: { state: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; wvx: number; wvy: number; wvz: number } }; rig?: { snap(): void } } | null;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;

export default defineModule({
  id: 'bay',
  order: 45,
  install(k, a) {
    const arcade = a as Arcade;
    const app = arcade.app as unknown as Host;
    const T = app.terrainData;
    const { sites, lamp } = surveyBay({ additions: app.additions, terrain: T, pier: WORLD.pier, dock: WORLD.boatDock.position });
    const route = layRoute(sites, lamp, (x, z) => -T.heightAt(x, z));
    const api: BayApi = { sites, lamp, route, starts: {} };
    (arcade as unknown as { bay: BayApi }).bay = api;

    // ---- for the harness. `bay`: small and live. `bayMap`: the places and the route, read once by a policy.
    k.registry.state.add('bay', () => ({ lamp: lamp ? [r1(lamp.x), r1(lamp.y), r1(lamp.z)] : null, sites: Object.keys(sites).length, route: route ? route.legs.length : 0 }));
    k.registry.state.add('bayMap', () => ({
      places: k.registry.places.list.map((p) => { const q = k.registry.places.pos(p); return { id: p.id, name: p.name, chapter: p.chapter ?? null, r: p.radius, x: q ? r1(q.x) : null, y: q ? r1(q.y) : null, z: q ? r1(q.z) : null, moves: !!p.follow }; }),
      sites, lamp, route, starts: api.starts,
      // the places an outing can end at (those of 08's places that say so), for 02 and for the finishing-place policies
      finishes: (k.registry.places.list as BayPlace[]).filter((p) => p.finish).map((p) => ({ id: p.id, name: p.name, x: r1(p.x), z: r1(p.z), face: p.finish!.face, hours: p.finish!.hours, line: p.finish!.line })),
    }));

    // ---- ?bayStart: put the dolphin somewhere else in the bay at the start (a site by name, or a point)
    const starts = namedStarts(sites, route, (x, z) => -T.heightAt(x, z));
    api.starts = starts;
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
