// Flags — everything the page's URL can switch, in one registry with a line of description each,
// so the list in docs/arcade/FLAGS.md is generated and never out of date.
//
// A flag is DEFINED as data in a file named *.flags.ts in its owner's directory (no imports, a
// default export of FlagDef[]); src/arcade/modules.ts finds those files, and so does
// tools/arcade/gen-flags.mjs. Nobody edits a central list. Read one with:
//
//   kernel.flags.has('open')        a switch is present (?open)
//   kernel.flags.get('mood')        its value (?mood=calm), or null
//   kernel.flags.number('seed', 0)  a number, with a default
//
// A flag that is used but was never defined still works, and is reported once in the console.

export interface FlagDef {
  name: string;
  /** 'switch' is present or absent (?open); 'value' carries text (?date=2026-12-25) */
  kind: 'switch' | 'value';
  /** for a value: what it takes, in words or as a list */
  values?: string;
  /** one line: what it does */
  describe: string;
  /** who owns it: '00-keel', '01-verb', … or 'host' for the Checkpoint 10 app's own */
  owner: string;
}

export class Flags {
  private defs = new Map<string, FlagDef>();
  private warned = new Set<string>();

  constructor(private qs: URLSearchParams, defs: FlagDef[] = []) {
    for (const d of defs) this.define(d);
  }

  define(d: FlagDef): void {
    const had = this.defs.get(d.name);
    if (had && had.owner !== d.owner) console.warn(`[arcade flags] "${d.name}" is defined by ${had.owner} and by ${d.owner}; the first stands`);
    else this.defs.set(d.name, d);
  }

  private known(name: string): void {
    if (this.defs.has(name) || this.warned.has(name)) return;
    this.warned.add(name);
    console.warn(`[arcade flags] "${name}" is read but not defined in any *.flags.ts (it still works; add a definition so it is documented)`);
  }

  has(name: string): boolean {
    this.known(name);
    return this.qs.has(name);
  }

  get(name: string): string | null {
    this.known(name);
    return this.qs.get(name);
  }

  number(name: string, dflt: number): number {
    const v = this.get(name);
    if (v === null || v === '') return dflt;
    const n = Number(v);
    return Number.isFinite(n) ? n : dflt;
  }

  /** every defined flag, by owner then name */
  list(): FlagDef[] {
    return [...this.defs.values()].sort((a, b) => a.owner.localeCompare(b.owner) || a.name.localeCompare(b.name));
  }

  /** the defined flags present in this page's URL, with their values (for the harness's record) */
  active(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const d of this.defs.values()) if (this.qs.has(d.name)) out[d.name] = this.qs.get(d.name) ?? '';
    return out;
  }
}
