// lib.mjs — what compare.mjs, noise.mjs and the probes share (07 Glass, astra-ui checks).
//
// The capture mirrors Astra's own harness, /Users/lekan/Dev/tidewater-astra-ui/tests/compare.mjs + tests/browser.mjs:
// installed Chrome (channel "chrome", headless, the same five flags), one page per target made with
// viewport 1535x1024, deviceScaleFactor 2, reducedMotion "reduce", colorScheme "light", a 9 s default timeout, the
// same init script (1000 ms and 50 ms intervals become hour-long), then per case: viewport override, goto, wait for
// #bay[data-ready], document.fonts.ready, the `menu` click, mouse to (2,2), 430 ms, page.screenshot() (the
// viewport: Astra's harness passes no fullPage, and its recorded dims are viewport x 2), then the layout boxes.
// Nothing here writes outside the --out folder; the tools are imported from Astra's node_modules, read only.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, resolve, sep, join } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";

export const DEFAULT_TOOLS = "/Users/lekan/Dev/tidewater-astra-ui/node_modules";
export const DEFAULT_CASES =
  "/Users/lekan/Dev/tidewater-astra-ui/evidence/comparison.json";
export const DEFAULT_REF = "http://127.0.0.1:4708";
export const desktop = { width: 1535, height: 1024 };
export const CHROME_ARGS = [
  "--enable-webgl",
  "--disable-background-networking",
  "--enable-unsafe-swiftshader",
  "--no-first-run",
  "--disable-sync",
];

export function arg(name, fallback) {
  const hit = process.argv.find(
    (x) => x === "--" + name || x.startsWith("--" + name + "="),
  );
  if (!hit) return fallback;
  return hit.includes("=") ? hit.slice(name.length + 3) : true;
}

/** a folder that must not exist yet: nothing here ever overwrites an earlier run */
export function newFolder(out) {
  if (!out || out === true) throw new Error("--out=<new folder> is required");
  const dir = resolve(out);
  if (existsSync(dir))
    throw new Error("--out already exists, choose a new folder: " + dir);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** playwright-core and sharp from Astra's node_modules (imported, never written); TMPDIR is ours */
export function loadTools(toolsDir, tmpDir) {
  mkdirSync(tmpDir, { recursive: true });
  process.env.TMPDIR = tmpDir;
  const require = createRequire(join(resolve(toolsDir), "_"));
  const { chromium } = require("playwright-core");
  const sharp = require("sharp");
  const version = (name) =>
    JSON.parse(
      readFileSync(join(resolve(toolsDir), name, "package.json"), "utf8"),
    ).version;
  return {
    chromium,
    sharp,
    versions: {
      "playwright-core": version("playwright-core"),
      sharp: version("sharp"),
    },
  };
}

export function launch(chromium, extraArgs = []) {
  return chromium.launch({
    channel: "chrome",
    headless: true,
    args: [...CHROME_ARGS, ...extraArgs],
  });
}

const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".txt": "text/plain",
  ".md": "text/plain",
};

