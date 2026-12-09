// mirror.mjs — the game's picture on a machine whose headless browser presents nothing.
//
// This is 04 Seaplanes' fly-mirror.mjs (tools/playtest/policies/fly-mirror.mjs, 2026-12-09), moved
// into the harness as its DECISIONS.md entries of 05:05 and 06:30 asked, so that no policy has to
// be wrapped to get a picture. The technique and the measurements are 04's; what is added here is
// that the harness decides by itself when the mirror is needed.
//
// On the box, headless Chrome reaches the graphics card only with the Vulkan surface switched off
// (`--disable-vulkan-surface`), and then a WebGPU canvas is never presented: the game runs at full
// speed, the interface is drawn, and the canvas is black in every page screenshot and in the
// screencast. The engine can draw its finished frame into a texture of its own instead of the
// canvas (`post.outputTexture`, made for its headless bench). The mirror reads that texture back
// from the card a number of times a second and paints it on a 2D canvas laid exactly over the
// game's canvas, under the interface. A page screenshot and a captured run then show what a player
// would see.
//
// Two things to know (both measured by 04 on 2026-12-09):
//   - It costs a copy of the frame each time (about 4 MB at 1280 × 720): a run with the mirror on
//     is for looking at, never for timing. The harness installs it only in a captured run or just
//     before a still.
//   - The picture arrives late when the card is shared (next to nothing with one game on it, up
//     to two seconds with three). Before a still, wait for a fresh frame: `still()` below does.
//
// The page-side state is `window.__FLY_MIRROR`, the name 04's file uses, so a policy still wrapped
// in 04's `withMirror()` and this file never install two.

/** is the mirror needed on this machine? (the canvas is presented on the Mac; there the mirror would only take its picture away) */
export function mirrorWanted() {
  if (process.env.PLAYTEST_MIRROR === '0') return false;
  if (process.env.PLAYTEST_MIRROR || process.env.FLY_MIRROR) return true;
  return /--disable-vulkan-surface/.test(process.env.PLAYTEST_CHROME_ARGS ?? '');
}

