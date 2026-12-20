// footage.mjs — does the video show the run it claims to show? (09 Playtest Lab, 2026-12-20)
//
// A captured run's record says "frame k of video.mp4 is the run's clock at firstT + k / 30". Until
// now nothing checked that, and a video could be black, frozen or seconds out of step with the
// record it was filed beside. Two things are done about it:
//
// 1. THE STAMP. During a captured run the harness lays a small strip over the top-left corner of
//    the page (two rows of eighteen cells, 12 px each: white, black, then sixteen bits, most
//    significant first, in units of 50 ms):
//      row 1   the run's clock at the moment the page was painted
//      row 2   the run's clock at which the game's frame now on show was drawn (only where the
//              picture comes through the frame mirror, which shows frames late; grey otherwise)
//    It is the harness's own element, drawn over the game, touching nothing of the game's. It is
//    read back from the finished video, so the claim is checked against the pixels themselves.
//
// 2. THE CHECK (checkFootage). A dozen frames across the video: is the picture black? frozen? what
//    does each frame's stamp say against what the record says that frame is? and how late was the
//    game's picture? → run.footage = { verdict: 'agrees' | 'disagrees' | 'black' | 'frozen' | 'no stamp', … }
//
// What it cannot say: whether what is IN the picture is right. That is what the contact sheet is
// for, and an agent or a person must look at it.
import { spawnSync } from 'node:child_process';

export const STAMP = { cell: 12, cells: 18, unitMs: 50 };

/** runs in the page (sent as source; closes over nothing) */
export function installStamp({ cell = 12, cells = 18, unitMs = 50 } = {}) {
  if (window.__LAB_STAMP) return { already: true };
  const c = document.createElement('canvas');
  c.id = 'lab-stamp'; c.width = cells * cell; c.height = 2 * cell;
  c.style.cssText = `position:fixed;left:0;top:0;width:${cells * cell}px;height:${2 * cell}px;z-index:2147483647;pointer-events:none;margin:0;padding:0;border:0;`;
  document.documentElement.appendChild(c);
  const g = c.getContext('2d');
  const st = { t0: null, stop: false, drawn: 0 };
  window.__LAB_STAMP = st;
  const row = (y, v) => {
    if (!(v >= 0 && v <= 65535)) { g.fillStyle = '#808080'; g.fillRect(0, y, cells * cell, cell); return; }
    g.fillStyle = '#fff'; g.fillRect(0, y, cell, cell); g.fillStyle = '#000'; g.fillRect(cell, y, cell, cell);
    for (let b = 0; b < 16; b++) { g.fillStyle = (v >> (15 - b)) & 1 ? '#fff' : '#000'; g.fillRect((2 + b) * cell, y, cell, cell); }
  };
  const tick = () => {
    if (st.stop) { c.remove(); window.__LAB_STAMP = null; return; }
    requestAnimationFrame(tick);
    if (st.t0 === null) { row(0, -1); row(cell, -1); return; }
    row(0, Math.round((performance.now() - st.t0) / unitMs));
    const m = window.__FLY_MIRROR;
    row(cell, m && m.shownAt ? Math.round((m.shownAt - st.t0) / unitMs) : -1);
    st.drawn++;
  };
  requestAnimationFrame(tick);
  return { installed: true };
}

const ff = (args, opts = {}) => spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', ...args], { maxBuffer: 256 * 2 ** 20, ...opts });
function sizeOf(video) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=width,height,nb_read_packets', '-of', 'csv=p=0', video], { encoding: 'utf8' });
  const [w, h, n] = (r.stdout || '').trim().split(',').map(Number);
  return Number.isFinite(w) && w > 0 ? { w, h, frames: Number.isFinite(n) ? n : 0 } : null;
}
const select = (frames) => `select='${frames.map((n) => `eq(n\\,${n})`).join('+')}'`;

