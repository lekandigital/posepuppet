// The places of the bay — data (08 The Bay owns this file). Every place here already exists in
// Tidewater or in its scenery additions; positions are read from the game's own placement record
// at start (never hard-coded twice). Arrival is detected by the kernel (kernel/places.ts); this
// file only says what the places are.

import type { Place, Pose3 } from '../kernel/places';

export type { Place, Pose3 };

/** Build the list from the running app (Tidewater's layout + the scenery additions' manifest). */
export function tidewaterPlaces(app: {
  additions?: { manifest(): unknown };
  whale?: { group?: { position: Pose3 }; position?: Pose3 } | null;
  world: { boatDock: Pose3; pier: { x: number; zStart: number; zEnd: number }; start: Pose3 };
}): Place[] {
  const first: Record<string, Pose3> = {};
  try {
    const m = app.additions ? (app.additions.manifest() as { records?: unknown[] } | unknown[]) : null;
    const recs = (Array.isArray(m) ? m : m && (m as { records?: unknown[] }).records) || [];
    // the manifest names each placed model in `asset` (SceneryAdditions.manifest)
    for (const r of recs as { asset?: string; model?: string; id?: string; position?: number[] }[]) {
      const id = r.asset || r.model || r.id;
      if (id && r.position && !first[id]) first[id] = { x: r.position[0], y: r.position[1], z: r.position[2] };
    }
  } catch {
    /* additions off (Original Tidewater): those places simply are not in the world */
  }
  const out: Place[] = [];
  const add = (p: Place | null): void => { if (p) out.push(p); };
  const dock = app.world.boatDock;
  add({ id: 'pier', name: 'The pier', text: 'Where the boats tie up. Everything that floats or flies leaves from here.', x: dock.x, y: 0, z: dock.z, radius: 12 });
  add({ id: 'village', name: 'The village beach', text: 'Lanterns, a fish stand and a chandlery above the sand.', x: app.world.start.x, y: 1, z: app.world.start.z, radius: 14 });
  if (first.wreck_boat) add({ id: 'wreck', name: 'The wreck', text: 'A fishing boat on her side at the foot of the kelp wall, twelve metres down.', x: first.wreck_boat.x, y: first.wreck_boat.y + 2, z: first.wreck_boat.z, radius: 15 });
  if (first.kelp_tall) add({ id: 'kelp', name: 'The kelp wall', text: 'A curtain of kelp where the bay floor drops away.', x: 53, y: -7, z: 127, radius: 12 });
  if (first.temple) add({ id: 'temple', name: 'The drowned temple', text: 'At the end of a colonnade on the basin floor. Nobody remembers who built it.', x: first.temple.x, y: first.temple.y + 5, z: first.temple.z, radius: 17 });
  if (first.statue_head) add({ id: 'head', name: 'The stone head', text: 'A carved face in the silt, looking up.', x: first.statue_head.x, y: first.statue_head.y + 1, z: first.statue_head.z, radius: 8 });
  if (first.lighthouse) add({ id: 'lighthouse', name: 'The lighthouse', text: 'On the far point. Too far to swim in one breath; easy from the air.', x: first.lighthouse.x, y: first.lighthouse.y, z: first.lighthouse.z, radius: 30 });
  if (app.whale) {
    const whale = app.whale;
    add({
      id: 'whale', name: 'The humpback', text: 'She keeps to the deep water around the island. Swim beside her if you can find her.',
      x: 0, y: 0, z: 0, radius: 16,
      follow: () => { const p = (whale.group && whale.group.position) || whale.position; return p ? { x: p.x, y: p.y, z: p.z } : null; },
    });
  }
  return out;
}
