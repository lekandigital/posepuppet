// lab-glass-restore — does a saved glass style come back? (09 Playtest Lab, 2026-12-20)
// The browser's storage holds, before the game loads, what a previous visit that chose "enhanced" left
// there (the same document lab-glass reads back after choosing). No ?glass= is given. The game must
// start in "enhanced", really drawn. The run's browser profile is its own and is thrown away.
export default {
  name: 'lab-glass-restore',
  describe: 'Start the game with "enhanced" already saved as the glass style, and read what style it starts in.',
  seconds: 14,
  persona: 'keyboard',
  save: true,
  state: ['ui'],
  requires: ['glass:enhanced'],
  preloadSays: 'the saved progress document says the glass style is "enhanced" (sections.ui.glass), as a visit that chose it leaves it',
  preload: function () { try { const k = 'bodyarcade.tidewater.progress.v1'; const j = JSON.parse(localStorage.getItem(k) || 'null') || { v: 1 }; j.sections = j.sections || {}; j.sections.ui = { ...(j.sections.ui || {}), glass: 'enhanced' }; localStorage.setItem(k, JSON.stringify(j)); } catch (e) { /* no storage: the run's result will say what style it found */ } },
  policy: function (s, t, mem) {
    const U = s.arcade && s.arcade.ui;
    if (!U) return { tag: 'no interface layer (07 Glass) in this build', done: true };
    if (mem.first === undefined) mem.first = { glass: U.glass, drawn: U.glassDrawn, page: document.documentElement.getAttribute('data-ba-glass') };
    mem.last = { glass: U.glass, drawn: U.glassDrawn };
    return t > 8 ? { tag: 'read', done: true, note: `started in "${mem.first.glass}", drawn by "${mem.first.drawn}"` } : { tag: 'looking' };
  },
  score({ mem }) {
    if (!mem.first) return { verdict: 'SKIP: this build has no interface layer (07 Glass)' };
    const ok = mem.first.glass === 'enhanced' && mem.last.glass === 'enhanced' && mem.last.drawn && mem.last.drawn !== 'fallback';
    return { 'started in': `${mem.first.glass} (page attribute "${mem.first.page}", drawn by "${mem.first.drawn}")`, 'eight seconds on': `${mem.last.glass} (${mem.last.drawn})`, verdict: ok ? 'PASS: the saved style was restored and drawn' : 'FAIL: the saved style did not come back' };
  },
};
