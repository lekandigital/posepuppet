// sound-narration — with narration on, is each line read at its moment, by the build's ONE narrator, and is nothing
// else ever spoken? (06 Sound, 2026-12-22. A policy for the lab's player in a TRIAL tree: copy it into
// tools/playtest/policies/. It needs 02 The Current's outing beside it, cur-outing.mjs, which it plays unchanged.
// On a build with one narrator it takes the place of 09's lab-naturalist, which looks for a second set and SKIPs.)
//
// The play is 02's whole outing by body, with 06's probe and narration on by default: ?soundProbe.
// Read from the engine's own voice state at every sampled frame (`audio.voice`: how many lines it has begun, the
// clip of the last, and how many cues it had no clip for) and from the bus:
//   - each moment a line is for, as the bus shows it (outing:start, the first event:offer, outing:peak,
//     outing:glide; "swell" and "flat" depend on how the outing went and are counted when they come);
//   - 06's own rule that two lines are at least 25 s apart: a moment within 25 s of ANY line begun before it is
//     not expected to be read, and is not held against the build;
//   - who read: every line the engine began, at a moment or not, must be the narrator's own clip
//     (voice.<narrator>.<line>, the narrator as the engine names it); any other clip is another speaker.
// Judged: the engine running and no audio file missing; the outing finished; every expected line read by the
// narrator; no line read by anyone else; no cue missed for want of its clip. How the voice SOUNDS is for a person.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const outing = existsSync(here('./cur-outing.mjs')) ? (await import('./cur-outing.mjs')).default : null;
const GAP_S = 25;

const skip = { name: 'sound-narration', describe: 'The narration through an outing (needs 02\'s outing).', seconds: 6, persona: 'keyboard', policy: function () { return { tag: 'not in this tree', keys: [], done: true }; },
  score: () => ({ verdict: 'SKIP: 02 The Current\'s outing (tools/playtest/policies/cur-outing.mjs) is not in this tree: there is no moment for a line to be read at' }) };

/** every line the engine began, from its own state at each sampled frame: [{ t (s), id (the clip), count }] */
export function linesRead(samples) {
  const out = []; let said = 0;
  for (const q of samples) {
    const v = q.s && q.s.arcade && q.s.arcade.audio ? q.s.arcade.audio.voice : null;
    if (!v || typeof v.said !== 'number') continue;
    if (v.said > said) out.push({ t: q.t / 1000, id: v.said - said === 1 ? v.last : null, count: v.said - said });
    said = v.said;
  }
  return out;
}

/** which cues were due, and whether the narrator's own clip was begun at each. A line is a cue's if it began within
 *  half a second before and four seconds after the cue's moment on the bus */
export function judge(cues, readings, prefix, gapS = GAP_S) {
  const expected = [], inGap = [], byNarrator = [], unread = [], unsure = [];
  for (const c of cues) {
    const mine = readings.find((r) => r.t >= c.t - 0.5 && r.t <= c.t + 4);
    const before = [...readings].reverse().find((r) => r.t < c.t - 0.5 && c.t - r.t < gapS + 1);
    if (!mine && before) { inGap.push({ ...c, after: `${(c.t - before.t).toFixed(0)} s after ${before.id ? before.id.slice(prefix.length) : 'a line'}` }); continue; }
    expected.push(c);
    if (!mine) unread.push(c);
    else if (mine.id === null) unsure.push(c);
    else if (mine.id === `${prefix}${c.line}`) byNarrator.push(c);
    else unread.push({ ...c, line: `${c.line} (the engine began ${mine.id} then)` });
  }
  const others = readings.filter((r) => r.id !== null && !r.id.startsWith(prefix));
  return { expected, inGap, byNarrator, unread, unsure, others };
}

