// lab-mute — with the game's sound really on, does mute silence the arcade's sound, and does unmuting
// bring it back? (09 Playtest Lab, 2026-12-21. Lekan's list: "mute with audio enabled".)
//
// Play it with --audio (box.sh play lab-mute --audio …): the game is then loaded WITHOUT ?noAudio, so
// Tidewater's own soundscape and 06's engine are both there, sharing what a player's browser gives them.
// A keyboard player presses M (the host's mute key) once, waits, presses it again. Read from the page
// itself at each stage: the host's own word (app.audio.muted), the state of the audio context, and the
// REAL gain of the arcade engine's master node (window.__ARCADE.audio.driver.core): the mixer, not a flag.
// Judged: both are there and the context is running; muted, the master's gain is at zero within a second;
// unmuted, it is back to what it was. A browser that keeps the context suspended (no sound device, no
// gesture) is "not in this build / cannot be judged here": SKIP, never a pass.
// Not covered: 07's Sound tile as the way to mute (it needs 06 and 07 in one build: the integration
// tree), and whether silence is really silence at the loudspeaker (a person, or 06's meter).
export default {
  name: 'lab-mute',
  describe: 'With the game\'s sound on: press M, read the host\'s mute and the real gain of the arcade engine\'s master; press M again, and read them again.',
  seconds: 30,
  persona: 'keyboard',
  flags: 'soundAuto', // (06's own switch for automated play: open the arcade engine's context at once, not on a click)
  policy: function (s, t, mem) {
    const read = () => {
      const app = window.__app, host = app && app.audio ? app.audio : null, api = window.__ARCADE && window.__ARCADE.audio ? window.__ARCADE.audio : null, drv = api && api.driver ? api.driver : null, core = drv ? drv.core : null;
      const st = api && api.state ? api.state() : null;
      return { host: !!host, hostMuted: host ? !!host.muted : null, said: st && typeof st.muted === 'boolean' ? st.muted : null, hostCtx: host && host.ctx ? host.ctx.state : null, engine: !!drv, phase: st ? st.phase ?? null : null, ctx: core && core.ctx ? core.ctx.state : null,
        master: core && core.master && core.master.gain ? +core.master.gain.value.toFixed(3) : null, out: core && core.out && core.out.gain ? +core.out.gain.value.toFixed(3) : null, silent: st ? st.silent ?? null : null };
    };
    if (mem.t0 === undefined) { mem.t0 = t; mem.r = {}; }
    const el = t - mem.t0, tap = (a, b) => (el >= a && el < b ? ['KeyM'] : []);
    // a first key press wakes the sound, as a player's first press does (the interface listens for it)
    if (el < 1) return { tag: 'a first key (wakes the sound)', keys: el > 0.4 && el < 0.5 ? ['AltLeft'] : [] };
    if (el < 6) { if (el > 5.5 && !mem.r.before) mem.r.before = read(); return { tag: 'listening', keys: [] }; }
    if (el < 6.15) return { tag: 'M (mute)', keys: tap(6, 6.15) };
    if (el < 8) { if (el > 7.5 && !mem.r.muted) mem.r.muted = read(); return { tag: 'muted?', keys: [] }; }
    if (el < 8.15) return { tag: 'M (unmute)', keys: tap(8, 8.15) };
    if (el < 10) { if (el > 9.5 && !mem.r.after) mem.r.after = read(); return { tag: 'unmuted?', keys: [] }; }
    return { tag: 'done', keys: [], done: true, note: `master gain: ${mem.r.before && mem.r.before.master} → ${mem.r.muted && mem.r.muted.master} (muted) → ${mem.r.after && mem.r.after.master}` };
  },
  score({ mem }) {
    const b = mem.r && mem.r.before, m = mem.r && mem.r.muted, a = mem.r && mem.r.after;
    if (!b || !m || !a) return { verdict: 'FAIL: the run did not get through its three readings' };
    const row = (x) => `host ${x.host ? (x.hostMuted ? 'MUTED' : 'not muted') : 'absent'}${x.hostCtx ? ` (its context ${x.hostCtx})` : ''}${x.said !== null ? `; the engine's own state says muted: ${x.said}` : ''}; arcade engine ${x.engine ? `phase ${x.phase}, context ${x.ctx}, master gain ${x.master}, output gate ${x.out}` : 'absent'}`;
    const lines = { 'before': row(b), 'after M': row(m), 'after M again': row(a) };
    if (!b.host) return { ...lines, verdict: 'SKIP: the game\'s own sound is not there (was this played with --audio? under ?noAudio the M key does nothing): mute cannot be judged, and this is not a pass' };
    if (!b.engine) return { ...lines, verdict: 'SKIP: the arcade\'s sound engine (06 Sound) is not in this build, or did not start: mute of it cannot be judged here' };
    if (b.ctx !== 'running') return { ...lines, verdict: `SKIP: the arcade engine's audio context is "${b.ctx}" in this browser (no sound device, or no gesture it accepts): its gains do not move, so mute cannot be judged here` };
    const ok = b.master > 0.05 && m.hostMuted === true && m.master <= 0.01 && a.hostMuted === false && Math.abs(a.master - b.master) <= 0.05;
    return { ...lines, verdict: ok ? `PASS: muted, the arcade engine's master went from ${b.master} to ${m.master}; unmuted, back to ${a.master}` : `FAIL: ${b.master <= 0.05 ? `the master was already at ${b.master} before anything was pressed` : m.hostMuted !== true ? 'M did not mute the host' : m.master > 0.01 ? `the host was muted and the arcade engine's master stayed at ${m.master}` : a.hostMuted !== false ? 'M did not unmute the host' : `unmuted, the master came back to ${a.master}, not ${b.master}`}` };
  },
};
