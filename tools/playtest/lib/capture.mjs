// Capturing a run: the page's frames while it plays, as one video. Nothing is ever deleted.
//
// History. Keel wrote every frame as a JPEG and deleted them at the end (2.6 MB a second while it
// ran). The lab's first version (2026-12-09) encoded ten-second pieces and deleted each piece's
// frames as it went. Both DELETE files, on a disk where nothing is to be deleted without Lekan's
// word, and both leave scratch behind when a run is killed.
//
// Now (2026-12-20) no frame touches the disk. Each frame the browser hands over is written
// straight into one ffmpeg process's input, and the only file is the video itself, growing as the
// run plays. It is written in fragments, so a run that is killed half way leaves a video that
// still plays up to the moment it stopped. There is no scratch folder, no cleanup step and no
// exit hook: this file contains no call that removes anything.
//
// The video keeps the run's clock: its frame k is the page at k / 30 seconds on the run's clock
// (a frame the browser was late with is held; one it sent early is dropped), so a moment in the
// record can be found in the video by its time. `firstT` is the run-clock time of frame 0.
//
// Bounds. A capture stops taking frames after `maxSeconds` (default 900; `--capture-max=`), and
// says so in its stats (`truncated`). It is refused when the disk is under the capture limit, and
// when the free space is less than twice what a capture of that length needs (measured: about
// 16 MB a minute at 960 pixels wide). A captured run is for looking at; timings come from
// uncaptured runs.

import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { screencast } from './browser.mjs';
import { LIMITS } from '../../arcade/lib/limits.mjs';
import { diskFreeGiB } from '../../arcade/lib/machine.mjs';

export const VIDEO_MB_PER_MINUTE = 18; // measured 2026-12-09 on the box: 15 to 35 MB for runs of 1 to 2.2 minutes at crf 27

/** throws (with a plain message) when a captured run of this length may not start */
export function captureAllowed(seconds = 0) {
  const free = diskFreeGiB();
  if (free !== null && free < LIMITS.TW_MAC_CAPTURE_GB) {
    throw new Error(`captured run refused: ${free} GiB free on ${LIMITS.TW_MAC_VOLUME}, the limit is ${LIMITS.TW_MAC_CAPTURE_GB} GiB. Run without --capture, or ask Lekan what may be moved or removed: this tool deletes nothing.`);
  }
  const needGiB = (2 * VIDEO_MB_PER_MINUTE * (seconds / 60)) / 1024;
  if (free !== null && seconds > 0 && free - needGiB < LIMITS.TW_MAC_RUN_GB) {
    throw new Error(`captured run refused: a capture of ${Math.round(seconds)} s may write ${(needGiB * 512).toFixed(0)} MB and would leave under ${LIMITS.TW_MAC_RUN_GB} GiB free (now ${free} GiB). Shorten it (--capture-max=<seconds>) or run without --capture.`);
  }
  return free;
}

/**
 * Start capturing into <outDir>/video.mp4. Returns:
 *   stop()      stop taking frames
 *   finish()    close the video → { video, firstT, seconds, errors } (video null when no frame was taken)
 *   abort()     the run failed: close the video as it is (it is kept, and it plays)
 *   stats()     { targetFps, frames, framesOffered, held, dropped, seconds, fps, videoMB, truncated, maxSeconds }
 * t0Epoch is the run's zero on the page's wall clock.
 */
export async function startCapture({ context, page, outDir, width, height, t0Epoch, fps = LIMITS.TW_CAPTURE_FPS, maxSeconds = 900, name = 'video.mp4' }) {
  captureAllowed(maxSeconds);
  const out = resolve(outDir, name);
  if (existsSync(out)) throw new Error(`capture refused: ${out} already exists and is never overwritten. Give the run a folder of its own.`);
  const errors = [];
  let stderr = '';
  const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', 'pipe:0',
    '-vf', 'scale=960:-2', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-crf', '27', '-movflags', '+frag_keyframe+empty_moov+default_base_moof', '-frag_duration', '2000000', out], { stdio: ['pipe', 'ignore', 'pipe'] });
  ff.stderr.on('data', (d) => { if (stderr.length < 2000) stderr += d; });
  ff.on('error', (e) => errors.push(`ffmpeg: ${e.message}`));
  ff.stdin.on('error', (e) => { if (errors.length < 5) errors.push(`ffmpeg input: ${e.message}`); });
  const closed = new Promise((done) => ff.on('close', (code) => { if (code !== 0 && code !== null) errors.push(`ffmpeg exit ${code}: ${stderr.trim().slice(0, 300)}`); done(code); }));

  let seen = 0, taken = 0, held = 0, dropped = 0, written = 0, k0 = null, last = null, lastT = null, firstRunT = null, truncated = false, ended = false;
  const stopCast = await screencast(context, page, (buf, tsSec) => {
    if (ended) return;
    seen++;
    const t = tsSec * 1000 - t0Epoch; // ms on the run's clock
    if (t < -500) return; // before the run's clock began
    const k = Math.round((t * fps) / 1000);
    if (k0 === null) { k0 = k; firstRunT = t; }
    if (t - firstRunT > maxSeconds * 1000) { truncated = true; return; }
    const want = k - k0; // this frame's place in the video
    if (want < written) { dropped++; return; } // the browser sent two frames inside one thirtieth of a second
    if (ff.stdin.writableLength > 96 * 2 ** 20) { dropped++; return; } // the encoder is far behind: frames are dropped, never queued without end
    // frames the browser was late with: the picture before is held in their place
    for (let i = written; i < want; i++) { ff.stdin.write(last ?? buf); held++; }
    ff.stdin.write(buf);
    written = want + 1; taken++; last = buf; lastT = t;
  }, { maxWidth: width, maxHeight: height, everyNthFrame: Math.max(1, Math.round(60 / fps)) });

  const end = async () => { if (!ended) { ended = true; try { ff.stdin.end(); } catch { /* already closed */ } } await closed; };
  return {
    stop: stopCast,
    async finish() {
      await end();
      if (!written || !existsSync(out)) return { video: null, firstT: 0, seconds: 0, errors };
      return { video: out, firstT: (k0 * 1000) / fps, seconds: written / fps, errors };
    },
    /** the run failed: the video so far is closed and kept (nothing is removed) */
    async abort() { await end().catch(() => {}); return existsSync(out) ? out : null; },
    stats() {
      const seconds = firstRunT !== null && lastT !== null ? (lastT - firstRunT) / 1000 : 0;
      let videoMB = null; try { videoMB = +(statSync(out).size / 2 ** 20).toFixed(1); } catch { /* not written */ }
      return { targetFps: fps, frames: taken, framesOffered: seen, held, dropped, seconds: +seconds.toFixed(1), fps: seconds ? +(taken / seconds).toFixed(1) : 0, videoMB, truncated, maxSeconds, scratchMB: 0 };
    },
  };
}
