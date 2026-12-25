// fly-mirror.mjs — the game's picture on a machine whose headless browser presents nothing.
// (04 Seaplanes; written for the Linux box, 2026-12-09.)
//
// On the box, headless Chrome reaches the graphics card only with the Vulkan surface switched off
// (`--disable-vulkan-surface`), and then a WebGPU canvas is never presented: the game runs at full
// speed, the interface is drawn, and the canvas is black in every page screenshot and in the
// harness's screencast. The engine can draw its finished frame into a texture of its own instead of
// the canvas (`post.outputTexture`, made for its headless bench). This reads that texture back from
// the card a number of times a second and paints it on a 2D canvas laid exactly over the game's
// canvas, under the interface. A page screenshot and the harness's capture then show what a player
// would see. The picture arrives late when the card is shared (up to a second, measured with three
// games on the box's card): before a still, wait for a fresh frame with mirrorFresh(); in a captured
// run under load the picture can trail the interface by that much. It changes nothing the game computes; it costs a copy of the frame each time (about
// 4 MB at 1280 × 720), so a run with the mirror on is for looking at, never for timing.
//
//   in a script:   await page.evaluate(installMirror, { fps: 30 })        (after the game has started)
//   in a policy:   policy: withMirror(function (s, t, mem, goal) { … })   (installs it in a captured run when FLY_MIRROR is set)
//
// Use it only where the canvas is not presented. On the Mac the canvas is, and the mirror would
// only take its picture away.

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
  const st = { frames: 0, out: null, w: 0, h: 0, padded: 0, last: 0, stop: false, img: null, ring: [], format: String(GPU.format), shownAt: 0, lagMs: 0 };
  window.__FLY_MIRROR = st;
  const swap = st.format.startsWith('bgra');
  const fit = () => {
    const w = canvas.width, h = canvas.height;
    const r = canvas.getBoundingClientRect();
    m.style.left = r.left + 'px'; m.style.top = r.top + 'px'; m.style.width = r.width + 'px'; m.style.height = r.height + 'px';
    if (st.out && st.w === w && st.h === h) return;
    st.w = w; st.h = h; st.padded = Math.ceil((w * 4) / 256) * 256;
    st.out = new Texture({ width: w, height: h, format: GPU.format, usage: ['render', 'copySrc', 'sample'], label: 'fly mirror' });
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
    if (now - st.last < 1000 / fps - 3) return;
    let slot = st.ring.find((s) => !s.busy);
    if (!slot) {
      if (st.ring.length >= 3) return; // three copies still on their way: skip this frame
      slot = { busy: false, dead: false, buffer: GPU.device.createBuffer({ label: 'fly mirror', size: st.padded * st.h, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) };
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
        // when the frame now on show was asked for, and how late it arrived (a shared card can make this a second)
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
 * Wait until the mirror shows a frame that was asked for after this call (runs in the page). The read-back
 * comes back late when the card is busy (measured on the box with three games on it: up to a second), so a
 * still taken straight after a change of view can show the view before. Call this before every screenshot.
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

/**
 * (2026-12-25) Under 07's Astra interface the bay is not seen THROUGH the interface: Astra's surface, in its frame over
 * the bay, draws the bay's picture itself from the game's canvas. On the box that canvas is never presented, so the
 * frame drew black and the mirror lay hidden under it: every still of candidate A taken with the mirror alone was the
 * interface over a black picture. 07's own checks tell the surface to take its picture from the mirror instead
 * (`__GLASS.astra.remount(canvas)`, ui/astra-ui/checks/game.mjs); this does the same. Runs in the page; does nothing
 * where there is no Astra surface (?ui=port, a build without 07) or no mirror.
 */
export async function mirrorToAstra() {
  const m = document.querySelector('#fly-mirror'), g = window.__GLASS;
  if (!m || !g || !g.astra || typeof g.astra.remount !== 'function') return false;
  if (window.__FLY_MIRROR && window.__FLY_MIRROR.toAstra) return true;
  await g.astra.remount(m);
  if (window.__FLY_MIRROR) window.__FLY_MIRROR.toAstra = true;
  return true;
}

/**
 * A policy that installs the mirror in the page before its first step, when FLY_MIRROR is set in the
 * environment (the box). The harness sends a policy to the page as its source text, so the wrapped
 * policy's source is an expression that installs the mirror and gives back the policy itself.
 */
export function withMirror(policy, { fps = Number(process.env.FLY_MIRROR_FPS ?? 30) } = {}) {
  // only a captured run needs the picture; an uncaptured one keeps its frame time to itself
  if (!process.env.FLY_MIRROR || !process.argv.includes('--capture')) return policy;
  const src = `(() => { (${installMirror.toString()})({ fps: ${fps} }).then(() => new Promise((r) => setTimeout(r, 1500))).then(() => (${mirrorToAstra.toString()})()).catch((e) => console.warn('fly-mirror: ' + e.message)); return (${policy.toString()}); })()`;
  const wrapped = function (...args) { return policy(...args); };
  wrapped.toString = () => src;
  return wrapped;
}
