#!/usr/bin/env node
// source.mjs — what exactly is this source? (09 Playtest Lab, 2026-12-20)
//
// A manifest of the content a run is made of: every file a game server or the harness reads, with
// its SHA-256, and one fingerprint for each of two layers that share no file:
//
//   game      what the game server serves and builds from: apps/tidewater-dolphin, packages,
//             the root package and TypeScript files (and docs/arcade/FLAGS.md, which a check reads)
//   harness   what plays it: tools/
//
// A fingerprint is the SHA-256 of the sorted "<sha>  <path>" lines of its layer (first 16 hex
// digits). Two layers with the same fingerprint have byte-identical files; anything that differs
// in one byte has another. It is content only: no machine name, no user name, no path outside the
// tree, no time. (`made` and `from` beside it say when and from what commit; they are not part of
// any fingerprint.)
//
// Why it exists: on 2026-12-09 a box runner served a stale snapshot for six runs because the
// marker that said what was served was a hard link to the file it was compared with. A run's
// record now carries the fingerprint of the source that was MEANT, and lib/served.mjs hashes what
// the server actually SERVES against this manifest. Neither depends on a marker.
//
// The two layers may come from two trees: the game of one worktree played by the harness of
// another (an owner's branch played by the lab's harness, nothing merged). Then the game tree's
// own policies come along: every file under tools/playtest/policies/ of the game tree (but not an older copy of one
// of the harness's own that the game tree never changed), and any
// file under tools/playtest/ that the harness tree does not have at all (a helper the policies
// need). A file both trees have outside policies/ is the harness tree's; when the two differ it is
// listed under `shadowed`, so a record never hides that the branch's version was not the one used.
// (A branch whose policies need its own changed harness files wants a real merge: `box.sh trial`.)
//
//   node tools/playtest/lib/source.mjs <game tree> [--harness=<tree>] [--ship=<new folder>] [--list] [--layer=game|harness]
//       prints the fingerprints; --ship writes what a runner needs to copy the two layers and to
//       check the copies (manifest.json, <layer>.list, <layer>.sha256, deps.fp); --list prints "<sha>  <path>"
//
// Files are a tree's tracked files and its new files not yet added (never an ignored one). A tree
// that is not a git checkout is walked whole, less node_modules, .git, .local, .vite, .build, dist.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const LAYERS = {
  game: (p) => p.startsWith('apps/tidewater-dolphin/') || p.startsWith('packages/') || p === 'docs/arcade/FLAGS.md' || /^(package(-lock)?\.json|tsconfig[^/]*\.json)$/.test(p),
  harness: (p) => p.startsWith('tools/'),
};
/** the two lock files decide what is installed (an install on the box is keyed by them; `npm ci` installs exactly what they say) */
export const DEPS = ['package-lock.json', 'apps/tidewater-dolphin/package-lock.json'];
const SKIP = /(^|\/)(node_modules|\.git|\.local|\.vite|\.build|dist)(\/|$)/;
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const fpOf = (files) => sha(Object.keys(files).sort().map((p) => `${files[p]}  ${p}`).join('\n')).slice(0, 16);

