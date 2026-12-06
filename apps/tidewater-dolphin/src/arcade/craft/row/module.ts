// Rowing — the single scull and the rowboat (03 Oars owns this directory).
// The boats lie on the shore side of the float, bows west.
import { defineModule } from '../../kernel';
import { FLOAT } from '../../world/DockSite.js';
import { RowingCraft } from './RowingBoat.js';

const WEST = -Math.PI / 2;

export default defineModule({
  id: 'craft/row',
  order: 30,
  register(k) {
    k.registry.craft.add({
      id: 'rowboat', kind: 'row', name: 'Rowboat', chapter: 2, order: 10,
      berth: { x: 41.5, z: FLOAT.z - FLOAT.halfW - 0.95, psi: WEST, tie: 'boat' },
      create: (world) => new RowingCraft('rowboat', world),
    });
    k.registry.craft.add({
      id: 'scull', kind: 'row', name: 'Single scull', chapter: 2, order: 11,
      berth: { x: 27, z: FLOAT.z - FLOAT.halfW - 0.5, psi: WEST, tie: 'boat' },
      create: (world) => new RowingCraft('scull', world),
    });
  },
});
