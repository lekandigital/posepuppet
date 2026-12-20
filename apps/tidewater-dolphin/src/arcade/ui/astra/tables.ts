// The Astra material's fitted tables (07 Glass), packed exactly as the source packs them
// (main.js `materialTable`): every record a multiple of four floats; a header row per table holding
// the index after its last parameter, its stride and its record count; `T_<name>` the header's row.
// data/tables.json is the subset of the source's materials.json that the live glass reads (bevels,
// panes, the round lenses, the two pills, their glares and polish, the two stars' rays): made by the command in
// PROVENANCE.md, values untouched.

import TABLES from './data/tables.json';

export interface PackedTables {
  /** `const T_<name>: i32 = <row>;` for the shader */
  defines: string;
  /** RGBA32F, 256 wide */
  data: Float32Array;
  width: number;
  height: number;
  rows: Record<string, number>;
}

export function packTables(data: Record<string, number[][]> = TABLES as unknown as Record<string, number[][]>): PackedTables {
  const values: number[] = [];
  let defines = '';
  const rows: Record<string, number> = {};
  for (const [name, records] of Object.entries(data)) {
    const start = values.length / 4;
    const stride = records[0].length / 4;
    if (!Number.isInteger(stride) || records.some((row) => row.length !== 4 * stride)) throw new Error('Invalid optical parameters in ' + name);
    defines += `const T_${name}: i32 = ${start};\n`;
    rows[name] = start;
    values.push(start + 1 + stride * records.length, stride, records.length, 0);
    // (the source inverts Gaussian widths for tables named …Light / …Reflect; none of those is read by the live glass ported here)
    for (const row of records) values.push(...row);
  }
  const width = 256;
  const height = Math.ceil(values.length / (width * 4));
  const out = new Float32Array(width * height * 4);
  out.set(values);
  return { defines, data: out, width, height, rows };
}

/** the source's own geometry, for the comparison with the source: its panes (T_Panels), its inset
 *  tile and square (controls.glsl, live.glsl), its round lenses and pills (controls.glsl), its frame
 *  (glass.glsl `outerBounds`). Artboard units, 1535 x 1024. */
export const SOURCE = {
  artboard: { w: 1535, h: 1024 },
  frame: { rect: [383.02, 24.94, 1485.21, 1001.62], inner: [388.2, 30.42, 1480.67, 996.1], radii: [32.53, 30.88, 32.0, 32.2], iradii: [28.05, 26.27, 26.5, 23.94] },
  nav: { rect: [27.89, 27.13, 361.76, 832.36], inner: [33.94, 33.48, 356.12, 826.43], radii: [37.35, 29.29, 28.9, 28.36], iradii: [31.36, 26.46, 25.12, 24.8] },
  account: { rect: [31.29, 886.43, 361.66, 988.54], inner: [37.44, 891.34, 355.49, 982.66], radii: [26.94, 25.6, 27.78, 28.19], iradii: [23.4, 21.08, 23.7, 23.44] },
  /** the blue lens over the chosen destination (pills.glsl ppHome; it moves down the list with the choice) and the blue action (ppPost) */
  home: { centre: [196.703836, 146.1435105], radius: [141.471169, 24.2406555] },
  post: { centre: [191.966327, 770.3745305], radius: [136.61461, 30.5466945] },
  /** the navigation's destinations: left, top of the first, width, height, pitch (index.html as laid out by ui.js) */
  navItems: { x: 54, y: 122, w: 284, h: 49, pitch: 55.6 },
  panels: (TABLES as unknown as Record<string, number[][]>).Panels.map((r, kind) => ({
    kind, rect: r.slice(0, 4), inner: r.slice(4, 8),
    radii: [[22.69, 22.09, 19.78, 19.96], [19.79, 19.85, 24.65, 24.54], [22.1, 22.12, 22.24, 21.74], [21.83, 19.38, 20.86, 19.35]][kind],
    iradii: [[18.69, 18.7, 16.36, 16.87], [19.81, 17.55, 20.91, 20.14], [18.2, 17.7, 18.56, 17.87], [16.9, 15.64, 16.6, 16.61]][kind],
  })),
  tile: { rect: [1131.08, 177.68, 1442.53, 308.84], radius: 21.28 },
  square: { rect: [1141.33, 190.63, 1245.83, 297.66], radius: 13.57 },
  gear: { centre: [1435.39, 63.17], radius: [22.72, 21.64] },
  dot: { centre: [309.52, 257.61], radius: [13.83, 13.48] },
  down: { centre: [1421.12, 793.35], radius: [18.13, 17.63] },
  profile: { centre: [87.02, 936.34], radius: [30.65, 30.63] },
  audience: { centre: [902.426, 214.681], radius: [66.335, 19.729] },
  submit: { centre: [1027.301, 214.784], radius: [43.225, 20.449] },
};