function listFiles(root) {
  try {
    const out = execFileSync('git', ['-C', root, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8', maxBuffer: 256 * 2 ** 20, stdio: ['ignore', 'pipe', 'ignore'] });
    const files = out.split('\0').filter(Boolean);
    if (files.length) return files.filter((p) => !SKIP.test(p));
  } catch { /* not a git checkout: walk it */ }
  const files = [];
  const walk = (d, rel) => { for (const e of readdirSync(d, { withFileTypes: true })) { const r = rel ? `${rel}/${e.name}` : e.name; if (SKIP.test(r)) continue; if (e.isDirectory()) walk(join(d, e.name), r); else files.push(r); } };
  walk(root, '');
  return files;
}
function gitOf(root) {
  try {
    const g = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return { head: g('rev-parse', 'HEAD'), branch: g('rev-parse', '--abbrev-ref', 'HEAD'), uncommitted: g('status', '--porcelain').split('\n').filter(Boolean).length, subject: g('log', '-1', '--format=%s').slice(0, 120) };
  } catch { /* not a git checkout */ }
  // a copy of a commit's files outside git (a frozen harness for a long series of runs) says what it is a copy of
  try { const j = JSON.parse(readFileSync(join(root, '.lab-source.json'), 'utf8')); return { head: String(j.head), branch: String(j.branch ?? 'copy'), uncommitted: Number(j.uncommitted ?? 0), subject: String(j.subject ?? '').slice(0, 120) }; } catch { return null; }
}
/** did `path` (whose content now hashes to `now`) change since commit `base`? (unknown = yes) */
function changedSince(base, root, path, now) {
  if (!base) return true;
  try { return sha(execFileSync('git', ['-C', root, 'cat-file', 'blob', `${base}:${path}`], { maxBuffer: 256 * 2 ** 20, stdio: ['ignore', 'pipe', 'ignore'] })) !== now; } catch { return true; }
}
/** the files of one layer of one tree: { path: { sha, size } }. A symbolic link or a path a file list cannot carry is refused, not skipped. */
function layerOf(root, wants) {
  const out = {};
  for (const p of listFiles(root).sort()) {
    if (!wants(p)) continue;
    const abs = join(root, p);
    let st; try { st = lstatSync(abs); } catch { continue; } // listed by git, deleted in the tree: not sent, not hashed
    if (st.isDirectory()) continue;
    if (st.isSymbolicLink()) throw new Error(`${p} is a symbolic link: a layer is made of real files only`);
    if (/[\n\r\\]/.test(p)) throw new Error(`a file name with a line break or a backslash cannot be listed: ${JSON.stringify(p)}`);
    out[p] = { sha: sha(readFileSync(abs)), size: st.size };
  }
  return out;
}

/**
 * The manifest of a game tree played by a harness tree (the same tree unless `harness` is given):
 *   { v: 2, made, git, layers: { game: { fp, n, bytes, from, files: { path: sha } },
 *                                harness: { fp, n, bytes, from, files, overlay: [paths from the game tree], shadowed: [paths] } }, deps }
 * `git` is the game tree's (the name older readers look for). `ship` (not written into a record) says which tree each file comes from.
 */
export function manifestOf(root, { harness = null, policies = null } = {}) {
  root = resolve(root);
  const hroot = harness ? resolve(harness) : root;
  // (the policies laid over the harness are the game tree's own, unless another tree is named: today's policies of a
  // branch played against an older build of it)
  const proot = policies ? resolve(policies) : root;
  const game = layerOf(root, LAYERS.game);
  const tools = layerOf(hroot, LAYERS.harness);
  const overlay = [], shadowed = [], stale = [];
  const from = Object.fromEntries(Object.keys(tools).map((p) => [p, 'harness']));
  if (hroot !== proot) {
    // a file the two trees hold differently is "shadowed" only when the GAME tree changed it since the two parted
    // (the harness tree changing its own files is what a harness is for)
    let base = null;
    // (asked of the POLICIES' tree, which is a git checkout of the same repository; the harness may be a frozen copy
    // outside git that only knows the commit it was made from)
    try { const hh = gitOf(hroot); base = hh ? execFileSync('git', ['-C', proot, 'merge-base', hh.head, 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() : null; } catch { /* no common history known: every difference is listed */ }
    for (const [p, f] of Object.entries(layerOf(proot, (q) => q.startsWith('tools/playtest/')))) {
      const policy = p.startsWith('tools/playtest/policies/');
      // A policy both trees hold differently is the GAME tree's only if the game tree changed it since the two parted. Where it
      // did not, its copy is simply an older one of the harness's own file, and the harness's is used (2026-12-21: a lab trial
      // tree made at one lab commit was played with a later frozen harness, and the tree's older copy of the lab's own
      // lab-flight.mjs flew in place of the corrected one). With no common history known, the game tree's is used, as before.
      if (policy && tools[p] && tools[p].sha !== f.sha && base && !changedSince(base, proot, p, f.sha)) { stale.push(p); continue; }
      if (policy || !tools[p]) { if (!tools[p] || tools[p].sha !== f.sha) overlay.push(p); tools[p] = f; from[p] = 'game'; }
      else if (tools[p].sha !== f.sha && changedSince(base, proot, p, f.sha)) shadowed.push(p);
    }
  }
  const pack = (files) => ({ fp: fpOf(Object.fromEntries(Object.entries(files).map(([p, f]) => [p, f.sha]))), n: Object.keys(files).length, bytes: Object.values(files).reduce((s, f) => s + f.size, 0), files: Object.fromEntries(Object.keys(files).sort().map((p) => [p, files[p].sha])) });
  const g = gitOf(root), h = hroot === root ? g : gitOf(hroot);
  const deps = sha(DEPS.map((p) => `${game[p] ? game[p].sha : 'none'}  ${p}`).join('\n')).slice(0, 16);
  const m = { v: 2, made: new Date().toISOString(), git: g, layers: { game: { ...pack(game), from: g }, harness: { ...pack(tools), from: h, overlay: overlay.sort(), shadowed: shadowed.sort(), stale: stale.sort(), policiesFrom: proot === root ? null : gitOf(proot) } }, deps };
  Object.defineProperty(m, 'ship', { enumerable: false, value: { game: Object.keys(game).sort(), harness: Object.keys(tools).filter((p) => from[p] === 'harness').sort(), overlay: Object.keys(tools).filter((p) => from[p] === 'game').sort() } });
  return m;
}

/** the short description of a manifest that goes into a run's record (no file list) */
export function describeSource(m) {
  if (!m) return null;
  const G = m.layers.game, H = m.layers.harness;
  const short = (g) => (g ? { head: g.head, branch: g.branch, uncommitted: g.uncommitted } : null);
  return { head: m.git ? m.git.head : null, branch: m.git ? m.git.branch : null, uncommitted: m.git ? m.git.uncommitted : null, game: G.fp, harness: H.fp, deps: m.deps ?? null,
    files: { game: G.n, harness: H.n }, harnessFrom: short(H.from ?? m.git), overlay: (H.overlay ?? []).length, shadowed: H.shadowed ?? [], made: m.made };
}
/** one line a person can read: "game cf11… (09-lab 8419158 +10) · harness b604… (…)" */
export function sourceLine(m) {
  if (!m) return 'unknown source';
  const one = (g) => (g ? `${g.branch === 'HEAD' ? 'detached' : g.branch} ${g.head.slice(0, 7)}${g.uncommitted ? ` +${g.uncommitted} uncommitted` : ''}` : 'not a git checkout');
  const H = m.layers.harness;
  return `game ${m.layers.game.fp} (${one(m.layers.game.from ?? m.git)}) · harness ${H.fp} (${one(H.from ?? m.git)}${(H.overlay ?? []).length ? `, with ${H.overlay.length} policy files of ${H.policiesFrom ? `${H.policiesFrom.branch} ${String(H.policiesFrom.head).slice(0, 7)}` : 'the game tree'}` : ''}${(H.stale ?? []).length ? `; ${H.stale.length} older copies there of the harness's own policies NOT used` : ''}${(H.shadowed ?? []).length ? `; ${H.shadowed.length} harness files of the game tree NOT used` : ''})`;
}

/** hash every file of a layer as it lies on disk under `root`, against a manifest: { ok, checked, missing, different } */
export function verifyOnDisk(root, manifest, layer) {
  const L = manifest.layers[layer];
  const missing = [], different = [];
  for (const [p, want] of Object.entries(L.files)) {
    const abs = join(root, p);
    let st; try { st = lstatSync(abs); } catch { missing.push(p); continue; }
    if (!st.isFile() || sha(readFileSync(abs)) !== want) different.push(p);
  }
  return { ok: !missing.length && !different.length, checked: L.n, missing, different };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const root = args.find((a) => !a.startsWith('--'));
  const opt = (k) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : null; };
  if (!root || !existsSync(root)) { console.error('usage: source.mjs <game tree> [--harness=<tree>] [--ship=<new folder>] [--list] [--layer=game|harness]'); process.exit(2); }
  let m;
  try { m = manifestOf(root, { harness: opt('harness'), policies: opt('policies') }); } catch (e) { console.error(`source.mjs: ${e.message}`); process.exit(1); }
  if (opt('ship')) {
    // a new folder (never one that holds something): the manifest, and for each layer the list to copy and the list to check
    const dir = resolve(opt('ship'));
    mkdirSync(dir, { recursive: true });
    if (readdirSync(dir).length) { console.error(`source.mjs: ${dir} is not empty: --ship takes a new folder`); process.exit(2); }
    const put = (name, text) => writeFileSync(join(dir, name), text, { flag: 'wx' });
    put('manifest.json', JSON.stringify(m));
    put('policies.root', opt('policies') ? resolve(opt('policies')) : resolve(root));
    for (const k of ['game', 'harness', 'overlay']) put(`${k}.list`, m.ship[k].map((p) => `${p}\n`).join(''));
    for (const k of ['game', 'harness']) put(`${k}.sha256`, Object.entries(m.layers[k].files).map(([p, h]) => `${h}  ${p}\n`).join(''));
    put('game.fp', m.layers.game.fp); put('harness.fp', m.layers.harness.fp); put('deps.fp', m.deps);
    put('game.n', String(m.layers.game.n)); put('harness.n', String(m.layers.harness.n));
    put('line.txt', sourceLine(m));
  }
  if (args.includes('--list')) { const L = m.layers[opt('layer') ?? 'game']; for (const [p, h] of Object.entries(L.files)) console.log(`${h}  ${p}`); }
  else console.log(JSON.stringify(describeSource(m)));
}
