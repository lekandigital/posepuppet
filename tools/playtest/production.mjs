#!/usr/bin/env node
// production.mjs — the same checks against a PRODUCTION-SHAPED build: the game built as it would be shipped (one
// `vite build`), served as plain files by a plain file server, with nothing of a dev server under it
// (09 Playtest Lab, 2026-12-25).
//
// Why: a dev server compiles each module as it is asked for and answers a missing file with the page itself and
// status 200 (10 First Light's finding of 2026-12-24), so a module that is never bundled, or an asset that is not in
// the build, cannot show there. Here a missing file is a 404, and the page runs the bundles a player would be given.
//
//   node tools/playtest/production.mjs <new folder> <part>[,<part> …] [--tree=<game tree>] [--flags=<query>]
//        [--expect-world=archipelago|legacy] [--need=<state blocks>]
//   on the box:  tools/playtest/box.sh run 'node tools/playtest/production.mjs "$R/runs/<a new name>" providers,today' --from=<tree>
//   or as a step of a scenario (scenarios/acceptance.mjs: `production`)
//
// What it does, and what it leaves:
//   1. COPIES the game tree (the one the runner fingerprinted: PLAYTEST_GAME_DIR, or --tree=, or this worktree) into
//      `<new folder>/build-tree`, without its node_modules links, its dist and its caches, and checks the copy file by
//      file against the run's source manifest when there is one. The build is made IN THE COPY: the game's own config
//      writes its assets into `dist/` beside its source whatever output folder is named, and neither a candidate's
//      folder nor a fingerprinted copy is ever written into.
//   2. Builds it (`vite build`: the game's own config, nothing changed), and fingerprints every file of `dist/`.
//   3. Serves `dist/` on a free loopback port from this process: plain files, a 404 for anything that is not there.
//   4. Plays each named part of policies/lab-frame.mjs against it (a missing-file answer of 404 for a model, a sound
//      or a script is listed in each part's record under `requests.failed`).
//   5. Writes `<new folder>/result.json`: `ok` only when every part passed. The copy and its `dist/` are LEFT where
//      they are (about 350 MB): nothing is removed, here or anywhere.
// A part's record says `served: null`: the dev server's byte-for-byte check does not apply to bundles. What vouches
// for the build is step 1 (the copy is the fingerprinted source) and the `dist` fingerprint in this record.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyOnDisk } from './lib/source.mjs';

const PT = dirname(fileURLToPath(import.meta.url)), REPO = resolve(PT, '..', '..');
const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const [out, partsArg] = pos;
if (!out || !partsArg) { console.error('usage: production.mjs <new folder> <part>[,<part> …] [--tree=<game tree>] [--flags=<query>] [--expect-world=…] [--need=…]'); process.exit(2); }
const OUT = resolve(out);
if (existsSync(OUT) && readdirSync(OUT).length) { console.error(`production.mjs: ${OUT} is not empty. A record is never written over: name a new folder.`); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const TREE = realpathSync(resolve(opt('tree', process.env.PLAYTEST_GAME_DIR || REPO)));
const parts = partsArg.split(',').filter(Boolean);
const sha = (b) => createHash('sha256').update(b).digest('hex');
const record = { lab: 'production', at: new Date().toISOString(), where: process.env.PLAYTEST_WHERE || (process.platform === 'darwin' ? 'mac' : 'elsewhere'), tree: process.env.PLAYTEST_SOURCE_LABEL ?? TREE, parts: [], checks: [] };
const judge = (name, ok, text) => { record.checks.push({ name, judged: true, ok: !!ok, text }); console.log(`  ${ok ? 'yes ' : 'NO  '} ${name}: ${text}`); return !!ok; };
const end = (extra) => {
  Object.assign(record, extra);
  if (!record.class) { const bad = record.checks.filter((c) => !c.ok); record.ok = bad.length === 0 && record.parts.length === parts.length; record.verdict = record.ok ? `PASS: built, served as plain files, and ${record.parts.length} part(s) passed on it (${record.parts.map((p) => p.part).join(', ')})` : `FAIL: ${bad.map((c) => c.name).join('; ') || 'not every part was played'}`.slice(0, 500); }
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(record, null, 1), { flag: 'wx' });
  console.log(`[production] ${record.verdict ?? `${record.class}: ${record.outcome}`}`);
  process.exit(record.ok === true ? 0 : record.ok === false ? 1 : record.class === 'harness' ? 6 : 4);
};
const run = (cmd, args, o = {}) => new Promise((done) => { const log = []; const c = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...o }); c.stdout.on('data', (d) => log.push(d)); c.stderr.on('data', (d) => log.push(d)); c.on('error', (e) => done({ code: -1, text: String(e.message) })); c.on('close', (code) => done({ code, text: Buffer.concat(log).toString() })); });

