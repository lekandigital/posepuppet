// Places — the world notices where you go. Every place here already exists in Tidewater or in its
// scenery additions; positions are read from the game's own placement record at start (never
// hard-coded twice). Arriving is an event (once per visit, with a leave radius so standing on the
// edge does not flicker).

export interface Place {
  id: string;
  name: string;
  /** one line for the field guide */
  blurb: string;
  x: number;
  y: number;
  z: number;
  /** arrival radius, metres (horizontal; height counts half) */
  r: number;
  /** a place that moves (the whale): position read each frame; null = not about */
  live?: () => { x: number; y: number; z: number } | null;
}

export interface Pose3 { x: number; y: number; z: number }

export class Places {
  private inside = new Set<string>();
  /** strictly within the arrival radius right now (no hysteresis): what timed passages start and stop on */
  private within = new Set<string>();

  constructor(readonly list: Place[]) {}

  byId(id: string): Place | undefined {
    return this.list.find((p) => p.id === id);
  }

  pos(p: Place): Pose3 | null {
    return p.live ? p.live() : p;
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

  /** returns the places ARRIVED AT this frame (usually none) and those just left (both with a leave
   *  margin, so the edge does not flicker), plus the exact crossings of the arrival radius */
  update(at: Pose3): { arrived: Place[]; left: Place[]; entered: Place[]; exited: Place[] } {
    const arrived: Place[] = [];
    const left: Place[] = [];
    const entered: Place[] = [];
    const exited: Place[] = [];
    for (const p of this.list) {
      const d = this.distance(p, at);
      const wasIn = this.within.has(p.id);
      if (!wasIn && d <= p.r) { this.within.add(p.id); entered.push(p); }
      else if (wasIn && d > p.r) { this.within.delete(p.id); exited.push(p); }
      const was = this.inside.has(p.id);
      if (!was && d <= p.r) {
        this.inside.add(p.id);
        arrived.push(p);
      } else if (was && d > p.r * 1.5 + 2) {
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
    for (const p of this.list) if (this.distance(p, at) <= p.r) { this.inside.add(p.id); this.within.add(p.id); }
  }
}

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
  add({ id: 'pier', name: 'The pier', blurb: 'Where the boats tie up. Everything that floats or flies leaves from here.', x: dock.x, y: 0, z: dock.z, r: 12 });
  add({ id: 'village', name: 'The village beach', blurb: 'Lanterns, a fish stand and a chandlery above the sand.', x: app.world.start.x, y: 1, z: app.world.start.z, r: 14 });
  if (first.wreck_boat) add({ id: 'wreck', name: 'The wreck', blurb: 'A fishing boat on her side at the foot of the kelp wall, twelve metres down.', x: first.wreck_boat.x, y: first.wreck_boat.y + 2, z: first.wreck_boat.z, r: 15 });
  if (first.kelp_tall) add({ id: 'kelp', name: 'The kelp wall', blurb: 'A curtain of kelp where the bay floor drops away.', x: 53, y: -7, z: 127, r: 12 });
  if (first.temple) add({ id: 'temple', name: 'The drowned temple', blurb: 'At the end of a colonnade on the basin floor. Nobody remembers who built it.', x: first.temple.x, y: first.temple.y + 5, z: first.temple.z, r: 17 });
  if (first.statue_head) add({ id: 'head', name: 'The stone head', blurb: 'A carved face in the silt, looking up.', x: first.statue_head.x, y: first.statue_head.y + 1, z: first.statue_head.z, r: 8 });
  if (first.lighthouse) add({ id: 'lighthouse', name: 'The lighthouse', blurb: 'On the far point. Too far to swim in one breath; easy from the air.', x: first.lighthouse.x, y: first.lighthouse.y, z: first.lighthouse.z, r: 30 });
  if (app.whale) {
    const whale = app.whale;
    add({
      id: 'whale', name: 'The humpback', blurb: 'She keeps to the deep water around the island. Swim beside her if you can find her.',
      x: 0, y: 0, z: 0, r: 16,
      live: () => { const p = (whale.group && whale.group.position) || whale.position; return p ? { x: p.x, y: p.y, z: p.z } : null; },
    });
  }
  return out;
}