export default !outing ? skip : {
  ...outing,
  name: 'sound-narration',
  describe: `${outing.describe} With narration on: is each line read at its moment by the build's one narrator, and is nothing else spoken?`,
  flags: [typeof outing.flags === 'string' ? outing.flags : '', 'soundProbe'].filter(Boolean).join('&'),
  state: [...new Set([...(outing.state ?? []), 'audio'])],
  requires: ['sound-running', 'outing-finished'],
  score(x) {
    const own = outing.score ? outing.score(x) : {};
    const A = [...x.samples].reverse().find((q) => q.s && q.s.arcade && q.s.arcade.audio);
    if (!A) return { ...own, verdict: 'SKIP: this build has no sound engine that can be probed (06 Sound\'s ?soundProbe)' };
    const a = A.s.arcade.audio, v = a.voice;
    if (!v || typeof v.narrator !== 'string') return { ...own, verdict: 'SKIP: the engine\'s state names no narrator (a build of 06 before 2026-12-22): nothing to judge, and not a pass' };
    const can = a.narration && Array.isArray(a.narration.narrators) ? a.narration.narrators : [];
    if (v.narrator !== 'voxcpm2' || v.files !== 6 || !v.on || can.length !== 1 || can[0] !== v.narrator) return { ...own, narrators: can.join(', ') || 'none', verdict: `FAIL: the build should speak with one narrator and says: ${can.join(', ') || 'none'} (its voice part names ${v.narrator})` };
    const prefix = `voice.${v.narrator}.`;
    const readings = linesRead(x.samples);
    const ev = x.events.filter((e) => !e.early), cues = [];
    let offered = false;
    for (const e of ev) {
      if (e.type === 'outing:start') { offered = false; cues.push({ line: 'start', t: e.t / 1000 }); }
      else if (e.type === 'event:offer' && !offered) { offered = true; cues.push({ line: 'offer', t: e.t / 1000 }); }
      else if (e.type === 'outing:peak') cues.push({ line: 'peak', t: e.t / 1000 });
      else if (e.type === 'outing:glide') cues.push({ line: 'glide', t: e.t / 1000 });
    }
    const J = judge(cues, readings, prefix);
    const playedOk = typeof own.verdict !== 'string' || !/^FAIL/.test(own.verdict);
    const names = (list) => list.map((c) => c.line).join(', ') || 'none';
    return { ...own, narrator: v.narrator, 'moments on the bus': cues.map((c) => `${c.line} at ${c.t.toFixed(0)} s`).join(', ') || 'none', 'expected to be read (25 s after the line before)': names(J.expected), 'inside the 25 s gap (not expected)': J.inGap.map((c) => `${c.line} (${c.after})`).join(', ') || 'none',
      'lines begun, by the engine\'s own count': readings.map((r) => `${r.id ?? `${r.count} lines between two looks`} at ${r.t.toFixed(0)} s`).join(', ') || 'none',
      'read by the narrator at its moment': names(J.byNarrator), 'begun in any other voice': J.others.map((r) => `${r.id} at ${r.t.toFixed(0)} s`).join(', ') || 'none', 'cues with no clip (nothing said)': v.missed ?? '?', 'the narrator\'s clips loaded': v.files ?? '?',
      'the outing': typeof own.verdict === 'string' ? own.verdict : 'no verdict of its own',
      verdict: !J.expected.length ? 'SKIP: no moment a line is for came up in this run (no outing started): nothing to judge'
        : J.others.length ? `FAIL: a line was begun in another voice: ${J.others.map((r) => r.id).join(', ')}`
        : (v.missed ?? 0) > 0 ? `FAIL: ${v.missed} cue(s) had no clip, and nothing was said for them`
        : J.unread.length ? `FAIL: not read at its moment: ${names(J.unread)}`
        : J.unsure.length ? `SKIP: ${names(J.unsure)}: two lines began between two looks at the engine, so which was read when cannot be said: not a pass`
        : !playedOk ? `FAIL: every expected line was read by the narrator, but the outing itself did not pass (${String(own.verdict).slice(0, 80)})` : `PASS: the narrator (${v.narrator}) read ${names(J.expected)} at their moments; nothing else was spoken and no cue was missed` };
  },
};
