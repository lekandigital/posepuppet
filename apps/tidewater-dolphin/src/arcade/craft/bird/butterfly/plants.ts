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
  // a building (the village's footprints: `s` is its radius): nothing blows through it
  houses: { r: 1.0, h: 5.0, stop: 0.95, crownR: 0, crownH: 0 },
};
/** how much ground each kind covers, as a radius at scale 1, and how tall it stands, for the canopy */
const CANOPY: Record<string, { r: number; h: number }> = {
  shrubs: { r: 1.3, h: 1.8 }, ferns: { r: 0.6, h: 0.7 }, monsteras: { r: 0.8, h: 1.0 }, elephantEars: { r: 0.9, h: 1.3 },
  heliconias: { r: 1.0, h: 2.2 }, strelitzias: { r: 0.7, h: 1.3 }, bananas: { r: 1.8, h: 3.4 }, youngPalms: { r: 1.4, h: 2.4 },
  trees: { r: 4.0, h: 8.0 }, palms: { r: 2.6, h: 8.0 }, houses: { r: 1.0, h: 5.0 },
};

const Z0_OPEN = 0.05; // core/air.ts: the open ground's roughness
/** the height by which plants below no longer slow the wind: there the lifted profile meets the open one, m */
const BLEND_M = 30;

/**
 * 0..1 of the open ground's wind that a canopy keeps off a point at `agl` metres, for ground that is
 * `c` (0..1) under plants standing `h` metres tall.
 *
 * Over plants the wind's profile is lifted: it behaves as if the ground were at about two thirds of
 * their height (the displacement height, d = 0.7 h) and far rougher (z0 = 0.1 h), so at their tops
 * the wind is about a third of the wind well above, not the three quarters it is at that height over
 * open ground. Down through them it dies away exponentially (Cionco's profile, attenuation 2.5).
 * Both are the standard first-order description of wind in and over vegetation [modelled: textbook
 * micrometeorology; the bay's plants are not a measured canopy]. The lifted profile is joined to the
 * open one thirty metres up [invention, plausible: a wood's drag is felt for several of its own
 * heights above it. Until 2026-12-20 they were joined at ten metres, which gave the whole open wind
 * three metres over seven-metre trees: a monarch crossing the headland's wood at treetop height met
 * 7 m/s where a real one would meet four or five]. Where only part of the ground is covered the two
 * profiles are mixed by the share covered [invention, plausible].
 */
export function canopyShelter(agl: number, c: number, h: number): number {
  if (c <= 0.02 || agl >= BLEND_M) return 0;
  const z = Math.max(agl, 0);
  const openAt = (y: number): number => Math.log(y / Z0_OPEN + 1) / Math.log(10 / Z0_OPEN + 1);
  const open = openAt(z);
  if (open <= 1e-4) return c;
  const d = 0.7 * h, z0 = 0.1 * h, ref = Math.log((BLEND_M - d) / z0), scale = openAt(BLEND_M);
  const top = (scale * Math.log((h - d) / z0)) / ref;
  const over = z >= h ? (scale * Math.log((z - d) / z0)) / ref : top * Math.exp(2.5 * (z / h - 1));
  const mixed = (1 - c) * open + c * Math.min(over, open);
  return Math.min(0.95, Math.max(0, 1 - mixed / open));
}

interface Plant { x: number; z: number; y: number; r: number; h: number; stop: number; crownR: number; crownH: number; /** for the canopy: ground covered (m²) and height */ area: number; top: number }

export class Plants {
  private readonly cell = 8;
  private readonly grid = new Map<string, Plant[]>();
  private readonly covers = new Map<string, { c: number; h: number }>();
  count = 0;

  constructor(records: Record<string, PlantRecord[]> | null | undefined) { this.replace(records); }

  /** made again from the plants that are there now (some were switched off, or on) */
  replace(records: Record<string, PlantRecord[]> | null | undefined): void {
    this.grid.clear(); this.covers.clear(); this.count = 0;
    if (!records) return;
    for (const [name, k] of Object.entries(KINDS)) for (const r of records[name] ?? []) {
      const s = r.s || 1;
      const cn = CANOPY[name] ?? { r: k.r, h: k.h };
      const p: Plant = { x: r.x, z: r.z, y: r.y, r: k.r * s, h: k.h * s, stop: k.stop, crownR: k.crownR * s, crownH: k.crownH * s, area: Math.PI * (cn.r * s) * (cn.r * s), top: name === 'houses' ? cn.h : cn.h * s };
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

  /**
   * The canopy round a point: how much of the ground within twelve metres is under plants or buildings
   * (0..1), and how tall they stand on average. Kept by three-metre cells: the plants do not move.
   */
  cover(x: number, z: number): { c: number; h: number } {
    const key = `${Math.floor(x / 3)},${Math.floor(z / 3)}`;
    let v = this.covers.get(key);
    if (!v) {
      const cx = (Math.floor(x / 3) + 0.5) * 3, cz = (Math.floor(z / 3) + 0.5) * 3, R = 12;
      let area = 0, hw = 0;
      this.near(cx, cz, R + 4, (p) => { if (Math.hypot(p.x - cx, p.z - cz) < R) { area += p.area; hw += p.area * p.top; } });
      v = { c: Math.min(1, (1.5 * area) / (Math.PI * R * R)), h: area > 0 ? Math.min(7, Math.max(1.5, hw / area)) : 2 };
      this.covers.set(key, v);
    }
    return v;
  }

  /**
   * 0..1 of the wind kept off a point by the canopy it is in or over (see canopyShelter).
   * `agl`: height above the ground.
   */
  canopy(x: number, z: number, agl: number): number {
    const v = this.cover(x, z);
    return canopyShelter(agl, v.c, v.h);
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
