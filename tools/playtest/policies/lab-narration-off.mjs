// lab-narration-off — with Narration saved Off, is anything said at all through a whole outing? (09 Playtest Lab,
// 2026-12-24. It replaces `lab-naturalist` in the acceptance set: since 2026-12-22 the build has one narrator and the
// only setting a player has is Narration on or off, so the lab's question is whether Off is OFF.)
//
// The play is 02's whole outing by body (cur-outing.mjs, read at load and not changed), a Swim, with 06's probe
// (?soundProbe: the whole sound engine runs and is measured, and nothing reaches a loudspeaker). Before the game loads
// the browser's storage holds what a visit that switched narration off leaves there: sections.sound.voiceOn false.
// The run lets the game save, into its own throwaway profile.
// Read from the engine's own voice state at every sampled frame (`audio.voice`: whether narration is on, how many
// lines it has begun, how many cues went unread for want of a recording) and from the bus:
//   - each moment a line is for (outing:start, the first event:offer, outing:peak, outing:glide);
//   - whether the engine says narration is off, at every look;
//   - whether any line was begun.
// Judged: the engine running; the outing started and ended; at least one moment a line is for came up (else there was
// nothing to keep silent at: SKIP, never a pass); narration off at every look; not one line begun.
// Reported, not judged: the narration files the page asked for (a build may fetch its recordings whether or not they
// will be played).
// What it does NOT check, by this session's choice: which recordings the narrator's lines are, or that a line is read
// when narration is on (docs/arcade/09-lab.md, section 10, says why). Those are 06's own harnesses.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
export const outing = existsSync(here('./cur-outing.mjs')) ? (await import('./cur-outing.mjs')).default : null;

/** the saved progress document before the game loads: narration on or off, as a visit that set it leaves it */
export const savedNarration = (on) => new Function(`try { const k = 'bodyarcade.tidewater.progress.v1'; const j = JSON.parse(localStorage.getItem(k) || 'null') || { v: 1 }; j.sections = j.sections || {}; j.sections.sound = Object.assign({}, j.sections.sound || {}, { voiceOn: ${on ? 'true' : 'false'} }); localStorage.setItem(k, JSON.stringify(j)); } catch (e) { /* no storage: the run's result will say what the engine found */ }`);

/** the engine's voice state at every look: [{ t (s), on, said, missed }] */
export function voiceLooks(samples) {
  const out = [];
  for (const q of samples) { const v = q.s && q.s.arcade && q.s.arcade.audio ? q.s.arcade.audio.voice : null; if (v && typeof v.said === 'number') out.push({ t: q.t / 1000, on: v.on, said: v.said, missed: typeof v.missed === 'number' ? v.missed : null }); }
  return out;
}
/** the moments a line is for, as the bus shows them */
export function cueMoments(events) {
  const cues = []; let offered = false;
  for (const e of events.filter((x) => !x.early)) {
    if (e.type === 'outing:start') { offered = false; cues.push({ line: 'start', t: e.t / 1000, length: e.d ? e.d.length ?? null : null }); }
    else if (e.type === 'event:offer' && !offered) { offered = true; cues.push({ line: 'offer', t: e.t / 1000 }); }
    else if (e.type === 'outing:peak') cues.push({ line: 'peak', t: e.t / 1000 });
    else if (e.type === 'outing:glide') cues.push({ line: 'glide', t: e.t / 1000 });
  }
  return cues;
}
export const voiceFiles = (list) => (list ?? []).filter((u) => /\/voice\//i.test(u) || /narrat/i.test(u));
export const notHere = (name) => ({ name, describe: 'Narration through an outing (needs 02\'s outing and 06\'s sound).', seconds: 6, persona: 'keyboard', policy: function () { return { tag: 'not in this tree', keys: [], done: true }; },
  score: () => ({ verdict: 'SKIP: 02 The Current\'s outing (tools/playtest/policies/cur-outing.mjs) is not in this tree: there is no moment for a line to be read at, so nothing can be judged, and this is not a pass' }) });

export default !outing ? notHere('lab-narration-off') : {
  ...outing,
  name: 'lab-narration-off',
  describe: `${outing.describe} With Narration saved Off before the game loads: is anything said?`,
  save: true,
  preloadSays: 'the saved progress document says narration is off (sections.sound.voiceOn false), as a visit that switched it off leaves it',
  preload: savedNarration(false),
  flags: [typeof outing.flags === 'string' ? outing.flags : '', 'length=swim', 'soundProbe'].filter(Boolean).join('&'),
  state: [...new Set([...(outing.state ?? []), 'audio'])],
  requires: ['sound-running', 'outing-finished'],
  score(x) {
    const own = outing.score ? outing.score(x) : {};
    const looks = voiceLooks(x.samples);
    const A = [...x.samples].reverse().find((q) => q.s && q.s.arcade && q.s.arcade.audio);
    if (!A) return { ...own, verdict: 'SKIP: this build has no sound engine that can be probed (06 Sound\'s ?soundProbe): nothing to judge, and not a pass' };
    if (!looks.length) return { ...own, verdict: 'SKIP: the engine\'s state has no `voice` part to read: nothing to judge, and not a pass' };
    const cues = cueMoments(x.events), on = looks.filter((v) => v.on !== false), said = Math.max(...looks.map((v) => v.said)), first = looks.find((v) => v.said > 0);
    const asked = voiceFiles(x.loaded ? x.loaded.ok : []), playedOk = typeof own.verdict !== 'string' || !/^FAIL/.test(own.verdict);
    return { ...own, 'moments a line is for, on the bus': cues.map((c) => `${c.line} at ${c.t.toFixed(0)} s${c.length ? ` (${c.length})` : ''}`).join(', ') || 'none',
      'narration, by the engine\'s own word': on.length ? `ON at ${on.length} of ${looks.length} looks (first at ${on[0].t.toFixed(1)} s)` : `off at every one of ${looks.length} looks`,
      'lines begun': said, 'cues that went unread for want of a recording': Math.max(...looks.map((v) => v.missed ?? 0)),
      'narration files the page asked for (reported, not judged)': asked.length ? `${asked.length}: ${asked.slice(0, 8).join(', ')}` : 'none',
      'the outing': typeof own.verdict === 'string' ? own.verdict : 'no verdict of its own',
      verdict: !cues.length ? 'SKIP: no moment a line is for came up in this run (no outing started): there was nothing to keep silent at, and this is not a pass'
        : on.length ? `FAIL: narration was saved Off and the engine says it was ON (at ${on.length} of ${looks.length} looks, first at ${on[0].t.toFixed(1)} s)`
        : said > 0 ? `FAIL: narration was saved Off and ${said} line(s) were begun (the first by ${first.t.toFixed(1)} s)`
        : !playedOk ? `FAIL: nothing was said, but the outing itself did not pass (${String(own.verdict).slice(0, 80)})`
        : `PASS: narration saved Off stayed off through ${cues.length} moments a line is for (${cues.map((c) => c.line).join(', ')}): the engine began no line` };
  },
};
