# craft/bird — the flying animals (05 Bird)

Bodies the player becomes and flies, by body or by keyboard. One flight core, a definition per species.

| | |
|---|---|
| `core/` | The shared flight: `types.ts` (what a species, an intent, the air and a flight are), `flight.ts` (the one integrator), `air.ts` (wind, gusts, slope lift, thermals, shelter), `polar.ts` (the steady glide of a definition, for tests and the record), `intent.ts` (body or keyboard to intent). Pure numbers: tested in Node. |
| `shared/` | The craft every animal is (`FlyingAnimal.ts`), the model wrapper (`AnimalModel.js`), the chase camera (`camera.ts`), where they live (`home.ts`), what they publish (`events.ts`). |
| `pteranodon/` | Its definition and figures (`species.ts`) and what is its own: the vault, the flare, the sea (`Pteranodon.ts`). |
| `butterfly/` | Its definition (`species.ts`), what is its own (`Butterfly.ts`), the flowers it lands on (`flowers.ts`), the plants that shelter and shade it (`plants.ts`). |
| `murre/` | Not built: `README.md` there says why and what it needs. |
| `module.ts` | Registers the craft (`chapter: 0`), finds their homes, places the camera, `?animal=`. |

A fourth winged animal is a `species.ts`, a model, and a class for how it leaves and meets the ground.
The record is `docs/arcade/05-bird.md`.