/** a static server of our own on 127.0.0.1, sending the headers the reference server sends (it only reads) */
export async function serveStatic(rootDir, port = 0, virtual = {}) {
  const root = resolve(rootDir);
  const log = [];
  const server = createServer(async (req, res) => {
    try {
      const host = "127.0.0.1:" + server.address().port;
      if (req.headers.host !== host || !["GET", "HEAD"].includes(req.method)) {
        res.writeHead(403);
        res.end();
        return;
      }
      const path = decodeURIComponent(
        new URL(req.url, "http://" + host).pathname,
      );
      const file = resolve(
        root,
        "." + (path.endsWith("/") ? path + "index.html" : path),
      );
      if (!file.startsWith(root + sep)) throw new Error("outside the root");
      // `virtual` = { "/name.html": text | (root) => text }: pages that exist only in this server's memory
      const made = Object.hasOwn(virtual, path) ? virtual[path] : null;
      const contents =
        made === null
          ? await readFile(file)
          : Buffer.from(typeof made === "function" ? await made(root) : made);
      res.writeHead(200, {
        "Content-Type": MIME[extname(file)] ?? "application/octet-stream",
        "Content-Length": contents.length,
        "Cache-Control": "no-store",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(req.method === "HEAD" ? undefined : contents);
    } catch {
      log.push(req.url);
      res.writeHead(404, { "Cache-Control": "no-store" });
      res.end("Not found");
    }
  });
  await new Promise((ok, fail) =>
    server.once("error", fail).listen(port, "127.0.0.1", ok),
  );
  return {
    url: "http://127.0.0.1:" + server.address().port,
    missing: log,
    close() {
      server.closeAllConnections();
      server.close();
    },
  };
}

/** the author's verified list: id, name, url, dims (device pixels = viewport x 2) */
export function readCases(path) {
  const list = JSON.parse(readFileSync(path, "utf8"));
  if (!Array.isArray(list)) throw new Error("not a list: " + path);
  return list.map((c) => {
    const width = c.dims[0] / 2,
      height = c.dims[1] / 2;
    const own = width !== desktop.width || height !== desktop.height;
    return {
      id: c.id,
      name: c.name,
      url: c.url,
      ...(own ? { width, height } : {}),
      dims: c.dims,
      extra: false,
      author: { design: c.design, implementation: c.implementation },
    };
  });
}

/** the extra viewports asked for: today, light Settings and light Controls, four phone sizes and large text */
export function extraCases(cases) {
  const pick = (url) => {
    const c = cases.find((x) => x.url === url && !x.width);
    if (!c) throw new Error("no desktop case with url " + url);
    return c;
  };
  const bases = [
    pick("/?view=today&preview=light"),
    pick("/?view=settings&preview=light"),
    pick("/?view=controls&preview=light"),
  ];
  const sizes = [
    [390, 844],
    [844, 390],
    [320, 680],
    [320, 640],
  ];
  const out = [];
  for (const b of bases)
    for (const [width, height] of sizes)
      out.push({
        id: `x-${b.id}-${width}x${height}`,
        name: `${b.name} · ${width}×${height}`,
        url: b.url,
        width,
        height,
        dims: [width * 2, height * 2],
        extra: true,
        of: b.id,
      });
  for (const b of bases)
    out.push({
      id: `x-${b.id}-large`,
      name: `${b.name} · large text`,
      url: b.url + "&large=1",
      dims: [desktop.width * 2, desktop.height * 2],
      extra: true,
      of: b.id,
    });
  return out;
}

export const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

/** Astra's init script, character for character in effect: 1000 ms and 50 ms intervals become hour-long */
export function slowIntervals() {
  const every = setInterval;
  window.setInterval = (f, t, ...args) =>
    every(f, t === 1000 || t === 50 ? 3600000 : t, ...args);
}

/** one page per target, made as Astra's harness makes them */
export async function makePage(browser, record, { initScript = true } = {}) {
  const p = await browser.newPage({
    viewport: desktop,
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
    colorScheme: "light",
  });
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => record.errors.push("pageerror: " + e.message));
  p.on("response", (r) => {
    if (!r.ok()) record.errors.push("response " + r.status() + ": " + r.url());
  });
  p.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning")
      record.console.push(m.type() + ": " + m.text().slice(0, 300));
  });
  if (initScript) await p.addInitScript(slowIntervals);
  return p;
}

/** what the document the interface lives in reports about its surroundings (read after the picture is taken) */
function surroundings() {
  const bay = document.querySelector("#bay");
  const r = bay?.getBoundingClientRect();
  const q = (m) => matchMedia(m).matches;
  const a = document.activeElement;
  const cs = bay ? getComputedStyle(bay) : null;
  const html = getComputedStyle(document.documentElement);
  const body = getComputedStyle(document.body);
  return {
    href: location.href,
    top: window === window.top,
    devicePixelRatio,
    inner: [innerWidth, innerHeight],
    outer: [outerWidth, outerHeight],
    client: [
      document.documentElement.clientWidth,
      document.documentElement.clientHeight,
    ],
    scroll: [
      document.documentElement.scrollWidth,
      document.documentElement.scrollHeight,
    ],
    scrolled: [scrollX, scrollY],
    visualViewport: visualViewport
      ? [visualViewport.width, visualViewport.height, visualViewport.scale]
      : null,
    screen: [screen.width, screen.height],
    bay: bay
      ? {
          buffer: [bay.width, bay.height],
          box: [r.x, r.y, r.width, r.height],
          ready: bay.dataset.ready ?? null,
          regions: bay.dataset.regions ?? null,
          position: cs.position,
        }
      : null,
    canvases: [...document.querySelectorAll("canvas")].map((c) => {
      const b = c.getBoundingClientRect();
      return [c.id || c.className || "canvas", c.width, c.height, b.x, b.y, b.width, b.height];
    }),
    hasFocus: document.hasFocus(),
    active: a
      ? a.tagName.toLowerCase() +
        (a.id ? "#" + a.id : "") +
        (typeof a.className === "string" && a.className
          ? "." + a.className.trim().split(/\s+/).join(".")
          : "")
      : null,
    focusVisible: a ? a.matches(":focus-visible") : false,
    hover: [...document.querySelectorAll(":hover")].length,
    visibility: document.visibilityState,
    media: {
      reducedMotion: q("(prefers-reduced-motion: reduce)"),
      dark: q("(prefers-color-scheme: dark)"),
      coarse: q("(pointer: coarse)"),
      fine: q("(pointer: fine)"),
      hoverHover: q("(hover: hover)"),
      max939: q("(max-width:939px)"),
      short530: q("(max-height:530px) and (max-width:939px)"),
      standalone: q("(display-mode: standalone)"),
    },
    htmlClass: document.documentElement.className,
    theme: document.documentElement.dataset.theme ?? null,
    bodyClass: document.body.className,
    htmlBackground: html.backgroundColor,
    bodyBackground: body.backgroundColor,
    colorScheme: html.colorScheme,
    title: document.title,
    intervalPatched: !/native code/.test(String(window.setInterval)),
    fonts: [...document.fonts].map((f) => f.family + " " + f.status).length,
  };
}

