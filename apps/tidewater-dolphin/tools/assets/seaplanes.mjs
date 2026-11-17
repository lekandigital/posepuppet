#!/usr/bin/env node
// Bring the three Schneider Trophy seaplanes into the app from the flight-playground demo,
// UNCHANGED: the GLBs are copied byte for byte and their SHA-256 recorded.
//
//   node tools/assets/seaplanes.mjs [/path/to/flight-playground]
//
// Source: https://github.com/lekandigital/flight-playground, dist/models. These are the demo's own
// ("ChatGPT") versions of the three aircraft: the entries s6b, mc72 and m33 of `chatgptPlanes` in its
// src/main.js, prepared by `prepareSeaplane` (src/aircraft-rigs.js) and `repairMaterials`
// (src/rig-tools.js). What the demo does to them at run time is reproduced in
// src/arcade/world/Seaplane.js and EngineModel.js; nothing here is taken from its separate Lab
// versions (src/lab, dist/lab), and the demo's repository is only read.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(process.argv[2] ?? `${process.env.HOME}/Downloads/flight-playground`);
const OUT = resolve(HERE, '../../public/models/arcade');
mkdirSync(OUT, { recursive: true });
const PLANES = {
  m33: { file: 'fg-macchi-m33-70f57d9d.glb', name: 'Macchi M.33' },
  s6b: { file: 'man-supermarine-s-6b-366f4f6d.glb', name: 'Supermarine S.6B' },
  mc72: { file: 'man-macchi-castoldi-mc72-6fa2f786.glb', name: 'Macchi Castoldi M.C.72' },
};
let commit = null;
try { commit = execFileSync('git', ['-C', SRC, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { /* not a checkout */ }
const manifest = {
  source: 'https://github.com/lekandigital/flight-playground', commit, path: 'dist/models',
  version: 'the demo\'s own ("ChatGPT") versions: prepareSeaplane + repairMaterials, not the Lab versions',
  notice: 'Asset ownership and original terms remain with their respective rights holders (the demo\'s README). The three are conversions of FlightGear aircraft; FlightGear aircraft are normally GPL-2.0-or-later, and the demo\'s AIRCRAFT-NOTICE.md does not list these three. Licence to be confirmed before any public release.',
  models: {},
};
for (const [id, p] of Object.entries(PLANES)) {
  const glb = resolve(SRC, 'dist/models', p.file);
  if (!existsSync(glb)) throw new Error('missing ' + glb);
  copyFileSync(glb, resolve(OUT, id + '.glb'));
  const bytes = readFileSync(glb);
  manifest.models[id] = { file: id + '.glb', name: p.name, from: 'dist/models/' + p.file, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  console.log(id, p.name, bytes.length, 'bytes', manifest.models[id].sha256.slice(0, 16));
}
writeFileSync(resolve(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
