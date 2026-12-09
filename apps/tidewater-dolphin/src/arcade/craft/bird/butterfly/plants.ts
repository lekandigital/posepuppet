// The plants of the bay as a butterfly meets them: things that keep the wind off and things that
// keep the sun off. Built once from the vegetation's own records (app.vegetation.records: every
// palm, tree, banana, shrub, fern, monstera, elephant ear, heliconia and bird of paradise, with its
// place and size). Each plant is taken as a porous drum: so wide, so tall, letting so much wind
// through. Sizes are read off the vendored geometry builders, rounded; the porosity is a guess.
// Pure numbers.

export interface PlantRecord { x: number; y: number; z: number; s: number; yaw?: number }

interface Kind { /** radius and height of the drum at scale 1, m */ r: number; h: number; /** share of the wind it stops */ stop: number; /** radius and base height of the crown that shades, m (0 = none) */ crownR: number; crownH: number }

const KINDS: Record<string, Kind> = {
  shrubs: { r: 1.2, h: 1.8, stop: 0.75, crownR: 0, crownH: 0 },
  ferns: { r: 0.6, h: 0.7, stop: 0.5, crownR: 0, crownH: 0 },
  monsteras: { r: 0.8, h: 1.0, stop: 0.6, crownR: 0, crownH: 0 },
  elephantEars: { r: 0.9, h: 1.3, stop: 0.6, crownR: 0, crownH: 0 },
  heliconias: { r: 0.9, h: 2.2, stop: 0.55, crownR: 0, crownH: 0 },
  strelitzias: { r: 0.7, h: 1.3, stop: 0.5, crownR: 0, crownH: 0 },
  bananas: { r: 1.6, h: 3.2, stop: 0.6, crownR: 1.8, crownH: 1.6 },
  youngPalms: { r: 1.2, h: 2.2, stop: 0.5, crownR: 1.4, crownH: 1.0 },
  trees: { r: 0.5, h: 3.0, stop: 0.35, crownR: 4.0, crownH: 2.6 }, // the trunk; the crown is overhead
  palms: { r: 0.3, h: 4.0, stop: 0.2, crownR: 2.6, crownH: 5.0 },
};

interface Plant { x: number; z: number; y: number; r: number; h: number; stop: number; crownR: number; crownH: number }

export class Plants {
  private readonly cell = 8;
  private readonly grid = new Map<string, Plant[]>();
  count = 0;

  constructor(records: Record<string, PlantRecord[]> | null | undefined) {
    if (!records) return;
    for (const [name, k] of Object.entries(KINDS)) for (const r of records[name] ?? []) {
      const s = r.s || 1;
      const p: Plant = { x: r.x, z: r.z, y: r.y, r: k.r * s, h: k.h * s, stop: k.stop, crownR: k.crownR * s, crownH: k.crownH * s };
      const key = `${Math.floor(p.x / this.cell)},${Math.floor(p.z / this.cell)}`;
      const a = this.grid.get(key); if (a) a.push(p); else this.grid.set(key, [p]);
      this.count++;
    }
  }

  private near(x: number, z: number, reach: number, f: (p: Plant) => void): void {
    const r = Math.ceil(reach / this.cell), cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const a = this.grid.get(`${cx + i},${cz + j}`); if (a) for (const p of a) f(p); }
  }

  /**
   * 0..1 of the wind kept off a point by what stands upwind (wx, wz: the wind's direction, unit).
   * Behind a plant the lee reaches about six of its heights, narrowing and fading; inside it, all of its stop.
   */
  shelter(x: number, y: number, z: number, wx: number, wz: number): number {
    let pass = 1;
    this.near(x, z, 16, (p) => {
      const top = p.y + p.h;
      if (y > top + 0.3) return;
      const dx = x - p.x, dz = z - p.z;
      const along = dx * wx + dz * wz; // metres downwind of the plant
      const across = Math.abs(dx * -wz + dz * wx);
      const reach = 6 * p.h;
      if (along < -p.r || along > reach) return;
      const width = p.r * (1 + 0.25 * Math.max(along, 0) / Math.max(p.r, 0.2));
      if (across > width) return;
      const fade = along <= p.r ? 1 : 1 - (along - p.r) / (reach - p.r);
      const edge = 1 - Math.pow(across / width, 2);
      const tall = y <= top ? 1 : 1 - (y - top) / 0.3;
      pass *= 1 - p.stop * fade * edge * tall;
    });
    return 1 - pass;
  }

  /** 0..1 shade at a point: under a crown */
  shade(x: number, y: number, z: number): number {
    let s = 0;
    this.near(x, z, 8, (p) => {
      if (p.crownR <= 0 || y > p.y + p.crownH + 1.5) return;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < p.crownR) s = Math.max(s, 0.85 * (1 - Math.pow(d / p.crownR, 3)));
    });
    return s;
  }
}
