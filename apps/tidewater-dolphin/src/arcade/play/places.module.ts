// The places of the bay and the field guide (08 The Bay owns this file and play/Places.ts).
// The kernel detects arrival and shows the arrival card; this module says which places exist and
// puts the guide on the bar (Places n/m, or G).
import { WORLD } from '../../../vendor/tidewater/src/world/WorldLayout.js';
import { defineModule } from '../kernel';
import type { Arcade } from '../index';
import { tidewaterPlaces, type BaySites } from './Places';

export default defineModule({
  id: 'play/places',
  order: 50,
  install(k, a) {
    const arcade = a as Arcade;
    const app = arcade.app;
    // (08's own sites are found by the bay layer, world/bay/module.ts, which installs before this one)
    const bay = (arcade as unknown as { bay?: { sites: BaySites } }).bay;
    for (const p of tidewaterPlaces({
      additions: app.additions, whale: app.whale,
      world: { boatDock: WORLD.boatDock.position, pier: WORLD.pier, start: WORLD.start.position },
      sites: bay ? bay.sites : undefined,
    })) k.registry.places.add(p);

    const places = k.registry.places;
    const found = (): number => Object.keys(arcade.progress.data.places).filter((id) => places.byId(id)).length;
    const openGuide = (): void => {
      const seen = arcade.progress.data.places;
      k.hud.card.show({
        kind: 'guide',
        data: {
          places: places.list.map((p) => ({ name: p.name, text: p.text, found: seen[p.id] ?? null })),
          found: found(), total: places.list.length,
          // the other owners' pages of the guide (passages today; marks, creatures, the log later)
          sections: [...arcade.guide.values()].map((fn) => fn()).filter((s) => s !== null),
        },
        actions: [{ id: 'back', label: 'Back to the water', primary: true }],
      });
    };
    arcade.openGuide = openGuide;

    let label = '';
    k.registry.systems.add({
      id: 'play/places', order: 30,
      update() {
        const next = `Places ${found()}/${places.list.length}`;
        if (next !== label) { label = next; k.hud.actions.set('places', { label, order: 10, onPress: openGuide }); }
        if (app.input && app.input.hit('KeyG')) { if (k.hud.card.open === 'guide') k.hud.card.close(true); else openGuide(); }
      },
    });
  },
});
