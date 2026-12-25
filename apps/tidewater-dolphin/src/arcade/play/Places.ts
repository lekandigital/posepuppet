// The places of the bay — data (08 The Bay owns this file). Every place here exists in Tidewater,
// in its scenery additions or in the bay layer; positions are read from the game's own placement
// records at start (never hard-coded twice). Arrival is detected by the kernel (kernel/places.ts);
// this file only says what the places are.
//
// Sixteen since 2026-12-21. The first eight are the places the bay had at the Keel tag, with their
// ids, names, lines and radii as they were (other owners' routes, saved progress and policies name
// them); one of them is mended: the humpback's place is where she is (see `whale` below). The other
// eight are prompt 08's. A place whose site is not in this world or this build (a scenery category
// that found no bed for itself, a build with the additions off) is not registered, as before.
//
// `chapter` is the chapter of the log a place is listed in (02 owns the log; nothing hides a place:
// every one of them can be swum to on the first day). `finish`, where a place has one, is a place
// to end an outing as 02's director understands it (its request of 2026-12-08: "a registered place
// with a `finish` would do"): the hours it suits, the way to face on arriving, a line for the card.

import type { Place, Pose3 } from '../kernel/places';

export type { Place, Pose3 };

/** a place to end an outing at (02 The Current's AnchorDef.finish).
 *  `look` (2026-12-25, for whoever holds the camera at an ending: Lekan's decision 7 of that day gives 01 a rise of the
 *  eye for the ending beat): whether what the line names is seen from ABOVE the water or UNDER it, how high over the
 *  local water the eye has to be to clear the sea there, and how far above level it has to look to hold the subject.
 *  Two of the five views are of things under the water: an eye lifted out of it at those loses what the line says. */
export interface Finish { hours: [number, number][]; face: number; line: string; look?: { from: 'above' | 'under'; eyeM: number; upDeg: number; why: string } }
/** a place as 08 registers it: the kernel's Place, with what is 08's to say about it */
export interface BayPlace extends Place {
  finish?: Finish;
  /** what to look for from a distance (the field guide's second line; the map's legend) */
  silhouette?: string;
  /** why go there */
  reason?: string;
}

/** where 08's own places are, from the scenery additions' placement records and the bay layer (all optional: a site that is not there is not a place) */
export interface BaySites {
  stack?: { x: number; z: number; top: number } | null;
  bridge?: { x: number; z: number; floor: number; crown: number; psi: number } | null;
  roof?: { x: number; z: number; bed: number; under: number } | null;
  /** the drowned temple as the scenery placed it (for the route through it) */
  temple?: { x: number; z: number; yaw: number; floor: number } | null;
  /** `bed`: the sea floor there (a height, negative), where the survey read it */
  garden?: { x: number; y: number; z: number; bed?: number } | null;
  meadow?: { x: number; y: number; z: number; bed?: number } | null;
  bowl?: { x: number; z: number; depth: number } | null;
  moorings?: { x: number; z: number } | null;
  /** `toLamp`: the heading from the buoy to the lighthouse's lantern, where it is in sight */
  buoy?: { x: number; z: number; lamp?: boolean; toLamp?: number } | null;
  /** the shoal off the stack that the terns work (not a place: a site the bay's animals read) */
  shoal?: { x: number; z: number; depth: number } | null;
}

/** whole metres in words, for a line read beside the water ("twelve metres down"). The depths in the places' lines are
 *  the depths of the world in play: the original island and the Moanara Isles have the same cove on different floors
 *  (the wreck lies at twelve metres on the one and fourteen on the other), and a line written for one was wrong by
 *  two to four metres in the other, which is the default (found 2026-12-25). */
const NUMBER = ['nought', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty',
  'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four', 'twenty-five', 'twenty-six', 'twenty-seven', 'twenty-eight', 'twenty-nine', 'thirty'];
export function metresInWords(m: number): string {
  const n = Math.round(Math.abs(m));
  return n < NUMBER.length ? NUMBER[n]! : String(n);
}

interface WhaleLike { group?: { position: Pose3 }; position?: Pose3; brain?: { position?: Pose3 } }

