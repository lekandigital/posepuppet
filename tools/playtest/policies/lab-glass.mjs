// lab-glass — every glass style through the real menu, over the same scene; what a key does behind an
// open menu; whether the bay is held and let go (09 Playtest Lab; fourth version, 2026-12-21; needs
// 07 Glass's interface: on a build without it the verdict is SKIP).
//
// A keyboard-and-pointer player (no body). Escape opens the menu, the Settings tile is clicked, and each
// style's own button is clicked in turn: astra, enhanced, reference (Astra Reference: the whole
// interface laid out another way, with its own controls), original, and reference again to end on. A
// style the build does not have is "not in this build", never a pass. The dolphin is left where it is,
// so every style is seen over the same water. For each style, read from the page itself:
//   drawn      the style the page says it is in, and HOW it is drawn (data-ba-glass-draw: "gpu" or "css";
//              "fallback" means the style's own pass is not running: a failure, not a pass)
//   chosen     its own button shown as pressed, and the choice in the saved progress document
//   input      with the menu open, Space and D are held for two seconds, sent as a person's keys arrive
//              (to whatever has the focus: `keysTo: 'focus'`): kicks counted by the game (Space) and the
//              dolphin's ROLL (a steering key banks it 51 degrees at once; nothing else in this run rolls it).
//              Metres moved and degrees turned are reported and NOT judged: a dolphin gliding from before
//              moves by itself, and near a shore the game turns it away with no bank at all
//   held       whether the open card says it pauses (the kernel's `hud.card.pauses`), and how far the
//              ARCADE SESSION's play clock (`session.playSec`) advanced in those two seconds. The sea's own
//              clock is reported beside it: 07 holds the arcade's bay, it does not stop the water
// Judged: every style reached, drawn by its own pass, pressed and saved; and for Astra Reference, which
// 07 says "holds the bay still behind it", that nothing of the game was done under it (no kick, no
// turn), that its card pauses and the session's clock stood still, and that the clock ran again once
// the menu was closed. For the other three styles the input and the clocks are REPORTED, not judged:
// 07 has not said they hold the bay.
// The run lets the game save (save: true), into this run's own throwaway browser profile.
//
//   tools/playtest/box.sh play lab-glass --from=<a tree with 07> --stills=2     (a still every 2 s)
// What it cannot say: whether the glass LOOKS right. The stills are for that, and a person.
// (The first version, 2026-12-20, knew three styles, and read a closed menu wrongly: the state says
// 'none', which it took for an open card. That was the lab's mistake, not 07's. The second, earlier on
// 2026-12-21, sent its keys straight to the window, where no interface can take them first and no
// person's key ever starts, and read the sea's clock for the bay's: run focus-glass-03 "failed" Astra
// Reference on both counts, and both were the lab's mistakes again, not 07's. The third judged "no
// steering" by degrees turned: in focus-glass-04 the dolphin, kicked to the beach by a Space that DID get
// through under the two styles before, was turned by the shore, and Astra Reference was failed for it.)
export default {
  name: 'lab-glass',
  describe: 'Open the menu with Escape, go to Settings, choose each glass style in turn by its own button (astra, enhanced, Astra Reference, original, Astra Reference), and with the menu open under each hold Space and D for two seconds: read what the page draws and saves, what the keys did to the game, and whether its clock ran.',
  seconds: 110,
  persona: 'keyboard',
  save: true,
  keysTo: 'focus',
  state: ['ui'],
  requires: ['glass:reference'],
  policy: function (s, t, mem) {
    const U = s.arcade && s.arcade.ui;
    if (!U) return { tag: 'no interface layer (07 Glass) in this build', done: true };
    const ORDER = ['astra', 'enhanced', 'reference', 'original', 'reference'];
    if (mem.stage === undefined) { mem.stage = 'settle'; mem.since = t; mem.seen = []; mem.k = 0; mem.first = { glass: U.glass, drawn: U.glassDrawn }; mem.missing = []; }
    const el = t - mem.since, go = (stage) => { mem.stage = stage; mem.since = t; };
    const q = (sel) => document.querySelector(sel);
    const closed = (c) => !c || c === 'none';
    // a style's own button, in Tidewater's layout or in Astra Reference's
    const opt = (v) => q(`[data-id="glass"] .ba-seg button[data-v="${v}"]`) || q(`[data-ctl="glass"] button[data-v="${v}"]`);
    const saved = () => { try { const j = JSON.parse(localStorage.getItem('bodyarcade.tidewater.progress.v1') || 'null'); return j && j.sections && j.sections.ui ? j.sections.ui.glass ?? null : null; } catch { return 'unreadable'; } };
    const pulse = (key) => (el % 1.5 < 0.1 ? [key] : []);
    // the arcade session's own play clock, whether the open card pauses, and what has the focus (where a person's key would go)
    const play = () => (s.arcade && s.arcade.session && typeof s.arcade.session.playSec === 'number' ? s.arcade.session.playSec : null);
    const pauses = () => { try { return !!window.__ARCADE.kernel.hud.card.pauses; } catch (e) { return null; } };
    const where = () => { const a = document.activeElement; return a && a !== document.body ? `${a.tagName.toLowerCase()}${a.getAttribute('data-v') ? `[data-v=${a.getAttribute('data-v')}]` : ''}` : 'nothing (the body)'; };
    if (mem.stage === 'settle') { if (el > 4) go('escape'); return { tag: 'looking at the bay', keys: [] }; }
    if (mem.stage === 'escape') { if (U.card === 'menu') { go('settings'); return { tag: 'menu open', keys: [], note: 'Escape opened the menu' }; } if (el > 8) { mem.why = 'Escape did not open the menu'; return { tag: 'no menu', keys: [], done: true, note: mem.why }; } return { tag: 'Escape', keys: pulse('Escape') }; }
    if (mem.stage === 'settings') {
      if (opt('astra') || opt('original')) { go('choose'); return { tag: 'settings open', keys: [], note: 'the Settings tile opened the page with the glass styles' }; }
      if (el > 10) { mem.why = 'the Settings tile did not lead to the glass styles'; return { tag: 'no settings', keys: [], done: true, note: mem.why }; }
      if (!mem.clickedTile || t - mem.clickedTile > 2) { const tile = [...document.querySelectorAll('button.ba-tile, button')].find((b) => /^\s*settings/i.test(b.textContent || '')); if (tile) { tile.click(); mem.clickedTile = t; } }
      return { tag: 'clicking Settings', keys: [] };
    }
    if (mem.stage === 'choose') {
      const want = ORDER[mem.k];
      if (want === undefined) { go('close'); return { tag: 'all chosen', keys: [] }; }
      if (!mem.clicked) {
        const b = opt(want);
        if (!b) { if (el < 3 && mem.k > 0) return { tag: `looking for ${want}`, keys: [] }; mem.missing.push(want); mem.k++; mem.since = t; return { tag: `no ${want}`, keys: [], note: `this build has no button for "${want}"` }; }
        b.click(); mem.clicked = t; mem.probe = null;
        return { tag: `clicking ${want}`, keys: [] };
      }
      const since = t - mem.clicked;
      if (since < 3.5) return { tag: `looking at ${want}`, keys: [] };
      // two seconds of game keys behind the open menu: what do they do?
      if (!mem.probe) mem.probe = { t: t, kicks: s.kicks, x: s.x, z: s.z, yaw: s.yaw, time: s.time, play: play(), card: U.card, focus: where(), roll: 0 };
      mem.probe.roll = Math.max(mem.probe.roll, Math.abs(s.roll || 0));
      if (t - mem.probe.t < 2.0) return { tag: `Space and D held behind the menu (${want})`, keys: ['Space', 'KeyD'] };
      if (t - mem.probe.t < 2.4) return { tag: 'keys let go', keys: [] };
      const h = document.documentElement, b = opt(want), G = window.__GLASS && window.__GLASS.glass, comp = G && G.compositor, p = mem.probe;
      mem.seen.push({ want, page: h.getAttribute('data-ba-glass'), draw: h.getAttribute('data-ba-glass-draw'), state: U.glass, drawn: U.glassDrawn, shell: U.shell ?? null, regions: U.regions, pressed: b ? b.getAttribute('aria-pressed') : null, saved: saved(), card: U.card,
        passes: comp ? (Array.isArray(comp.passes) ? comp.passes.length : comp.passes ?? null) : null, failed: comp ? !!comp.failed : null, atS: +t.toFixed(1),
        keys: { kicks: s.kicks - p.kicks, movedM: +Math.hypot(s.x - p.x, s.z - p.z).toFixed(2), turnedDeg: +(Math.abs(Math.atan2(Math.sin(s.yaw - p.yaw), Math.cos(s.yaw - p.yaw))) * 180 / Math.PI).toFixed(1), rollDeg: +(p.roll * 180 / Math.PI).toFixed(1), clockS: +(s.time - p.time).toFixed(2), playS: play() !== null && p.play !== null ? +(play() - p.play).toFixed(2) : null, pauses: pauses(), focus: p.focus, overS: +(t - p.t).toFixed(2) } });
      mem.k++; mem.clicked = 0; mem.since = t;
      return { tag: `${want} read`, keys: [], note: `${want}: the page says "${h.getAttribute('data-ba-glass')}", drawn by "${h.getAttribute('data-ba-glass-draw')}"` };
    }
    if (mem.stage === 'close') {
      if (closed(U.card)) { mem.savedAtEnd = saved(); mem.closedAt = { t: t, time: s.time, play: play() }; go('after'); return { tag: 'closed', keys: [], note: `menu closed; saved style: ${mem.savedAtEnd}` }; }
      if (el > 8) { mem.savedAtEnd = saved(); mem.closeFailed = true; mem.finished = true; return { tag: 'menu still open', keys: [], done: true }; }
      return { tag: 'Escape', keys: pulse('Escape') };
    }
    if (mem.stage === 'after') { // is the bay let go again?
      if (el < 2.5) return { tag: 'the menu is closed: is the clock running?', keys: [] };
      mem.afterClockS = +(s.time - mem.closedAt.time).toFixed(2); mem.afterPlayS = play() !== null && mem.closedAt.play !== null ? +(play() - mem.closedAt.play).toFixed(2) : null; mem.afterOverS = +(t - mem.closedAt.t).toFixed(2); mem.finished = true;
      return { tag: 'done', keys: [], done: true, note: `after closing, the session's play clock ran ${mem.afterPlayS} s in ${mem.afterOverS} s` };
    }
    return { tag: mem.stage, keys: [] };
  },
  score({ mem, events }) {
    if (!mem.first) return { verdict: 'SKIP: this build has no interface layer (07 Glass): there is no `ui` state to read' };
    const seen = mem.seen ?? [], checks = [];
    const check = (id, ok, text) => checks.push({ id, ok, text });
    check('menu', seen.length > 0, mem.why ? mem.why : 'Escape opened the menu and the Settings tile led to the styles');
    for (const x of seen) check(`style ${x.want}${seen.filter((y) => y.want === x.want).indexOf(x) ? ' (again)' : ''}`, x.page === x.want && x.state === x.want && x.pressed === 'true' && x.saved === x.want && !!x.draw && x.draw !== 'fallback' && x.failed !== true,
      `the page says "${x.page}" and the state "${x.state}"; drawn by "${x.draw}"${x.draw === 'fallback' ? ' (THE STYLE\'S OWN PASS IS NOT RUNNING)' : ''}${x.passes !== null ? `, ${x.passes} passes, ${x.regions} regions` : ''}${x.failed ? ', the compositor reports FAILED' : ''}; its button pressed: ${x.pressed}; saved: ${x.saved} · behind the open menu, Space and D for ${x.keys.overS} s: ${x.keys.kicks} kicks counted, banked ${x.keys.rollDeg}°, ${x.keys.turnedDeg}° turned, ${x.keys.movedM} m moved; the card ${x.keys.pauses ? 'pauses' : 'does not pause'}; the session's play clock advanced ${x.keys.playS} s (the sea's ${x.keys.clockS} s)`);
    const reached = [...new Set(seen.map((x) => x.page))];
    check('all four', ['original', 'astra', 'enhanced', 'reference'].every((k) => seen.some((x) => x.want === k && x.page === k)), `styles reached: ${reached.join(', ') || 'none'}${(mem.missing ?? []).length ? ` · no button in this build for: ${mem.missing.join(', ')}` : ''}`);
    // Astra Reference holds the bay: nothing of the game under it, its clock still; and let go again
    const ref = seen.filter((x) => x.want === 'reference' && x.page === 'reference');
    if (ref.length) {
      check('reference captures the keys', ref.every((x) => x.keys.kicks === 0 && x.keys.rollDeg <= 3), ref.map((x) => `Space and D sent to ${x.keys.focus}: ${x.keys.kicks} kicks, the dolphin banked ${x.keys.rollDeg}° at the most (a steering key banks it 51°); reported: turned ${x.keys.turnedDeg}°, moved ${x.keys.movedM} m`).join(' · ') + ' (07: nothing of the game is to be done by accident under it)');
      check('reference holds the bay', ref.every((x) => x.keys.pauses === true && x.keys.playS !== null && x.keys.playS <= 0.1), ref.map((x) => `the open card ${x.keys.pauses === true ? 'pauses' : x.keys.pauses === false ? 'does NOT pause' : 'could not be asked'}; the session's play clock advanced ${x.keys.playS} s in ${x.keys.overS} s (the sea's own clock ${x.keys.clockS} s: the water is not stopped)`).join(' · '));
      check('the bay is let go', mem.afterPlayS !== undefined && mem.afterPlayS !== null && mem.afterPlayS >= 0.6 * (mem.afterOverS ?? 2.5), mem.afterPlayS !== undefined ? `with the menu closed the session's play clock ran ${mem.afterPlayS} s in ${mem.afterOverS} s` : 'the menu was not closed, so this could not be seen');
    }
    const bus = events.filter((e) => e.type === 'ui:glass' && !e.early).map((e) => e.d && e.d.style);
    check('bus', bus.length >= new Set(seen.map((x) => x.want)).size, `ui:glass on the bus: ${bus.join(', ') || 'none'} (${seen.length} choices made)`);
    check('saved at the end', mem.savedAtEnd === 'reference', `the saved style at the end: ${mem.savedAtEnd}${mem.closeFailed ? ' (and Escape did not close the menu)' : ''}`);
    const failed = checks.filter((c) => !c.ok);
    const others = seen.filter((x) => x.want !== 'reference').map((x) => `${x.want}: keys sent to ${x.keys.focus}: ${x.keys.kicks} kicks, banked ${x.keys.rollDeg}°, turned ${x.keys.turnedDeg}°, ${x.keys.movedM} m; the card ${x.keys.pauses ? 'pauses' : 'does not pause'}, play clock ${x.keys.playS} s`).join(' · ');
    return { started: `${mem.first.glass} (${mem.first.drawn})`, ...Object.fromEntries(checks.map((c) => [c.id, `${c.ok ? 'yes' : 'NO'}: ${c.text}`])), 'behind the other styles\' menus (reported, not judged)': others || 'none', checks,
      'how it looks': 'not judged: look at the stills (each style is in several, over the same scene)',
      verdict: (mem.missing ?? []).length && !failed.filter((c) => c.id !== 'all four' && c.id !== 'saved at the end').length && !seen.some((x) => x.want === 'reference') ? `SKIP: this build has no ${mem.missing.join(', ')} style: the four-style check cannot be made here (what it has: ${reached.join(', ')})` : failed.length ? `FAIL: ${failed.map((c) => c.id).join(', ')}` : `PASS: ${checks.length} of ${checks.length} checks` };
  },
};