/** runs in the page; self-contained (it is sent as source) */
export async function installMirror({ fps = 30 } = {}) {
  if (window.__FLY_MIRROR) return { already: true, frames: window.__FLY_MIRROR.frames };
  const [{ Texture }, { GPU }] = await Promise.all([
    import('/vendor/tidewater/src/engine/gpu/Texture.js'),
    import('/vendor/tidewater/src/engine/gpu/GPU.js'),
  ]);
  const app = window.__app, canvas = app.engine.canvas;
  const m = document.createElement('canvas');
  m.id = 'fly-mirror';
  m.style.cssText = 'position:fixed;pointer-events:none;margin:0;padding:0;border:0;';
  canvas.after(m);
  const g = m.getContext('2d');
  const st = { frames: 0, out: null, w: 0, h: 0, padded: 0, last: 0, stop: false, img: null, ring: [], format: String(GPU.format), shownAt: 0, lagMs: 0, fps };
  window.__FLY_MIRROR = st;
  const swap = st.format.startsWith('bgra');
  const fit = () => {
    const w = canvas.width, h = canvas.height;
    const r = canvas.getBoundingClientRect();
    m.style.left = r.left + 'px'; m.style.top = r.top + 'px'; m.style.width = r.width + 'px'; m.style.height = r.height + 'px';
    if (st.out && st.w === w && st.h === h) return;
    st.w = w; st.h = h; st.padded = Math.ceil((w * 4) / 256) * 256;
    st.out = new Texture({ width: w, height: h, format: GPU.format, usage: ['render', 'copySrc', 'sample'], label: 'playtest mirror' });
    m.width = w; m.height = h;
    st.img = g.createImageData(w, h);
    for (const s of st.ring) { if (!s.busy) s.buffer.destroy(); else s.dead = true; }
    st.ring = [];
  };
  const tick = (now) => {
    if (st.stop) { app.post.outputTexture = null; m.remove(); window.__FLY_MIRROR = null; return; }
    requestAnimationFrame(tick);
    fit();
    app.post.outputTexture = st.out;
    if (now - st.last < 1000 / st.fps - 3) return;
    let slot = st.ring.find((s) => !s.busy);
    if (!slot) {
      if (st.ring.length >= 3) return; // three copies still on their way: skip this frame
      slot = { busy: false, dead: false, buffer: GPU.device.createBuffer({ label: 'playtest mirror', size: st.padded * st.h, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) };
      st.ring.push(slot);
    }
    st.last = now; slot.busy = true;
    const asked = performance.now();
    const w = st.w, h = st.h, padded = st.padded;
    const enc = GPU.device.createCommandEncoder();
    enc.copyTextureToBuffer({ texture: st.out.getGPU() }, { buffer: slot.buffer, bytesPerRow: padded, rowsPerImage: h }, { width: w, height: h, depthOrArrayLayers: 1 });
    GPU.device.queue.submit([enc.finish()]);
    slot.buffer.mapAsync(GPUMapMode.READ).then(() => {
      if (!slot.dead && w === st.w && h === st.h) {
        const src = new Uint8Array(slot.buffer.getMappedRange()), d = st.img.data;
        for (let y = 0; y < h; y++) {
          let i = y * padded, o = y * w * 4;
          if (swap) for (let x = 0; x < w; x++, i += 4, o += 4) { d[o] = src[i + 2]; d[o + 1] = src[i + 1]; d[o + 2] = src[i]; d[o + 3] = 255; }
          else for (let x = 0; x < w; x++, i += 4, o += 4) { d[o] = src[i]; d[o + 1] = src[i + 1]; d[o + 2] = src[i + 2]; d[o + 3] = 255; }
        }
        g.putImageData(st.img, 0, 0);
        st.frames++;
        // when the frame now on show was asked for, and how late it arrived (a shared card can make this a second or two)
        st.shownAt = asked; st.lagMs = performance.now() - asked;
      }
      slot.buffer.unmap(); slot.busy = false;
      if (slot.dead) slot.buffer.destroy();
    }).catch(() => { slot.busy = false; });
  };
  requestAnimationFrame(tick);
  return { installed: true, format: st.format, width: canvas.width, height: canvas.height };
}

/**
 * Wait until the mirror shows a frame that was asked for after this call (runs in the page).
 * Resolves with how late the frame on show was, in ms; with -1 when there is no mirror.
 */
export function mirrorFresh() {
  const st = window.__FLY_MIRROR;
  if (!st) return Promise.resolve(-1);
  const t0 = performance.now() + 20;
  return new Promise((resolve) => {
    const tick = () => { if (!window.__FLY_MIRROR || st.shownAt >= t0 || performance.now() - t0 > 6000) resolve(Math.round(st.lagMs)); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
}

/** take the mirror away again (runs in the page) */
export function removeMirror() { if (window.__FLY_MIRROR) window.__FLY_MIRROR.stop = true; }

/** how late the mirror's picture is right now, ms (runs in the page); -1 with no mirror */
export function mirrorLag() { return window.__FLY_MIRROR ? Math.round(window.__FLY_MIRROR.lagMs) : -1; }

/**
 * One still of the page as a player would see it, on any machine: where the canvas is not
 * presented the mirror is installed (at a low rate if it was not already there), a fresh frame is
 * waited for, the picture is taken, and a mirror this call installed is taken away again.
 * Returns { lagMs } (how late the picture was; -1 where no mirror was needed).
 */
export async function still(page, path, { quality = 84, keepMirror = false } = {}) {
  let lagMs = -1, mine = false;
  if (mirrorWanted()) {
    const r = await page.evaluate(installMirror, { fps: 4 }).catch(() => null);
    mine = !!(r && r.installed);
    // The first read-back after installing can be of a texture the engine has not drawn into yet: black. (Seen on
    // 2026-12-09: two of seven stills of a soak were black.) So a mirror installed just now is given one frame to
    // throw away before the one that is waited for.
    if (mine) await page.evaluate(mirrorFresh).catch(() => -1);
    lagMs = await page.evaluate(mirrorFresh).catch(() => -1);
  }
  await page.screenshot({ path, type: 'jpeg', quality });
  if (mine && !keepMirror) await page.evaluate(removeMirror).catch(() => {});
  return { lagMs };
}