function layoutBoxes() {
  return [...document.querySelectorAll("[data-surface],.hit,.rail-lens")].map(
    (e) => {
      const { x, y, width, height } = e.getBoundingClientRect();
      return [
        e.dataset.surface || e.dataset.tone || e.className,
        x,
        y,
        width,
        height,
      ];
    },
  );
}

/**
 * One picture. `target` = { label, base, embedded, path? }: for `embedded` the interface is in the window-filling
 * iframe of embedded.html (or of `path`), so readiness, fonts, the menu click and the boxes are all taken inside
 * that frame. The PNG comes back as bytes (Astra's harness has Playwright write the same bytes to a file).
 * `after` (ms) = how long to watch the interface's text after the picture, to see whether a clock advances.
 */
export async function shot(p, target, c, { after = 1200, wait = 430, prepare = null } = {}) {
  const viewport = c.width ? { width: c.width, height: c.height } : desktop;
  const size = p.viewportSize();
  if (size.width !== viewport.width || size.height !== viewport.height)
    await p.setViewportSize(viewport);
  const url = target.embedded
    ? target.base + (target.path ?? "/embedded.html") + c.url.slice(1)
    : target.base + c.url;
  const t0 = Date.now();
  await p.goto(url);
  const element = target.embedded ? p.frameLocator("iframe") : p;
  await element.locator("#bay[data-ready]").waitFor();
  const frame = target.embedded
    ? await (await p.locator("iframe").elementHandle()).contentFrame()
    : p.mainFrame();
  await frame.evaluate(() => document.fonts.ready);
  if (c.id === "menu")
    await element.locator(".controls .audience").first().click();
  // probes only (compare.mjs never passes one): change something in the interface's document before the picture
  if (prepare) await prepare(frame, p);
  await p.mouse.move(2, 2);
  await p.waitForTimeout(wait);
  const image = await p.screenshot();
  const boxes = await frame.evaluate(layoutBoxes);
  // ---- everything below is read after the picture and the boxes: it cannot change them
  const tookMs = Date.now() - t0;
  const text = () =>
    frame.evaluate(() => (document.querySelector("#root") ?? document.body).innerText);
  const before = await text();
  const env = await frame.evaluate(surroundings);
  const frames = [];
  for (const f of p.frames())
    frames.push({
      url: f.url(),
      main: f === p.mainFrame(),
      intervalPatched: await f.evaluate(
        () => !/native code/.test(String(window.setInterval)),
      ),
    });
  let host = null;
  if (target.embedded)
    host = await p.evaluate(() => {
      const f = document.querySelector("iframe");
      const r = f.getBoundingClientRect();
      const s = getComputedStyle(f);
      return {
        devicePixelRatio,
        inner: [innerWidth, innerHeight],
        client: [
          document.documentElement.clientWidth,
          document.documentElement.clientHeight,
        ],
        scroll: [
          document.documentElement.scrollWidth,
          document.documentElement.scrollHeight,
        ],
        iframe: [r.x, r.y, r.width, r.height],
        iframeSrc: f.src,
        iframeStyle: f.getAttribute("style"),
        iframeBackground: s.backgroundColor,
        iframeColorScheme: s.colorScheme,
        hostColorScheme: getComputedStyle(document.documentElement).colorScheme,
        hostBackground: [
          getComputedStyle(document.documentElement).backgroundColor,
          getComputedStyle(document.body).backgroundColor,
        ],
        hasFocus: document.hasFocus(),
        active: document.activeElement?.tagName.toLowerCase() ?? null,
        iframes: document.querySelectorAll("iframe").length,
      };
    });
  let still = null;
  if (after > 0) {
    await p.waitForTimeout(after);
    const later = await text();
    still = { ms: after, same: later === before, chars: before.length };
    if (!still.same) still.sample = [before.slice(0, 160), later.slice(0, 160)];
  }
  return { image, boxes, env, frames, host, still, url, tookMs };
}

