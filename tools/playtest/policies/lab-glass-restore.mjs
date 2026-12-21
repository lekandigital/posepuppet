// lab-glass-restore — does a saved glass style come back after a reload? (09 Playtest Lab; second
// version, 2026-12-21: the style restored is Astra Reference, the one whose whole layout differs.)
// The browser's storage holds, before the game loads, what a previous visit that chose the style left
// there (the same document lab-glass reads back after choosing it). No ?glass= is given. The game must
// start in that style, really drawn (not its fallback). The run's browser profile is its own and is
// thrown away. On a build without the style the verdict is SKIP.
export function restorePolicy(style) {
  return {
    name: style === 'reference' ? 'lab-glass-restore' : `lab-glass-restore-${style}`,
    describe: `Start the game with "${style}" already saved as the glass style, and read what style it starts in.`,
    seconds: 14,
    persona: 'keyboard',
    save: true,
    state: ['ui'],
    goal: { style },
    requires: [`glass:${style}`],
    preloadSays: `the saved progress document says the glass style is "${style}" (sections.ui.glass), as a visit that chose it leaves it`,
    preload: new Function(`try { const k = 'bodyarcade.tidewater.progress.v1'; const j = JSON.parse(localStorage.getItem(k) || 'null') || { v: 1 }; j.sections = j.sections || {}; j.sections.ui = Object.assign({}, j.sections.ui || {}, { glass: ${JSON.stringify(style)} }); localStorage.setItem(k, JSON.stringify(j)); } catch (e) { /* no storage: the run's result will say what style it found */ }`),
    policy: function (s, t, mem, goal) {
      const U = s.arcade && s.arcade.ui;
      if (!U) return { tag: 'no interface layer (07 Glass) in this build', keys: [], done: true };
      if (mem.first === undefined) { mem.first = { glass: U.glass, drawn: U.glassDrawn, page: document.documentElement.getAttribute('data-ba-glass') }; mem.known = !!(window.__GLASS && window.__GLASS.glass) ; }
      mem.last = { glass: U.glass, drawn: U.glassDrawn };
      return t > 8 ? { tag: 'read', keys: [], done: true, note: `started in "${mem.first.glass}", drawn by "${mem.first.drawn}"` } : { tag: 'looking', keys: [] };
    },
    score({ mem, goal }) {
      if (!mem.first) return { verdict: 'SKIP: this build has no interface layer (07 Glass)' };
      const ok = mem.first.glass === goal.style && mem.last.glass === goal.style && mem.last.drawn && mem.last.drawn !== 'fallback';
      return { 'started in': `${mem.first.glass} (page attribute "${mem.first.page}", drawn by "${mem.first.drawn}")`, 'eight seconds on': `${mem.last.glass} (${mem.last.drawn})`, verdict: ok ? `PASS: the saved style "${goal.style}" was restored and drawn` : `FAIL: "${goal.style}" was saved and the game started in "${mem.first.glass}" (a build without that style starts in another: check lab-glass's "all four")` };
    },
  };
}
export default restorePolicy('reference');
