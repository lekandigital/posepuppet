# The common murre: not built (2026-12-09)

Lekan, 2026-12-09: "Skip the common murre if its existing rig is inadequate. I will fix the bird
separately later. Do not let it delay the other animals."

It is inadequate for the air, as the lab recorded: the model is a museum scan of a bird with folded
wings, the wing is one skin with the body, and `fly` and `underwater_flight` were shipped at 15 % of
their movement (0.19 m across where a murre spans about 0.68 m). Nothing was done to it here.

What the murre needs when its wings open, and what is already here for it:

- **A definition** (`murre/species.ts`, like the other two): about 1 kg on 0.68 m of span, a very
  high wing loading, `control.turn: 'bank'`, a beat of about 7 a second driven in bursts
  (`beat.perGesture` > 1, as the butterfly's is), no reserve to speak of in the air. The shared core
  flies it as it is.
- **Its own class** for what is its own: sitting on the water, the pattering take-off run, the drop
  onto the sea, and the dive: the same wing beats under water. The core has no water in it; under
  the surface is the murre's to add (drag of water in place of air, buoyancy, the surface).
- **Events** are declared and waiting: the kernel's `plunge` and `pullout`, and `bird:surface`
  (`shared/events.ts`). The `bird` state block has `underwater`.
- **Its perch** is kept free at the west end of the float (`PERCH` in `world/DockSite.js`); the two
  animals that exist are chosen from the water seaward of it (`CHOOSE` in `module.ts`) and do not stand on it.
- **The flap detector** already gives a tuck (arms down), which is the murre's fold.
