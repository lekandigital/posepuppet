// Scratch (not collected): the chase camera at the ruins as it is, and with the opt-in swing (?deepCam=swing), on
// the SAME play. What is measured is in _camera.ts. Tidewater 19, 2026-12-23.
//   npx tsx test/arcade/underwater/_swing.ts <route: tour|head|corner|glance|roof|column|pillar|bed|wall> [body: keys|lean|point]
//        [mode: default|swing] [the view: 0 left alone | 1 dragged round and round | late dragged from 20 s to 45 s] [fps] [assist]
//        [--rows] [--json] [--set=DWELL_S=0.2,T90_S=0.5,ROUND_DEG=[30,60,90]  (a trial of other figures for the swing)]
import { cameraRun, CLOSE_M, BACK_M } from './_camera';
import { DEEP_SWING } from '../../../src/arcade/underwater/camera';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--')), rows = process.argv.includes('--rows'), json = process.argv.includes('--json');
const setArg = process.argv.find((x) => x.startsWith('--set='));
if (setArg) for (const kv of setArg.slice(6).split(/,(?=[A-Z0-9_]+=)/)) { const [k, v] = kv.split('='); (DEEP_SWING as unknown as Record<string, unknown>)[k!] = JSON.parse(v!); }
const routeArg = args[0] || 'tour', body = args[1] || 'keys', mode = (args[2] || 'default') as 'default' | 'swing', viewArg = (args[3] || '0') as '0' | '1' | 'late', fps = Number(args[4] || 60);
const res = await cameraRun({ route: routeArg, body, mode, view: viewArg, fps, assist: args[5], rows });
const assist = res.assist;
const M = { nearestAt: res.nearestAt, maxRateAt: res.maxRateAt, nearest: res.nearestM ?? Infinity };
const out = res.rowsOut;
const f2 = (v: number): string => (Number.isFinite(v) ? v.toFixed(2) : '—');
if (json) { const { rowsOut: _r, ...rest } = res; console.log(JSON.stringify({ ...rest, set: setArg ? setArg.slice(6) : '' })); process.exit(0); }
console.log(`# ${res.world}, deep-${routeArg} by ${body}, ${assist}, ${fps} frames a second, the view ${viewArg === '0' ? 'left alone' : viewArg === '1' ? 'dragged round and round' : 'dragged from 20 s to 45 s'}; the camera: ${mode === 'swing' ? 'WITH THE SWING (deepCam=swing)' : 'as it is (default)'}`);
console.log(`  the play ${res.play} (${res.verdict}); the eye's path ${res.path}, ${res.frames} frames`);
console.log(`  the boom allowed under ${CLOSE_M} m (where the eye is then steered): ${res.boomShortS} s in ${res.boomSpells} spell(s), the longest ${res.boomLongestS} s; shortest ${res.boomLeastM ?? '—'} m`);
console.log(`  close framing (the eye under ${CLOSE_M} m from the dolphin's middle): ${res.closeS} s in ${res.spells} spell(s), the longest ${res.longestS} s; nearest ${f2(M.nearest)} m (${M.nearestAt || '—'}); by place: ${Object.entries(res.closeAt).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v} s`).join(', ') || 'none'}`);
console.log(`  clearance: the eye itself ${res.eyeStoneM} m from stone at the least (frames under 0.45: ${res.framesEyeUnder45}); the lens's near plane ${res.nearPlaneM ?? '—'} m (frames in stone: ${res.framesNearInStone})`);
console.log(`  rotation of the picture: the most ${res.turnMaxDegS}°/s (${M.maxRateAt || '—'}); 99th percentile ${res.turnP99DegS}°/s, 99.9th ${res.turnP999DegS}°/s; frames over 120°/s: ${res.framesOver120}, over 240°/s: ${res.framesOver240}`);
console.log(`  visibility: stone on the line from the eye to the dolphin ${res.sightBlockedS} s; the dolphin's middle off the picture ${res.offPictureS} s${viewArg === '0' ? `; the eye round from straight behind: ${res.roundFromBehindMaxDeg}° at the most, over 30° for ${res.roundOver30S} s` : ''}`);
console.log(`  recovery after a close spell (until the eye is ${BACK_M} m off again): ${res.recoverMeanS === null ? '—' : `mean ${res.recoverMeanS} s, the longest ${res.recoverMaxS} s`}`);
if (res.swing) console.log(`  the swing: ${JSON.stringify(res.swing)}${viewArg !== '0' ? `; frames it was in use while the pointer dragged the view: ${res.swingFramesWhileDragged} (at most ${res.swingMostDegWhileDragged}° off, easing away)` : ''}`);
for (const l of out.slice(0, 80)) console.log(l);
