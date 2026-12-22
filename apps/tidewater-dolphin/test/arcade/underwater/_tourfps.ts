// The tours at the page's cadence (not collected by test/arcade.ts; hook.ts asserts on what this exports). On 2026-12-21
// the standing body's tour passed in the page when the box drew sixty frames a second and failed, at the carved head,
// when it drew thirty (frame time p50 33 ms): the policy looks once a frame, so at thirty it steers half as often, and
// the drift during its pause on the basin floor ends somewhere else. Here the same policies are played offline at
// several cadences.
//   npx tsx test/arcade/underwater/_tourfps.ts [body] [assist] [fps, comma separated] [route] [goal: json]
import { makeStage, type Stage } from './_play';
import { playOffline } from '../verb/_loop';
// @ts-expect-error plain JS shared with the playtest harness
import { diverFor, verdict, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';

export interface FpsRun { body: string; assist: string; fps: number; route: string; verdict: string; seconds: number; blocked: { leg: string; x: number; y: number; z: number }[]; stuckS: number; turnedAway: number; pinch: Record<string, number> | null; minStone: number; minBed: number; eyeInStone: number; minEye: number }
export function tourAt(st: Stage, body: string, assist: string, fps: number, route = 'tour', goal: Record<string, unknown> = {}): FpsRun {
  const world = st.world({});
  const r = playOffline({ name: `deep-${route}-${body}`, seconds: 260, flags: `assist=${assist}`, performer: BODIES[body].performer, policy: diverFor(body, { route, seconds: route === 'glance' ? 4 : 6, ...goal }) } as never, { world, fps });
  const m = r.mem as { blocked?: FpsRun['blocked']; stuckS?: number; turnedAway?: number; pinch?: Record<string, number>; minStone?: number; minBodyBed?: number; legs?: { s: number }[] };
  return { body, assist, fps, route, verdict: verdict(r.mem, route, body) as string, seconds: (m.legs ?? []).reduce((a, l) => a + l.s, 0), blocked: m.blocked ?? [], stuckS: m.stuckS ?? 0, turnedAway: m.turnedAway ?? 0, pinch: m.pinch ?? null, minStone: m.minStone ?? 99, minBed: m.minBodyBed ?? 99, eyeInStone: world.cam.eyeInStone, minEye: world.cam.minEyeStone };
}
if (process.argv[1] && process.argv[1].endsWith('_tourfps.ts')) {
  const st = await makeStage();
  const bodies = (process.argv[2] ?? 'lean').split(','), assists = (process.argv[3] ?? 'full').split(','), fpss = (process.argv[4] ?? '60,30').split(',').map(Number), route = process.argv[5] ?? 'tour';
  console.log(`# ${st.w.name}`);
  for (const body of bodies) for (const assist of assists) for (const fps of fpss) {
    const r = tourAt(st, body, assist, fps, route, process.argv[6] ? JSON.parse(process.argv[6]) : {});
    console.log(`${body.padEnd(5)} ${assist.padEnd(8)} ${String(fps).padStart(2)} fps: ${r.verdict.slice(0, 150)}${r.blocked.length ? ` · given up at ${r.blocked.map((b) => `(${b.x}, ${b.y}, ${b.z})`).join(' ')}` : ''} · held up ${r.stuckS.toFixed(1)} s, turned away ${r.turnedAway}× · pinch ${JSON.stringify(r.pinch)} · eye in stone ${r.eyeInStone}`);
  }
}
