// The pod — the two companion dolphins, and who has them. Pure logic: director/module.ts draws them.
//
// Two owners may ask for them:
//
//   an event of the current   the pod run stations them round the player (events/current/pace.ts)
//   the bay                   08 The Bay calls them alongside while the player's surge is at its
//                             second tier (world/bay/BayLife.js), through `arcade.current.pod`
//
// THE RULE: an event of the current always has first call. If the bay has a companion out and an
// event stations it, the event takes it, and the bay's later `release()` of it does nothing. The
// bay is refused while an event has one (`station` answers false), and `free()` says so beforehand.
// 08's patch of 2026-12-21 (docs/arcade/08-bay/02-pod.patch on game/08-bay) said this in its comment
// and did not do it: an event's stationing left the bay's claim standing, `podFree()` stayed true,
// and the bay's release then let go of the event's pod. This file is that patch, reconciled.
//
// LEAVING: a companion that is let go does not vanish. It turns away to its own side, goes down,
// and is taken out of the picture once it is well clear (LEAVE_S seconds, fading over the last of
// them). Stationed again while it is leaving, it comes back from where it is.

import { Luma, SwimBody, type SwimPose } from './Luma';

export type PodHolder = 'event' | 'bay' | null;

/** seconds a released companion is still seen swimming away */
export const LEAVE_S = 4.5;
/** over the last of them it fades */
export const LEAVE_FADE_S = 1.4;
/** How far behind its station a companion first appears, metres: for an event (a gate the player is
 *  coming to) and for the bay (a swimmer already at speed, who has just earned it). */
const ARRIVE_FROM_M = { event: 22, bay: 12 } as const;

export interface PodStation { x: number; z: number; yaw: number; speed: number; depth: number }

/** what an owner is handed for one companion (director/events.ts Companion, with an answer from station) */
export interface PodHandle {
  /** put it here next frame, swimming this way at this speed. False: it is not yours to take just now */
  station(x: number, z: number, yaw: number, speed: number, depth?: number): boolean;
  /** hand it back (it swims away). Does nothing if it is no longer yours */
  release(): void;
  pose(): SwimPose;
}

interface Member { body: SwimBody; at: PodStation | null; holder: PodHolder; leaveT: number; leaveYaw: number; seen: boolean }

const ANYWHERE = (): boolean => true;

export class Pod {
  private members: Member[];
  /** what water a companion may swim in, as the director last said it (update): used when one is first put in the picture */
  private go: (x: number, z: number) => boolean = ANYWHERE;
  /** what the event framework hands a card (ctx.pod) */
  readonly forEvents: PodHandle[];
  /** what the bay is offered (arcade.current.pod) */
  readonly forBay: PodHandle[];

  constructor(n = 2) {
    this.members = Array.from({ length: n }, () => ({ body: new SwimBody(), at: null, holder: null, leaveT: -1, leaveYaw: 0, seen: false }));
    // (they have to be able to come up on a player at full stretch, as Luma does: the shared 7.5 m/s is left behind by a surge)
    for (const m of this.members) m.body.maxSpeed = Luma.TOP_SPEED;
    this.forEvents = this.members.map((_, i) => this.handle(i, 'event'));
    this.forBay = this.members.map((_, i) => this.handle(i, 'bay'));
  }

  private handle(i: number, who: 'event' | 'bay'): PodHandle {
    const m = this.members[i];
    return {
      station: (x, z, yaw, speed, depth = 1.6) => {
        // (the bay never takes a companion an event has out)
        if (who === 'bay' && m.holder === 'event') return false;
        // first seen coming up from astern of where it is wanted; one that is leaving turns back from where it is
        // (it arrives swimming, at the pace it is wanted at, not from rest)
        // (and from water it may swim in: the furthest point astern, up to that distance, that is. Called alongside a player
        // who had just left the float, the second companion was put twelve metres astern in water it was not allowed, where a
        // body can only turn on the spot: it stayed there, 21 m astern, and faded out without moving. Played 2026-12-25.)
        if (!m.seen) {
          let back: number = ARRIVE_FROM_M[who];
          while (back > 0 && !this.go(x - Math.sin(yaw) * back, z - Math.cos(yaw) * back)) back = Math.max(0, back - 3);
          m.body.place(x - Math.sin(yaw) * back, z - Math.cos(yaw) * back, yaw, depth); m.body.speed = Math.min(speed, m.body.maxSpeed);
        }
        m.holder = who; m.at = { x, z, yaw, speed, depth }; m.leaveT = -1; m.seen = true;
        return true;
      },
      release: () => {
        if (m.holder !== who) return;
        m.holder = null; m.at = null;
        // away to its OWN side of the way it was going: the side of the pod's middle it is on, whoever put it there.
        // (As first written the side went by number, "the first to port, the second to starboard". 08's bay stations them
        // the other way about, so each turned across the other and across the player's bow: seen in the first daylight
        // picture of them leaving, 2026-12-25. Only a companion alone, or in line astern, still goes by its number.)
        m.leaveT = 0; m.leaveYaw = m.body.yaw + this.ownSide(i) * 0.95;
      },
      pose: () => m.body.pose(),
    };
  }

