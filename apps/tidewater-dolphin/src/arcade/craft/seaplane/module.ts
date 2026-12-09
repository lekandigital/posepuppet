// The three Schneider Trophy seaplanes (04 Seaplanes owns this directory).
// They lie alongside the float's seaward edge, bows west, their dock-side floats about half a metre
// off it. The M.33's outriggers need more room than the racers' twin floats. `boardSide` is the
// local x of that dock-facing float; wings pass above the low deck, between the guide piles.
//
// Besides registering the craft, this module decides how much the flying aid does (the game's
// `assist` flag, else by how many sorties the player has brought home), runs the cockpit view, and
// says once that flying is a rest. The pylon course and the events are src/arcade/events/seaplane/.
import { defineModule } from '../../kernel';
import type { Arcade } from '../../index';
import { FLOAT } from '../../world/DockSite.js';
import { Seaplane, VIEWS } from './Seaplane.js';
import { AIRFRAMES, type AssistLevel } from './FlightPhysics';
import { flyProgress, assistFor, type FlyProgress } from './flyProgress';
import './flyEvents';

const WEST = -Math.PI / 2;
const BERTHS: Record<string, { x: number; off: number; boardSide: number }> = {
  m33: { x: 44, off: 3.7, boardSide: -3.17 },
  mc72: { x: 32.5, off: 2.3, boardSide: -1.79 },
  s6b: { x: 21, off: 2.1, boardSide: -1.58 },
};

/** what this module needs of a seaplane (Seaplane.js is plain JavaScript) */
interface Plane {
  id: string; kind: string; assist: AssistLevel; view: number; phase: string;
  s: { mode: 'water' | 'air' };
  cockpitCamera(cam: unknown): void;
  quayCamera(cam: unknown): void;
  telemetry(): Record<string, unknown>;
}

export default defineModule({
  id: 'craft/seaplane',
  order: 40,
  register(k) {
    ['m33', 'mc72', 's6b'].forEach((id, i) => {
      const b = BERTHS[id];
      k.registry.craft.add({
        // chapter: the M.33 opens with the log's fourth chapter; the racers are earned on the course
        // (events/seaplane/unlocks.ts says how). 02 The Current owns what a chapter means.
        id, kind: 'fly', name: AIRFRAMES[id].name, chapter: id === 'm33' ? 4 : 6, order: 20 + i, loadingText: 'Mooring the seaplanes…',
        berth: { x: b.x, z: FLOAT.z + FLOAT.halfW + b.off, psi: WEST, boardSide: b.boardSide, tie: 'aircraft' },
        create: (world) => new Seaplane(id, world).load(world.baseUrl + 'models/arcade/'),
      });
    });
  },
  install(k, a) {
    const arcade = a as Arcade;
    const planes = (arcade.fleet.crafts as unknown as Plane[]).filter((c) => c.kind === 'fly');
    if (!planes.length) return;
    const fly = arcade.progress.section<FlyProgress>('fly', flyProgress());
    const flag = k.flags.get('assist');
    const level = (): AssistLevel => assistFor(flag, fly.data);
    const apply = (): void => { const l = level(); for (const p of planes) p.assist = l; };
    apply();

    // ---- a sortie brought home: off the water, back onto it without a mishap, stepped off at the float
    let flown = false, spoiled = false;
    k.bus.on('craft:board', (d) => { if (d.kind === 'fly') { flown = false; spoiled = false; apply(); } });
    k.bus.on('craft:mishap', () => { spoiled = true; });
    k.bus.on('craft:takeoff', () => {
      flown = true;
      // honesty, once and lightly: flying is the rest of an outing and counts no active minutes
      if (!fly.data.toldRest) {
        fly.data.toldRest = true;
        fly.save();
        k.hud.toast.show({ text: 'Flying is a rest: no active minutes are counted up here. Enjoy the view.', ms: 6000 });
      }
    });
    k.bus.on('craft:leave', (d) => {
      if (d.kind !== 'fly') return;
      if (flown && !d.forced) {
        fly.data.sorties++;
        if (!spoiled) fly.data.cleanSorties++;
        fly.save();
      }
      flown = false;
    });

    // ---- the cockpit view and the view at the berth: after the fleet's chase camera has run, before rendering
    k.registry.systems.add({
      id: 'craft/seaplane', order: 35,
      drive(_dt, paused) {
        const c = arcade.fleet.active as unknown as Plane | null;
        if (!c || c.kind !== 'fly') return;
        // A flying aircraft is not a boat. The fleet points Tidewater's boat-wake simulation at the craft in hand and
        // scales the wake's height and foam by her wakeScale() (0 in the air). But the simulation also churns and
        // aerates the water under "the boat" in proportion to its speed, whatever that scale is: under an aircraft
        // at 70 to 190 m/s it drew a pale, foam-flecked patch on the sea beneath her (stills of 2026-12-09, held
        // low over the shallows), and in flight a trail. So while she is off the water the simulation is told what
        // is true: nothing is moving through the water here. Nothing of the water or the fleet is changed; the wake
        // she makes afloat, on the step and alighting is as it was.
        if (c.s.mode === 'air') {
          const proxy = (arcade.fleet as unknown as { wakeProxy?: { velocity: { set(x: number, y: number, z: number): unknown }; driven: boolean } }).wakeProxy;
          const wake = (arcade.app as unknown as { wake?: { boat?: unknown } }).wake;
          if (proxy && wake && wake.boat === proxy) { proxy.velocity.set(0, 0, 0); proxy.driven = false; }
        }
        if (paused) return;
        if (VIEWS[c.view] === 'cockpit') c.cockpitCamera(arcade.app.camera);
        // at the berth and while she is cast off: the view from the water, not from behind the pier
        else if (c.phase === 'aboard' || c.phase === 'casting') c.quayCamera(arcade.app.camera);
      },
    });

    k.registry.state.add('fly', () => ({ assist: level(), sorties: fly.data.sorties, cleanSorties: fly.data.cleanSorties, toldRest: fly.data.toldRest }));
  },
});
