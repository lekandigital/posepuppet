// Controlled loading order on the real driver with the counting audio context.
import { done, ok } from '../_t';
import { Bank } from '../../../src/arcade/audio/graph/core';
import { lineId, LINE_GAP_S, NARRATOR_SET, OPENING_WAIT_MS, VoiceCues } from '../../../src/arcade/audio/parts/voice';
import { FakeContext, fakeFetcher, readManifest } from './_fakeaudio';
import { makeRig } from './_rig';

const start = lineId('start'), offer = lineId('offer');
const startOuting = { length: 'swim' };
const group = NARRATOR_SET.group;

{
  const r = await makeRig({}, []);
  r.emit('outing:start', startOuting);
  r.step(1);
  const v = r.audio.parts.voice;
  ok('an undecoded opening is neither played nor missed yet', !v.said && !v.missed);
  await r.audio.bank.load(group);
  r.step(0.25);
  const played = r.audio.heard.filter((h) => h.id === start);
  ok('one opening after decode, still attributed to the original event', played.length === 1 && played[0].by === 'outing:start' && played[0].lateMs >= 1000 && v.lastRead === start, played);
  r.emit('outing:start', startOuting);
  r.emit('outing:peak');
  ok('an immediate duplicate and another cue share the usual cooldown', v.said === 1);
  r.audio.setSettings({ ...r.audio.settings, voiceOn: false });
  r.audio.setSettings({ ...r.audio.settings, voiceOn: true });
  r.step(0.1);
  ok('even immediate re-enable leaves the interrupted source stopped', !v.state().speaking && v.said === 1);
  r.step(LINE_GAP_S);
  ok('a later offer still plays once', r.emit('event:offer').includes(offer) && !r.emit('event:offer').includes(offer));
}

// A real Pteranodon run entered flight 260 ms after the director launched a Swim.
for (const [type, data] of [
  ['outing:aside', {}], ['craft:board', { kind: 'bird' }], ['craft:board', { kind: 'fly' }],
  ['outing:end', {}], ['outing:start', { length: 'free' }],
] as const) {
  const r = await makeRig({}, [group]);
  r.emit('outing:start', startOuting);
  r.step(0.26);
  const voice = r.audio.parts.voice;
  const sounded = voice.state().speaking;
  r.emit(type, data);
  r.step(0.12);
  r.emit('outing:resume', {});
  r.step(0.5);
  ok(`an active opening ends on ${type} ${JSON.stringify(data)} and never restarts on resume`,
    !!sounded && !voice.state().speaking && voice.said === 1 && !voice.missed);
}

for (const [type, data] of [
  ['outing:end', {}], ['outing:aside', {}], ['craft:board', { kind: 'bird' }],
  ['craft:board', { kind: 'fly' }], ['craft:board', { kind: 'row' }], ['outing:start', { length: 'free' }],
  ['outing:start', { length: 'dip' }], ['event:accept', {}], ['switch', {}],
] as const) {
  const r = await makeRig({}, []);
  r.emit('outing:start', startOuting);
  if (type === 'switch') {
    r.audio.setSettings({ ...r.audio.settings, voiceOn: false });
    r.audio.setSettings({ ...r.audio.settings, voiceOn: true });
  } else r.emit(type, data);
  await r.audio.bank.load(group);
  r.emit('outing:resume');
  r.step(1);
  const v = r.audio.parts.voice;
  ok(`cancel pending opening on ${type} ${JSON.stringify(data)}`, !v.said && !v.missed && v.cues.opening === null);
}
{
  const cues = new VoiceCues();
  cues.observe('outing:start', startOuting, 50, true);
  cues.observe('outing:start', { length: 'voyage' }, 100, true);
  ok('before driver creation a new outing replaces the prior pending start', cues.opening === 100);
  cues.observe('event:offer', {}, 110, true);
  ok('a first offer invalidates an old start even before the driver exists', cues.opening === null && !cues.observe('event:offer', {}, 120, true));
  cues.observe('outing:start', startOuting, 200, false);
  ok('silent start keeps outing state for appropriate future cues', cues.opening === null && cues.observe('event:offer', {}, 201, true) === 'offer');
}

const warnings: string[] = [], warn = console.warn;
console.warn = (...args) => warnings.push(args.join(' '));
try {
  const r = await makeRig({}, []);
  r.emit('outing:start', startOuting);
  r.step(OPENING_WAIT_MS / 1000 + 0.1);
  await r.audio.bank.load(group);
  r.step(1);
  const v = r.audio.parts.voice;
  ok('a timeout counts one missed start and no replay', v.missed === 1 && !v.said && warnings.some((w) => w.includes(start) && w.includes('expired')));
  ok('no cooldown or fallback on a timeout', r.emit('event:offer').includes(offer));

  const manifest = readManifest(), ctx = new FakeContext();
  const fetcher = fakeFetcher(manifest), requests: string[] = [];
  const wrong = { ...manifest.sounds[start], file: 'voice/david/start.ogg' };
  manifest.sounds['voice.david.start'] = wrong;
  manifest.sounds[start] = wrong;
  const bank = new Bank(ctx as unknown as BaseAudioContext, manifest, 'base/', async (url) => {
    requests.push(url);
    if (url.endsWith('/peak.ogg')) return new ArrayBuffer(0); // fails in decode, after a successful fetch
    return fetcher(url);
  });
  await bank.load(group);
  ok('foreign ID and redirected path are rejected before fetching', requests.length === 5 && requests.every((u) => u.includes('/voxcpm2/')) && bank.unavailable(start) && bank.unavailable('voice.david.start'), requests);
  ok('a failed decode logs the exact ID and leaves other clips available', !bank.has(lineId('peak')) && bank.has(offer) && warnings.some((w) => w.includes(lineId('peak')) && w.includes('could not be loaded')));
} finally { console.warn = warn; }
done();
