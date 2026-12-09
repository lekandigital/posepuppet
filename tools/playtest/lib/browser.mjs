// Browser launch for playtests. Never opens a real camera: every page gets a getUserMedia that
// rejects (unless a fake-camera clip is given, which uses Chrome's file-backed fake device).
//
//   Mac (Apple Silicon, the test machine): installed Google Chrome, headless, Metal ANGLE + WebGPU.
//   Box / CI: PLAYTEST_SOFTWARE=1 → SwiftShader (correctness only; fps numbers are not product numbers).

import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { acquireMeasure, acquirePlaySlot, machineBusy } from '../../arcade/lib/locks.mjs';
import { LIMITS } from '../../arcade/lib/limits.mjs';
import { diskFreeGiB } from '../../arcade/lib/machine.mjs';

// Every browser that runs a game takes one of the machine's two play slots (or, for a measurement,
// the machine alone) before it starts, and gives it back when it closes. `slot`: 'play' (default),
// 'measure', or 'none' for a browser that does not run a game (the caller says why).
export async function launch({ viewport = { width: 1280, height: 720 }, fakeCamera = null, software = !!process.env.PLAYTEST_SOFTWARE, headless = true, slot = 'play', label = '' } = {}) {
  const free = diskFreeGiB();
  if (slot !== 'none' && free !== null && free < LIMITS.TW_MAC_RUN_GB) {
    throw new Error(`game run refused: ${free} GiB free on ${LIMITS.TW_MAC_VOLUME}, the limit is ${LIMITS.TW_MAC_RUN_GB} GiB. Free space you generated (frames, videos, builds), or write to COORDINATION/LEKAN.md.`);
  }
  const what = label || process.argv.slice(1).join(' ').replace(/\S*\/(tools\/)/, '$1').slice(0, 100);
  const lock = slot === 'measure' ? await acquireMeasure({ label: what }) : slot === 'play' ? await acquirePlaySlot({ label: what }) : null;
  try {
    const out = await launchBrowser({ viewport, fakeCamera, software, headless });
    out.lock = lock;
    /** other game runs and transfers on the machine right now (for the run's record) */
    out.others = () => machineBusy(lock ? lock.file : null);
    if (lock) out.browser.on('disconnected', () => lock.release());
    return out;
  } catch (e) {
    if (lock) lock.release();
    throw e;
  }
}

async function launchBrowser({ viewport, fakeCamera, software, headless }) {
  const args = [
    '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--disable-gpu-watchdog', '--disable-hang-monitor',
    '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--enable-precise-memory-info', // (09: the page's memory read every five seconds, for a soak; it changes nothing the page does)
  ];
  if (software) args.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-webgpu-adapter=swiftshader');
  else if (process.platform === 'darwin') args.push('--use-angle=metal');
  // extra Chrome arguments for a machine this file does not know (the Linux box's own GPU needs Vulkan
  // switched on): PLAYTEST_CHROME_ARGS="--enable-features=Vulkan --use-angle=vulkan"
  if (process.env.PLAYTEST_CHROME_ARGS) args.push(...process.env.PLAYTEST_CHROME_ARGS.split(/\s+/).filter(Boolean));
  if (fakeCamera) {
    args.push('--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${fakeCamera}`);
  } else {
    args.push('--deny-permission-prompts');
  }
  const browser = await chromium.launch({
    headless,
    channel: process.env.PLAYTEST_CHANNEL ?? (process.platform === 'darwin' && !software ? 'chrome' : undefined),
    args,
  });
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, permissions: fakeCamera ? ['camera'] : [] });
  if (!fakeCamera) {
    await context.addInitScript(() => {
      if (navigator.mediaDevices) {
        navigator.mediaDevices.getUserMedia = async () => {
          throw new DOMException('No camera in playtest runs', 'NotAllowedError');
        };
      }
    });
  }
  return { browser, context };
}

/** Inject the in-page agent (bundled IIFE) into every page of the context. */
export async function injectAgent(context, bundlePath) {
  await context.addInitScript({ content: readFileSync(bundlePath, 'utf8') });
}

/** CDP screencast → callback(jpegBuffer, pageTimestampSec). Returns stop(). */
export async function screencast(context, page, onFrame, { maxWidth = 1280, maxHeight = 720, quality = 80, everyNthFrame = 1 } = {}) {
  const cdp = await context.newCDPSession(page);
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    try {
      onFrame(Buffer.from(data, 'base64'), metadata.timestamp);
    } finally {
      cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    }
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality, maxWidth, maxHeight, everyNthFrame });
  return async () => {
    await cdp.send('Page.stopScreencast').catch(() => {});
    await cdp.detach().catch(() => {});
  };
}

/** Facts about the rendering environment, for the report. */
export async function environment(page) {
  return page.evaluate(async () => {
    const out = { ua: navigator.userAgent, webgl: null, webgpu: null, dpr: devicePixelRatio, size: [innerWidth, innerHeight] };
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      out.webgl = gl ? (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : null;
    } catch { /* none */ }
    try {
      const a = navigator.gpu ? await navigator.gpu.requestAdapter() : null;
      out.webgpu = a ? { vendor: a.info?.vendor, architecture: a.info?.architecture, description: a.info?.description, fallback: a.isFallbackAdapter ?? a.info?.isFallbackAdapter ?? null } : null;
    } catch { /* none */ }
    return out;
  });
}
