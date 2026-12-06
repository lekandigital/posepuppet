// Capturing a run: the page's frames as JPEGs while it plays, for the video and the contact sheet.
//
// Frames are the largest thing this work writes (measured Dec 5: 58 a second at 90 KB each, 5.1 MB
// a second). So: frames are kept at the video's own rate (30 a second), a captured run is refused
// when the disk is under the capture limit, and the frames are deleted when the run ends, however
// it ends. A captured run is for looking at; timings come from uncaptured runs.

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { screencast } from './browser.mjs';
import { LIMITS } from '../../arcade/lib/limits.mjs';
import { diskFreeGiB } from '../../arcade/lib/machine.mjs';

/** throws (with a plain message) when a captured run may not start */
export function captureAllowed() {
  const free = diskFreeGiB();
  if (free !== null && free < LIMITS.TW_MAC_CAPTURE_GB) {
    throw new Error(`captured run refused: ${free} GiB free on ${LIMITS.TW_MAC_VOLUME}, the limit is ${LIMITS.TW_MAC_CAPTURE_GB} GiB. ` +
      'Push kept videos to the store (tools/arcade/store.sh push ... --remove-local), delete frames and builds you generated, or run without --capture.');
  }
  return free;
}

const live = new Set();
let hooked = false;
function hook() {
  if (hooked) return;
  hooked = true;
  const all = () => { for (const d of live) { try { rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } };
  process.on('exit', all);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { all(); process.exit(sig === 'SIGINT' ? 130 : 143); });
}

/**
 * Start writing frames to <outDir>/frames. Returns { frames, stop(), cleanup(), stats() }.
 * frames: [{ file, t }] with t = ms on the run clock (t0Epoch is the run's zero on the page's wall clock).
 */
export async function startCapture({ context, page, outDir, width, height, t0Epoch, fps = LIMITS.TW_CAPTURE_FPS }) {
  captureAllowed();
  hook();
  const dir = resolve(outDir, 'frames');
  mkdirSync(dir, { recursive: true });
  live.add(dir);
  const frames = [];
  const gapMs = (1000 / fps) * 0.93; // the screencast's own clock jitters by a millisecond or two
  let n = 0, lastT = -Infinity, bytes = 0, seen = 0, first = null, last = null;
  const stopCast = await screencast(context, page, (buf, tsSec) => {
    const t = tsSec * 1000;
    seen++;
    if (t - lastT < gapMs) return;
    lastT = t;
    const file = resolve(dir, `${String(n++).padStart(5, '0')}.jpg`);
    writeFileSync(file, buf);
    bytes += buf.length;
    first ??= t; last = t;
    frames.push({ file, t: t - t0Epoch });
  }, { maxWidth: width, maxHeight: height, everyNthFrame: Math.max(1, Math.round(60 / fps)) });
  return {
    frames,
    stop: stopCast,
    /** delete the frames (always called: after the video is made, or when the run fails) */
    cleanup() { rmSync(dir, { recursive: true, force: true }); rmSync(resolve(outDir, 'frames.txt'), { force: true }); live.delete(dir); },
    stats() {
      const seconds = first !== null && last > first ? (last - first) / 1000 : 0;
      return { targetFps: fps, frames: n, framesOffered: seen, seconds: +seconds.toFixed(1), fps: seconds ? +(n / seconds).toFixed(1) : 0, frameMB: +(bytes / 2 ** 20).toFixed(1), mbPerSecond: seconds ? +(bytes / 2 ** 20 / seconds).toFixed(2) : 0 };
    },
  };
}
