// lab-narration-missing — when the narrator's recordings are not there, is the game silent, with nobody else reading?
// (09 Playtest Lab, 2026-12-24. Lekan's rule for narration since 2026-12-22: one narrator, no fallback speaker.)
//
// A NEGATIVE test: the page is refused every address under /audio/arcade/voice/ (play.mjs `block`: the record lists
// each address refused), as if the recordings were not in the build. Narration is saved ON before the game loads, so
// that the engine wants to speak. The play is 02's whole outing by body, a Swim, with 06's probe (?soundProbe).
// Read from the engine's own voice state at every sampled frame and from the bus, as lab-narration-off reads them.
// Judged: the engine running; the outing started and ended; narration on by the engine's own word; at least one cue
// counted by the engine as unread for want of its recording (`audio.voice.missed`: this is what shows that a line WAS
// wanted, so that the silence is the rule's and not an idle engine's); not one line begun, by anyone; and no file that
// could be a voice given to the page from anywhere else.
// A run in which the engine never wanted a line (no cue missed) is a SKIP: silence with nothing asked proves nothing.
// What it does NOT check, by this session's choice: the recordings themselves, or a line read when they are there
// (docs/arcade/09-lab.md, section 10). Those are 06's own harnesses.
import { outing, savedNarration, voiceLooks, cueMoments, voiceFiles, notHere } from './lab-narration-off.mjs';

export default !outing ? notHere('lab-narration-missing') : {
  ...outing,
  name: 'lab-narration-missing',
  describe: `${outing.describe} With every narration recording kept from the page and Narration saved On: is the game silent, and does nobody else read?`,
  save: true,
  preloadSays: 'the saved progress document says narration is on (sections.sound.voiceOn true), as a visit that switched it on leaves it',
  preload: savedNarration(true),
  block: ['/audio/arcade/voice/'],
  blockSays: 'every narration recording (any address under /audio/arcade/voice/) is refused, as if the files were not in the build',
  flags: [typeof outing.flags === 'string' ? outing.flags : '', 'length=swim', 'soundProbe'].filter(Boolean).join('&'),
  state: [...new Set([...(outing.state ?? []), 'audio'])],
  requires: ['outing-finished'],
  score(x) {
    const own = outing.score ? outing.score(x) : {};
    const looks = voiceLooks(x.samples);
    const A = [...x.samples].reverse().find((q) => q.s && q.s.arcade && q.s.arcade.audio);
    if (!A) return { ...own, verdict: 'SKIP: this build has no sound engine that can be probed (06 Sound\'s ?soundProbe): nothing to judge, and not a pass' };
    if (!looks.length) return { ...own, verdict: 'SKIP: the engine\'s state has no `voice` part to read: nothing to judge, and not a pass' };
    const a = A.s.arcade.audio, cues = cueMoments(x.events), off = looks.filter((v) => v.on !== true), said = Math.max(...looks.map((v) => v.said)), missed = Math.max(...looks.map((v) => v.missed ?? 0)), first = looks.find((v) => v.said > 0);
    const given = voiceFiles(x.loaded ? x.loaded.ok : []), refused = [...new Set(x.withheld ?? [])], playedOk = typeof own.verdict !== 'string' || !/^FAIL/.test(own.verdict);
    const running = a.phase === 'running' || a.state === 'running';
    return { ...own, 'moments a line is for, on the bus': cues.map((c) => `${c.line} at ${c.t.toFixed(0)} s${c.length ? ` (${c.length})` : ''}`).join(', ') || 'none',
      'narration, by the engine\'s own word': off.length ? `NOT on at ${off.length} of ${looks.length} looks` : `on at every one of ${looks.length} looks`,
      'cues the engine counted as unread for want of a recording': missed, 'lines begun': said,
      'recordings refused to the page': refused.length ? `${refused.length}: ${refused.slice(0, 8).join(', ')}` : 'none was asked for',
      'files that could be a voice, given to the page all the same': given.length ? given.slice(0, 8).join(', ') : 'none',
      'the sound engine': running ? 'running' : `phase ${a.phase ?? a.state ?? '?'}`, 'the outing': typeof own.verdict === 'string' ? own.verdict : 'no verdict of its own',
      verdict: !running ? `SKIP: the sound engine was not running (phase ${a.phase ?? a.state ?? '?'}): nothing to judge, and not a pass`
        : off.length === looks.length ? 'SKIP: narration was saved On and the engine says it was off throughout: the case of a missing recording did not arise, and this is not a pass'
        : said > 0 ? `FAIL: with every recording kept from the page, ${said} line(s) were begun all the same (the first by ${first.t.toFixed(1)} s): somebody read`
        : given.length ? `FAIL: with the narrator's recordings kept from the page, the page was given ${given.length} other file(s) that could be a voice: ${given.slice(0, 4).join(', ')}`
        : missed === 0 ? `SKIP: nothing was said, but the engine never wanted a line either (no cue counted as unread; moments on the bus: ${cues.map((c) => c.line).join(', ') || 'none'}): silence with nothing asked proves nothing, and this is not a pass`
        : !playedOk ? `FAIL: nothing was said, but the outing itself did not pass (${String(own.verdict).slice(0, 80)})`
        : `PASS: with its recordings not there the game was silent: ${missed} cue(s) went unread, no line was begun by anyone, and no other voice was given to the page` };
  },
};