/** WebGL's own description of what draws it, from a throwaway canvas in a blank page */
export async function rendererOf(browser) {
  const p = await browser.newPage();
  try {
    return await p.evaluate(() => {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl2");
      if (!gl) return { webgl2: false };
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const out = {
        webgl2: true,
        vendor: gl.getParameter(ext ? ext.UNMASKED_VENDOR_WEBGL : gl.VENDOR),
        renderer: gl.getParameter(
          ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER,
        ),
        version: gl.getParameter(gl.VERSION),
        maxSamples: gl.getParameter(gl.MAX_SAMPLES),
        userAgent: navigator.userAgent,
      };
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return out;
    });
  } finally {
    await p.close();
  }
}

/**
 * Pixels of two PNGs, the way Astra's harness counts them (alpha removed; a pixel differs when any channel does;
 * its difference is the largest of its three channel differences), plus what the task asks for on top.
 * Writes an amplified difference image when `diffPath` is given and they differ.
 */
export async function diffImages(sharp, a, b, diffPath) {
  const bytesEqual = a.equals(b);
  const [ma, mb] = await Promise.all([a, b].map((v) => sharp(v).metadata()));
  const out = {
    bytesEqual,
    sizeA: [ma.width, ma.height],
    sizeB: [mb.width, mb.height],
    sameSize: ma.width === mb.width && ma.height === mb.height,
    pixels: ma.width * ma.height,
    changed: 0,
    max: 0,
    sum: 0,
    meanOfChanged: 0,
    meanChannelAll: 0,
    bounds: null,
    histogram: null,
    perChannelMax: [0, 0, 0],
    diffImage: null,
  };
  if (bytesEqual) return out;
  if (!out.sameSize) {
    out.changed = null;
    out.note = "different picture sizes: not compared pixel by pixel";
    return out;
  }
  const [s, t] = await Promise.all(
    [a, b].map((v) => sharp(v).removeAlpha().raw().toBuffer()),
  );
  const w = ma.width,
    h = ma.height;
  const vis = diffPath ? Buffer.alloc(w * h * 3) : null;
  let changed = 0,
    max = 0,
    sum = 0,
    all = 0,
    x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  const hist = { 1: 0, 2: 0, "3-4": 0, "5-8": 0, "9-16": 0, "17-32": 0, "33-64": 0, "65-255": 0 };
  const chMax = [0, 0, 0];
  for (let i = 0, px = 0; i < s.length; i += 3, px++) {
    const dr = Math.abs(s[i] - t[i]),
      dg = Math.abs(s[i + 1] - t[i + 1]),
      db = Math.abs(s[i + 2] - t[i + 2]);
    const d = Math.max(dr, dg, db);
    if (vis) {
      if (!d) {
        // unchanged: a faint, coarse grey copy of the first picture (4 px blocks, four levels: it only has to
        // let the place be recognised, and a smooth copy would make every difference image a megabyte)
        const x = px % w,
          y = (px / w) | 0;
        const j = ((y & ~3) * w + (x & ~3)) * 3;
        vis[i] = vis[i + 1] = vis[i + 2] = (((s[j] * 77 + s[j + 1] * 150 + s[j + 2] * 29) >> 8) >> 6) * 9;
      } else {
        // changed: each channel lifted so that one level of difference is plainly visible
        vis[i] = dr ? Math.min(255, 120 + dr * 24) : 0;
        vis[i + 1] = dg ? Math.min(255, 120 + dg * 24) : 0;
        vis[i + 2] = db ? Math.min(255, 120 + db * 24) : 0;
      }
    }
    if (!d) continue;
    const x = px % w,
      y = (px / w) | 0;
    changed++;
    sum += d;
    all += dr + dg + db;
    if (d > max) max = d;
    if (dr > chMax[0]) chMax[0] = dr;
    if (dg > chMax[1]) chMax[1] = dg;
    if (db > chMax[2]) chMax[2] = db;
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
    hist[
      d === 1 ? 1 : d === 2 ? 2 : d <= 4 ? "3-4" : d <= 8 ? "5-8" : d <= 16 ? "9-16" : d <= 32 ? "17-32" : d <= 64 ? "33-64" : "65-255"
    ]++;
  }
  out.changed = changed;
  out.max = max;
  out.sum = sum;
  out.meanOfChanged = changed ? sum / changed : 0;
  out.meanChannelAll = all / (w * h * 3);
  out.bounds = changed ? [x0, y0, x1, y1] : null;
  out.histogram = hist;
  out.perChannelMax = chMax;
  if (vis && changed) {
    await sharp(vis, { raw: { width: w, height: h, channels: 3 } })
      .png({ compressionLevel: 9 })
      .toFile(diffPath);
    out.diffImage = diffPath;
  }
  return out;
}

