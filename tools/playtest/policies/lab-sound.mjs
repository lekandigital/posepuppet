// lab-sound — is the sound engine really running, on time, and does it follow the dolphin under water?
// (09 Playtest Lab, 2026-12-20; needs 06 Sound's probe, ?soundProbe: the whole engine running in a
// context of its own with its output shut, so automation can hear what WOULD play. On a build
// without it the verdict is SKIP. Without the probe, ?noAudio removes the engine entirely, and a
// run that hears nothing because nothing is there must not be called a pass.)
//
// A keyboard player swims (Space), dives (W held) until well under, comes back up (S held), swims on.
// Read from the engine itself: its phase ("running"; "failed" and why), how many sounds it started,
// each sound it reports with how late it was against the event that asked for it (driver.heard),
// whether it went into its underwater state while the dolphin was down and came out again, and
// every audio file the page asked for and did not get.
// NOT covered, and said so: mute. Under ?noAudio the host's M key does nothing and the engine's
// state has no "muted" field (asked of 06 in COORDINATION/REQUESTS.md). Whether it SOUNDS right is
// for a person, on the listening page.
export default {
  name: 'lab-sound',
  describe: 'Swim, dive until well under water, come back up and swim on, by keys, with the sound engine probed.',
  seconds: 60,
  persona: 'keyboard',
  flags: 'soundProbe',
  state: ['audio'],
  requires: ['sound-running', 'sound-under'],
  collect: [{
    name: 'heard',
    count: function () { const S = window.__TW_SOUND; return S && S.driver && S.driver.heard ? S.driver.heard.length : 0; },
    part: function (from, n) { return window.__TW_SOUND.driver.heard.slice(from, from + n); },
    meta: function () { const S = window.__TW_SOUND; return S ? { state: S.state ? S.state() : null } : null; },
  }],
  policy: function (s, t, mem) {
    const A = s.arcade && s.arcade.audio;
    if (mem.t0 === undefined) { mem.t0 = t; mem.had = !!A; mem.deepest = 0; mem.under = 0; }
    if (!A && t - mem.t0 > 6) return { tag: 'no sound engine to probe in this build', done: true };
    const depth = -s.y; mem.deepest = Math.max(mem.deepest, depth); if (A && A.under) mem.under++;
    const el = t - mem.t0;
    if (el < 8) return { tag: 'swimming', keys: ['Space'] };
    if (el < 16) return { tag: 'diving', keys: ['Space', 'KeyW'] };
    if (el < 28) return { tag: 'climbing', keys: ['Space', 'KeyS'] };
    if (el < 36) return { tag: 'swimming on', keys: ['Space'] };
    return { tag: 'done', keys: [], done: true, note: `deepest ${mem.deepest.toFixed(1)} m; the engine was "under" for ${mem.under} steps` };
  },
  score({ mem, collected, samples }) {
    const A = [...samples].reverse().find((x) => x.s && x.s.arcade && x.s.arcade.audio);
    if (!A) return { verdict: 'SKIP: this build has no sound engine that can be probed (06 Sound\'s ?soundProbe): nothing was heard because nothing is there, which is not a pass' };
    const a = A.s.arcade.audio, heard = collected && collected.heard ? collected.heard.rows : [];
    const late = heard.map((h) => h.lateMs).filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
    const pct = (p) => (late.length ? late[Math.min(late.length - 1, Math.floor(p * late.length))] : null);
    const ids = {}; for (const h of heard) ids[h.id] = (ids[h.id] ?? 0) + 1;
    const ok = a.phase === 'running' && heard.length > 0 && mem.deepest > 2;
    return { engine: `phase ${a.phase}${a.why ? ` (${a.why})` : ''}; ${a.events} events, ${a.started} sounds started, ${a.sources} sources now`, 'sounds heard (the last 400)': Object.entries(ids).sort((x, y) => y[1] - x[1]).slice(0, 14).map(([k, v]) => `${k} ×${v}`).join(', ') || 'none',
      'how late each was (ms)': late.length ? `median ${pct(0.5)}, 95th ${pct(0.95)}, latest ${late.at(-1)} over ${late.length}` : 'nothing to time', 'deepest (m)': +mem.deepest.toFixed(1), mute: 'NOT covered: no muted state to read under ?noAudio (asked of 06)',
      verdict: ok ? 'PASS: the engine ran and played sounds through a dive and back' : `FAIL: ${a.phase !== 'running' ? `the engine is "${a.phase}"` : !heard.length ? 'the engine reported no sound at all (a silent driver)' : 'the dolphin did not get under water'}` };
  },
};
