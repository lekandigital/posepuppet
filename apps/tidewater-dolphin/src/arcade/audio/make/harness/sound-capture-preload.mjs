// 06 Sound: the game's real output recorded in a page that ANOTHER owner's script opens (18's wt-trace.mjs --audio),
// without changing that script. For a TRIAL tree: copy this file into tools/playtest/ (it must sit where `playwright`
// and games/tidewater-sound.mjs resolve), and run the script through it:
//
//   SOUND_RECORD_TO=<the tape receiver's port> node --import ./tools/playtest/sound-capture-preload.mjs \
//       tools/playtest/policies/wt-trace.mjs <out> <url> m33 arcade water --real --audio --expectModel=m33-porco-rosso.glb \
//       --variant=graze --sea=calm '--flags=soundProbe&soundTapeTo=<the same port>'
//
// What it does: every browser context the process makes is given the sound-on adapter's own meter as an init script
// (so it is in the page before the game makes its audio context: the script clicks the start itself, too early for
// anything put in afterwards). The meter taps every node connected to an audio destination: an AudioWorklet counts
// peaks and samples over full scale, and with SOUND_RECORD_TO a MediaRecorder posts everything that reaches the
// loudspeakers to make/tape-receiver.mjs, as in a play through the sound-on adapter. Nothing of the page's sound is
// changed: the taps are extra connections.
import { chromium } from 'playwright';
import { METER } from './games/tidewater-sound.mjs';

const recordTo = Number(process.env.SOUND_RECORD_TO || 0) || 0;
const launch = chromium.launch.bind(chromium);
chromium.launch = async (...a) => {
  const browser = await launch(...a);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...x) => {
    const context = await newContext(...x);
    await context.addInitScript(`(${METER.toString()})(${recordTo});`);
    return context;
  };
  return browser;
};
console.error(`[sound-capture-preload] the meter${recordTo ? ` and the recorder (to 127.0.0.1:${recordTo})` : ''} will be in every page this process opens`);
