// split-probe.mjs — where does a framed picture differ from the top-level one: in what WebGL draws (the bay and
// the glass, in canvases), or in what the browser paints itself (text, SVG, CSS)? (07 Glass, astra-ui checks)
//
//   node split-probe.mjs --build=<abs dist> --ref-dist=<abs reference dist> --out=<new folder>
//        [--ids=look,menu,steer,today-light,controls-light] [--ref=http://127.0.0.1:4708] [--chrome-args="..."]
//        [--save]     (keep the framed pictures and difference images; by default only split.json is written)
//
// Each case is taken three ways, each way top-level (the reference server) and framed (the reference's own dist
// in a plain iframe, and this build's embedded.html), exactly as compare.mjs takes a picture except for one
// stylesheet added to the interface's document after it is ready:
//   all        nothing added                                   (the ordinary picture)
//   canvases   everything hidden except <canvas> elements      (only what WebGL / canvas drawing puts on screen)
//   painted    every <canvas> hidden                           (only what the browser itself paints)
// `visibility` hides without changing layout, so the glass still measures the same boxes.
// The reference's dist is only read (served here; the framing page lives in the server's memory).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, newFolder, loadTools, launch, serveStatic, readCases, extraCases, makePage, shot, diffImages, diffBoxes, sha256, DEFAULT_TOOLS, DEFAULT_CASES, DEFAULT_REF } from "./lib.mjs";

const build = arg("build"),
  refDist = arg("ref-dist");