/** read the stamp from frames of a video → [{ n, page, game }] (seconds on the run's clock, or null where a row cannot be read) */
export function readStamps(video, frames, { viewportWidth = 1280 } = {}) {
  const size = sizeOf(video);
  if (!size || !frames.length) return [];
  const k = size.w / viewportWidth, cellPx = STAMP.cell * k;
  const W = Math.ceil(STAMP.cells * cellPx), H = Math.ceil(2 * cellPx);
  const r = ff(['-i', video, '-vf', `${select(frames)},crop=${W}:${H}:0:0,format=gray`, '-vsync', '0', '-f', 'rawvideo', '-']);
  const buf = r.stdout ?? Buffer.alloc(0);
  const out = [];
  for (let f = 0; f < frames.length && (f + 1) * W * H <= buf.length; f++) {
    const at = (row, cellNo) => { // the mean of a small patch at the middle of a cell
      const cx = Math.floor((cellNo + 0.5) * cellPx), cy = Math.floor((row + 0.5) * cellPx);
      let s = 0, c = 0; for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) { s += buf[f * W * H + y * W + x]; c++; }
      return s / c;
    };
    const read = (row) => {
      const white = at(row, 0), black = at(row, 1);
      if (white - black < 80) return null; // no guard cells: a grey row, or no stamp at all
      const mid = (white + black) / 2;
      let v = 0; for (let b = 0; b < 16; b++) v = (v << 1) | (at(row, 2 + b) > mid ? 1 : 0);
      return (v * STAMP.unitMs) / 1000;
    };
    out.push({ n: frames[f], page: read(0), game: read(1) });
  }
  return out;
}

/** is each of these frames black, and is it the same picture as the one before? (the strip under the stamp is left out) */
function pictureStats(video, frames) {
  const r = ff(['-i', video, '-vf', `${select(frames)},crop=iw:ih-48:0:48,scale=64:36,format=gray`, '-vsync', '0', '-f', 'rawvideo', '-']);
  const buf = r.stdout ?? Buffer.alloc(0), N = 64 * 36, out = [];
  for (let f = 0; f < frames.length && (f + 1) * N <= buf.length; f++) {
    let sum = 0, diff = 0;
    for (let i = 0; i < N; i++) { sum += buf[f * N + i]; if (f) diff += Math.abs(buf[f * N + i] - buf[(f - 1) * N + i]); }
    out.push({ luma: sum / N, diff: f ? diff / N : null });
  }
  return out;
}

/**
 * Check a captured run's video against its record.
 *   firstT   the run-clock time (ms) the record gives the video's first frame; fps the video's rate
 * Returns { verdict, sampled, read, offsetMs: { median, max }, gameLateMs: { median, max } | null, black, frozen, frames, note }.
 * `offsetMs` is what the stamp says minus what the record says, per sampled frame (the screencast's own delay is in it).
 */
export function checkFootage({ video, firstT = 0, fps = 30, viewportWidth = 1280, count = 12, toleranceMs = 300 }) {
  const size = sizeOf(video);
  if (!size || size.frames < 3) return { verdict: 'unreadable', sampled: 0, read: 0, note: 'the video could not be read' };
  const n = Math.min(count, size.frames);
  const frames = [...new Set(Array.from({ length: n }, (_, i) => Math.min(size.frames - 1, Math.round(((i + 0.5) / n) * size.frames))))];
  const stamps = readStamps(video, frames, { viewportWidth });
  const pics = pictureStats(video, frames);
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
  const offs = stamps.filter((s) => s.page !== null).map((s) => Math.round(s.page * 1000 - (firstT + (s.n * 1000) / fps)));
  const late = stamps.filter((s) => s.page !== null && s.game !== null).map((s) => Math.round((s.page - s.game) * 1000));
  const black = pics.length ? pics.filter((p) => p.luma < 6).length / pics.length : 0;
  const frozen = pics.length > 2 ? pics.slice(1).filter((p) => p.diff !== null && p.diff < 0.3).length / (pics.length - 1) : 0;
  const worst = offs.length ? Math.max(...offs.map(Math.abs)) : null;
  let verdict, note;
  if (black > 0.5) { verdict = 'black'; note = `${Math.round(black * 100)} % of the sampled frames are black: the record cannot be checked against this video`; }
  else if (frozen >= 0.99) { verdict = 'frozen'; note = 'every sampled frame shows the same picture: the video did not follow the run'; }
  else if (!offs.length) { verdict = 'no stamp'; note = 'no run-clock stamp could be read (the run was not stamped, or the strip is covered): the timing of the video is unchecked'; }
  else if (worst <= toleranceMs) { verdict = 'agrees'; note = `the video's own stamp agrees with the record: ${offs.length} frames read, at most ${worst} ms apart`; }
  else { verdict = 'disagrees'; note = `the video's stamp and the record are up to ${worst} ms apart (tolerance ${toleranceMs}): a moment found in the record is NOT where the record says it is in the video`; }
  return { verdict, note, sampled: frames.length, read: offs.length, offsetMs: offs.length ? { median: med(offs), max: worst } : null, gameLateMs: late.length ? { median: med(late), max: Math.max(...late) } : null,
    black: +black.toFixed(2), frozen: +frozen.toFixed(2), frames: stamps.map((s, i) => ({ n: s.n, page: s.page, game: s.game, luma: pics[i] ? Math.round(pics[i].luma) : null })) };
}
