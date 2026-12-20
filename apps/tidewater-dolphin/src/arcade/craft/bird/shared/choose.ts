// Where a swimmer at the float can become an animal until 07's menu exists: two spots on the water seaward of the
// float's west end, each carrying the fleet's own boarding prompt (Enter, or both arms up).
//
// They are clear of every moored craft's reach. They were beside the float's end until 2026-12-20: the Pteranodon's
// lay 6.5 m from the S.6B's float, a seaplane is offered to a swimmer within nine metres of its float, and the fleet
// keeps an offer it has made until another is clearly better (kernel/boarding.ts), so a swimmer coming in was offered
// the seaplane and never the animal (the choosing test of 2026-12-09: 100 s of swimming round the spot). Coming in
// from the sea the butterfly's is met first, twelve metres out from the pterosaur's; the two reaches do not meet.
//   test/arcade/bird/choose.ts

/** how near its spot a swimmer is offered an animal: FlyingAnimal.boardRadius, and the fleet's two metres more for a swimmer */
export const CHOOSE_REACH_M = 3.5;
export const SWIMMER_REACH_M = 2;

export function chooseSpots(float: { xWest: number; z: number }): Record<string, { x: number; z: number }> {
  return {
    pteranodon: { x: float.xWest - 10.0, z: float.z + 5.0 },
    butterfly: { x: float.xWest - 10.0, z: float.z + 17.0 },
  };
}
