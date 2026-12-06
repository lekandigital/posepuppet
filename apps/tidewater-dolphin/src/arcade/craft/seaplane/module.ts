// The three Schneider Trophy seaplanes (04 Seaplanes owns this directory).
// They lie alongside the float's seaward edge, bows west, their dock-side floats about half a metre
// off it. The M.33's outriggers need more room than the racers' twin floats. `boardSide` is the
// local x of that dock-facing float; wings pass above the low deck, between the guide piles.
import { defineModule } from '../../kernel';
import { FLOAT } from '../../world/DockSite.js';
import { Seaplane } from './Seaplane.js';
import { AIRFRAMES } from './FlightPhysics';

const WEST = -Math.PI / 2;
const BERTHS: Record<string, { x: number; off: number; boardSide: number }> = {
  m33: { x: 44, off: 3.7, boardSide: -3.17 },
  mc72: { x: 32.5, off: 2.3, boardSide: -1.79 },
  s6b: { x: 21, off: 2.1, boardSide: -1.58 },
};

export default defineModule({
  id: 'craft/seaplane',
  order: 40,
  register(k) {
    ['m33', 'mc72', 's6b'].forEach((id, i) => {
      const b = BERTHS[id];
      k.registry.craft.add({
        id, kind: 'fly', name: AIRFRAMES[id].name, chapter: 4, order: 20 + i, loadingText: 'Mooring the seaplanes…',
        berth: { x: b.x, z: FLOAT.z + FLOAT.halfW + b.off, psi: WEST, boardSide: b.boardSide, tie: 'aircraft' },
        create: (world) => new Seaplane(id, world).load(world.baseUrl + 'models/arcade/'),
      });
    });
  },
});
