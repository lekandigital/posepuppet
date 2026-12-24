// embed-probe.mjs — when a framed picture differs from the reference: is it this build, or being in a frame at all?
// (07 Glass, astra-ui checks; an investigation aid beside compare.mjs)
//
//   node embed-probe.mjs --build=<abs dist> --ref-dist=<abs path to the REFERENCE's dist> --out=<new folder>
//        [--ref=http://127.0.0.1:4708] [--only=<regex>] [--no-extras] [--variants=a,b,...] [--pairs=a:b,...]
//        [--chrome-args="--flag --flag"] [--save=<regex of ids whose pictures are kept>] [--rounds=1]
//        [--inject=<css added to the interface's document in the framed variants only>]
//
// The reference's dist is only READ: it is served here by lib.mjs's static server, and the pages that put it in a
// frame exist in that server's memory, never on disk. Variants (each one address, taken exactly as compare.mjs
// takes a picture):
//   ref              the reference server, top-level                                   (the yardstick)
//   refdist-page     the reference's dist served here, top-level                       (must equal ref)
//   refdist-iframe   the reference's dist, its index.html inside a plain window-filling iframe
//   refdist-mount    the reference's dist, its untouched package mounted by its OWN mountAstra (same wrapper as
//                    this build's embedded.html: a fixed #stage filling the window)
//   page             this build's index.html, top-level
//   page-iframe      this build's index.html inside the same plain iframe
//   frame            this build's embedded.html (mountAstra)
//   refdist-iframe-opaque / -inflow / -srcdoc ...   the plain iframe with one thing about the host changed (see `hosts`)
// Pairs are compared pixel by pixel; by default every variant against ref, and frame against the reference framed.
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  arg,
  newFolder,
  loadTools,
  launch,
  serveStatic,
  readCases,
  extraCases,
  makePage,
  shot,
  rendererOf,
  diffImages,
  diffBoxes,
  sha256,
  DEFAULT_TOOLS,
  DEFAULT_CASES,
  DEFAULT_REF,
} from "./lib.mjs";

const build = arg("build");
const refDist = arg("ref-dist");
const ref = String(arg("ref", DEFAULT_REF)).replace(/\/$/, "");
if (!build || build === true || !refDist || refDist === true) {
  console.error("embed-probe: --build=<abs dist> --ref-dist=<abs reference dist> --out=<new folder>");
  process.exit(2);
}
let out;
try {
  out = newFolder(arg("out"));
} catch (e) {
  console.error("embed-probe: " + e.message);
  process.exit(2);
}
mkdirSync(join(out, "tmp"));
mkdirSync(join(out, "shots"));
const { chromium, sharp, versions } = loadTools(arg("tools", DEFAULT_TOOLS), join(out, "tmp"));

// ---- pages that exist only in memory
const head = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#19698f">
<title>Tidewater · Astra 07</title>
<link rel="icon" href="data:,">
</head>
`;
const FRAME = "display:block;width:100%;height:100%;border:0;background:transparent"; // mountAstra's own style
// a host page holding one iframe onto /<query>; `o` changes one thing about the host at a time
const host = (o = {}) => () =>
  head +
  `<body>
<script>
document.documentElement.style.cssText = ${JSON.stringify(o.html ?? "height:100%")};
document.body.style.cssText = ${JSON.stringify(o.body ?? "margin:0;height:100%;overflow:hidden")};
const stage = document.createElement("div");
stage.id = "stage";
stage.style.cssText = ${JSON.stringify(o.stage ?? "position:fixed;inset:0")};
const frame = document.createElement("iframe");
frame.title = "Tidewater Astra";
frame.style.cssText = ${JSON.stringify(o.frame ?? FRAME)};
frame.src = "/" + location.search;
stage.append(frame);
document.body.append(stage);
</script>
</body>
</html>
`;
const hosts = {
  "/__iframe.html": host(),
  "/__iframe-opaque.html": host({ frame: FRAME.replace("transparent", "#14587a"), body: "margin:0;height:100%;overflow:hidden;background:#14587a" }),
  "/__iframe-inflow.html": host({ stage: "width:100vw;height:100vh" }),
  "/__iframe-layer.html": host({ frame: FRAME + ";will-change:transform" }),
  "/__iframe-isolate.html": host({ stage: "position:fixed;inset:0;isolation:isolate;contain:strict" }),
  "/__iframe-scroll.html": host({ body: "margin:0;height:100%", html: "height:100%" }),
};
// the reference's own package, mounted by its own mountAstra: host.js with one import turned to a wrapper
const refVirtual = {
  ...hosts,
  "/embedded.html": (root) => readFileSync(join(root, "index.html"), "utf8").replace("./host.js", "./host-embedded.js"),
  "/host-embedded.js": (root) => {
    const code = readFileSync(join(root, "host.js"), "utf8");
    const turned = code.replace(/from"\.\/astra\/index\.js"/, 'from"./__embedded.js"');
    if (turned === code) throw new Error("host.js does not import ./astra/index.js as expected");
    return turned;
  },
  "/__embedded.js": `import { mountAstra } from "./astra/index.js";
