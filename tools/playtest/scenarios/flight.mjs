// Flight: the three seaplanes by body (04 Seaplanes' sorties and laps) and by mouse and keys
// (18 Flight's War Thunder-style controls: its own script, wt-fly.mjs, piece by piece).
// 18's script is a conventional-control harness of its own (real key events, the mouse through the
// page's ?flyHarness hook); the lab runs it as it is and reads its result.json.
import { score } from './_lib.mjs';
const PLANES = ['m33', 's6b', 'mc72'];
const wt = (id, plane, preset, piece, extra = []) => ({ id, script: 'policies/wt-fly.mjs', says: `18's ${piece}, ${preset}`, args: ({ dir, url }) => [dir, url || 'http://127.0.0.1:5318', plane, preset, piece, ...extra] });
export default {
  name: 'flight', title: 'Flight',
  asks: 'The three seaplanes: a whole sortie by body as a regular, a newcomer and an erratic pilot, a lap of the course; and by mouse and keys in Arcade and Realistic: off the water, a turn, back onto it with an arrival 04 does not call hard, a stall, a dive past the limit.',
  steps: [
    // by body (04): the sortie as three kinds of pilot, in each aircraft
    ...PLANES.map((p) => ({ id: `sortie-${p}`, policy: 'fly-sortie', seconds: 700, env: { FLY_PLANE: p, FLY_PERSONA: 'regular' }, says: '04\'s regular' })),
    { id: 'sortie-m33-newcomer', policy: 'fly-sortie', seconds: 700, env: { FLY_PLANE: 'm33', FLY_PERSONA: 'newcomer' }, says: '04\'s newcomer' },
    { id: 'sortie-m33-erratic', policy: 'fly-sortie', seconds: 700, env: { FLY_PLANE: 'm33', FLY_PERSONA: 'erratic' }, says: '04\'s erratic' },
    { id: 'lap-s6b', policy: 'fly-lap', seconds: 700, env: { FLY_PLANE: 's6b' }, says: '04\'s lap' },
    // the lab's bodies under 04's regular pilot: does a lazy or a seated pilot still get home?
    { id: 'sortie-m33-lazy', policy: 'fly-sortie', persona: 'lazy:always', seconds: 700, env: { FLY_PLANE: 'm33', FLY_PERSONA: 'regular' } },
    { id: 'sortie-m33-seated', policy: 'fly-sortie', persona: 'seated', seconds: 700, env: { FLY_PLANE: 'm33', FLY_PERSONA: 'regular' } },
    // by mouse and keys (18)
    wt('wt-smoke-m33-arcade', 'm33', 'arcade', 'smoke'),
    wt('wt-smoke-m33-realistic', 'm33', 'realistic', 'smoke'),
    wt('wt-smoke-s6b-arcade', 's6b', 'arcade', 'smoke'),
    wt('wt-smoke-mc72-realistic', 'mc72', 'realistic', 'smoke'),
    wt('wt-sortie-m33-arcade', 'm33', 'arcade', 'sortie'),
    wt('wt-stall-m33-realistic', 'm33', 'realistic', 'stall'),
    wt('wt-stall-m33-arcade', 'm33', 'arcade', 'stall'),
    wt('wt-dive-m33-realistic', 'm33', 'realistic', 'dive'),
    wt('wt-direct-m33', 'm33', 'arcade', 'smoke', ['--profile=direct']),
    wt('wt-sheet', 'm33', 'arcade', 'sheet'),
  ],
  columns: [
    { title: 'Seconds', value: (run) => run.seconds ?? score(run, 'sortie (s)') ?? null },
    { title: 'Arrival m/s', value: (run) => (run.arrival ? run.arrival.sinkMs : null) },
    { title: 'Hard arrival', value: (run) => (run.arrival ? (run.arrival.hard ? 'YES' : 'no') : null) },
    { title: 'Mishaps', value: (run, lab) => (run.mishaps !== undefined ? run.mishaps : lab ? lab.crafts.mishaps : null) },
    { title: 'Top km/h', value: (run) => (run.flown ? run.flown.topKmh : null) },
    { title: 'g max', value: (run) => (run.flown ? run.flown.gMax : null) },
    { title: 'Stall', value: (run) => (run.stall ? `wing dropped ${run.stall.wingDropped}, recovered ${run.stall.recovered}, as expected ${run.stall.asExpected}` : null) },
    { title: 'Dive', value: (run) => (run.dive ? `top ${run.dive.topKmh} km/h, fluttered ${run.dive.fluttered}, broke up ${run.dive.brokeUp}` : null) },
  ],
  checks: ({ runs }) => {
    const body = runs.filter((x) => x.run && x.step.policy), keys = runs.filter((x) => x.run && x.step.script);
    const out = [];
    out.push({ ok: body.length ? body.every((x) => x.passed === true) : null, text: body.length ? `by body: ${body.filter((x) => x.passed === true).length} of ${body.length} flights passed their policy's verdict` : 'by body: 04 Seaplanes\' policies are not in this tree' });
    out.push({ ok: keys.length ? keys.every((x) => x.passed === true) : null, text: keys.length ? `by mouse and keys: ${keys.filter((x) => x.passed === true).length} of ${keys.length} pieces passed` : 'by mouse and keys: 18 Flight\'s script is not in this tree' });
    // "no mishap" is not "a clean alighting" (18's own lesson of 2026-12-09): read the arrival itself
    const arr = keys.filter((x) => x.run.arrival);
    if (arr.length) out.push({ ok: arr.every((x) => !x.run.arrival.hard), text: `every arrival on the water was one 04 does not call hard (${arr.map((x) => `${x.run.arrival.sinkMs} m/s`).join(', ')})` });
    const st = keys.filter((x) => x.run.stall);
    if (st.length) out.push({ ok: st.every((x) => x.run.stall.asExpected), text: 'the stall: a wing drops in Realistic and not in Arcade, and the Instructor recovers her' });
    return out;
  },
  notes: ['Nothing here is a measurement against War Thunder (18 measured none), and none of it says how the controls feel in the hand.', '18\'s script launches its own browser through the harness (it takes a play slot like any run) and is not played as a persona.'],
};
