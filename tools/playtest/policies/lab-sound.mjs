// lab-sound — is the sound engine really running, on time, and does it follow the dolphin through the
// surface? (09 Playtest Lab, 2026-12-20; needs 06 Sound's probe, ?soundProbe: the whole engine running in
// a context of its own with its output shut, so automation can read what WOULD play. On a build
// without it the verdict is SKIP. Without the probe, ?noAudio removes the engine entirely, and a
// run that hears nothing because nothing is there must not be called a pass.)
//
// The play is Keel's Breach (tw-breach.mjs, read at load and not changed): the dolphin dives and
// leaps, three rounds, so it is well under water and then in the air. Required of the run, from the
// engine and the game themselves: the engine says it is running, started sounds, and no audio file
// was missing (sound-running); it was in its underwater state while the dolphin was down and out
// of it while the dolphin was in the air (sound-under); and a leap really happened (breach).
// Read back besides: each sound the engine reports (its driver's `heard`), and how late each was
// against the event that asked for it.
// The first version of this policy (run focus-sound-02, 2026-12-20) only dived, by keys, and asked
// that the engine "came out of" its underwater state: the dolphin never left the water, so the
// requirement could not be met and the run was a FALSE SUCCESS of the lab's own making.
// NOT covered, and said so: mute. Under ?noAudio the host's M key does nothing and the engine's
// state has no "muted" field (asked of 06 in COORDINATION/REQUESTS.md). Whether it SOUNDS right is
// for a person, on 06's listening page.
import breach from './tw-breach.mjs';

export default {
  ...breach,
  name: 'lab-sound',
  describe: `${breach.describe} With the sound engine probed: is it running, what did it start and how late, and does its underwater state follow the dolphin through the surface?`,
  persona: breach.persona ?? 'regular',
  flags: [typeof breach.flags === 'string' ? breach.flags : '', 'soundProbe'].filter(Boolean).join('&'),
  state: [...new Set([...(breach.state ?? []), 'audio'])],
  requires: ['sound-running', 'sound-under', 'breach'],
  collect: [{
    name: 'heard',
    count: function () { const S = window.__TW_SOUND; return S && S.driver && S.driver.heard ? S.driver.heard.length : 0; },
    part: function (from, n) { return window.__TW_SOUND.driver.heard.slice(from, from + n); },
    meta: function () { const S = window.__TW_SOUND; return S ? { state: S.state ? S.state() : null } : null; },
  }],
  score(x) {
    const A = [...x.samples].reverse().find((q) => q.s && q.s.arcade && q.s.arcade.audio);
    if (!A) return { verdict: 'SKIP: this build has no sound engine that can be probed (06 Sound\'s ?soundProbe): nothing was heard because nothing is there, which is not a pass' };
    const own = breach.score ? breach.score(x) : {};
    const a = A.s.arcade.audio, heard = x.collected && x.collected.heard ? x.collected.heard.rows : [];
    const late = heard.map((h) => h.lateMs).filter((v) => Number.isFinite(v)).sort((p, q) => p - q);
    const pct = (p) => (late.length ? +late[Math.min(late.length - 1, Math.floor(p * late.length))].toFixed(1) : null);
    const ids = {}; for (const h of heard) ids[h.id] = (ids[h.id] ?? 0) + 1;
    const played = typeof own.verdict === 'string' ? own.verdict : 'the play gave no verdict';
    const ok = a.phase === 'running' && heard.length > 0 && /^PASS/.test(played);
    return { ...own, engine: `phase ${a.phase}${a.why ? ` (${a.why})` : ''}; ${a.events} events, ${a.started} sounds started, ${a.sources} sources at the end`,
      'sounds the engine reports (its last 400)': Object.entries(ids).sort((p, q) => q[1] - p[1]).slice(0, 16).map(([k, v]) => `${k} ×${v}`).join(', ') || 'none',
      'how late each was (ms)': late.length ? `median ${pct(0.5)}, 95th ${pct(0.95)}, latest ${+late.at(-1).toFixed(1)} over ${late.length}` : 'nothing to time', mute: 'NOT covered: no muted state to read under ?noAudio (asked of 06)',
      'the play': played,
      verdict: ok ? 'PASS: the engine ran and reported sounds through three rounds of Breach' : `FAIL: ${a.phase !== 'running' ? `the engine is "${a.phase}"` : !heard.length ? 'the engine reported no sound at all (a silent driver)' : `the play itself did not pass (${played.slice(0, 60)})`}` };
  },
};
