// lab-sound — is the sound engine really running and on time, and does its underwater state follow what it
// listens from? (09 Playtest Lab; fourth version, 2026-12-21; needs 06 Sound's probe, ?soundProbe: the whole
// engine running in a context of its own with its output shut. On a build without it the verdict is
// SKIP: a run that hears nothing because nothing is there is never a pass.)
//
// The play is Keel's Breach (tw-breach.mjs, read at load and not changed): the dolphin dives and leaps,
// so it is well under water and then in the air.
//
// THE UNDERWATER QUESTION, replayed (Lekan, 2026-12-21: "distinguish a bad threshold or camera submersion
// from an audio fault"). On 2026-12-20 the lab found the engine's underwater state still on for 19 % of the
// frames with the DOLPHIN in the air, and failed it by a limit of its own. But 06's engine listens from
// the CAMERA (its listener is "where the seam says": the game's camera and the game's own word on whether
// that is under water). So this version records, thirty times a second and from the page itself:
//   the swimmer   the dolphin's height, and whether it is in the air
//   the camera    its height
//   the listener  what the game told the sound: under water or not, and how deep (the probe's own tape,
//                 twenty times a second, set on the run's clock by the probe's events on the bus)
//   the mixer     the engine's underwater state (0 to 1) and the real gain of its underwater bus
// and answers three questions separately:
//   1. Does the MIXER follow the LISTENER? After each change of the listener, how long until the mixer has
//      crossed half way. An audio fault is the mixer not following (the lab's proposed limit: 0.4 s; the
//      mixer's own time constant is 0.06 s). THIS is what is judged.
//   2. Was the camera still under water while the dolphin was in the air? Reported as camera submersion:
//      a question for whoever owns the camera, not an audio fault.
//   3. What did the old check measure? The dolphin in the air with the mixer under: reported, with how
//      much of it questions 1 and 2 explain. Not judged: comparing the sound with the swimmer was the
//      lab's mistake.
// Required besides, from the engine and the game: running, sounds started, no audio file missing
// (sound-running), and a real leap (breach).
// NOT covered here: mute (lab-mute.mjs, which needs the sound really on) and how it SOUNDS (a person).
import breach from './tw-breach.mjs';

const wrap = (inner) => new Function(`return function (s, t, mem, goal) {
  const out = (${inner.toString()})(s, t, mem, goal);
  const S = window.__TW_SOUND, core = S && S.driver ? S.driver.core : null, cam = window.__app && window.__app.camera;
  if (!mem.snd) mem.snd = [];
  if (mem.snd.length < 9000) mem.snd.push([+t.toFixed(3), +s.y.toFixed(2), s.phase === 'air' ? 1 : 0, cam && cam.position ? +cam.position.y.toFixed(2) : null,
    core ? +Number(core.underwater).toFixed(2) : null, core && core.under && core.under.gain ? +core.under.gain.value.toFixed(3) : null]);
  return out;
}`)();

/** How long after each change of the listener (in or out of the water) the mixer was half way across.
 *  L: the listener's tape [{ t, u }] on the run's clock; rows: the policy's looks at the mixer [{ t, mix }].
 *  A change is judged only if the looks go on for half a second after it (the tape runs on after the policy has
 *  ended: on 2026-12-21 a wave uncovered the camera a second after the last look, and the lab called that "never
 *  followed"). A change that reverses within half a second before the mixer is across is a blip, not judged. */
export function mixerLags(L, rows) {
  const lags = []; let unjudged = 0, blips = 0;
  const lastLook = rows.length ? rows.at(-1).t : -Infinity;
  for (let i = 1; i < L.length; i++) {
    if (L[i].u === L[i - 1].u) continue;
    const t0 = L[i].t;
    if (lastLook < t0 + 0.5) { unjudged++; continue; }
    const hit = rows.find((q) => q.t >= t0 - 0.06 && q.mix === L[i].u), next = L.slice(i + 1).find((f) => f.u !== L[i].u);
    if (hit && (!next || hit.t <= next.t)) lags.push(Math.max(0, hit.t - t0));
    else if (!next || next.t - t0 > 0.5) lags.push(Infinity);
    else blips++;
  }
  return { lags, unjudged, blips };
}

