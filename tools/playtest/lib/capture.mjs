// Capturing a run: the page's frames while it plays, for the video and the looked-at pack.
//
// Frames are the largest thing this work writes (measured Dec 5: 58 a second at 90 KB each, 5.1 MB
// a second; Keel halved that by keeping 30 a second). A ten-minute outing was still 1.6 GB of
// frames before its video was made. So (09 Playtest Lab): frames are encoded IN ROLLING PIECES.
// Every `pieceSeconds` of play the frames so far are handed to ffmpeg, which makes a short piece
// of video, and the frames are deleted as soon as that piece exists. At the end the pieces are
// joined without re-encoding. However long the run, the scratch on disk is the frames of the
// pieces still being encoded plus the pieces themselves: tens of megabytes, measured and recorded
// as `peakScratchMB` in every captured run's record.
//
// A captured run is refused when the disk is under the capture limit, and frames and pieces are
// deleted when the run ends, however it ends. A captured run is for looking at; timings come from
// uncaptured runs.

import { mkdirSync, rmSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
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
 * Start capturing. Returns:
 *   stop()      stop taking frames
 *   finish()    encode what is left, join the pieces into <outDir>/video.mp4 → { video, firstT, seconds } (video null when nothing was captured)
 *   cleanup()   delete frames and pieces (always called: after finish, or when the run fails)
 *   stats()     { targetFps, frames, framesOffered, seconds, fps, frameMB, mbPerSecond, pieces, peakScratchMB }
 * t0Epoch is the run's zero on the page's wall clock; a frame's time is ms on the run's clock.
 */
export async function startCapture({ context, page, outDir, width, height, t0Epoch, fps = LIMITS.TW_CAPTURE_FPS, pieceSeconds = Number(process.env.PLAYTEST_PIECE_SECONDS ?? 10) }) {
  captureAllowed();
  hook();
  const dir = resolve(outDir, 'frames'), pdir = resolve(outDir, 'pieces');
  mkdirSync(dir, { recursive: true }); mkdirSync(pdir, { recursive: true });
  live.add(dir); live.add(pdir);
  const gapMs = (1000 / fps) * 0.93; // the screencast's own clock jitters by a millisecond or two
  let n = 0, lastT = -Infinity, bytes = 0, seen = 0, first = null, last = null;
  let scratch = 0, peak = 0; // bytes on disk now (frames not yet encoded + pieces), and the most there ever was
  const bump = (d) => { scratch += d; if (scratch > peak) peak = scratch; };
  let piece = { k: 0, files: [], startT: null };
  const pieces = []; // { file, startT, frames }
  const errors = [];
  let chain = Promise.resolve(); // pieces are encoded one at a time, in order

  const closePiece = (nextStartT) => {
    const p = piece;
    piece = { k: p.k + 1, files: [], startT: null };
    if (!p.files.length) return;
    const list = p.files.map((f, i) => { const next = p.files[i + 1]; const d = Math.max(0.001, ((next ? next.t : nextStartT) - f.t) / 1000); return `file '${f.file}'\nduration ${d.toFixed(4)}`; });
    list.push(`file '${p.files.at(-1).file}'`);
    const listPath = resolve(dir, `piece-${String(p.k).padStart(4, '0')}.txt`);
    writeFileSync(listPath, list.join('\n') + '\n');
    // the number of output frames that keeps every piece on the run's clock to within one frame, however many there are
    const want = Math.max(1, Math.round((nextStartT * 30) / 1000) - Math.round((p.startT * 30) / 1000));
    const out = resolve(pdir, `piece-${String(p.k).padStart(4, '0')}.mp4`);
    const size = p.files.reduce((s, f) => s + f.bytes, 0);
    chain = chain.then(() => new Promise((done) => {
      const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-vf', 'fps=30,scale=960:-2', '-frames:v', String(want), '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-crf', '27', out], { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      ff.stderr.on('data', (d) => { err += d; });
      ff.on('error', (e) => { errors.push(`ffmpeg: ${e.message}`); done(); });
      ff.on('close', (code) => {
        if (code === 0 && existsSync(out)) { pieces.push({ file: out, startT: p.startT, frames: want }); bump(statSync(out).size); }
        else errors.push(`piece ${p.k}: ffmpeg exit ${code} ${err.slice(0, 200)}`);
        for (const f of p.files) rmSync(f.file, { force: true });
        rmSync(listPath, { force: true });
        bump(-size);
        done();
      });
    }));
  };

  const stopCast = await screencast(context, page, (buf, tsSec) => {
    const t = tsSec * 1000 - t0Epoch;
    seen++;
    if (tsSec * 1000 - lastT < gapMs) return;
    lastT = tsSec * 1000;
    if (t < -500) return; // before the run's clock began
    if (piece.startT !== null && t - piece.startT >= pieceSeconds * 1000) closePiece(t);
    if (piece.startT === null) piece.startT = t;
    const file = resolve(dir, `${String(n++).padStart(6, '0')}.jpg`);
    writeFileSync(file, buf);
    bytes += buf.length; bump(buf.length);
    first ??= t; last = t;
    piece.files.push({ file, t, bytes: buf.length });
  }, { maxWidth: width, maxHeight: height, everyNthFrame: Math.max(1, Math.round(60 / fps)) });

  return {
    stop: stopCast,
    async finish() {
      if (piece.files.length) closePiece(piece.files.at(-1).t + 1000 / fps);
      await chain;
      if (!pieces.length) return { video: null, firstT: 0, seconds: 0, errors };
      pieces.sort((a, b) => a.startT - b.startT);
      const listPath = resolve(pdir, 'pieces.txt');
      writeFileSync(listPath, pieces.map((p) => `file '${p.file}'`).join('\n') + '\n');
      const video = resolve(outDir, 'video.mp4');
      try { execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', video], { stdio: ['ignore', 'ignore', 'pipe'] }); }
      catch (e) { errors.push(`joining the pieces: ${String(e.stderr || e.message).slice(0, 200)}`); return { video: null, firstT: pieces[0].startT, seconds: 0, errors }; }
      return { video, firstT: pieces[0].startT, seconds: pieces.reduce((s, p) => s + p.frames, 0) / 30, errors };
    },
    /** delete the frames and the pieces (always called: after the video is made, or when the run fails) */
    cleanup() { rmSync(dir, { recursive: true, force: true }); rmSync(pdir, { recursive: true, force: true }); rmSync(resolve(outDir, 'frames.txt'), { force: true }); live.delete(dir); live.delete(pdir); },
    stats() {
      const seconds = first !== null && last > first ? (last - first) / 1000 : 0;
      return { targetFps: fps, frames: n, framesOffered: seen, seconds: +seconds.toFixed(1), fps: seconds ? +(n / seconds).toFixed(1) : 0, frameMB: +(bytes / 2 ** 20).toFixed(1), mbPerSecond: seconds ? +(bytes / 2 ** 20 / seconds).toFixed(2) : 0, pieces: pieces.length, pieceSeconds, peakScratchMB: +(peak / 2 ** 20).toFixed(1) };
    },
  };
}
