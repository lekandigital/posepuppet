// row-picture.mjs — the bay's picture under the default interface, on the box (03 Oars, 2026-12-25).
//
// Not a policy. On the box the game's WebGPU canvas is never presented, and the harness's mirror
// paints the engine's finished frame on a 2D canvas of its own (#fly-mirror) under the interface.
// The default interface (07's Astra frame) does not look through to that canvas: it draws the bay
// from the canvas it was mounted on, which on the box is black. A captured run of 2026-12-25
// showed exactly that: the interface over a black window. 07's frame has its own way of being
// handed another scene canvas (window.__GLASS.astra.remount(<canvas>), which 09's lab-frame.mjs
// uses to put the live bay back under the glass): this hands it the mirror's, once, when both
// exist. It changes only what is drawn on a machine whose canvas is not presented; on the Mac
// there is no mirror and it does nothing.
//
// PICTURE is a piece of source for a policy's page-side function (`mem` and `t` in scope);
// seeTheBay() is the same for a script that drives the page from outside.
export const PICTURE = `
  try {
    if (!mem.rowPicture && window.__FLY_MIRROR && window.__GLASS && window.__GLASS.astra && typeof window.__GLASS.astra.remount === 'function') {
      const c = document.querySelector('#fly-mirror');
      if (c) { mem.rowPicture = { at: +t.toFixed(1) }; Promise.resolve(window.__GLASS.astra.remount(c)).catch(function (e) { mem.rowPicture.error = String(e && e.message).slice(0, 160); }); }
    }
  } catch (e) { /* no interface to hand it to */ }
`;

/** runs in the page (sent as source): hand the mirror's canvas to Astra's frame; resolves with what happened */
export async function seeTheBay() {
  try {
    const c = document.querySelector('#fly-mirror');
    if (!c) return { remounted: false, why: 'no mirror canvas' };
    if (!(window.__GLASS && window.__GLASS.astra && typeof window.__GLASS.astra.remount === 'function')) return { remounted: false, why: 'the interface is not Astra\'s frame' };
    await window.__GLASS.astra.remount(c);
    return { remounted: true };
  } catch (e) { return { remounted: false, why: String(e && e.message).slice(0, 160) }; }
}

/** a policy's page-side function with the picture handed over on its first step */
export function withPicture(fn) {
  return new Function('s', 't', 'mem', 'goal', `const play = ${fn.toString()};\n  const act = play(s, t, mem, goal);\n${PICTURE}\n  return act;`);
}
