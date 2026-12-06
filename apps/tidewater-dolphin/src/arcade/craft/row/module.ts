// Rowing — the single scull and the rowboat (03 Oars owns this directory).
// The boats lie on the shore side of the float, bows west.
//
// The berths are sized to the real hulls: the scull is 8.05 m with riggers 0.79 m out from her
// centreline (so she lies 0.95 m off the float's edge, as the rowboat does); the rowboat is 4.06 m,
// a little longer than the stand-in was, and takes the float from x 39.5 to 43.5 on the shore side.
import { defineModule } from '../../kernel';
import type { Arcade } from '../../index';
import { FLOAT } from '../../world/DockSite.js';
import { RowingCraft } from './RowingBoat.js';
import { BOATS, anchorsOf } from './boats';

const WEST = -Math.PI / 2;

interface RowCraftLike { kind: string; id: string; telemetry(): Record<string, unknown>; grips(): unknown }

export default defineModule({
  id: 'craft/row',
  order: 30,
  register(k) {
    k.registry.craft.add({
      id: 'rowboat', kind: 'row', name: 'Rowboat', chapter: 2, order: 10, loadingText: 'Bringing the boats round…',
      berth: { x: 41.5, z: FLOAT.z - FLOAT.halfW - 0.95, psi: WEST, tie: 'boat' },
      create: (world) => RowingCraft.make('rowboat', world) as never,
    });
    k.registry.craft.add({
      id: 'scull', kind: 'row', name: 'Single scull', chapter: 2, order: 11, loadingText: 'Bringing the boats round…',
      berth: { x: 27, z: FLOAT.z - FLOAT.halfW - 0.95, psi: WEST, tie: 'boat' },
      create: (world) => RowingCraft.make('scull', world) as never,
    });
  },
  install(k, a) {
    const arcade = a as Arcade;
    // where a rower sits and holds in each boat (model frame), and, aboard, where the grips are now:
    // prompt 12 Crew seats a character from this (window.__ARCADE.state(['row']).row)
    k.registry.state.add('row', () => {
      const c = arcade.fleet.active as unknown as RowCraftLike | null;
      const rowing = c && c.kind === 'row' ? c : null;
      return {
        anchors: { scull: anchorsOf(BOATS.scull), rowboat: anchorsOf(BOATS.rowboat) },
        aboard: rowing ? rowing.id : null,
        now: rowing ? { ...rowing.telemetry(), grips: rowing.grips() } : null,
      };
    });
  },
});
