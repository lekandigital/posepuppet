// lab-naturalist — with narration on and the Naturalist chosen, does the Naturalist read each line at its
// moment, and nobody else? (09 Playtest Lab, 2026-12-21; needs 06 Sound's second narrator and 02 The
// Current's outing, so it belongs on an integration tree. Lekan: "Run Naturalist only when a real
// complete set exists": the build's own word for that is `audio.narrators` naming 'naturalist', which
// 06 gives only when all six of its lines are in the manifest. Without it the verdict is SKIP.)
//
// The play is 02's whole outing by body (cur-outing.mjs, read at load and not changed), with 06's probe,
// narration on for the visit and the narrator chosen by flag: ?soundProbe&soundVoice&soundNarrator=naturalist.
// Read from the engine's own list of what it started (its driver's `heard`) and from the bus:
//   - each moment a line is for, as the bus shows it (outing:start, the first event:offer, outing:peak,
//     outing:glide; "swell" and "flat" depend on how the outing went and are counted when they come);
//   - 06's own rule that two lines are at least 25 s apart: a moment inside that gap is not expected
//     to be read, and is not held against the build;
//   - which voice read it: voice.naturalist.<line> is the Naturalist; voice.<line> is the original
//     narrator reading as a fallback, which means the Naturalist's clip was not there or not loaded.
// Judged: the engine running and no audio file missing; the outing finished; every expected line read
// by the Naturalist; none read by the original. How the voice SOUNDS is for a person.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const outing = existsSync(here('./cur-outing.mjs')) ? (await import('./cur-outing.mjs')).default : null;
const LINES = ['start', 'offer', 'peak', 'swell', 'flat', 'glide'], GAP_S = 25;

const skip = { name: 'lab-naturalist', describe: 'The Naturalist\'s narration through an outing (needs 02\'s outing and 06\'s second narrator).', seconds: 6, persona: 'keyboard', policy: function () { return { tag: 'not in this tree', keys: [], done: true }; },
  score: () => ({ verdict: 'SKIP: 02 The Current\'s outing (tools/playtest/policies/cur-outing.mjs) is not in this tree: there is no moment for a line to be read at' }) };

export default !outing ? skip : {
  ...outing,
  name: 'lab-naturalist',
  describe: `${outing.describe} With narration on and the Naturalist chosen: is each line read at its moment, by the Naturalist and nobody else?`,
  flags: [typeof outing.flags === 'string' ? outing.flags : '', 'soundProbe', 'soundVoice', 'soundNarrator=naturalist'].filter(Boolean).join('&'),
  state: [...new Set([...(outing.state ?? []), 'audio'])],
  requires: ['sound-running', 'outing-finished'],
  collect: [{ name: 'heard', count: function () { const S = window.__TW_SOUND; return S && S.driver && S.driver.heard ? S.driver.heard.length : 0; }, part: function (from, n) { return window.__TW_SOUND.driver.heard.slice(from, from + n); } }],
  score(x) {
    const own = outing.score ? outing.score(x) : {};
    const A = [...x.samples].reverse().find((q) => q.s && q.s.arcade && q.s.arcade.audio);
    if (!A) return { ...own, verdict: 'SKIP: this build has no sound engine that can be probed (06 Sound\'s ?soundProbe)' };
    const a = A.s.arcade.audio, narrators = Array.isArray(a.narrators) ? a.narrators : [];
    if (!narrators.includes('naturalist')) return { ...own, narrators: narrators.join(', ') || 'none named', verdict: `SKIP: this build does not have a complete Naturalist set (the engine names its narrators as: ${narrators.join(', ') || 'none'}): nothing to judge, and not a pass` };
    const heard = x.collected && x.collected.heard ? x.collected.heard.rows : [];
    const by = (prefix) => Object.fromEntries(LINES.map((l) => [l, heard.filter((h) => h.id === `${prefix}${l}`).length]));
    const nat = by('voice.naturalist.'), george = by('voice.');
    // the moments, in order, and which of them 06's own 25-second rule lets be read
    const ev = x.events.filter((e) => !e.early), cues = [];
    let offered = false;
    for (const e of ev) {
      if (e.type === 'outing:start') { offered = false; cues.push({ line: 'start', t: e.t / 1000 }); }
      else if (e.type === 'event:offer' && !offered) { offered = true; cues.push({ line: 'offer', t: e.t / 1000 }); }
      else if (e.type === 'outing:peak') cues.push({ line: 'peak', t: e.t / 1000 });
      else if (e.type === 'outing:glide') cues.push({ line: 'glide', t: e.t / 1000 });
    }
    let last = -1e9; const expected = [], inGap = [];
    for (const c of cues) { if (c.t - last >= GAP_S) { expected.push(c); last = c.t; } else inGap.push(c); }
    const want = {}; for (const c of expected) want[c.line] = (want[c.line] ?? 0) + 1;
    const unread = Object.entries(want).filter(([l, n]) => nat[l] < n).map(([l, n]) => `${l} (${nat[l]} of ${n})`);
    const fallback = LINES.filter((l) => george[l] > 0);
    const late = heard.filter((h) => /^voice\./.test(h.id)).map((h) => h.lateMs).filter(Number.isFinite);
    const said = (o) => LINES.filter((l) => o[l]).map((l) => `${l} ×${o[l]}`).join(', ') || 'none';
    const playedOk = typeof own.verdict !== 'string' || /^PASS/.test(own.verdict) || !/^FAIL/.test(own.verdict);
    return { ...own, narrators: narrators.join(', '), 'moments on the bus': cues.map((c) => `${c.line} at ${c.t.toFixed(0)} s`).join(', ') || 'none', 'expected to be read (25 s apart)': expected.map((c) => c.line).join(', ') || 'none', 'inside the 25 s gap (not expected)': inGap.map((c) => c.line).join(', ') || 'none',
      'read by the Naturalist': said(nat), 'read by the original narrator (a fallback)': said(george), 'how late a line began (ms)': late.length ? `at most ${Math.max(...late).toFixed(0)} over ${late.length}` : 'none read', 'the outing': typeof own.verdict === 'string' ? own.verdict : 'no verdict of its own',
      verdict: !expected.length ? 'SKIP: no moment a line is for came up in this run (no outing started): nothing to judge' : fallback.length ? `FAIL: the original narrator read ${fallback.join(', ')}: the Naturalist's clip was not there or not loaded` : unread.length ? `FAIL: not read by the Naturalist at its moment: ${unread.join(', ')}` : !playedOk ? `FAIL: every expected line was read by the Naturalist, but the outing itself did not pass (${String(own.verdict).slice(0, 80)})` : `PASS: the Naturalist read ${expected.map((c) => c.line).join(', ')} at their moments; the original narrator read nothing` };
  },
};
