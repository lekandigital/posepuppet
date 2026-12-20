// lab-glass — the three glass styles through the real menu, over the same scene (09 Playtest Lab,
// 2026-12-20; needs 07 Glass's interface: on a build without it the verdict is SKIP).
//
// A keyboard-and-pointer player (no body): Escape opens the menu, the Settings tile is clicked, and
// in "look" each style's button is clicked in turn (astra, enhanced, original, then astra again),
// the dolphin left where it is so that every style is seen over the same water. For each style it
// reads what a player would get: the style the page says it is in, HOW it is drawn (the page's own
// data-ba-glass-draw: "gpu" or "css"; "fallback" means the style's own pass is not running and is a
// failure here: a disabled feature is not a pass), the button shown as pressed, and what was saved.
// The run lets the game save (save: true), into this run's own throwaway browser profile.
//
//   tools/playtest/box.sh play lab-glass --from=07-glass --stills=2     (a still every 2 s: each style is in several)
// What it cannot say: whether the glass LOOKS right. The stills are for that, and a person.
export default {
  name: 'lab-glass',
  describe: 'Open the menu with Escape, go to Settings, choose each glass style in turn by its own button, and read what the page draws and saves.',
  seconds: 60,
  persona: 'keyboard',
  save: true,
  state: ['ui'],
  requires: ['glass:astra'],
  policy: function (s, t, mem) {
    const U = s.arcade && s.arcade.ui;
    if (!U) return { tag: 'no interface layer (07 Glass) in this build', done: true };
    const ORDER = ['astra', 'enhanced', 'original', 'astra'];
    if (mem.stage === undefined) { mem.stage = 'settle'; mem.since = t; mem.seen = []; mem.k = 0; mem.first = { glass: U.glass, drawn: U.glassDrawn }; }
    const el = t - mem.since, go = (stage) => { mem.stage = stage; mem.since = t; };
    const q = (sel) => document.querySelector(sel);
    const saved = () => { try { const j = JSON.parse(localStorage.getItem('bodyarcade.tidewater.progress.v1') || 'null'); return j && j.sections && j.sections.ui ? j.sections.ui.glass ?? null : null; } catch { return 'unreadable'; } };
    if (mem.stage === 'settle') { if (el > 4) go('escape'); return { tag: 'looking at the bay' }; }
    if (mem.stage === 'escape') { if (U.card === 'menu') { go('settings'); return { tag: 'menu open', note: 'Escape opened the menu' }; } if (el > 6) { mem.why = 'Escape did not open the menu'; return { tag: 'no menu', done: true, note: mem.why }; } return { tag: 'Escape', keys: el % 1.5 < 0.1 ? ['Escape'] : [] }; }
    if (mem.stage === 'settings') {
      if (q('[data-id="glass"] .ba-seg')) { go('choose'); return { tag: 'settings open', note: 'the Settings tile opened the page with the glass styles' }; }
      if (el > 8) { mem.why = 'the Settings tile did not lead to the glass styles'; return { tag: 'no settings', done: true, note: mem.why }; }
      if (!mem.clickedTile || t - mem.clickedTile > 2) { const tile = [...document.querySelectorAll('button.ba-tile')].find((b) => /settings/i.test(b.textContent || '')); if (tile) { tile.click(); mem.clickedTile = t; } }
      return { tag: 'clicking Settings' };
    }
    if (mem.stage === 'choose') {
      const want = ORDER[mem.k];
      if (want === undefined) { go('close'); return { tag: 'all chosen' }; }
      if (!mem.clicked) { const b = q(`[data-id="glass"] .ba-seg button[data-v="${want}"]`); if (!b) { mem.why = `no button for "${want}"`; return { tag: 'no button', done: true, note: mem.why }; } b.click(); mem.clicked = t; return { tag: `clicking ${want}` }; }
      if (t - mem.clicked < 3.5) return { tag: `looking at ${want}` };
      const h = document.documentElement, b = q(`[data-id="glass"] .ba-seg button[data-v="${want}"]`), G = window.__GLASS && window.__GLASS.glass, comp = G && G.compositor;
      mem.seen.push({ want, page: h.getAttribute('data-ba-glass'), draw: h.getAttribute('data-ba-glass-draw'), astra: h.hasAttribute('data-ba-astra'), state: U.glass, drawn: U.glassDrawn, regions: U.regions, pressed: b ? b.getAttribute('aria-pressed') : null, saved: saved(),
        passes: comp ? (Array.isArray(comp.passes) ? comp.passes.length : comp.passes ?? null) : null, failed: comp ? !!comp.failed : null, atS: +t.toFixed(1) });
      mem.k++; mem.clicked = 0;
      return { tag: `${want} read`, note: `${want}: the page says "${h.getAttribute('data-ba-glass')}", drawn by "${h.getAttribute('data-ba-glass-draw')}"` };
    }
    if (mem.stage === 'close') { if (U.card !== 'menu' && !U.card) { mem.finished = true; mem.savedAtEnd = saved(); return { tag: 'closed', done: true, note: `menu closed; saved style: ${mem.savedAtEnd}` }; } if (el > 6) { mem.finished = true; mem.savedAtEnd = saved(); mem.closeFailed = true; return { tag: 'menu still open', done: true }; } return { tag: 'Escape', keys: el % 1.5 < 0.1 ? ['Escape'] : [] }; }
    return { tag: mem.stage };
  },
  score({ mem, events }) {
    if (!mem.first) return { verdict: 'SKIP: this build has no interface layer (07 Glass): there is no `ui` state to read' };
    const seen = mem.seen ?? [], checks = [];
    const check = (id, ok, text) => checks.push({ id, ok, text });
    check('menu', seen.length > 0, mem.why ? mem.why : 'Escape opened the menu and the Settings tile led to the styles');
    for (const x of seen) check(`style ${x.want}`, x.page === x.want && x.state === x.want && x.pressed === 'true' && x.saved === x.want && !!x.draw && x.draw !== 'fallback' && x.failed !== true,
      `the page says "${x.page}" and the state "${x.state}"; drawn by "${x.draw}"${x.draw === 'fallback' ? ' (THE STYLE\'S OWN PASS IS NOT RUNNING)' : ''}${x.passes !== null ? `, ${x.passes} passes, ${x.regions} regions` : ''}${x.failed ? ', the compositor reports FAILED' : ''}; its button pressed: ${x.pressed}; saved: ${x.saved}`);
    check('all three', ['astra', 'enhanced', 'original'].every((k) => seen.some((x) => x.want === k && x.page === k)), `styles reached: ${[...new Set(seen.map((x) => x.page))].join(', ') || 'none'}`);
    const bus = events.filter((e) => e.type === 'ui:glass' && !e.early).map((e) => e.d && e.d.style);
    check('bus', bus.length >= seen.length, `ui:glass on the bus: ${bus.join(', ') || 'none'}`);
    check('saved at the end', mem.savedAtEnd === 'astra', `the saved style at the end: ${mem.savedAtEnd}${mem.closeFailed ? ' (and the menu did not close on Escape)' : ''}`);
    const failed = checks.filter((c) => !c.ok);
    return { started: `${mem.first.glass} (${mem.first.drawn})`, ...Object.fromEntries(checks.map((c) => [c.id, `${c.ok ? 'yes' : 'NO'}: ${c.text}`])), checks, 'how it looks': 'not judged: look at the stills (each style is in several, over the same scene)',
      verdict: failed.length ? `FAIL: ${failed.map((c) => c.id).join(', ')}` : `PASS: ${checks.length} of ${checks.length} checks` };
  },
};
