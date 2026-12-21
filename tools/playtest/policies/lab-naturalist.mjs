// lab-naturalist — with narration on and the Naturalist chosen, does the Naturalist read each line at its
// moment, and nobody else? (09 Playtest Lab, 2026-12-21; needs 06 Sound's second narrator and 02 The
// Current's outing, so it belongs on an integration tree. Lekan: "Run Naturalist only when a real
// complete set exists": the build's own word for that is `audio.narrators` naming 'naturalist', which
// 06 gives only when all six of its lines are in the manifest. Without it the verdict is SKIP.)
//
// The play is 02's whole outing by body (cur-outing.mjs, read at load and not changed), with 06's probe,
// narration on for the visit and the narrator chosen by flag: ?soundProbe&soundVoice&soundNarrator=naturalist.
// Read from the engine's own voice state at every sampled frame (`audio.voice`: how many lines it has begun
// and the clip of the last; NOT its list of sounds heard, which keeps only the last 400) and from the bus:
//   - each moment a line is for, as the bus shows it (outing:start, the first event:offer, outing:peak,
//     outing:glide; "swell" and "flat" depend on how the outing went and are counted when they come);
//   - 06's own rule that two lines are at least 25 s apart: a moment within 25 s of ANY line begun
//     before it is not expected to be read, and is not held against the build;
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

/** every line the engine began, from its own state at each sampled frame: [{ t (s), id (the clip), count }] */
export function linesRead(samples) {
  const out = []; let said = 0; // (a line begun before the first look is still a line begun)
  for (const q of samples) {
    const v = q.s && q.s.arcade && q.s.arcade.audio ? q.s.arcade.audio.voice : null;
    if (!v || typeof v.said !== 'number') continue;
    if (v.said > said) out.push({ t: q.t / 1000, id: v.said - said === 1 ? v.last : null, count: v.said - said });
    said = v.said;
  }
  return out;
}
/** which cues were due (06's rule: 25 s after ANY line before), and who read each. A line is a cue's if it began within
 *  half a second before and four seconds after the cue's moment on the bus (a look at the engine is taken every few frames) */
export function judgeLines(cues, readings, gapS) {
  const expected = [], inGap = [], byNaturalist = [], byOriginal = [], unread = [], unsure = [];
  for (const c of cues) {
    const mine = readings.find((r) => r.t >= c.t - 0.5 && r.t <= c.t + 4);
    const before = [...readings].reverse().find((r) => r.t < c.t - 0.5 && c.t - r.t < gapS + 1);
    if (!mine && before) { inGap.push({ ...c, after: `${(c.t - before.t).toFixed(0)} s after ${before.id ? before.id.replace(/^voice\.(naturalist\.)?/, '') : 'a line'}` }); continue; }
    expected.push(c);
    if (!mine) unread.push(c);
    else if (mine.id === null) unsure.push(c);
    else if (mine.id === `voice.naturalist.${c.line}`) byNaturalist.push(c);
    else if (mine.id === `voice.${c.line}`) byOriginal.push(c);
    else unread.push({ ...c, line: `${c.line} (the engine began ${mine.id} then)` });
  }
  return { expected, inGap, byNaturalist, byOriginal, unread, unsure };
}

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
    // WHO READ WHAT, from the engine's own voice state at every sampled frame (`audio.voice.said` rises by one for each
    // line begun, `last` names the clip). Not from the probe's list of sounds heard: that list keeps the last 400, and
    // in an eight-minute outing the lines read in its first minutes are gone from it by the end (on 2026-12-21 the lab
    // read that list and called `start` and `offer` unread when the Naturalist had read both).
    const readings = linesRead(x.samples);
    const ev = x.events.filter((e) => !e.early), cues = [];
    let offered = false;
    for (const e of ev) {
      if (e.type === 'outing:start') { offered = false; cues.push({ line: 'start', t: e.t / 1000 }); }
      else if (e.type === 'event:offer' && !offered) { offered = true; cues.push({ line: 'offer', t: e.t / 1000 }); }
      else if (e.type === 'outing:peak') cues.push({ line: 'peak', t: e.t / 1000 });
      else if (e.type === 'outing:glide') cues.push({ line: 'glide', t: e.t / 1000 });
    }
    const J = judgeLines(cues, readings, GAP_S);
    const late = heard.filter((h) => /^voice\./.test(h.id)).map((h) => h.lateMs).filter(Number.isFinite);
    const playedOk = typeof own.verdict !== 'string' || /^PASS/.test(own.verdict) || !/^FAIL/.test(own.verdict);
    const names = (list) => list.map((c) => c.line).join(', ') || 'none';
    return { ...own, narrators: narrators.join(', '), 'moments on the bus': cues.map((c) => `${c.line} at ${c.t.toFixed(0)} s`).join(', ') || 'none', 'expected to be read (25 s after the line before)': names(J.expected), 'inside the 25 s gap (not expected)': J.inGap.map((c) => `${c.line} (${c.after})`).join(', ') || 'none',
      'lines begun, by the engine\'s own count': readings.map((r) => `${r.id ?? `${r.count} lines between two looks`} at ${r.t.toFixed(0)} s`).join(', ') || 'none',
      'read by the Naturalist': names(J.byNaturalist), 'read by the original narrator (a fallback)': names(J.byOriginal), 'fallbacks counted by the engine': a.voice ? a.voice.fellBack ?? '?' : '?',
      'how late a line began (ms)': late.length ? `at most ${Math.max(...late).toFixed(0)} over the ${late.length} still in the probe's last 400 sounds` : 'none of them is still in the probe\'s last 400 sounds', 'the outing': typeof own.verdict === 'string' ? own.verdict : 'no verdict of its own',
      verdict: !a.voice ? 'SKIP: the engine\'s state has no `voice` part to read (a build of 06 before the narrators): nothing to judge, and not a pass'
        : !J.expected.length ? 'SKIP: no moment a line is for came up in this run (no outing started): nothing to judge'
        : J.byOriginal.length ? `FAIL: the original narrator read ${names(J.byOriginal)}: the Naturalist's clip was not there or not loaded`
        : J.unread.length ? `FAIL: not read at its moment: ${names(J.unread)}`
        : J.unsure.length ? `SKIP: ${names(J.unsure)}: two lines began between two looks at the engine, so who read which cannot be said: not a pass`
        : !playedOk ? `FAIL: every expected line was read by the Naturalist, but the outing itself did not pass (${String(own.verdict).slice(0, 80)})` : `PASS: the Naturalist read ${names(J.expected)} at their moments; the original narrator read nothing` };
  },
};
