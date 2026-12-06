#!/usr/bin/env node
// Everything the game loads is a local file inside this worktree.
//
// Fails if anything under the app's public folders (or a build, if one exists) is a link that
// leaves the worktree or resolves to /Volumes/ or another network path; if the worktree itself is
// on a network filesystem; or if a file the game serves or its source names such a path. The
// finished game depends on no server, and no measurement may be taken on files read over a network.
//
//   node tools/arcade/check-local-assets.mjs [--root=<worktree>]
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = process.argv.find((a) => a.startsWith('--root='));
const ROOT = realpathSync(arg ? arg.slice(7) : resolve(dirname(fileURLToPath(import.meta.url)), '..', '..'));
const APP = join(ROOT, 'apps/tidewater-dolphin');
const NETWORK_PATH = /^(\/Volumes\/|\/net\/|\/Network\/|\/private\/var\/automount\/)/;
const NETWORK_FS = /^(smbfs|nfs|afpfs|webdav|ftp|osxfuse|macfuse|fuse|cifs|sshfs)/i;
const NAMED = /(\/Volumes\/[A-Za-z0-9]|\b(?:smb|afp|nfs|sftp|ssh):\/\/|file:\/\/\/(?:Volumes|net|Network)\/)/;
const TEXT = new Set(['.json', '.html', '.htm', '.css', '.js', '.mjs', '.ts', '.txt', '.md', '.gltf', '.xml', '.svg', '.wgsl']);
const problems = [];
let files = 0, links = 0;

function fsType(path) {
  try {
    if (process.platform === 'darwin') {
      const mount = execFileSync('df', ['-P', path], { encoding: 'utf8' }).trim().split('\n').pop().split(/\s+/).pop();
      const line = execFileSync('mount', { encoding: 'utf8' }).split('\n').find((l) => l.includes(` on ${mount} (`));
      return line ? line.slice(line.indexOf('(') + 1).split(',')[0] : '';
    }
    return execFileSync('stat', ['-f', '-c', '%T', path], { encoding: 'utf8' }).trim();
  } catch { return ''; }
}

function walk(dir, { text = true } = {}) {
  if (!existsSync(dir)) return;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.name === 'node_modules' || e.name === '.vite' || e.name === '.git') continue;
    const st = lstatSync(p);
    if (st.isSymbolicLink()) {
      links++;
      let real = '';
      try { real = realpathSync(p); } catch { problems.push(`${relative(ROOT, p)}: a link to nothing`); continue; }
      if (NETWORK_PATH.test(real)) problems.push(`${relative(ROOT, p)}: resolves to ${real} (a network or external path)`);
      else if (!real.startsWith(ROOT + '/')) problems.push(`${relative(ROOT, p)}: a link out of the worktree (${real}); runtime assets are files inside it`);
      continue;
    }
    if (st.isDirectory()) { walk(p, { text }); continue; }
    files++;
    if (text && TEXT.has(extname(e.name).toLowerCase()) && st.size < 4e6) {
      const m = NAMED.exec(readFileSync(p, 'utf8'));
      if (m) problems.push(`${relative(ROOT, p)}: names a network or external path ("${m[0]}")`);
    }
  }
}

if (NETWORK_PATH.test(ROOT)) problems.push(`the worktree itself is at ${ROOT}`);
const t = fsType(ROOT);
if (NETWORK_FS.test(t)) problems.push(`the worktree is on a ${t} filesystem; the game runs from the internal disk`);
const roots = [join(APP, 'public'), join(APP, 'vendor/tidewater/public'), join(APP, 'dist')];
for (const r of roots) walk(r);
walk(join(APP, 'src')); // source that would fetch from such a path at run time
for (const f of ['index.html', 'vite.config.js']) {
  const p = join(APP, f);
  if (existsSync(p)) { const m = NAMED.exec(readFileSync(p, 'utf8')); if (m) problems.push(`apps/tidewater-dolphin/${f}: names a network or external path ("${m[0]}")`); }
}
// the pose models are served from another checkout's public/ in development: that must be local too
const pose = process.env.POSEPUPPET_PUBLIC;
if (pose && existsSync(pose)) {
  const real = realpathSync(pose);
  if (NETWORK_PATH.test(real) || NETWORK_FS.test(fsType(real))) problems.push(`POSEPUPPET_PUBLIC=${pose} is on a network path`);
}

if (problems.length) {
  console.log(`FAIL local assets: ${problems.length} problem(s)`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}
console.log(`ok   local assets: ${files} files under public/, src/${existsSync(join(APP, 'dist')) ? ' and dist/' : ''} are local files in this worktree (${links} links checked; filesystem ${t || 'unknown'})`);
