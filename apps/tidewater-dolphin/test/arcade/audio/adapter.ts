// What the sound reads of a craft, through the kernel's contract. The first in-game sortie (2026-12-20)
// found that the adapter handed Craft.velocity() a plain { x, y, z }: every real craft answers with
// out.set(x, y, z), so the first frame aboard threw inside the craft. These hold the contract from both sides.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ok, done } from '../_t';
import { craftNow, scratchVector, type CraftRead } from '../../../src/arcade/audio/adapter';
import type { Vec3Like } from '../../../src/arcade/kernel/craft';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'src', 'arcade');

// a craft that answers the way the real ones do (craft/seaplane/Seaplane.js: `return out.set( fx * s.v, 0, fz * s.v )`)
const s = { x: 120, z: -40, chi: Math.PI / 2, v: 30 };
const craft: CraftRead = {
  id: 'm33', kind: 'fly',
  pose: () => ({ x: s.x, y: 1.2, z: s.z, psi: s.chi }),
  velocity: (out: Vec3Like) => out.set(Math.sin(s.chi) * s.v, 0, Math.cos(s.chi) * s.v),
  telemetry: () => ({ rev: 0.6, power: 0.8, mode: 'water' }),
};
const tmp = scratchVector();
let threw = '';
let now = null as ReturnType<typeof craftNow> | null;
try { now = craftNow(craft, tmp); } catch (e) { threw = String(e); }
ok('a craft that answers velocity() with out.set(), as every real one does, is read without a throw', threw === '' && now !== null, threw || null);
ok('and read right: where she is, how she moves, her own telemetry', !!now && now.id === 'm33' && now.kind === 'fly' && now.pos.x === 120 && now.pos.y === 1.2 && now.pos.z === -40 && Math.abs(now.vel.x - 30) < 1e-9 && Math.abs(now.vel.z) < 1e-9 && now.t.rev === 0.6, now);
ok('the vector sound hands over is one a craft can set, and set() gives it back', tmp.set(1, 2, 3) === tmp && tmp.x === 1 && tmp.y === 2 && tmp.z === 3);
const bare = craftNow({ id: 'skiff', kind: 'row', pose: () => ({ x: 0, y: 0, z: 0, psi: 0 }), velocity: (out: Vec3Like) => out.set(NaN, 0, 2) }, tmp);
ok('a craft with no telemetry reads as an empty one, and a number that is not a number as 0', Object.keys(bare.t).length === 0 && bare.vel.x === 0 && bare.vel.z === 2);

// every craft in the tree: what its velocity(out) calls on `out` is something the handed vector has
const files: string[] = [];
const walk = (dir: string): void => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|js)$/.test(f)) files.push(p); } };
for (const d of ['craft', 'director', 'world']) { try { walk(join(SRC, d)); } catch { /* not on this branch */ } }
const has = new Set(Object.keys(tmp));
const calls: Record<string, string[]> = {};
for (const f of files) {
  const text = readFileSync(f, 'utf8');
  const at = text.search(/\bvelocity\s*\(\s*out\b/);
  if (at < 0) continue;
  // the method's own body: from its opening brace to the brace that closes it
  let i = text.indexOf('{', at), depth = 0, end = i;
  const arrow = text.slice(at, i).includes('=>') || !/\)\s*(:\s*[\w<>[\] |]+)?\s*$/.test(text.slice(at, i).trimEnd());
  if (arrow || i < 0) { end = text.indexOf('\n', at); i = at; } else { for (let k = i; k < text.length; k++) { if (text[k] === '{') depth++; else if (text[k] === '}') { depth--; if (depth === 0) { end = k; break; } } } }
  const used = [...text.slice(i, end).matchAll(/\bout\.(\w+)/g)].map((m) => m[1]);
  calls[f.slice(SRC.length + 1)] = [...new Set(used)];
}
const missing = Object.entries(calls).filter(([, used]) => used.some((u) => !has.has(u)));
ok('every craft\'s velocity(out) in the tree uses only what that vector has (x, y, z, set)', Object.keys(calls).length >= 2 && missing.length === 0, missing.length ? missing : Object.keys(calls).length + ' craft');

// the game's adapter goes through this and has no loose craft type of its own
const mod = readFileSync(join(SRC, 'audio', 'module.ts'), 'utf8');
ok('the game\'s adapter reads a craft only through craftNow()', mod.includes('craftNow(c, tmp)') && !/\.velocity\(/.test(mod) && !mod.includes('interface CraftLike'));
ok('a fault of sound\'s own is caught in the frame and in an event, counted, and reported in its state', /try \{ frameOf\(dt, at\); faultRun = 0; \} catch/.test(mod) && /catch \(err\) \{ fault\(`event \$\{type\}`, err\); \}/.test(mod) && mod.includes('phase, faults,'));

done();