  /** which way companion `i` turns to leave: +1 (its heading increasing) or -1, away from the middle of those in the picture */
  private ownSide(i: number): 1 | -1 {
    const m = this.members[i], seen = this.members.filter((x) => x.seen);
    if (seen.length > 1) {
      const cx = seen.reduce((t, x) => t + x.body.x, 0) / seen.length, cz = seen.reduce((t, x) => t + x.body.z, 0) / seen.length;
      // how far it lies to the side its heading turns toward when it increases (forward is (sin yaw, cos yaw))
      const lat = (m.body.x - cx) * Math.cos(m.body.yaw) - (m.body.z - cz) * Math.sin(m.body.yaw);
      if (Math.abs(lat) > 0.4) return lat > 0 ? 1 : -1;
    }
    return i % 2 === 0 ? -1 : 1;
  }

  /** true while no event of the current has a companion out (the bay's own calling does not count) */
  free(): boolean { return this.members.every((m) => m.holder !== 'event'); }

  holders(): PodHolder[] { return this.members.map((m) => m.holder); }

  /** companions in the picture now (stationed, or still swimming away) */
  out(): number { return this.members.filter((m) => m.seen).length; }

  /** Once a frame. Returns, for each companion, whether it is to be drawn, its pose and how solid it
   *  is (1, falling to 0 as it leaves). */
  update(dt: number, waterH: number, canGo: (x: number, z: number) => boolean): { visible: boolean; pose: SwimPose; solid: number }[] {
    this.go = canGo;
    return this.members.map((m) => {
      const b = m.body;
      // a companion that finds itself in water it may not swim in (the water changed under it, or it was put there before
      // anyone had said what water there is) is never held there: it may go anywhere until it is back in allowed water
      const go = canGo(b.x, b.z) ? canGo : ANYWHERE;
      if (m.at) {
        const t = m.at, d = Math.hypot(t.x - b.x, t.z - b.z);
        // (as the director has always driven them: quick to come up, then holding station a little ahead of the mark)
        // (called by the bay it closes four metres a second faster than the swimmer it is joining, whatever their pace)
        const far = m.holder === 'bay' ? Math.max(t.speed + 4, 5.5) : Math.max(t.speed * 1.6, 5.5);
        b.chase(dt, t.x + Math.sin(t.yaw) * 2, t.z + Math.cos(t.yaw) * 2, d > 6 ? far : t.speed + 0.4 + d * 0.27, t.depth, waterH, go);
        return { visible: true, pose: b.pose(), solid: 1 };
      }
      if (m.leaveT >= 0) {
        m.leaveT += dt;
        if (m.leaveT >= LEAVE_S) { m.leaveT = -1; m.seen = false; return { visible: false, pose: b.pose(), solid: 0 }; }
        // away and down
        b.chase(dt, b.x + Math.sin(m.leaveYaw) * 40, b.z + Math.cos(m.leaveYaw) * 40, 6.5, 1.6 + m.leaveT * 1.3, waterH, go);
        return { visible: true, pose: b.pose(), solid: Math.min(1, Math.max(0, (LEAVE_S - m.leaveT) / LEAVE_FADE_S)) };
      }
      return { visible: false, pose: b.pose(), solid: 0 };
    });
  }

  /** small enough to read thirty times a second */
  state(): { out: number; holders: PodHolder[]; leaving: number } {
    return { out: this.out(), holders: this.holders(), leaving: this.members.filter((m) => m.leaveT >= 0).length };
  }
}