const ref = String(arg("ref", DEFAULT_REF)).replace(/\/$/, "");
if (!build || build === true || !refDist || refDist === true) {
  console.error("split-probe: --build=<abs dist> --ref-dist=<abs reference dist> --out=<new folder>");
  process.exit(2);
}
let out;
try {
  out = newFolder(arg("out"));
} catch (e) {
  console.error("split-probe: " + e.message);
  process.exit(2);
}
mkdirSync(join(out, "tmp"));
const { chromium, sharp } = loadTools(arg("tools", DEFAULT_TOOLS), join(out, "tmp"));
const wrapper = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Tidewater · Astra 07</title>
<link rel="icon" href="data:,">
</head>
<body>
<script>
document.documentElement.style.height = "100%";
document.body.style.cssText = "margin:0;height:100%;overflow:hidden";
const stage = document.createElement("div");
stage.id = "stage";
stage.style.cssText = "position:fixed;inset:0";
const frame = document.createElement("iframe");
frame.title = "Tidewater Astra";
frame.style.cssText = "display:block;width:100%;height:100%;border:0;background:transparent";
frame.src = "/" + location.search;
stage.append(frame);
document.body.append(stage);
</script>
</body>
</html>
`;
const refServer = await serveStatic(refDist, 0, { "/__iframe.html": wrapper });
const buildServer = await serveStatic(build);
const VARIANTS = {
  ref: { base: ref, embedded: false },
  "refdist-iframe": { base: refServer.url, embedded: true, path: "/__iframe.html" },
  frame: { base: buildServer.url, embedded: true },
};
const MODES = {
  all: null,
  canvases: ":not(html):not(body):not(canvas){visibility:hidden !important} canvas{visibility:visible !important}",
  painted: "canvas{visibility:hidden !important}",
};
const names = Object.keys(VARIANTS);
const ids = String(arg("ids", "look,menu,steer,today-light,controls-light")).split(",");
const chromeArgs = arg("chrome-args") ? String(arg("chrome-args")).split(/\s+/).filter(Boolean) : [];
const save = !!arg("save", false);
const all = readCases(arg("cases", DEFAULT_CASES));
const pool = [...all, ...extraCases(all)];
const cases = ids[0] === "all" ? all : ids.map((id) => pool.find((c) => c.id === id) ?? (() => { throw new Error("no case " + id); })());
const browser = await launch(chromium, chromeArgs);
const meta = { tool: "astra-ui/checks/split-probe.mjs", started: new Date().toISOString(), chrome: browser.version(), extraChromeArgs: chromeArgs, ref, refDist, build, modes: MODES };
console.log(`split-probe  ${cases.length} cases  chrome ${meta.chrome}${chromeArgs.length ? "  + " + chromeArgs.join(" ") : ""}`);
const records = Object.fromEntries(names.map((n) => [n, { errors: [], console: [] }]));
const pages = {};
for (const n of names) pages[n] = await makePage(browser, records[n]);
const results = [];
try {
  for (const c of cases) {
    const row = { id: c.id, url: c.url, modes: {} };
    const words = [];
    for (const [mode, css] of Object.entries(MODES)) {
      const prepare = css ? (frame) => frame.addStyleTag({ content: css }) : null;
      const settled = await Promise.allSettled(names.map((n) => shot(pages[n], { label: n, ...VARIANTS[n] }, c, { after: 0, prepare })));
      const got = {};
      const m = { pictures: {}, pairs: {} };
      settled.forEach((s, i) => {
        if (s.status === "fulfilled") {
          got[names[i]] = s.value;
          m.pictures[names[i]] = sha256(s.value.image);
        } else m.pictures[names[i]] = { error: String(s.reason?.message ?? s.reason).split("\n")[0] };
      });
      for (const [a, b] of [["refdist-iframe", "ref"], ["frame", "ref"], ["frame", "refdist-iframe"]]) {
        if (!got[a] || !got[b]) {
          m.pairs[a + " vs " + b] = { error: "no picture" };
          continue;
        }
        const keep = save && a === "frame" && b === "ref"; // --save: keep the framed picture and its difference image
        if (keep) writeFileSync(join(out, `${c.id}-${mode}-frame.png`), got.frame.image);
        const d = await diffImages(sharp, got[b].image, got[a].image, keep ? join(out, `${c.id}-${mode}-frame-vs-ref-diff.png`) : null);
        m.pairs[a + " vs " + b] = { bytesEqual: d.bytesEqual, changed: d.changed, max: d.max, meanOfChanged: d.meanOfChanged, bounds: d.bounds, histogram: d.histogram, layoutSame: diffBoxes(got[b].boxes, got[a].boxes).same };
      }
      row.modes[mode] = m;
      const f = m.pairs["frame vs ref"],
        r = m.pairs["refdist-iframe vs ref"],
        x = m.pairs["frame vs refdist-iframe"];
      const say = (v) => (v.error ? "NOT COMPARED" : v.bytesEqual ? "identical" : `DIFF ${v.changed}px max ${v.max}`);
      words.push(`${mode}: frame/ref ${say(f)}, reference-framed/ref ${say(r)}, frame/reference-framed ${say(x)}`);
    }
    results.push(row);
    console.log(c.id.padEnd(16), words.join(" | "));
    writeFileSync(join(out, "split.json"), JSON.stringify({ meta, cases: results }, null, 1));
  }
} finally {
  await browser.close();
  refServer.close();
  buildServer.close();
}
const count = (mode, pair) => results.filter((r) => r.modes[mode].pairs[pair].bytesEqual).length;
const summary = {};
for (const mode of Object.keys(MODES)) {
  summary[mode] = Object.fromEntries(["refdist-iframe vs ref", "frame vs ref", "frame vs refdist-iframe"].map((p) => [p, { identical: count(mode, p), of: results.length }]));
  console.log(`${mode.padEnd(9)} framed identical to top-level: this build ${count(mode, "frame vs ref")} of ${results.length}, the reference ${count(mode, "refdist-iframe vs ref")} of ${results.length}; this build framed identical to the reference framed: ${count(mode, "frame vs refdist-iframe")} of ${results.length}`);
}
writeFileSync(join(out, "split.json"), JSON.stringify({ meta, summary, errors: Object.fromEntries(Object.entries(records).filter(([, r]) => r.errors.length).map(([n, r]) => [n, r.errors])), cases: results }, null, 1));
console.log("written: " + out);
