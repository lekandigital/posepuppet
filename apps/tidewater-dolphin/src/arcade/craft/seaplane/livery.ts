// Which file an aircraft is loaded from: her paint. Pure data and one lookup (no engine, no DOM): tested in
// test/arcade/seaplane/livery.ts.
//
// The Macchi M.33 has two finishes, the same aircraft in every other respect (92 nodes, 72 meshes, both clips, the
// seven needles and their dials, the seven pivots: the test compares the two files):
//
//   porco-rosso   m33-porco-rosso.glb   the red one (Codex, asset/m33-porco-rosso, 2026-12-09). HERS BY DEFAULT since
//                                       2026-12-25: Lekan's decision, COORDINATION/DECISIONS.md, "Lekan's answers", item 2
//   blue          m33.glb               the duck-egg blue she was refinished in on 2026-12-08: asked for by name,
//                                       ?m33Livery=blue
//
// Until 2026-12-25 the blue was loaded unless the address said ?m33Livery=porco-rosso; that address still gives the red.
// A name that is not a livery of hers gives the default, and says so once in the console (Seaplane.js).
// The S.6B and the M.C.72 have one finish each: their own file, whatever the address says.

export interface LiverySet {
  /** the URL flag that chooses among them */
  flag: string;
  /** the one loaded when the address says nothing */
  default: string;
  /** livery → file under public/models/arcade/ */
  files: Record<string, string>;
}

export const LIVERIES: Record<string, LiverySet> = {
  m33: { flag: 'm33Livery', default: 'porco-rosso', files: { 'porco-rosso': 'm33-porco-rosso.glb', blue: 'm33.glb' } },
};

export interface LiveryChoice {
  /** the livery loaded (null: this aircraft has only her own file) */
  livery: string | null;
  file: string;
  /** what the address asked for was not a livery of hers (the default was given) */
  unknown: boolean;
}

/** The file to load for a craft: `asked` is the value of her livery flag in the address (null: not there), `own` the
 *  file her airframe names. */
export function liveryFor(craft: string, asked: string | null | undefined, own: string): LiveryChoice {
  const set = LIVERIES[craft];
  if (!set) return { livery: null, file: own, unknown: false };
  const name = (asked ?? '').trim().toLowerCase();
  if (name && set.files[name]) return { livery: name, file: set.files[name], unknown: false };
  return { livery: set.default, file: set.files[set.default], unknown: name !== '' };
}
