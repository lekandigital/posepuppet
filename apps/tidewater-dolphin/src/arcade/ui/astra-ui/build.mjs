// build.mjs — builds Astra's interface for Tidewater from Astra's own source (07 Glass).
//
//   node apps/tidewater-dolphin/src/arcade/ui/astra-ui/build.mjs [--astra=~/Dev/tidewater-astra-ui] [--check]
//
// What it does, and nothing else:
//   1. reads Astra's repository at the pinned revision (`git archive`: the repository is read, never written)
//      into a new folder under this worktree's .local/astra-ui/build/
//   2. checks the 56 protected files against Astra's own digest list (evidence/approved-files.json)
//   3. applies adaptation.patch (the host's roster and live texts: six screen files, none of them protected)
//   4. checks the 56 protected files again: they must still be byte-identical
//   5. type-checks, then bundles with Astra's own esbuild and its own settings (scripts/build.mjs), except that
//      nothing is split into shared chunks: `surface.js` is one file, so the game can address it by one URL
//   6. writes pkg/ (index.js, surface.js, surface.css, surface.html, types, notices, MANIFEST.json)
//   7. builds Astra's example host against that same package into the build folder (dist/), for the side by
//      side comparison with Astra's reference. The example, its sample bay and its fixtures stay in .local:
//      they are never written into src/.
//
// The game needs none of this at run time or to build: pkg/ is complete as written. `--check` builds into the
// build folder only and compares with pkg/ as it stands, writing nothing into src/.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const WORKTREE = resolve(HERE, '../../../../../..');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const ASTRA = resolve(arg('astra', join(homedir(), 'Dev/tidewater-astra-ui')).replace(/^~/, homedir()));
const REV = '3ae833b6f0bd626c348d730dfb3a57427d8f78f8'; // the approved revision (the brief of 2026-12-23)
const CHECK = process.argv.includes('--check');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28, ...opts });

if (!existsSync(join(ASTRA, '.git'))) throw new Error(`Astra's repository is not at ${ASTRA} (give --astra=<path>)`);
const patchPath = join(HERE, 'adaptation.patch');
const patch = readFileSync(patchPath);
const stamp = `${REV.slice(0, 7)}-${sha(patch).slice(0, 8)}`;
let work = join(WORKTREE, '.local/astra-ui/build', stamp);
for (let n = 2; existsSync(work); n++) work = join(WORKTREE, '.local/astra-ui/build', `${stamp}-${n}`); // nothing is overwritten
mkdirSync(work, { recursive: true });

// ---- 1. the pinned source
const tar = sh('git', ['-C', ASTRA, 'archive', REV]);
const archiveSha = sha(tar);
execFileSync('tar', ['-x', '-C', work], { input: tar });

// ---- 2 and 4. the protected files
const approved = JSON.parse(readFileSync(join(work, 'evidence/approved-files.json'), 'utf8'));
const protectedOk = () => {
  const bad = [];
  for (const [path, hash] of Object.entries(approved.sha256)) if (sha(readFileSync(join(work, path))) !== hash) bad.push(path);
  return { total: Object.keys(approved.sha256).length, bad };
};
const before = protectedOk();
if (before.bad.length) throw new Error(`the pinned source does not match its own digest list: ${before.bad.join(', ')}`);

// ---- 3. the adaptation
execFileSync('patch', ['-p1', '--no-backup-if-mismatch', '-s', '-i', patchPath], { cwd: work, stdio: 'inherit' });
const after = protectedOk();
if (after.bad.length) throw new Error(`the adaptation touched a protected file: ${after.bad.join(', ')}`);
const touched = [...patch.toString().matchAll(/^\+\+\+ b\/(\S+)/gm)].map((m) => m[1]);

