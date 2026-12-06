# craft/bird — owned by prompt 05 Bird

`BirdPhysics.ts` is the physics draft from November (a gull-sized glider with flapping thrust and
ridge lift). It is imported nowhere, has no tests, no model and no detector. Nothing is registered
from this directory at `game-keel-v1`.

To make the bird boardable: add `module.ts` here that registers a craft (`kernel/craft.ts`), using
`PERCH` from `world/DockSite.js` as its berth (the west end of the float is kept free for it).
