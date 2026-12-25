// Astra's interface, mounted over the game (07 Glass).
//
// pkg/ is Astra's own reusable package, built from its source (build.mjs, MANIFEST.json). Its embedded entry
// (`mountAstra` in pkg/index.js) opens `surface.html` beside itself in a frame: an isolated same-origin
// document, so none of Astra's CSS reaches the game's elements, none of the game's reaches Astra's, and a key
// pressed in a menu is pressed in another document than the one the game listens in.
//
// This file is that same mount, with one difference forced by the game's build: Vite gives every asset a hashed
// name, so `surface.html` cannot find `./surface.css` and `./surface.js` beside it. The frame's document is
// therefore written here, word for word Astra's `public/surface.html`, with the module's address as Vite hands it
// out and the stylesheet's own text in place of the link to it.
// Everything inside the frame is Astra's: `startAstraSurface` and the `Astra` object it returns.

import surfaceUrl from './pkg/surface.js?url';
// (as text, exactly as built: a stylesheet imported by address is put through Vite's own CSS processing in a build,
// and Astra's would no longer be byte for byte Astra's)
import styleText from './pkg/surface.css?raw';
import type { Astra, AstraOptions } from './pkg/types/index';

export type { Astra, AstraOptions };
export interface Mounted {
  ui: Astra;
  frame: HTMLIFrameElement;
  win: Window;
  doc: Document;
}

/** can Astra's glass run here at all (it is WebGL 2) */
export function astraSupported(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch { return false; }
}

const abs = (u: string): string => new URL(u, document.baseURI).href;

/** One rule for the frame's document, off unless asked for (`?astraExact`). Chrome cuts a top-level page and a framed
 *  document into compositing layers differently when the document cannot scroll: the same paint is then rastered in
 *  different pieces, and about one pixel in a thousand comes out one colour level away from Astra's full-page
 *  picture (measured on Astra's 51 screens; Astra's own package in its own frame shows the same). A document that
 *  can scroll, even by one pixel, is cut as a page is, and the pictures are then identical. The price is that pixel
 *  of scroll, so it is a choice and not the default. (checks/compare.mjs, checks/embed-probe.mjs, checks/layers.mjs) */
export const EXACT_LAYERS = 'html::after{content:"";position:absolute;left:0;top:100%;width:1px;height:1px;pointer-events:none}';

/** pkg/surface.html, with the stylesheet's and the module's addresses as this build serves them */
export function surfaceDocument(exact = false): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="icon" href="data:,">
<title>Tidewater · Astra</title>
<style data-astra="surface.css">${styleText}</style>${exact ? `\n<style>${EXACT_LAYERS}</style>` : ''}
</head>
<body>
<canvas id="bay" aria-hidden="true"></canvas>
<div id="root"></div>
<script type="module" src="${abs(surfaceUrl)}"></script>
</body>
</html>
`;
}

/** pkg/index.js `mountAstra`: a frame in `container`, Astra's surface started in it. Mount once; `destroy()` at teardown. */
export async function mountFrame(container: HTMLElement, options: AstraOptions = {}, exact = false): Promise<Mounted> {
  const frame = document.createElement('iframe');
  frame.title = 'Tidewater Astra';
  frame.style.cssText = 'display:block;width:100%;height:100%;border:0;background:transparent';
  const loaded = new Promise<void>((resolve, reject) => {
    frame.addEventListener('load', () => resolve(), { once: true });
    frame.addEventListener('error', () => reject(new Error("Could not open Astra's UI module")), { once: true });
  });
  frame.srcdoc = surfaceDocument(exact);
  container.append(frame);
  try {
    await loaded;
    const win = frame.contentWindow as (Window & { startAstraSurface?: (config: AstraOptions) => Promise<Astra> }) | null;
    // (a module script that has not run yet when `load` fires would be a fault of the build: say so plainly)
    const start = win?.startAstraSurface;
    if (!win || !start) throw new Error("Astra's surface module did not start in its frame");
    const api = await start(options);
    let closed = false;
    const ui: Astra = {
      update: (data) => { if (!closed) api.update(data); },
      read: () => { if (closed) throw new Error('Astra has been unmounted'); return api.read(); },
      show: (page, state) => { if (!closed) api.show(page, state); },
      back: () => { if (!closed) api.back(); },
      resume: () => { if (!closed) api.resume(); },
      finish: () => { if (!closed) api.finish(); },
      embark: (animal) => { if (!closed) api.embark(animal); },
      focus: () => { if (!closed) api.focus(); },
      present: () => { if (!closed) api.present(); },
      destroy() {
        if (closed) return;
        closed = true;
        try { api.destroy(); } finally { frame.remove(); }
      },
    };
    return { ui, frame, win, doc: frame.contentDocument as Document };
  } catch (error) {
    frame.remove();
    throw error;
  }
}
