// Markers — things placed in the world to steer by: a ghost, a labelled point, a buoy, a pylon, a
// gate, a ribbon of floats. A small kit any owner may use, with one plain default look; 08 The Bay
// may restyle the kit, and does not have to place other owners' markers.
//
//   markers.set({ id: 'verb:line:3', kind: 'buoy', x, y: 0, z });
//   markers.set({ id: 'current:gate', kind: 'gate', x, y: 0, z, psi, width: 8 });
//   markers.set({ id: 'passage:ghost', kind: 'ghost', x, y, z, label: 'your best' });
//   markers.clear('verb:line:3');   markers.clearAll('verb:');
//
// Ids are yours: start them with your area ('verb:', 'current:', 'row:', 'fly:', 'bird:', 'bay:').
// Kinds:
//   label   a point with a line of text, drawn on the screen; kept at the screen's edge when it is
//           off to one side or behind (clamp: true), e.g. "deep water", "the float · 300 m"
//   ghost   a glowing point on the screen that shrinks with distance (a best run played back)
//   buoy    a float with an orange ball two metres up     pylon   a banded pole, 4 m tall
//   gate    two pylons `width` apart, across heading psi  ribbon  slender wands with white heads along `points`
// (Anything within about 0.9 m of the waterline is shaded wet and dark by Tidewater, so the default
// pieces carry their colour above that.)
// The world kinds come from a pool built behind the loading screen (no new pipelines, nothing
// compiled in play): 24 buoys, 24 pylons, 64 ribbon wands. Asking for more than the pool holds leaves the
// extra ones undrawn and says so once.

export type MarkerKind = 'label' | 'ghost' | 'buoy' | 'pylon' | 'gate' | 'ribbon';

export interface Marker {
  id: string;
  kind: MarkerKind;
  x: number;
  y: number;
  z: number;
  /** label, ghost: the text beside the point */
  label?: string;
  /** label: keep it on screen at the edge when the point is off screen or behind the camera */
  clamp?: boolean;
  /** gate: the heading one passes through it on (forward = (sin psi, cos psi)); pylon, buoy: a turn about the vertical */
  psi?: number;
  /** gate: metres between the two pylons (default 8) */
  width?: number;
  /** buoy, pylon, gate: how many times its plain size it is drawn (default 1: a pylon is 4 m tall). A mark
   *  that has to be seen from the air needs more: a pylon at 8 stands 32 m, as the contests' pylons did.
   *  (Added for 04 Seaplanes after game-keel-v1: COORDINATION/REQUESTS.md, 2026-12-08.) */
  scale?: number;
  /** ribbon: the line the floats follow (x, z); they are spaced `spacing` metres apart (default 4) */
  points?: { x: number; z: number }[];
  spacing?: number;
}

export interface MarkerRenderer {
  /** once a frame: draw exactly these */
  sync(list: Marker[]): void;
  dispose?(): void;
}

export const MARKER_POOL = { buoy: 24, pylon: 24, float: 64 } as const;

export class Markers {
  private items = new Map<string, Marker>();
  private renderers: MarkerRenderer[] = [];

  set(m: Marker): void {
    this.items.set(m.id, m);
  }

  clear(id: string): void {
    this.items.delete(id);
  }

  /** remove every marker whose id starts with `prefix` (an event ending clears its own) */
  clearAll(prefix: string): void {
    for (const id of [...this.items.keys()]) if (id.startsWith(prefix)) this.items.delete(id);
  }

  get(id: string): Marker | undefined {
    return this.items.get(id);
  }

  list(): Marker[] {
    return [...this.items.values()];
  }

  /** add a renderer (the screen kinds and the world kinds are drawn by different ones) */
  attach(r: MarkerRenderer): () => void {
    this.renderers.push(r);
    return () => { this.renderers = this.renderers.filter((x) => x !== r); r.dispose?.(); };
  }

  /** once a frame, by the arcade */
  sync(): void {
    const list = this.list();
    for (const r of this.renderers) r.sync(list);
  }
}

/** how many of each pooled piece a list of markers needs (so the world renderer and its tests agree) */
export function poolDemand(list: Marker[]): { buoy: number; pylon: number; float: number } {
  let buoy = 0, pylon = 0, float = 0;
  for (const m of list) {
    if (m.kind === 'buoy') buoy++;
    else if (m.kind === 'pylon') pylon++;
    else if (m.kind === 'gate') pylon += 2;
    else if (m.kind === 'ribbon') float += ribbonPoints(m).length;
  }
  return { buoy, pylon, float };
}

/** where a ribbon's floats lie: evenly along its line */
export function ribbonPoints(m: Marker): { x: number; z: number }[] {
  const pts = m.points ?? [];
  const step = Math.max(0.5, m.spacing ?? 4);
  const out: { x: number; z: number }[] = [];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-6) continue;
    let d = carry;
    while (d <= len) {
      out.push({ x: a.x + ((b.x - a.x) * d) / len, z: a.z + ((b.z - a.z) * d) / len });
      d += step;
    }
    carry = d - len;
  }
  return out;
}

/** the two pylons of a gate */
export function gatePosts(m: Marker): [{ x: number; z: number }, { x: number; z: number }] {
  const psi = m.psi ?? 0, half = (m.width ?? 8) / 2;
  // across the heading: (cos psi, −sin psi)
  const ax = Math.cos(psi) * half, az = -Math.sin(psi) * half;
  return [{ x: m.x - ax, z: m.z - az }, { x: m.x + ax, z: m.z + az }];
}