export async function mountAstraPage(options) {
  const stage = document.createElement("div");
  stage.id = "stage";
  stage.style.cssText = "position:fixed;inset:0";
  document.documentElement.style.height = "100%";
  document.body.style.cssText = "margin:0;height:100%;overflow:hidden";
  document.body.append(stage);
  return mountAstra(stage, options);
}
`,
};
const refServer = await serveStatic(refDist, 0, refVirtual);
const buildServer = await serveStatic(build, 0, hosts);

const VARIANTS = {
  ref: { base: ref, embedded: false },
  "refdist-page": { base: refServer.url, embedded: false },
  "refdist-iframe": { base: refServer.url, embedded: true, path: "/__iframe.html" },
  "refdist-mount": { base: refServer.url, embedded: true, path: "/embedded.html" },
  page: { base: buildServer.url, embedded: false },
  "page-iframe": { base: buildServer.url, embedded: true, path: "/__iframe.html" },
  frame: { base: buildServer.url, embedded: true },
  "refdist-iframe-opaque": { base: refServer.url, embedded: true, path: "/__iframe-opaque.html" },
  "refdist-iframe-inflow": { base: refServer.url, embedded: true, path: "/__iframe-inflow.html" },
  "refdist-iframe-layer": { base: refServer.url, embedded: true, path: "/__iframe-layer.html" },
  "refdist-iframe-isolate": { base: refServer.url, embedded: true, path: "/__iframe-isolate.html" },
  "refdist-iframe-scroll": { base: refServer.url, embedded: true, path: "/__iframe-scroll.html" },
};
const names = String(arg("variants", "ref,refdist-page,refdist-iframe,refdist-mount,page-iframe,frame")).split(",");
for (const n of names) if (!VARIANTS[n]) throw new Error("no variant " + n);
const defaultPairs = [
  ...names.filter((n) => n !== "ref" && names.includes("ref")).map((n) => [n, "ref"]),
  ...[["frame", "refdist-mount"], ["frame", "refdist-iframe"], ["page-iframe", "refdist-iframe"], ["refdist-mount", "refdist-iframe"]].filter(
    ([a, b]) => names.includes(a) && names.includes(b),
  ),
];
const pairs = arg("pairs") ? String(arg("pairs")).split(",").map((p) => p.split(":")) : defaultPairs;
const chromeArgs = arg("chrome-args") ? String(arg("chrome-args")).split(/\s+/).filter(Boolean) : [];
const keep = arg("save") ? new RegExp(String(arg("save"))) : null;
const rounds = Number(arg("rounds", 1));
const inject = arg("inject") && arg("inject") !== true ? String(arg("inject")) : null;

const all = readCases(arg("cases", DEFAULT_CASES));
const only = arg("only");
const pattern = only && only !== true ? new RegExp(only) : null;
const cases = [...all, ...(arg("no-extras", false) ? [] : extraCases(all))].filter((c) => !pattern || pattern.test(c.id));

const browser = await launch(chromium, chromeArgs);
const meta = {
  tool: "astra-ui/checks/embed-probe.mjs",
  started: new Date().toISOString(),
  argv: process.argv.slice(2),
  ref,
  refDist,
  build,
  variants: names,
  pairs: pairs.map((p) => p.join(" vs ")),
  extraChromeArgs: chromeArgs,
  cssInjectedIntoFramedDocuments: inject,
  chrome: browser.version(),
  versions: { node: process.version, ...versions },
  webgl: await rendererOf(browser),
};
console.log(`embed-probe  ${cases.length} cases  variants ${names.join(", ")}  chrome ${meta.chrome}${chromeArgs.length ? "  + " + chromeArgs.join(" ") : ""}`);
console.log("webgl " + JSON.stringify(meta.webgl.renderer));
const records = Object.fromEntries(names.map((n) => [n, { errors: [], console: [] }]));
const pages = {};
for (const n of names) pages[n] = await makePage(browser, records[n]);
const results = [];
const batches = [];
for (let i = 0; i < names.length; i += 3) batches.push(names.slice(i, i + 3)); // three pages at a moment, as compare.mjs
try {
  for (const c of cases) {
    const got = {};
    // `seen`: every distinct picture each variant gave over the rounds (a framed picture can come out in more than
    // one way; see noise.mjs). The pair numbers below are those of the first round.
    const row = { id: c.id, url: c.url, extra: c.extra, viewport: [c.width ?? 1535, c.height ?? 1024], pictures: {}, seen: {}, pairs: {} };
    for (let round = 0; round < rounds; round++)
      for (const batch of batches) {
        // --inject: CSS added to the interface's document of the FRAMED variants only, after it is ready (what a
        // host could do to a same-origin frame); top-level variants are never touched
        const settled = await Promise.allSettled(
          batch.map((n) => shot(pages[n], { label: n, ...VARIANTS[n] }, c, { after: 0, prepare: inject && VARIANTS[n].embedded ? (frame) => frame.addStyleTag({ content: inject }) : null })),
        );
        settled.forEach((s, i) => {
          const n = batch[i];
          if (s.status === "rejected") {
            if (!round) row.pictures[n] = { error: String(s.reason?.message ?? s.reason).split("\n")[0] };
            return;
          }
          const hash = sha256(s.value.image);
          (row.seen[n] ??= []).push(hash);
          if (round) return;
          got[n] = s.value;
          row.pictures[n] = { sha256: hash, bytes: s.value.image.length, boxes: s.value.boxes.length };
          if (keep?.test(c.id)) writeFileSync(join(out, "shots", `${c.id}-${n}.png`), s.value.image);
        });
      }
    const words = [];
    for (const [a, b] of pairs) {
      const key = a + " vs " + b;
      if (!got[a] || !got[b]) {
        row.pairs[key] = { error: "no picture" };
        words.push(key + ": NOT COMPARED");
        continue;
      }
      const d = await diffImages(sharp, got[b].image, got[a].image, keep?.test(c.id) ? join(out, "shots", `${c.id}-${a}-vs-${b}-diff.png`) : null);
      const layout = diffBoxes(got[b].boxes, got[a].boxes);
      row.pairs[key] = {
        bytesEqual: d.bytesEqual,
        sameSize: d.sameSize,
        changed: d.changed,
        max: d.max,
        meanOfChanged: d.meanOfChanged,
        bounds: d.bounds,
        histogram: d.histogram,
        layoutSame: layout.same,
        layoutMaxAbsDelta: layout.maxAbsDelta,
      };
      // over all rounds: did the two ever give the same picture; did they give exactly the same set of pictures
      const A = new Set(row.seen[a]),
        B = new Set(row.seen[b]);
      row.pairs[key].everSamePicture = [...A].some((h) => B.has(h));
      row.pairs[key].samePictureEveryRound = row.seen[a].length === row.seen[b].length && row.seen[a].every((h, i) => h === row.seen[b][i]);
      row.pairs[key].distinct = [A.size, B.size];
      words.push(
        key + ": " + (d.bytesEqual ? "identical" : `DIFF ${d.changed}px max ${d.max}`) + (layout.same ? "" : " LAYOUT") +
          (rounds > 1 ? ` [${rounds} rounds: ${row.pairs[key].samePictureEveryRound ? "same every round" : row.pairs[key].everSamePicture ? "same in some" : "never same"}; distinct ${A.size}/${B.size}]` : ""),
      );
    }
    results.push(row);
    console.log(c.id.padEnd(30), words.join(" | "));
    writeFileSync(join(out, "embed.json"), JSON.stringify({ meta, cases: results }, null, 1));
  }
} finally {
  await browser.close();
  refServer.close();
  buildServer.close();
}
const summary = { finished: new Date().toISOString(), cases: results.length, pairs: {}, errors: Object.fromEntries(Object.entries(records).filter(([, r]) => r.errors.length).map(([n, r]) => [n, r.errors])) };
for (const [a, b] of pairs) {
  const key = a + " vs " + b;
  const rows = results.map((r) => ({ id: r.id, ...r.pairs[key] }));
  const done = rows.filter((r) => !r.error);
  const differing = done.filter((r) => !r.bytesEqual);
  const worst = [...differing].sort((x, y) => y.changed - x.changed)[0];
  const worstLevel = [...differing].sort((x, y) => y.max - x.max)[0];
  summary.pairs[key] = {
    compared: done.length,
    notCompared: rows.length - done.length,
    identical: done.length - differing.length,
    rounds,
    samePictureEveryRound: done.filter((r) => r.samePictureEveryRound).length,
    everSamePicture: done.filter((r) => r.everSamePicture).length,
    neverSamePicture: done.filter((r) => !r.everSamePicture).map((r) => r.id),
    moreThanOnePictureOfOneAddress: done.filter((r) => r.distinct[0] > 1 || r.distinct[1] > 1).map((r) => r.id),
    layoutIdentical: done.filter((r) => r.layoutSame).length,
    differing: differing.map((r) => r.id),
    worstByPixels: worst ? { id: worst.id, changed: worst.changed, max: worst.max, meanOfChanged: worst.meanOfChanged, bounds: worst.bounds } : null,
    worstByLevel: worstLevel ? { id: worstLevel.id, changed: worstLevel.changed, max: worstLevel.max } : null,
  };
  const s = summary.pairs[key];
  console.log(
    `${key}: ${s.identical} of ${s.compared} byte-identical, ${s.layoutIdentical} of ${s.compared} layout-identical` +
      (rounds > 1 ? ` [over ${rounds} rounds: same picture every round in ${s.samePictureEveryRound}, in at least one round in ${s.everSamePicture}, never in ${s.neverSamePicture.length}]` : "") +
      (s.notCompared ? `, ${s.notCompared} NOT COMPARED` : "") +
      (worst ? `; worst ${worst.id}: ${worst.changed} px, max ${worst.max}; largest level ${worstLevel.max} (${worstLevel.id})` : ""),
  );
}
writeFileSync(join(out, "embed.json"), JSON.stringify({ meta, summary, cases: results }, null, 1));
if (Object.keys(summary.errors).length) console.log("errors: " + JSON.stringify(summary.errors).slice(0, 600));
console.log("written: " + out);