/** Build the list from the running app (Tidewater's layout, the scenery additions' manifest, the bay's sites). */
export function tidewaterPlaces(app: {
  additions?: { manifest(): unknown };
  whale?: WhaleLike | null;
  world: { boatDock: Pose3; pier: { x: number; zStart: number; zEnd: number }; start: Pose3 };
  sites?: BaySites;
}): BayPlace[] {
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
  const out: BayPlace[] = [];
  const add = (p: BayPlace | null): void => { if (p) out.push(p); };
  const dock = app.world.boatDock;
  // ---- the eight places of the Keel tag (ids, names, lines and radii unchanged)
  add({ id: 'pier', name: 'The pier', text: 'Where the boats tie up. Everything that floats or flies leaves from here.', x: dock.x, y: 0, z: dock.z, radius: 12, silhouette: 'A long deck on piles running out from the beach, the float beside it.', reason: 'Every boat and aircraft is boarded here.' });
  add({ id: 'village', name: 'The village beach', text: 'Lanterns, a fish stand and a chandlery above the sand.', x: app.world.start.x, y: 1, z: app.world.start.z, radius: 14, silhouette: 'Roofs and palms above the sand at the head of the bay.', reason: 'The way ashore.' });
  // (depths in words are of this world: the hull's middle is 1.2 m over its record; the temple's floor 1.5 m over its own)
  const wreckM = first.wreck_boat ? metresInWords(first.wreck_boat.y + 1.2) : '';
  if (first.wreck_boat) add({ id: 'wreck', name: 'The wreck', text: `A fishing boat on her side at the foot of the kelp wall, ${wreckM} metres down.`, x: first.wreck_boat.x, y: first.wreck_boat.y + 2, z: first.wreck_boat.z, radius: 15, silhouette: 'A mast leaning out of the kelp.', reason: `The first deep dive: ${wreckM} metres, with fish in the hull.` });
  if (first.kelp_tall) add({ id: 'kelp', name: 'The kelp wall', text: 'A curtain of kelp where the bay floor drops away.', x: 53, y: -7, z: 127, radius: 12, silhouette: 'Tall stalks with the light coming down between them.', reason: 'To swim along a wall of it, and through.' });
  if (first.temple) add({ id: 'temple', name: 'The drowned temple', text: 'At the end of a colonnade on the basin floor. Nobody remembers who built it.', x: first.temple.x, y: first.temple.y + 5, z: first.temple.z, radius: 17, silhouette: `Eight pillars under a round roof, ${metresInWords(first.temple.y + 1.5)} metres down.`, reason: 'The bottom of the bay, and a roof to pass under.' });
  if (first.statue_head) add({ id: 'head', name: 'The stone head', text: 'A carved face in the silt, looking up.', x: first.statue_head.x, y: first.statue_head.y + 1, z: first.statue_head.z, radius: 8, silhouette: 'A face as tall as a door, west of the colonnade.', reason: 'To be looked at by it.' });
  if (first.lighthouse) add({ id: 'lighthouse', name: 'The lighthouse', text: 'On the far point. Too far to swim in one breath; easy from the air.', x: first.lighthouse.x, y: first.lighthouse.y, z: first.lighthouse.z, radius: 30, silhouette: 'A white tower on the eastern headland; lit, in a week that has earned it.', reason: 'The landmark of the east side, and where the butterfly lives.' });
  if (app.whale) {
    const whale = app.whale;
    add({
      id: 'whale', name: 'The humpback', text: 'She keeps to the deep water around the island. Swim beside her if you can find her.',
      x: 0, y: 0, z: 0, radius: 16,
      // Where she IS. Tidewater's Whale never moves its `group` (it stays at the world's origin: 02 found this on
      // 2026-12-09); her place is her brain's. Until this was mended the humpback was "found" off the village beach.
      follow: () => { const p = (whale.brain && whale.brain.position) || whale.position || (whale.group && whale.group.position); return p ? { x: p.x, y: p.y, z: p.z } : null; },
      silhouette: 'A long dark back and a blow, out beyond the mouth of the bay.', reason: 'To swim under her.',
    });
  }
  // ---- prompt 08's eight
  const S = app.sites ?? {};
  if (S.meadow) add({
    id: 'meadow', name: 'The manatee meadow', chapter: 1,
    // (it is off the end of the pier, forty metres south-west of the pier head: "east of the float" was never true.
    // The float lies along the beach side of the pier, eighty metres to landward: 2026-12-25)
    text: `Seagrass in ${metresInWords(S.meadow.bed ?? S.meadow.y - 0.6)} metres of clear water off the end of the pier. Two manatees graze it all day.`,
    x: S.meadow.x, y: S.meadow.y, z: S.meadow.z, radius: 13,
    silhouette: 'Pale sand and green blades under bright water, two slow grey shapes over them.', reason: 'The gentlest water in the bay; they do not mind company.',
    finish: { hours: [[8, 16.5]], face: Math.PI, line: 'Over the seagrass, with the manatees grazing.', look: { from: 'under', eyeM: -1.2, upDeg: -12, why: 'the seagrass and the manatees are under the water: from over it they are a patch of colour' } },
  });
  if (S.garden) add({
    id: 'garden', name: 'The wreck garden', chapter: 1,
    text: 'A skiff in the seagrass with what she carried: a marble soldier on his back and two drums of a column.',
    x: S.garden.x, y: S.garden.y + 2, z: S.garden.z, radius: 11,
    // ("A white figure" until 2026-12-25: in twelve pictures of him, by day in both worlds and by moonlight, he is pale
    // weathered stone the colour of the sand, with weed over him: the scenery draws him in the stone head's stone, and
    // the brightest things there are the seagrass blades. A player told to look for white would look past him.)
    silhouette: `A pale stone figure on his back in the seagrass beside a small hull, ${metresInWords(S.garden.bed ?? S.garden.y + 0.8)} metres down.`, reason: 'To work out what happened here.',
  });
  if (S.moorings) add({
    id: 'moorings', name: 'The mooring field', chapter: 2,
    text: 'Buoys for visiting boats in the shelter of the pier. A lantern on each, once the harbour is lit.',
    x: S.moorings.x, y: 0, z: S.moorings.z, radius: 16,
    silhouette: 'A scatter of white buoys east of the pier.', reason: 'Slalom water; and at night, in a week that has earned it, a field of lights.',
    finish: { hours: [[17, 24], [0, 6]], face: Math.PI, line: 'Among the moorings, with the harbour lit.', look: { from: 'above', eyeM: 2, upDeg: 0, why: 'the buoys\' lanterns and the pier\'s are over the water' } },
  });
  if (S.buoy) add({
    id: 'buoy', name: 'The far buoy', chapter: 2,
    // ("the whole island fits in one look" was true of the original island only, and barely: from here Moanara Nui runs
    // off both edges of the picture. The bay does fit, in both worlds. And the buoy is ten degrees east of due south of
    // the pier, not south-east. 2026-12-25)
    text: 'The last mark before the open sea. From here the whole bay fits in one look.',
    x: S.buoy.x, y: 0, z: S.buoy.z, radius: 18,
    silhouette: 'A tall cage buoy with a light, far out to seaward, a little east of the bay.', reason: 'The longest swim there is; the lighthouse is still in sight.',
    // (the way to face is at the lighthouse's lantern where the buoy has it in sight: due north missed it by 12 degrees on
    // the original island and by 25 in the Moanara Isles, where the lighthouse stands on the head east of the cove)
    finish: { hours: [[17, 24]], face: S.buoy.toLamp ?? Math.PI, line: 'At the far buoy, looking home at the light.', look: { from: 'above', eyeM: 2.5, upDeg: 2, why: 'the light is half a kilometre off across the sea: the swell out here is over an eye at the surface' } },
  });
  if (S.stack) add({
    id: 'stack', name: 'The sea stack', chapter: 3,
    text: 'A tower of bedded rock at the east head, the open sea behind it. Steer by it from anywhere in the bay.',
    // (the place is the water at its seaward foot: nothing is led into the rock)
    x: S.stack.x - 15, y: -2, z: S.stack.z + 6, radius: 17,
    silhouette: 'A tall leaning tower with a lower shoulder, standing clear of the eastern shore.', reason: 'The one landmark that stands in the dolphin\'s own water.',
    // (the place is west of the rock: facing east the stack fills the view, dark against the morning and gold in the evening)
    finish: { hours: [[6, 10.5], [16.4, 20]], face: Math.PI / 2, line: 'Under the sea stack, in the low light.', look: { from: 'above', eyeM: 2, upDeg: 20, why: 'the rock stands 17 m over the water 16 m away: level, a lens of 55 degrees (the game has that) cuts its top off' } },
  });
  if (S.bridge) add({
    id: 'bridge', name: 'The drowned bridge', chapter: 3,
    text: 'One bridge of three arches, its deck three metres under. The middle arch is wide enough to swim through.',
    x: S.bridge.x, y: (S.bridge.floor + S.bridge.crown) / 2, z: S.bridge.z, radius: 9,
    silhouette: 'A break in a screen of kelp, and a dark arch behind it.', reason: 'To thread it.',
  });
  if (S.bowl) add({
    id: 'bowl', name: 'The deep bowl', chapter: 5,
    text: 'The deepest clear water inside the bay. Go down, turn, and come up with everything you have.',
    x: S.bowl.x, y: -S.bowl.depth * 0.45, z: S.bowl.z, radius: 18,
    silhouette: 'Nothing: darker blue, and no floor in sight.', reason: 'Depth enough for the highest leaps.',
    finish: { hours: [[10.5, 15.3]], face: 0, line: 'Over the deep bowl, with the light going down into it.', look: { from: 'under', eyeM: -1.5, upDeg: -25, why: 'the shafts of light and the dark under them are in the water: over it there is only open sea' } },
  });
  if (S.roof) add({
    id: 'roof', name: 'The fallen roof', chapter: 5,
    text: 'The last stone of the colonnade\'s roof, still up on four columns. The way to the temple goes under it.',
    x: S.roof.x, y: (S.roof.bed + S.roof.under) / 2, z: S.roof.z, radius: 7,
    silhouette: 'A slab as long as a boat, held over the aisle between the colonnade and the temple.', reason: `To pass under stone, ${metresInWords((S.roof.bed + S.roof.under) / 2)} metres down.`,
  });
  return out;
}
