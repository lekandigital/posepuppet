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
import type { BaySites } from '../../play/Places';
import { additionSites, findBowl, findFarBuoy, findMoorings, type AdditionsLike, type Lamp, type TerrainLike } from './sites';
import { layRoute, type BayRoute } from './route';

/** what other owners reach through arcade.bay */
export interface BayApi {
  /** where 08's places are in this world (a site that is not there is absent) */
  sites: BaySites;
  /** the lighthouse's lamp, or null where there is no lighthouse */
  lamp: Lamp | null;
  /** the first exploration route, or null where its places are not all there */
  route: BayRoute | null;
}

interface Host {
  additions?: AdditionsLike & { manifest(): { records?: { asset?: string; position?: number[]; rotationYXZ?: number[]; scale?: number[] }[] } };
  terrainData: TerrainLike;
  dolphin: { sim: { state: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; wvx: number; wvy: number; wvz: number } }; rig?: { snap(): void } } | null;
}

/** the lighthouse's lantern: on the tower's axis, between the gallery's deck and the lantern's eave (read off the model: axis x −3.812, deck 13.32 m, eave 17.2 m) */
export function lampOf(additions: Host['additions']): Lamp | null {
  if (!additions || typeof additions.manifest !== 'function') return null;
  if (additions.loaded && !additions.loaded('headland')) return null;
  let recs: { asset?: string; position?: number[]; rotationYXZ?: number[]; scale?: number[] }[] = [];
  try { recs = additions.manifest().records ?? []; } catch { return null; }
  const r = recs.find((x) => x && x.asset === 'lighthouse' && Array.isArray(x.position));
  if (!r || !r.position) return null;
  const yaw = r.rotationYXZ ? r.rotationYXZ[0] ?? 0 : 0, s = r.scale ? r.scale[1] ?? 1 : 1;
  const lx = -3.812, ly = 15.3, lz = -0.008;
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  return { x: r.position[0]! + (lx * c + lz * sn) * s, y: r.position[1]! + ly * s, z: r.position[2]! + (-lx * sn + lz * c) * s };
}

const r1 = (v: number): number => Math.round(v * 10) / 10;

export default defineModule({
  id: 'bay',
  order: 45,
  install(k, a) {
    const arcade = a as Arcade;
    const app = arcade.app as unknown as Host;
    const T = app.terrainData;
    const lamp = lampOf(app.additions);
    const sites: BaySites = additionSites(app.additions, (x, z) => T.heightAt(x, z));
    const bowl = findBowl(T);
    if (bowl) sites.bowl = bowl;
    const moor = findMoorings(T, WORLD.pier, WORLD.boatDock.position);
    if (moor) sites.moorings = moor;
    const buoy = findFarBuoy(T, lamp);
    if (buoy) sites.buoy = buoy;
    const route = layRoute(sites, lamp, (x, z) => -T.heightAt(x, z));
    const api: BayApi = { sites, lamp, route };
    (arcade as unknown as { bay: BayApi }).bay = api;

    // ---- for the harness. `bay`: small and live. `bayMap`: the places and the route, read once by a policy.
    k.registry.state.add('bay', () => ({ lamp: lamp ? [r1(lamp.x), r1(lamp.y), r1(lamp.z)] : null, sites: Object.keys(sites).length, route: route ? route.legs.length : 0 }));
    k.registry.state.add('bayMap', () => ({
      places: k.registry.places.list.map((p) => { const q = k.registry.places.pos(p); return { id: p.id, name: p.name, chapter: p.chapter ?? null, r: p.radius, x: q ? r1(q.x) : null, y: q ? r1(q.y) : null, z: q ? r1(q.z) : null, moves: !!p.follow }; }),
      sites, lamp, route,
    }));

    // ---- ?bayStart: put the dolphin somewhere else in the bay at the start (the route's own start by name)
    const start = k.flags.get('bayStart');
    if (start && app.dolphin) {
      let at: { x: number; z: number; psi: number } | null = null;
      if (start === 'lighthouse') at = route ? { x: route.start.x, z: route.start.z, psi: route.start.psi } : null;
      else { const [x, z, deg] = start.split(',').map(Number); if (Number.isFinite(x) && Number.isFinite(z)) at = { x: x!, z: z!, psi: Number.isFinite(deg) ? (deg! * Math.PI) / 180 : 0 }; }
      if (at && -T.heightAt(at.x, at.z) > 2.2) {
        const s = app.dolphin.sim.state;
        s.x = at.x; s.z = at.z; s.y = -1.2; s.yaw = at.psi; s.pitch = 0; s.roll = 0; s.speed = 0; s.wvx = 0; s.wvy = 0; s.wvz = 0;
        app.dolphin.rig?.snap();
      } else console.warn(`[bay] ?bayStart=${start}: no such water in this world; the dolphin starts where it always does`);
    }
  },
});
