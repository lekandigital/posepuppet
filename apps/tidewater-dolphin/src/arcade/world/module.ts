// The kernel's own world pieces (00 Keel; frozen with the kernel): the pool of world markers, and
// ?markers=demo, which places one of each default marker off the float to look at.
import { defineModule } from '../kernel';
import type { Arcade } from '../index';
import { FLOAT } from './DockSite.js';
import { MarkerKit } from './MarkerKit.js';

export default defineModule({
  id: 'world',
  order: 5,
  preload(k, world) {
    const kit = new MarkerKit(world as never);
    const app = world.app as { cameraWaterHeight?: number };
    k.markers.attach({ sync: (list) => kit.sync(list, app.cameraWaterHeight ?? 0) });
  },
  install(k, a) {
    if (k.flags.get('markers') !== 'demo') return;
    const arcade = a as Arcade;
    void arcade;
    // seaward of the float's west end, where the dolphin starts looking
    const x = FLOAT.xWest - 6, z = FLOAT.z + 22;
    k.markers.set({ id: 'demo:buoy', kind: 'buoy', x: x - 8, y: 0, z });
    k.markers.set({ id: 'demo:pylon', kind: 'pylon', x: x - 2, y: 0, z });
    k.markers.set({ id: 'demo:gate', kind: 'gate', x: x + 8, y: 0, z, psi: 0, width: 8 });
    k.markers.set({ id: 'demo:ribbon', kind: 'ribbon', x, y: 0, z, points: [{ x: x - 12, z: z + 10 }, { x: x, z: z + 14 }, { x: x + 14, z: z + 10 }], spacing: 2.5 });
    k.markers.set({ id: 'demo:label', kind: 'label', x: x - 8, y: 1.2, z, label: 'a labelled point', clamp: true });
    k.markers.set({ id: 'demo:ghost', kind: 'ghost', x: x + 8, y: 0.6, z: z + 6, label: 'a ghost' });
  },
});