export default {
  ...breach,
  name: 'lab-sound',
  describe: `${breach.describe} With the sound engine probed: is it running, what did it start and how late, and does its underwater state follow the camera it listens from?`,
  persona: breach.persona ?? 'regular',
  flags: [typeof breach.flags === 'string' ? breach.flags : '', 'soundProbe'].filter(Boolean).join('&'),
  state: [...new Set([...(breach.state ?? []), 'audio'])],
  requires: ['sound-running', 'breach'],
  policy: wrap(breach.policy),
  collect: [
    { name: 'heard', count: function () { const S = window.__TW_SOUND; return S && S.driver && S.driver.heard ? S.driver.heard.length : 0; }, part: function (from, n) { return window.__TW_SOUND.driver.heard.slice(from, from + n); } },
    // the probe's tape of the listener: [tape seconds, height, under water?, depth], twenty a second, in five-second chunks
    { name: 'listener', count: function () { const S = window.__TW_SOUND; return S && S.record ? S.record().reduce((n, c) => n + (c.frames ? c.frames.length : 0), 0) : 0; },
      part: function (from, n) { return window.__TW_SOUND.record().flatMap((c) => (c.frames || []).map((f) => [f.t, f.listener ? f.listener.y : null, f.listener && f.listener.underwater ? 1 : 0, f.listener ? f.listener.depth : null, f.paused ? 1 : 0])).slice(from, from + n); } },
  ],
  score(x) {
    const A = [...x.samples].reverse().find((q) => q.s && q.s.arcade && q.s.arcade.audio);
    if (!A) return { verdict: 'SKIP: this build has no sound engine that can be probed (06 Sound\'s ?soundProbe): nothing was heard because nothing is there, which is not a pass' };
    const own = breach.score ? breach.score(x) : {};
    const a = A.s.arcade.audio, heard = x.collected && x.collected.heard ? x.collected.heard.rows : [];
    const late = heard.map((h) => h.lateMs).filter((v) => Number.isFinite(v)).sort((p, q) => p - q);
    const pct = (p) => (late.length ? +late[Math.min(late.length - 1, Math.floor(p * late.length))].toFixed(1) : null);
    const ids = {}; for (const h of heard) ids[h.id] = (ids[h.id] ?? 0) + 1;
    const played = typeof own.verdict === 'string' ? own.verdict : 'the play gave no verdict';
    // ---- the listener's tape, set on the run's clock: an audio:tape event says "the tape has reached `to` seconds"
    // at a moment the harness stamped on the run's clock, so tape second 0 is at (that moment - to)
    const T = (x.mem.snd ?? []).filter((r) => r[4] !== null), tape = x.collected && x.collected.listener ? x.collected.listener.rows : [];
    const marks = x.events.filter((e) => e.type === 'audio:tape' && e.d && Number.isFinite(e.d.to)).map((e) => e.t / 1000 - e.d.to).sort((p, q) => p - q);
    const zero = marks.length ? marks[Math.floor(marks.length / 2)] : null; // run-clock time of tape second 0
    const r1 = (v, d = 2) => (Number.isFinite(v) ? +v.toFixed(d) : null);
    let under = null;
    if (T.length > 60 && tape.length > 20 && zero !== null) {
      const L = tape.map((f) => ({ t: f[0] + zero, y: f[1], u: f[2], depth: f[3] }));
      const at = (t) => { let lo = 0, hi = L.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (L[m].t <= t) lo = m; else hi = m - 1; } return L[lo]; };
      const rows = T.filter((r) => r[0] >= L[0].t && r[0] <= L.at(-1).t).map((r) => ({ t: r[0], dy: r[1], air: r[2], camY: r[3], mix: r[4] >= 0.5 ? 1 : 0, mixV: r[4], gain: r[5], lis: at(r[0]).u }));
      // 1. the mixer after each change of the listener
      const { lags, unjudged, blips } = mixerLags(L, rows);
      const air = rows.filter((q) => q.air), down = rows.filter((q) => q.dy <= -1);
      const share = (list, f) => (list.length ? Math.round((100 * list.filter(f).length) / list.length) : null);
      const camUnderInAir = air.filter((q) => q.lis);
      under = { rows: rows.length, tapeFrames: L.length, changes: lags.length, changesAfterTheLooksEnded: unjudged, blips, lagMedianS: lags.length ? r1([...lags].sort((p, q) => p - q)[Math.floor(lags.length / 2)]) : null, lagMaxS: lags.length ? (Math.max(...lags) === Infinity ? 'never followed' : r1(Math.max(...lags))) : null,
        disagreePct: share(rows, (q) => q.mix !== q.lis), airRows: air.length, listenerUnderInAirPct: share(air, (q) => q.lis), mixerUnderInAirPct: share(air, (q) => q.mix), mixerUnderInAirListenerOutPct: share(air, (q) => q.mix && !q.lis),
        cameraWhileListenerUnderInAirM: camUnderInAir.length ? [r1(Math.min(...camUnderInAir.map((q) => q.camY))), r1(Math.max(...camUnderInAir.map((q) => q.camY)))] : null, swimmerThenM: camUnderInAir.length ? [r1(Math.min(...camUnderInAir.map((q) => q.dy))), r1(Math.max(...camUnderInAir.map((q) => q.dy)))] : null,
        mixerUnderWhileDownPct: share(down, (q) => q.mix), gainUnder: r1(Math.max(...rows.map((q) => q.gain ?? 0))), gainOut: r1(Math.min(...rows.map((q) => q.gain ?? 1))) };
    }
    const follows = under && under.changes > 0 && under.lagMaxS !== 'never followed' && under.lagMaxS <= 0.4;
    const lines = under ? {
      '1. the mixer after each change of the listener (JUDGED)': `${under.changes} changes${under.changesAfterTheLooksEnded ? ` (and ${under.changesAfterTheLooksEnded} more after the policy's looks at the mixer had ended: not judged)` : ''}${under.blips ? ` (and ${under.blips} that reversed within half a second before the mixer was across: not judged)` : ''}; the mixer was half way across ${under.lagMedianS} s later at the median, ${under.lagMaxS} s at the most (the lab's limit 0.4 s); the two disagreed at ${under.disagreePct} % of ${under.rows} looks; the underwater bus's own gain went from ${under.gainOut} to ${under.gainUnder}`,
      '2. the camera while the dolphin was in the air (reported: camera submersion)': under.airRows ? `the game told the sound "under water" at ${under.listenerUnderInAirPct} % of the ${under.airRows} looks with the dolphin in the air${under.cameraWhileListenerUnderInAirM ? `: the camera was then at ${under.cameraWhileListenerUnderInAirM[0]} to ${under.cameraWhileListenerUnderInAirM[1]} m and the dolphin at ${under.swimmerThenM[0]} to ${under.swimmerThenM[1]} m` : ''}` : 'the dolphin was never in the air',
      '3. what the check of 2026-12-20 measured (reported: the lab compared the sound with the swimmer)': under.airRows ? `the mixer under at ${under.mixerUnderInAirPct} % of the looks with the dolphin in the air; with the listener already OUT of the water at ${under.mixerUnderInAirListenerOutPct} % (that part is the mixer's own lag; the rest is the camera still being under)` : 'nothing to measure',
    } : { 'the underwater question': `could not be answered: ${T.length} looks at the mixer, ${tape.length} frames of the listener's tape, ${marks.length} marks to set it on the run's clock (the probe keeps its tape in five-second chunks)` };
    const ok = a.phase === 'running' && heard.length > 0 && /^PASS/.test(played);
    return { ...own, engine: `phase ${a.phase}${a.why ? ` (${a.why})` : ''}; ${a.events} events, ${a.started} sounds started, ${a.sources} sources at the end`,
      'sounds the engine reports (its last 400)': Object.entries(ids).sort((p, q) => q[1] - p[1]).slice(0, 16).map(([k, v]) => `${k} ×${v}`).join(', ') || 'none',
      'how late each was (ms)': late.length ? `median ${pct(0.5)}, 95th ${pct(0.95)}, latest ${+late.at(-1).toFixed(1)} over ${late.length}` : 'nothing to time',
      ...lines, under, mute: 'not covered here: lab-mute.mjs (it needs the sound really on)', 'the play': played,
      verdict: !ok ? `FAIL: ${a.phase !== 'running' ? `the engine is "${a.phase}"` : !heard.length ? 'the engine reported no sound at all (a silent driver)' : `the play itself did not pass (${played.slice(0, 60)})`}`
        : !under ? 'SKIP: the engine ran and reported sounds, but the underwater question could not be answered in this run (see "the underwater question"): not a pass of it'
        : follows ? `PASS: the engine ran, reported sounds on time, and its mixer followed the listener through the surface (${under.lagMaxS} s at the most)` : `FAIL: the mixer did not follow the listener through the surface (${under.lagMaxS === 'never followed' ? 'after one change it never followed' : `${under.lagMaxS} s after a change`}): an audio fault, not the camera` };
  },
};
