// Scratch (not collected): when the chase camera's boom is cut short by stone, how much boom is there in OTHER
// directions from the dolphin? For a proposal only: nothing of the camera is changed, and the play is the same
// play (the rig is given exactly what it asked for; the extra questions are put to the same collision and its
// figures put back). Tidewater 19, 2026-12-23.
//   npx tsx test/arcade/underwater/_boomdetour.ts [route: glance|head|tour] [dragged: 0|1] [fps] [assist]
import { makeStage } from './_play';
import { playOffline } from '../verb/_loop';
// @ts-expect-error plain JS shared with the playtest harness
import { diverFor, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';
const st = await makeStage();
const route = process.argv[2] || 'glance', dragged = process.argv[3] === '1', fps = Number(process.argv[4] || 60), assist = process.argv[5] || (route === 'glance' ? 'expert' : 'full');
const goal = route === 'head' ? { again: 2 } : route === 'glance' ? { from: [-6.4, -12.4], aim: [5.02, -1.2] } : {};
const drag = (t: number): [number, number] => [(2 * Math.PI / 5) / fps, 0.9 * Math.cos((2 * Math.PI * t) / 3) / fps];
const world = st.world({});
type V = { x: number; y: number; z: number; set(x: number, y: number, z: number): V; clone(): V };
const cam = world.camera as unknown as { resolve(from: V, to: V): { pos: V; obstructed: boolean }; lastBoom: number; lastEyeClearM: number; stats: { boom: number; eye: number; sight: number; asked: number } };
const orig = cam.resolve.bind(cam);
const SHORT_M = 1.6; // (a boom shorter than this puts the eye within the dolphin's own length of its middle)
const AZ = [0, 30, -30, 60, -60, 90, -90, 135, -135, 180], EL = [null, 25, 45, 65] as (number | null)[];
let frame = 0, askedThisFrame = -1;
const T = { frames: 0, cut: 0, short: 0, shortS: 0, helped: 0, byRaising: 0, bySwinging60: 0, bySwingingAny: 0, none: 0, worstStraight: Infinity, bestWhenShortSum: 0, straightWhenShortSum: 0, spells: 0, longestSpellS: 0, spell: 0, how: {} as Record<string, number> };
cam.resolve = (from: V, to: V) => {
  const r = orig(from, to);
  if (askedThisFrame === frame) return r; // (the rig's second question in a frame is a probe of its own)
  askedThisFrame = frame;
  const keep = { boom: cam.lastBoom, eye: cam.lastEyeClearM, stats: { ...cam.stats } };
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, len = Math.hypot(dx, dy, dz);
  if (len < 2) return r; // (not the chase boom)
  const got = Math.hypot(r.pos.x - from.x, r.pos.y - from.y, r.pos.z - from.z);
  T.frames++;
  if (got < len - 0.05) T.cut++;
  if (got < SHORT_M) {
    T.short++; T.spell++; T.straightWhenShortSum += got; if (got < T.worstStraight) T.worstStraight = got;
    const az0 = Math.atan2(dx, dz), el0 = Math.asin(Math.max(-1, Math.min(1, dy / len)));
    let best = got, bestKey = 'none', up = 0, sw60 = 0, swAny = 0;
    for (const el of EL) for (const az of AZ) {
      if (el === null && az === 0) continue;
      const a = az0 + (az * Math.PI) / 180, e = el === null ? el0 : (el * Math.PI) / 180;
      const q = to.clone().set(from.x + Math.sin(a) * Math.cos(e) * len, from.y + Math.sin(e) * len, from.z + Math.cos(a) * Math.cos(e) * len);
      const rr = orig(from, q);
      const g = Math.hypot(rr.pos.x - from.x, rr.pos.y - from.y, rr.pos.z - from.z);
      if (az === 0 && g > up) up = g;
      if (el === null && Math.abs(az) <= 60 && g > sw60) sw60 = g;
      if (g > swAny) swAny = g;
      if (g > best + 1e-6) { best = g; bestKey = `${el === null ? 'as high as it was' : el + '° up'}, ${az === 0 ? 'straight behind' : Math.abs(az) + '° round'}`; }
    }
    cam.lastBoom = keep.boom; cam.lastEyeClearM = keep.eye; Object.assign(cam.stats, keep.stats);
    T.bestWhenShortSum += best;
    if (best >= SHORT_M) { T.helped++; T.how[bestKey] = (T.how[bestKey] ?? 0) + 1; } else T.none++;
    if (up >= SHORT_M) T.byRaising++;
    if (sw60 >= SHORT_M) T.bySwinging60++;
    if (swAny >= SHORT_M) T.bySwingingAny++;
  } else { if (T.spell > 0) { T.spells++; T.longestSpellS = Math.max(T.longestSpellS, T.spell / fps); } T.spell = 0; }
  return r;
};
const inner = world.onFrame!;
world.onFrame = (c, s, t) => { inner(c, s, t); frame++; };
playOffline({ name: `deep-${route}`, seconds: 170, flags: `assist=${assist}`, performer: BODIES.keys.performer, policy: diverFor('keys', { route, seconds: route === 'glance' ? 4 : 6, ...goal }) } as never, { world, fps, ...(dragged ? { look: drag } : {}) });
if (T.spell > 0) { T.spells++; T.longestSpellS = Math.max(T.longestSpellS, T.spell / fps); }
const pct = (n: number, of: number): string => (of ? `${n} (${Math.round((100 * n) / of)} %)` : '0');
console.log(`# ${st.w.name}, deep-${route} by keys, ${assist}, ${fps} frames a second, the view ${dragged ? 'dragged round and round' : 'left alone'}`);
console.log(`  frames ${T.frames}; the boom cut at all ${pct(T.cut, T.frames)}; cut SHORTER THAN ${SHORT_M} m: ${pct(T.short, T.frames)} = ${(T.short / fps).toFixed(1)} s, in ${T.spells} spell(s), the longest ${T.longestSpellS.toFixed(2)} s; shortest ${Number.isFinite(T.worstStraight) ? T.worstStraight.toFixed(2) : '—'} m; mean ${T.short ? (T.straightWhenShortSum / T.short).toFixed(2) : '—'} m`);
if (T.short) {
  console.log(`  of those frames, another direction from the dolphin has ${SHORT_M} m of boom or more: ${pct(T.helped, T.short)}; none has: ${pct(T.none, T.short)}; the mean of the best ${(T.bestWhenShortSum / T.short).toFixed(2)} m`);
  console.log(`    by raising the eye only (25, 45 or 65 degrees up, straight behind): ${pct(T.byRaising, T.short)}; by swinging it round up to 60 degrees at its own height: ${pct(T.bySwinging60, T.short)}; by any of the forty directions tried: ${pct(T.bySwingingAny, T.short)}`);
  console.log(`    the best direction, by frames: ${Object.entries(T.how).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k}: ${v}`).join(' · ')}`);
}