/** are two lists of layout boxes the same; if not, which boxes moved and by how much */
export function diffBoxes(a, b) {
  const same = JSON.stringify(a) === JSON.stringify(b);
  const out = { same, countA: a.length, countB: b.length, differing: [], maxAbsDelta: 0 };
  if (same) return out;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const p = a[i],
      q = b[i];
    if (!p || !q) {
      out.differing.push({ index: i, name: (p ?? q)[0], onlyIn: p ? "ref" : "other", box: (p ?? q).slice(1) });
      continue;
    }
    if (JSON.stringify(p) === JSON.stringify(q)) continue;
    const delta = [1, 2, 3, 4].map((k) => q[k] - p[k]);
    for (const d of delta) out.maxAbsDelta = Math.max(out.maxAbsDelta, Math.abs(d));
    out.differing.push({
      index: i,
      name: p[0],
      ...(p[0] !== q[0] ? { otherName: q[0] } : {}),
      ref: p.slice(1),
      other: q.slice(1),
      delta,
    });
  }
  return out;
}

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** ref | page | frame in one labelled sheet. `panels` = [{ title, note, ok, image }] ; `scale` shrinks the pictures */
export async function sideBySide(sharp, panels, path, { scale = 0.5, heading = "" } = {}) {
  const metas = await Promise.all(panels.map((p) => sharp(p.image).metadata()));
  const gap = 12,
    head = 64,
    pad = 12;
  const sizes = metas.map((m) => [Math.round(m.width * scale), Math.round(m.height * scale)]);
  const width = pad * 2 + sizes.reduce((n, s) => n + s[0], 0) + gap * (panels.length - 1);
  const height = head + Math.max(...sizes.map((s) => s[1])) + pad;
  const layers = [];
  let x = pad;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${head}"><rect width="100%" height="100%" fill="#20242b"/>`;
  svg += `<text x="${pad}" y="20" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="#aeb6c2">${esc(heading)}</text>`;
  for (let i = 0; i < panels.length; i++) {
    const p = panels[i];
    const colour = p.ok === null ? "#e8ecf2" : p.ok ? "#7fe0a2" : "#ff9a8a";
    svg += `<text x="${x}" y="46" font-family="Helvetica, Arial, sans-serif" font-size="19" font-weight="700" fill="#e8ecf2">${esc(p.title)}</text>`;
    svg += `<text x="${x + 12 + p.title.length * 11.5}" y="46" font-family="Helvetica, Arial, sans-serif" font-size="15" fill="${colour}">${esc(p.note)}</text>`;
    layers.push({
      input: await sharp(p.image)
        .resize({ width: sizes[i][0], height: sizes[i][1], kernel: "lanczos3" })
        .png()
        .toBuffer(),
      left: x,
      top: head,
    });
    x += sizes[i][0] + gap;
  }
  svg += "</svg>";
  layers.unshift({ input: Buffer.from(svg), left: 0, top: 0 });
  const sheet = sharp({
    create: { width, height, channels: 3, background: "#20242b" },
  }).composite(layers);
  // a reading aid, not a record: JPEG (quality 88) when the name says so, PNG otherwise
  await (/\.jpe?g$/i.test(path) ? sheet.jpeg({ quality: 88 }) : sheet.png({ compressionLevel: 9 })).toFile(path);
}

export async function thumbnail(sharp, image, path, width = 420) {
  await sharp(image)
    .resize({ width, withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toFile(path);
}

export { esc };