// ---- 5. Astra's own tools (read from its node_modules; nothing is installed)
symlinkSync(join(ASTRA, 'node_modules'), join(work, 'node_modules'));
execFileSync(process.execPath, [join(ASTRA, 'node_modules/typescript/bin/tsc'), '--noEmit'], { cwd: work, stdio: 'inherit' });
const { build, version: esbuildVersion } = await import(pathToFileURL(join(ASTRA, 'node_modules/esbuild/lib/main.js')).href);
const settings = {
  absWorkingDir: work, platform: 'browser', format: 'esm', target: 'es2022', jsx: 'automatic', bundle: true, minify: true,
  loader: { '.glsl': 'text', '.png': 'dataurl', '.svg': 'dataurl' }, define: { 'process.env.NODE_ENV': '"production"' },
  metafile: true, logLevel: 'warning',
};
const glyphs = { name: 'glyphs', setup(b) { b.onResolve({ filter: /^\/glyphs\// }, (a) => ({ path: resolve(work, 'public', a.path.slice(1)) })); } };
const out = join(work, 'dist/astra');
mkdirSync(out, { recursive: true });
const inputs = new Set();
for (const entry of [{ surface: 'src/surface.tsx' }, { index: 'src/index.ts' }]) {
  const r = await build({ ...settings, entryPoints: entry, outdir: out, plugins: [glyphs] });
  for (const f of Object.values(r.metafile.outputs)) for (const k of Object.keys(f.inputs)) inputs.add(k);
}
if ([...inputs].some((k) => k.startsWith('example/'))) throw new Error('the example reached the reusable package');
for (const name of ['Action.tsx', 'Hubs.tsx', 'Graph.tsx', 'Liquid.tsx', 'Rail.tsx', 'button-lenses.glsl', 'glass-buttons.css', 'play.css', 'dial.glsl', 'steering.glsl'])
  if (!inputs.has('src/' + name)) throw new Error(`${name} is missing from the build`);
for (const file of ['index.js', 'surface.js', 'surface.css']) {
  const code = readFileSync(join(out, file), 'utf8');
  for (const v of ['/preferences', '/snapshot', '/bay.png', '127.0.0.1:4707', 'play-studies.json', '/review/', '/Users/lekan/']) if (code.includes(v)) throw new Error(`${file} contains ${v}`);
}
cpSync(join(work, 'public/surface.html'), join(out, 'surface.html'));
cpSync(join(work, 'NOTICE.md'), join(out, 'NOTICE.md'));
for (const f of ['node_modules/react/LICENSE', 'node_modules/react-dom/LICENSE', 'node_modules/scheduler/LICENSE', 'node_modules/lucide-react/LICENSE', 'node_modules/three/LICENSE',
  'vendor/liquid-glass-web-react/LICENSE', 'vendor/cross-browser-liquid-toggle-drag-tap/LICENSE.txt', 'vendor/button-studies/aero-LICENSE.txt', 'vendor/button-studies/glass-LICENSE.txt',
  'vendor/button-studies/kit-LICENSE.txt', 'vendor/button-studies/seven-LICENSE.txt']) {
  mkdirSync(join(out, 'notices'), { recursive: true });
  cpSync(join(work, f), join(out, 'notices', f.replace(/^node_modules\//, '').replaceAll('/', '-')), { dereference: true });
}
execFileSync(process.execPath, [join(ASTRA, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.types.json', '--outDir', 'dist/astra/types'], { cwd: work, stdio: 'inherit' });

// ---- 7. Astra's example host against this package (for the comparison only; stays in .local)
await build({ ...settings, entryPoints: { world: 'example/world.ts' }, outdir: join(work, 'dist'), plugins: [glyphs] });
await build({
  ...settings, entryPoints: ['example/host.ts'], outdir: join(work, 'dist'),
  plugins: [{ name: 'use-the-built-interface', setup(b) { b.onResolve({ filter: /^\.\.\/src\/index$/ }, () => ({ path: './astra/index.js', external: true })); } }],
});
for (const f of ['index.html', 'bay.png']) cpSync(join(work, 'example', f), join(work, 'dist', f));
// The same example, with the interface in a frame as the game mounts it (Astra's own `mountAstra`), so that a
// framed capture can be laid beside a full-page one: embedded.html.
writeFileSync(join(work, 'example/embedded.ts'), `import { mountAstra } from "astra-package";
import type { AstraOptions } from "../src/index";
export async function mountAstraPage(options: AstraOptions) {
  const stage = document.createElement("div");
  stage.id = "stage";
  stage.style.cssText = "position:fixed;inset:0";
  document.documentElement.style.height = "100%";
  document.body.style.cssText = "margin:0;height:100%;overflow:hidden";
  document.body.append(stage);
  return mountAstra(stage, options);
}
`);
await build({
  ...settings, entryPoints: { 'host-embedded': 'example/host.ts' }, outdir: join(work, 'dist'),
  plugins: [{ name: 'the-interface-in-a-frame', setup(b) {
    b.onResolve({ filter: /^\.\.\/src\/index$/ }, (a) => (a.importer.endsWith('embedded.ts') ? null : { path: resolve(work, 'example/embedded.ts') }));
    b.onResolve({ filter: /^astra-package$/ }, () => ({ path: './astra/index.js', external: true }));
  } }],
});
writeFileSync(join(work, 'dist/embedded.html'), readFileSync(join(work, 'example/index.html'), 'utf8').replace('./host.js', './host-embedded.js'));

// ---- 6. the manifest, and pkg/
const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = Object.fromEntries(walk(out).filter((p) => !p.endsWith('MANIFEST.json')).map((p) => [relative(out, p), { bytes: statSync(p).size, sha256: sha(readFileSync(p)) }]).sort());
const manifest = {
  what: "Astra's interface for Tidewater, built from Astra's own source",
  source: { repository: 'tidewater-astra-ui (local, no remote)', revision: REV, archiveSha256: archiveSha, design: approved.design },
  adaptation: { file: 'adaptation.patch', sha256: sha(patch), touches: touched },
  protected: { total: after.total, identical: after.total - after.bad.length },
  tools: { esbuild: esbuildVersion, node: process.version },
  files,
};
writeFileSync(join(out, 'MANIFEST.json'), JSON.stringify(manifest, null, 1) + '\n');
const pkg = join(HERE, 'pkg');
if (CHECK) {
  const mine = existsSync(join(pkg, 'MANIFEST.json')) ? JSON.parse(readFileSync(join(pkg, 'MANIFEST.json'), 'utf8')) : null;
  const same = !!mine && JSON.stringify(mine.files) === JSON.stringify(files) && mine.adaptation.sha256 === manifest.adaptation.sha256;
  console.log(same ? `pkg/ is what the pinned source and the adaptation build (${Object.keys(files).length} files)` : 'pkg/ DIFFERS from a fresh build');
  process.exit(same ? 0 : 1);
}
mkdirSync(pkg, { recursive: true });
cpSync(out, pkg, { recursive: true });
console.log(`built ${relative(WORKTREE, pkg)} from ${REV.slice(0, 7)} + adaptation ${sha(patch).slice(0, 8)}: protected ${manifest.protected.identical}/${manifest.protected.total} identical; ` +
  `surface.js ${(files['surface.js'].bytes / 1024).toFixed(0)} KB, surface.css ${(files['surface.css'].bytes / 1024).toFixed(0)} KB`);
console.log(`build folder (the example host for comparisons): ${relative(WORKTREE, work)}/dist`);
