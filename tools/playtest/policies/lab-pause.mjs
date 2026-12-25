// lab-pause — with the game's sound really on, does a menu that holds the bay hold the world's sound too,
// and give both back? (09 Playtest Lab, 2026-12-21. Lekan's list for Sound and Glass: "… mute with audio
// enabled and pause".)
//
// It needs 06 Sound and 07 Glass in ONE build: 07's Astra Reference is the style whose menu stops the game,
// and 06's engine is told of a stopped game each frame and holds its "world" bus (the sea, the craft, the
// animals) while music, the player's own moves and the voice go on. On a build with only one of the two the
// verdict is SKIP, never a pass.
//
// Play it with --audio (box.sh play lab-pause --audio …): the game is loaded WITHOUT ?noAudio. The saved
// glass style is Astra Reference before the page loads (as a visit that chose it leaves it; the run's browser
// profile is its own and is thrown away). A keyboard player swims a little, opens the menu with Escape, holds
// Space and D behind it for two seconds (sent as a person's keys arrive, to whatever has the focus:
// `keysTo: 'focus'`), and closes it with Escape. Read from the page at each stage: whether the open card says
// it pauses (the kernel's `hud.card.pauses`), the ARCADE SESSION's play clock (`session.playSec`: the bay's
// clock; the sea's own runs on, 07 does not stop the water), the dolphin's kicks and heading, the REAL gain
// of the arcade engine's world bus and of its master (window.__ARCADE.audio.driver.core: the mixer, not a
// flag), and the audio context's state.
// Judged: with the menu open the card pauses, the session's clock stood still and the keys neither kicked
// nor banked the dolphin (the bay is held; a steering key banks it 51 degrees, a shore turning it does not); the world bus went to silence within a second while the master
// stayed up (a pause is not a mute); with the menu closed the session's clock ran again and the world bus
// came back to what it was within a second and a half. Since 2026-12-25 also: the dolphin does not travel behind
// the menu (half a metre allowed from the menu opening to the end of the hold; before that the distance was only
// reported, and the step passed a build whose dolphin swam 14.8 m behind "Paused").
// Not covered: whether silence is silence at the loudspeaker, and whether the held world sounds right when
// it comes back (a person, or 06's meter).
export default {
  name: 'lab-pause',
  describe: 'With the sound on and Astra Reference saved: swim, open the menu with Escape, hold Space and D behind it, close it; read the game\'s clock and the real gain of the arcade engine\'s world bus before, during and after.',
  seconds: 34,
  persona: 'keyboard',
  save: true,
  keysTo: 'focus',
  state: ['ui'],
  flags: 'soundAuto', // (06's own switch for automated play: open the arcade engine's context at once, not on a click)
  preloadSays: 'the saved progress document says the glass style is "reference" (sections.ui.glass), as a visit that chose it leaves it',
  preload: new Function("try { const k = 'bodyarcade.tidewater.progress.v1'; const j = JSON.parse(localStorage.getItem(k) || 'null') || { v: 1 }; j.sections = j.sections || {}; j.sections.ui = Object.assign({}, j.sections.ui || {}, { glass: 'reference' }); localStorage.setItem(k, JSON.stringify(j)); } catch (e) { /* no storage: the result will say what style it found */ }"),
  policy: function (s, t, mem) {
    const U = s.arcade && s.arcade.ui;
    const read = () => {
      const app = window.__app, host = app && app.audio ? app.audio : null, api = window.__ARCADE && window.__ARCADE.audio ? window.__ARCADE.audio : null, drv = api && api.driver ? api.driver : null, core = drv ? drv.core : null;
      const st = api && api.state ? api.state() : null, g = (n) => (n && n.gain ? +n.gain.value.toFixed(3) : null);
      let pauses = null; try { pauses = !!window.__ARCADE.kernel.hud.card.pauses; } catch (e) { /* no kernel */ }
      return { t: +t.toFixed(2), clock: s.time, play: s.arcade && s.arcade.session && typeof s.arcade.session.playSec === 'number' ? s.arcade.session.playSec : null, pauses, x: s.x, z: s.z, yaw: s.yaw, kicks: s.kicks, card: U ? U.card : null, glass: U ? U.glass : null, host: !!host, hostMuted: host ? !!host.muted : null, engine: !!drv, phase: st ? st.phase ?? null : null,
        ctx: core && core.ctx ? core.ctx.state : null, world: core && core.bus ? g(core.bus.world) : null, music: core && core.bus ? g(core.bus.music) : null, master: core ? g(core.master) : null };
    };
    if (mem.stage === undefined) { mem.stage = 'wake'; mem.since = t; mem.r = {}; mem.track = []; }
    const el = t - mem.since, go = (stage) => { mem.stage = stage; mem.since = t; };
    const closed = (c) => !c || c === 'none';
    const pulse = (key) => (el % 1.5 < 0.1 ? [key] : []);
    if (mem.stage === 'wake') { if (el > 1) go('swim'); return { tag: 'a first key (wakes the sound)', keys: el > 0.4 && el < 0.5 ? ['AltLeft'] : [] }; }
    if (mem.stage === 'swim') {
      if (el > 5.5 && !mem.r.before) mem.r.before = read();
      if (el > 6) { if (!U) { mem.why = 'no interface layer (07 Glass) in this build'; return { tag: mem.why, keys: [], done: true }; } go('open'); }
      return { tag: 'swimming', keys: el % 1.2 < 0.25 ? ['Space'] : [] };
    }
    if (mem.stage === 'open') {
      if (U.card === 'menu') { mem.openAt = read(); go('held'); return { tag: 'menu open', keys: [], note: 'Escape opened the menu' }; }
      if (el > 8) { mem.why = 'Escape did not open the menu'; return { tag: 'no menu', keys: [], done: true, note: mem.why }; }
      return { tag: 'Escape', keys: pulse('Escape') };
    }
    if (mem.stage === 'held') {
      // the world bus is read every frame while the menu is open: how soon it is silent
      const now = read(); mem.track.push([+el.toFixed(2), now.world]);
      mem.roll = Math.max(mem.roll || 0, Math.abs(s.roll || 0));
      if (el > 1.0 && !mem.r.held1) mem.r.held1 = now;
      if (el > 3.4 && !mem.r.held2) mem.r.held2 = now;
      if (el > 3.6) go('close');
      return el > 1.2 && el < 3.2 ? { tag: 'Space and D held behind the menu', keys: ['Space', 'KeyD'] } : { tag: 'the menu is open', keys: [] };
    }
    if (mem.stage === 'close') {
      if (closed(U.card)) { mem.closedAt = read(); mem.back = []; go('after'); return { tag: 'closed', keys: [], note: 'Escape closed the menu' }; }
      if (el > 8) { mem.why = 'Escape did not close the menu'; mem.r.after = read(); return { tag: 'menu still open', keys: [], done: true, note: mem.why }; }
      return { tag: 'Escape', keys: pulse('Escape') };
    }
    if (mem.stage === 'after') {
      const now = read(); mem.back.push([+el.toFixed(2), now.world]);
      if (el > 1.5 && !mem.r.after1) mem.r.after1 = now;
      if (el > 3 && !mem.r.after) { mem.r.after = now; return { tag: 'done', keys: [], done: true, note: `world bus: ${mem.r.before && mem.r.before.world} → ${mem.r.held1 && mem.r.held1.world} (menu open) → ${now.world}` }; }
      return { tag: 'the menu is closed', keys: [] };
    }
    return { tag: 'done', keys: [], done: true };
  },
  score({ mem }) {
    const R = mem.r || {}, b = R.before, h1 = R.held1, h2 = R.held2, a1 = R.after1, a = R.after;
    const row = (x) => (x ? `session play clock ${x.play !== undefined && x.play !== null ? (+x.play).toFixed(2) : '?'} s (the sea's ${x.clock !== undefined && x.clock !== null ? (+x.clock).toFixed(2) : '?'} s); card "${x.card}"${x.pauses ? ' (pauses)' : ''}; style "${x.glass}"; engine ${x.engine ? `phase ${x.phase}, context ${x.ctx}, world bus ${x.world}, music bus ${x.music}, master ${x.master}` : 'absent'}; host ${x.host ? (x.hostMuted ? 'MUTED' : 'not muted') : 'absent'}` : 'not read');
    const lines = { 'before': row(b), 'a second into the open menu': row(h1), 'at the end of the open menu': row(h2), 'a second and a half after closing': row(a1), 'three seconds after closing': row(a) };
    if (mem.why && /no interface layer/.test(mem.why)) return { ...lines, verdict: 'SKIP: this build has no interface layer (07 Glass): a menu that holds the bay cannot be opened, so pause cannot be judged here, and this is not a pass' };
    if (!b) return { ...lines, verdict: 'FAIL: the run did not get to its first reading' };
    if (!b.host) return { ...lines, verdict: 'SKIP: the game\'s own sound is not there (was this played with --audio?): pause of the sound cannot be judged, and this is not a pass' };
    if (!b.engine) return { ...lines, verdict: 'SKIP: the arcade\'s sound engine (06 Sound) is not in this build, or did not start: its world bus cannot be read here, and this is not a pass' };
    if (b.ctx !== 'running') return { ...lines, verdict: `SKIP: the arcade engine's audio context is "${b.ctx}" in this browser (no sound device, or no gesture it accepts): its gains do not move, so pause cannot be judged here` };
    if (b.glass !== 'reference') return { ...lines, verdict: `SKIP: the game started in "${b.glass}", not Astra Reference (the style whose menu holds the bay): not in this build, or not restored (see lab-glass-restore); pause cannot be judged, and this is not a pass` };
    if (mem.why) return { ...lines, verdict: `FAIL: ${mem.why}` };
    if (!h1 || !h2 || !a1 || !a) return { ...lines, verdict: 'FAIL: the run did not get through its five readings' };
    const o = mem.openAt, moved = Math.hypot(h2.x - o.x, h2.z - o.z), playHeld = h2.play !== null && h1.play !== null ? h2.play - h1.play : null, kicks = (h2.kicks ?? 0) - (o.kicks ?? 0);
    const turned = Math.abs(Math.atan2(Math.sin(h2.yaw - o.yaw), Math.cos(h2.yaw - o.yaw))) * 180 / Math.PI, rollDeg = (mem.roll || 0) * 180 / Math.PI;
    const silentAt = (mem.track.find(([, w]) => w !== null && w <= 0.02) || [null])[0], backAt = (mem.back.find(([, w]) => w !== null && w >= 0.9 * b.world) || [null])[0];
    const playAfter = a.play !== null && a1.play !== null ? a.play - a1.play : null;
    const checks = [
      { id: 'the world bus was sounding before', ok: b.world > 0.05, text: `world bus ${b.world}, master ${b.master}` },
      { id: 'the bay is held', ok: h1.pauses === true && h2.pauses === true && playHeld !== null && playHeld <= 0.1 && kicks === 0 && rollDeg <= 3, text: `with the menu open the card ${h2.pauses ? 'pauses' : 'does NOT pause'}; the session's play clock ran ${playHeld === null ? '?' : playHeld.toFixed(2)} s in ${(h2.t - h1.t).toFixed(1)} s (the sea's own ${(h2.clock - h1.clock).toFixed(2)} s); Space and D held for two seconds counted ${kicks} kick(s) and banked the dolphin ${rollDeg.toFixed(1)}° at the most (a steering key banks it 51°)` },
      // (2026-12-25, a FALSE PASS of the lab's own, found on candidate A: until today the distance was only reported, with
      // the excuse that "a glide from before is not a key", and this step said "the menu held the bay" of a build whose
      // dolphin swam 14.8 m behind the menu. Lekan's rule is that the outing's position is kept under a menu; 10 First
      // Light measured the same by other means. Half a metre is the lab's own allowance for a body coming to rest.)
      { id: 'the dolphin is held where it is', ok: moved <= 0.5, text: `from the menu opening to the end of the hold (${(h2.t - o.t).toFixed(1)} s) it moved ${moved.toFixed(2)} m and turned ${turned.toFixed(1)}°` },
      { id: 'the world\'s sound is held', ok: silentAt !== null && silentAt <= 1.0 && h2.world <= 0.02, text: `world bus ${b.world} → ${h1.world} a second in → ${h2.world} at the end${silentAt !== null ? `; silent ${silentAt} s after the menu was seen open` : '; never silent'}` },
      { id: 'a pause is not a mute', ok: h2.master > 0.05 && h2.hostMuted === false && Math.abs(h2.master - b.master) <= 0.05, text: `master ${b.master} → ${h2.master}; host ${h2.hostMuted ? 'MUTED' : 'not muted'}; music bus ${b.music} → ${h2.music}` },
      { id: 'the bay is let go', ok: a.pauses === false && playAfter !== null && playAfter >= 0.6 * (a.t - a1.t), text: `with the menu closed the session's play clock ran ${playAfter === null ? '?' : playAfter.toFixed(2)} s in ${(a.t - a1.t).toFixed(1)} s` },
      { id: 'the world\'s sound comes back', ok: backAt !== null && backAt <= 1.5 && Math.abs(a.world - b.world) <= 0.1 * Math.max(b.world, 0.1), text: `world bus ${a1.world} a second and a half after closing, ${a.world} at three seconds (it was ${b.world})${backAt !== null ? `; back ${backAt} s after the menu was seen closed` : '; never back'}` },
    ];
    const failed = checks.filter((c) => !c.ok);
    return { ...lines, ...Object.fromEntries(checks.map((c) => [c.id, `${c.ok ? 'yes' : 'NO'}: ${c.text}`])), checks,
      verdict: failed.length ? `FAIL: ${failed.map((c) => c.id).join('; ')}` : `PASS: the menu held the bay and the world's sound (world bus ${b.world} → ${h2.world}, master still ${h2.master}), and gave both back (${a.world})` };
  },
};
