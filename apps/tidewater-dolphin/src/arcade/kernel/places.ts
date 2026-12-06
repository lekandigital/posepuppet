// Places — the world notices where you go. The DATA (which places, where, what they are called)
// belongs to 08 The Bay and is registered from play/; arriving is detected here, once, for everyone.
//
// Arriving is an event (once per visit, with a leave radius so standing on the edge does not
// flicker). The exact crossings of the arrival radius are reported as well: timed passages start
// and stop on those.

export interface Pose3 { x: number; y: number; z: number }

export interface Place {
  id: string;
  name: string;
  /** one line for the arrival card and the field guide */
  text: string;
  /** where it is (for a place that moves, where it was last) */
  x: number;
  y: number;
  z: number;
  /** arrival radius, metres (horizontal; height counts half) */
  radius: number;
  /** the chapter of the log in which this place is listed (0 = from the start) */
  chapter?: number;
  /** a place that moves (the whale): read each frame; null = not about */
  follow?: () => Pose3 | null;
}

export interface PlaceEvents { arrived: Place[]; left: Place[]; entered: Place[]; exited: Place[] }

export class Places {
  readonly list: Place[] = [];
  private inside = new Set<string>();
  /** strictly within the arrival radius right now (no hysteresis): what timed passages start and stop on */
  private within = new Set<string>();

  constructor(list: Place[] = []) {
    for (const p of list) this.add(p);
  }

  /** register a place (a second one with the same id replaces the first) */
  add(p: Place): void {
    const i = this.list.findIndex((q) => q.id === p.id);
    if (i >= 0) this.list[i] = p;
    else this.list.push(p);
  }

  byId(id: string): Place | undefined {
    return this.list.find((p) => p.id === id);
  }

  pos(p: Place): Pose3 | null {
    return p.follow ? p.follow() : p;
  }

  /** distance for arriving: height counts half, because a deep site is approached from the water above it
   *  (a swimmer circling a wreck twelve metres down has reached it without touching the deck) */
  distance(p: Place, at: Pose3): number {
    const q = this.pos(p);
    return q ? Math.hypot(q.x - at.x, (q.y - at.y) * 0.5, q.z - at.z) : Infinity;
  }

  isInside(id: string): boolean {
    return this.inside.has(id);
  }

  /** the places ARRIVED AT this frame (usually none) and those just left (both with a leave margin,
   *  so the edge does not flicker), plus the exact crossings of the arrival radius */
  update(at: Pose3): PlaceEvents {
    const arrived: Place[] = [];
    const left: Place[] = [];
    const entered: Place[] = [];
    const exited: Place[] = [];
    for (const p of this.list) {
      const d = this.distance(p, at);
      const wasIn = this.within.has(p.id);
      if (!wasIn && d <= p.radius) { this.within.add(p.id); entered.push(p); }
      else if (wasIn && d > p.radius) { this.within.delete(p.id); exited.push(p); }
      const was = this.inside.has(p.id);
      if (!was && d <= p.radius) {
        this.inside.add(p.id);
        arrived.push(p);
      } else if (was && d > p.radius * 1.5 + 2) {
        this.inside.delete(p.id);
        left.push(p);
      }
    }
    return { arrived, left, entered, exited };
  }

  /** forget where the player is (after a teleport or an activity switch) without firing arrivals */
  resync(at: Pose3): void {
    this.inside.clear();
    this.within.clear();
    for (const p of this.list) if (this.distance(p, at) <= p.radius) { this.inside.add(p.id); this.within.add(p.id); }
  }
}
