// Play the Breach game three rounds through the game's own interface state: wait for the standing
// start, start the game (one press of B, the Breach key), then do what each phase's cue asks —
// find a rhythm, sprint and dive, climb, and kick to go again.
export default {
  name: 'tw-breach',
  describe: 'Three rounds of the Breach game: rhythm, sprint and dive, climb and jump, kick to go again.',
  seconds: 150,
  policy: function (s, t, mem) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    if (mem.rounds === undefined) { mem.rounds = []; mem.lastPhase = 'idle'; }
    if (s.body && s.body.source !== 'none' && !s.body.calibrated) return { tag: 'standing start' };
    const b = s.arcade ? s.arcade.breach : null;
    if (!b) return { tag: 'no arcade layer', done: true };
    if (b.phase === 'idle') {
      if (mem.rounds.length >= 3) return { tag: 'done', done: true };
      // press B (the Breach button's key) once, as a player would with a hand; then wait for the game
      if (mem.pressedAt === undefined || t > mem.pressedAt + 3) { mem.pressedAt = t; return { tag: 'press B to start Breach', key: 'KeyB' }; }
      return { tag: 'waiting for the game to start' };
    }
    if (b.phase === 'result' && mem.lastPhase !== 'result') { mem.rounds.push(b.result); mem.resultAt = t; }
    mem.lastPhase = b.phase;
    const depth = -s.y;
    const level = clamp((0 - s.pitch) * 25, -8, 10);
    // when the game says the water is too shallow, follow its deep-water mark (as a player would follow it on screen)
    let steer = 0;
    const mk = s.arcade.mark;
    if (b.shallow && mk) { let e = Math.atan2(mk.x - s.x, mk.z - s.z) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); steer = clamp((s.steer ?? 1) * e * 20, -12, 12); mem.followed = (mem.followed || 0) + 1; }
    if (b.phase === 'rhythm') return { tag: b.shallow ? 'rhythm: heading for deep water' : 'rhythm', pose: { leanX: steer, leanY: level }, kick: { hz: 1.2, amp: 0.25 } };
    if (b.phase === 'sprint') {
      if (b.shallow) return { tag: 'sprint: back to deep water', pose: { leanX: steer, leanY: level }, kick: { hz: 1.6, amp: 0.25 } };
      // dive while sprinting until five metres down (or close to the floor), then climb steeply, still sprinting
      const room = (s.depthHere ?? 99) - depth;
      if (!mem.climb && depth < 5 && room > 1.3) return { tag: 'sprint: dive', pose: { leanY: clamp((0.75 - s.pitch) * 25, -8, 10) }, kick: { hz: 2.3, amp: 0.3 } };
      mem.climb = true;
      return { tag: 'sprint: climb', pose: { leanY: clamp((-1.0 - s.pitch) * 25, -8, 10) }, kick: { hz: 2.3, amp: 0.3 } };
    }
    mem.climb = false;
    if (b.phase === 'air') return { tag: 'in the air' };
    // result: read it for two seconds, then kick twice to go again (or stop after three rounds)
    if (mem.rounds.length >= 3) {
      if (t <= mem.resultAt + 2.5) return { tag: 'result' };
      const first = !mem.said; mem.said = true;
      return first ? { tag: 'done', done: true, note: `rounds: ${mem.rounds.join(', ')} m` } : { tag: 'done', done: true };
    }
    if (t < mem.resultAt + 2) return { tag: 'result' };
    return { tag: 'kick to go again', pose: { leanY: level }, kick: { hz: 1.2, amp: 0.25 } };
  },
  score({ mem }) {
    const r = mem.rounds ?? [];
    return { 'rounds played': r.length, 'jump heights (m)': r.join(', '), 'frames spent following the deep-water mark': mem.followed || 0, verdict: r.length >= 3 && r.filter((h) => h > 0.5).length >= 2 ? 'PASS: at least two real jumps in three rounds' : 'FAIL' };
  },
};
