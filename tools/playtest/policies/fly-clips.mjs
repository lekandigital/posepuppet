// fly-clips.mjs — one short clip of a captured sortie: at the float as her engine starts and she is
// cast off, on the step and lifting off, a turn (or the first pylon, on a lap), the alighting, and
// stepping off at the float again. (04 Seaplanes. The harness's own "highlights" are chosen by how
// near the dolphin swims to the sea bed, which finds the swim out to the float and none of the flying.)
//
//   node tools/playtest/policies/fly-clips.mjs <captured run folder> [out.mp4]
//
// The moments are read from the run's own report (the policy's log, by its words), cut from
// video.mp4 with ffmpeg at 640 × 360 and joined. About thirty seconds, two to three megabytes: small
// enough for a record folder. The whole video stays where it is. CPU only.
import { readFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const dir = resolve(process.argv[2] ?? '.');
const out = resolve(process.argv[3] ?? join(dir, 'clip.mp4'));
const video = join(dir, 'video.mp4');
if (!existsSync(video)) { console.error(`no video.mp4 in ${dir}`); process.exit(1); }
const report = readFileSync(join(dir, 'report.md'), 'utf8');
// "- 64.4 s — off the water after …"
const notes = [...report.matchAll(/^- ([0-9.]+) s — (.*)$/gm)].map((m) => ({ t: Number(m[1]), note: m[2] }));
const at = (re) => notes.find((n) => re.test(n.note))?.t;
const want = [
  ['at the float: the engine starts and she is cast off', at(/engine running/), -2, 7],
  ['on the step, and off the water', at(/off the water/), -7, 9],
  ['round the first pylon', at(/across the start line/), 9, 9],
  ['turning back', at(/turning back/), 3, 6],
  ['alighting', at(/alighted/), -6, 9],
  ['stepping off at the float', at(/stepped off/), -5, 5],
].filter(([, t]) => t !== undefined);
if (!want.length) { console.error('no moment of a sortie found in the report'); process.exit(1); }
const tmp = join(dir, '.clips');
rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
const parts = [];
want.forEach(([what, t, lead, len], i) => {
  const start = Math.max(0, t + lead), part = join(tmp, `${i}.mp4`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', start.toFixed(2), '-t', String(len), '-i', video, '-vf', 'scale=640:360', '-r', '30', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30', '-pix_fmt', 'yuv420p', part], { stdio: 'inherit' });
  parts.push(part);
  console.log(`  ${start.toFixed(1)} s for ${len} s: ${what}`);
});
writeFileSync(join(tmp, 'list.txt'), parts.map((p) => `file '${p}'`).join('\n') + '\n');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(tmp, 'list.txt'), '-c', 'copy', out], { stdio: 'inherit' });
rmSync(tmp, { recursive: true, force: true });
console.log(`wrote ${out}`);