// ---- 1. the copy
const COPY = join(OUT, 'build-tree'), APP = join(COPY, 'apps', 'tidewater-dolphin');
if (!existsSync(join(TREE, 'apps', 'tidewater-dolphin', 'vite.config.js'))) end({ class: 'harness', outcome: `no game at ${TREE} (apps/tidewater-dolphin/vite.config.js is not there)` });
const skip = (src) => { const r = relative(TREE, src); return /(^|\/)(node_modules|\.git|\.local|\.vite|\.build|dist)$/.test(r); };
cpSync(TREE, COPY, { recursive: true, filter: (src) => !skip(src) && !(lstatSync(src).isSymbolicLink() && /node_modules/.test(src)) });
for (const rel of ['node_modules', 'apps/tidewater-dolphin/node_modules']) { const from = join(TREE, rel); if (existsSync(from)) symlinkSync(realpathSync(from), join(COPY, rel)); }
if (!existsSync(join(APP, 'node_modules', 'vite'))) end({ class: 'environment', outcome: `the game's packages are not installed beside ${TREE} (no apps/tidewater-dolphin/node_modules/vite): nothing can be built` });
if (process.env.PLAYTEST_SOURCE_MANIFEST && existsSync(process.env.PLAYTEST_SOURCE_MANIFEST)) {
  const manifest = JSON.parse(readFileSync(process.env.PLAYTEST_SOURCE_MANIFEST, 'utf8'));
  const v = verifyOnDisk(COPY, manifest, 'game');
  record.copy = { checked: v.checked, missing: v.missing.length, different: v.different.length, game: manifest.layers.game.fp };
  if (!judge('the copy that is built is the fingerprinted source', v.ok, v.ok ? `${v.checked} files, each the same as game ${manifest.layers.game.fp}` : `${v.missing.length} missing, ${v.different.length} different; first: ${[...v.missing, ...v.different].slice(0, 3).join(', ')}`)) end({});
} else record.copy = { checked: null, note: 'no source manifest was given to this run: the copy is of the tree as it stood' };

// ---- 2. the build
const t0 = Date.now();
const built = await run(process.execPath, [join(APP, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'], { cwd: APP, env: process.env });
writeFileSync(join(OUT, 'build.log'), built.text, { flag: 'wx' });
const DIST = join(APP, 'dist');
if (!judge('the game builds', built.code === 0 && existsSync(join(DIST, 'index.html')), built.code === 0 ? `vite build ended cleanly in ${Math.round((Date.now() - t0) / 1000)} s` : `vite build ended with ${built.code}: ${built.text.trim().split('\n').slice(-3).join(' | ').slice(0, 300)}`)) end({});
const walk = (d, acc = []) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p, acc); else if (e.isFile()) acc.push(p); } return acc; };
const files = walk(DIST).sort(), lines = files.map((f) => `${sha(readFileSync(f))}  ${relative(DIST, f)}`);
record.dist = { files: files.length, bytes: files.reduce((n, f) => n + statSync(f).size, 0), fingerprint: sha(lines.join('\n')).slice(0, 16), scripts: files.filter((f) => /\.js$/.test(f) && /assets\//.test(f)).length };
writeFileSync(join(OUT, 'dist.sha256'), lines.join('\n') + '\n', { flag: 'wx' });
console.log(`[production] dist: ${record.dist.files} files, ${(record.dist.bytes / 2 ** 20).toFixed(1)} MB, fingerprint ${record.dist.fingerprint}`);

// ---- 3. plain files on a loopback port; anything that is not there is a 404
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ktx2': 'image/ktx2', '.hdr': 'application/octet-stream', '.task': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const notFound = [];
const server = createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.statusCode = 400; return res.end(); }
  if (p.endsWith('/')) p += 'index.html';
  const file = resolve(DIST, '.' + p);
  if (!file.startsWith(DIST) || !existsSync(file) || !statSync(file).isFile()) { if (notFound.length < 200) notFound.push(p); res.statusCode = 404; res.setHeader('content-type', 'text/plain'); return res.end('not in this build'); }
  res.setHeader('content-type', MIME[extname(file).toLowerCase()] ?? 'application/octet-stream');
  res.setHeader('cache-control', 'no-store');
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}`;
record.url = url;

// ---- 4. the parts (asynchronously: the server above is in this process and must go on answering)
const env = { ...process.env }; delete env.PLAYTEST_SOURCE_MANIFEST;
for (const part of parts) {
  const dir = join(OUT, part), args = [join(PT, 'policies', 'lab-frame.mjs'), part, dir, url, '--allow-unverified'];
  for (const k of ['flags', 'expect-world', 'need']) if (opt(k)) args.push(`--${k}=${opt(k)}`);
  console.log(`[production] ${part} …`);
  const r = await run(process.execPath, args, { cwd: REPO, env });
  writeFileSync(join(OUT, `${part}.log`), r.text, { flag: 'wx' });
  let res = null; try { res = JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8')); } catch { /* no record */ }
  record.parts.push({ part, exit: r.code, ok: res ? res.ok ?? null : null, class: res ? res.class ?? null : 'harness', verdict: res ? res.verdict ?? res.outcome ?? null : `no record (exit ${r.code})`, world: res && res.world ? res.world.id : null, failedRequests: res && res.requests ? res.requests.failed : [] });
  judge(`${part} on the production build`, !!res && res.ok === true, res ? String(res.verdict ?? res.outcome).slice(0, 300) : `no record (exit ${r.code}): ${r.text.trim().split('\n').slice(-1)[0]}`);
}
await new Promise((ok) => server.close(ok));
// (favicon.ico is asked for by every browser and is in no build: the one 404 that is not a finding)
// (and the lab's own question to the page, lib/world.mjs: a single module a built game does not serve)
const OWN = new Set(['/favicon.ico', '/vendor/tidewater/src/world/WorldLayout.js']);
const missing = [...new Set(notFound)].filter((p) => !OWN.has(p));
judge('nothing the page asked for was missing from the build', missing.length === 0, missing.length ? `404 for: ${missing.slice(0, 12).join(', ')}` : 'every file the page asked for was in dist/ (the two 404s that are not findings: /favicon.ico, which no build has, and the lab\'s own question about the world)');
record.notFound = missing;
end({ kept: `${COPY} and its dist/ are left as they are` });
