// compare.mjs — is a build of Astra's interface the same picture as Astra's reference build? (07 Glass)
//
//   node compare.mjs --build=<abs path to a build's dist> --out=<new folder>
//                    [--only=<regex on the case id>] [--ref=http://127.0.0.1:4708]
//                    [--cases=<comparison.json>] [--tools=<node_modules with playwright-core + sharp>]
//                    [--serial] [--no-extras] [--after=1200] [--side-scale=0.5] [--recheck=1] [--min-free-gb=4]
//                    [--lean]
//
// --lean (2026-12-24, for a disk with little room): every picture is still taken, hashed and compared, and every
// figure is in comparison.json; a case's pictures (shots/, diff/, side/, thumbs/) are WRITTEN only when the case is
// notable: page differs from ref at all, or frame differs from ref by more than the known framed-layer noise (a
// pixel more than one colour level away, more than 0.5% of pixels, another size or another layout), or a picture
// failed. The gallery then shows figures only for the rest. A lean run is a few megabytes instead of several hundred.
//
// For each of the author's 51 verified cases (Astra's evidence/comparison.json) it takes three pictures under the
// same conditions, in three pages of one Chrome, at the same moment:
//   ref    the reference server, / + the case's query
//   page   this build's index.html, same query            (served by a static server started here)
//   frame  this build's embedded.html, same query         (the interface inside a same-origin iframe: mountAstra)
// and compares page with ref and frame with ref: PNG bytes, differing pixels (count, largest and mean difference,
// bounding box) and the layout boxes of [data-surface], .hit, .rail-lens. Then the extra viewports (today, light
// Settings, light Controls at 390x844, 844x390, 320x680, 320x640, and with large text at 1535x1024), marked
// `extra: true`. How a picture is taken is in lib.mjs and mirrors Astra's tests/compare.mjs + tests/browser.mjs.
//
// Writes into --out (which must not exist): shots/ (full-size PNGs, one per distinct picture of a case: a picture
// byte-equal to ref is recorded as "identicalTo" the ref file, not written twice), diff/ (amplified difference
// images, only for pairs that differ), side/ (ref | page | frame, labelled, JPEG), thumbs/, detail/ (boxes +
// surroundings per case), comparison.json, index.html (a local gallery, light and dark), run.log.
// It stops before a case when the disk has less than --min-free-gb free (default 4).
// When a pair differs, the three pictures of that case are taken again (--recheck times, default once; 0 = never)
// and the second take is reported beside the first, because one address is not always one picture (noise.mjs).
// Exit code 0 only if every case of the 51 that was run is pixel-identical for both page and frame and nothing
// failed to capture; with --only that is a partial run and the summary says so. Everything is written either way.
import { mkdirSync, writeFileSync, existsSync, appendFileSync, statfsSync } from "node:fs";
import { join, isAbsolute } from "node:path";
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
  sideBySide,
  thumbnail,
  sha256,
  esc,
  desktop,
  CHROME_ARGS,
  DEFAULT_TOOLS,
  DEFAULT_CASES,
  DEFAULT_REF,
} from "./lib.mjs";

const build = arg("build");
const ref = String(arg("ref", DEFAULT_REF)).replace(/\/$/, "");
const only = arg("only");
const serial = !!arg("serial", false);
const noExtras = !!arg("no-extras", false);
const after = Number(arg("after", 1200));
const sideScale = Number(arg("side-scale", 0.5));
const recheck = Number(arg("recheck", 1));
const lean = !!arg("lean", false);
const minFreeGb = Number(arg("min-free-gb", lean ? 1 : 4)); // a full run writes several hundred MB: stop rather than fill the disk
if (!build || build === true || !isAbsolute(build)) {
  console.error("compare: --build=<absolute path to a build folder's dist>");
  process.exit(2);
}
for (const f of ["index.html", "embedded.html"])
  if (!existsSync(join(build, f))) {
    console.error("compare: no " + f + " in " + build);
    process.exit(2);
  }
let out;
try {
  out = newFolder(arg("out"));
} catch (e) {
  console.error("compare: " + e.message);
  process.exit(2);
}
for (const d of ["shots", "diff", "side", "thumbs", "detail", "tmp"])
  mkdirSync(join(out, d));
const logFile = join(out, "run.log");
const say = (...a) => {
  const line = a.join(" ");
  console.log(line);
  appendFileSync(logFile, line + "\n");
};

const { chromium, sharp, versions } = loadTools(
  arg("tools", DEFAULT_TOOLS),
  join(out, "tmp"),
);
const all = readCases(arg("cases", DEFAULT_CASES));
if (all.length !== 51)
  say("NOTE: the case list has " + all.length + " cases, not 51");
const extras = noExtras ? [] : extraCases(all);
const pattern = only && only !== true ? new RegExp(only) : null;
const selected = [...all, ...extras].filter((c) => !pattern || pattern.test(c.id));
const mainRun = selected.filter((c) => !c.extra).length;

const server = await serveStatic(build);
const targets = [
  { label: "ref", base: ref, embedded: false },
  { label: "page", base: server.url, embedded: false },
  { label: "frame", base: server.url, embedded: true },
];

// what exactly is being compared: the files each side serves
async function served(base, path) {
  try {
    const r = await fetch(base + path);
    if (!r.ok) return { status: r.status };
    const b = Buffer.from(await r.arrayBuffer());
    return { bytes: b.length, sha256: sha256(b) };
  } catch (e) {
    return { error: String(e.message ?? e) };
  }
}
const fileList = [
  "/index.html",
  "/embedded.html",
  "/host.js",
  "/host-embedded.js",
  "/world.js",
  "/bay.png",
  "/astra/index.js",
  "/astra/surface.html",
  "/astra/surface.css",
  "/astra/surface.js",
];
const files = {};
for (const f of fileList)
  files[f] = { ref: await served(ref, f), build: await served(server.url, f) };
if (files["/index.html"].ref.error || files["/index.html"].ref.status) {
  say("compare: the reference does not answer at " + ref + "/ : " + JSON.stringify(files["/index.html"].ref));
  server.close();
  process.exit(2);
}

const browser = await launch(chromium);
const meta = {
  tool: "astra-ui/checks/compare.mjs",
  started: new Date().toISOString(),
  argv: process.argv.slice(2),
  ref,
  build,
  buildServedAt: server.url,
  only: pattern ? String(only) : null,
  parallel: !serial,
  chrome: browser.version(),
  chromeArgs: CHROME_ARGS,
  versions: { node: process.version, ...versions },
  page: {
    viewport: desktop,
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
    colorScheme: "light",
    defaultTimeoutMs: 9000,
    settleMs: 430,
    screenshot: "page.screenshot() of the viewport (no fullPage), as in Astra's tests/compare.mjs",
    watchedAfterMs: after,
  },
  extraTakesWhenAPairDiffers: recheck,
  stored: "shots/ holds the PNG bytes Chrome returned, one file per distinct picture of a case: a picture byte-equal to an earlier one (ref, then page) is not written again but recorded as identicalTo that file, with its sha256. side/ is JPEG quality 88. diff/ only where a pair differs.",
  webgl: await rendererOf(browser),
  files,
};
say("compare  ref " + ref + "   build " + build + "   served at " + server.url);
say("chrome " + meta.chrome + "   webgl " + JSON.stringify(meta.webgl.renderer) + "   " + (serial ? "serial" : "three pages in parallel"));
say(selected.length + " cases selected (" + mainRun + " of the " + all.length + ", " + (selected.length - mainRun) + " extra)");

const records = Object.fromEntries(targets.map((t) => [t.label, { errors: [], console: [] }]));
const pages = {};
for (const t of targets) pages[t.label] = await makePage(browser, records[t.label]);

const results = [];
const short = (h) => (h ? h.slice(0, 12) : "-");
const rel = (p) => p.slice(out.length + 1);
const fmt = (n, d = 4) => (Number.isInteger(n) ? String(n) : n.toFixed(d));

function pairLine(label, r) {
  if (!r) return label + ": NOT COMPARED";
  if (r.error) return label + ": ERROR " + r.error;
  const layout = r.layoutSame ? "layout same" : "LAYOUT DIFFERS (" + r.layout.differing.length + " boxes, up to " + r.layout.maxAbsDelta + "px)";
  if (r.pixelIdentical)
    return label + ": identical" + (r.bytesEqual ? "" : " pixels (PNG bytes differ)") + ", " + layout;
  if (!r.sameSize)
    return label + ": DIFFERENT SIZE " + r.sizeB.join("x") + " vs ref " + r.sizeA.join("x") + ", " + layout;
  return (
    label + ": DIFFERENT px=" + r.changed + " (" + ((100 * r.changed) / r.pixels).toFixed(4) + "%) max=" + r.max +
    " mean=" + fmt(r.meanOfChanged) + " box=" + r.bounds.slice(0, 2).join(",") + "-" + r.bounds.slice(2).join(",") + ", " + layout
  );
}

const freeGb = () => {
  const f = statfsSync(out);
  return (Number(f.bavail) * Number(f.bsize)) / 2 ** 30;
};
let stoppedForSpace = null;
try {
  for (const c of selected) {
    if (freeGb() < minFreeGb) {
      stoppedForSpace = `stopped before ${c.id}: ${freeGb().toFixed(2)} GiB free on the disk, less than --min-free-gb=${minFreeGb}; ${results.length} of ${selected.length} cases were done`;
      say("STOPPED FOR DISK SPACE: " + stoppedForSpace);
      break;
    }
    const marks = Object.fromEntries(targets.map((t) => [t.label, { e: records[t.label].errors.length, c: records[t.label].console.length }]));
    const path = (label) => join(out, "shots", c.id + "-" + label + ".png");
    const takeAll = async (options) => {
      const run = (t) => shot(pages[t.label], t, c, options);
      if (!serial) return Promise.allSettled(targets.map(run));
      const list = [];
      for (const t of targets)
        list.push(await run(t).then((value) => ({ status: "fulfilled", value }), (reason) => ({ status: "rejected", reason })));
      return list;
    };
    const settled = await takeAll({ after });
    const got = {};
    const result = {
      id: c.id,
      name: c.name,
      url: c.url,
      extra: c.extra,
      ...(c.of ? { of: c.of } : {}),
      viewport: [c.width ?? desktop.width, c.height ?? desktop.height],
      deviceScaleFactor: 2,
      dims: c.dims,
      ...(c.author ? { author: c.author } : {}),
      targets: {},
      compare: {},
      files: {},
    };
    const detail = { id: c.id, url: c.url, targets: {} };
    const held = []; // lean: pictures not written yet
    targets.forEach((t, i) => {
      const s = settled[i];
      const mine = {
        errors: records[t.label].errors.slice(marks[t.label].e),
        console: records[t.label].console.slice(marks[t.label].c),
      };
      if (s.status === "rejected") {
        result.targets[t.label] = { error: String(s.reason?.message ?? s.reason).split("\n")[0], ...mine };
        return;
      }
      const v = s.value;
      got[t.label] = v;
      // the bytes Chrome gave, as they are. One PNG per distinct picture: a picture byte-equal to an earlier one of
      // this case (ref, then page) is not written again; it is recorded as identical to that file, with its sha256
      const twin = targets.slice(0, i).find((o) => got[o.label] && o.label !== t.label && v.image.equals(got[o.label].image));
      if (!twin) { if (lean) held.push([path(t.label), v.image]); else writeFileSync(path(t.label), v.image); }
      result.targets[t.label] = {
        url: v.url,
        file: rel(path(twin ? twin.label : t.label)),
        identicalTo: twin ? rel(path(twin.label)) : null,
        thumb: "thumbs/" + c.id + "-" + (twin ? twin.label : t.label) + ".jpg",
        sha256: sha256(v.image),
        bytes: v.image.length,
        boxes: v.boxes.length,
        tookMs: v.tookMs,
        devicePixelRatio: v.env.devicePixelRatio,
        inner: v.env.inner,
        bayBuffer: v.env.bay?.buffer ?? null,
        hasFocus: v.env.hasFocus,
        active: v.env.active,
        focusVisible: v.env.focusVisible,
        intervalsSlowedInEveryFrame: v.frames.every((f) => f.intervalPatched),
        frames: v.frames.length,
        textStill: v.still,
        ...mine,
      };
      detail.targets[t.label] = { boxes: v.boxes, env: v.env, frames: v.frames, host: v.host, still: v.still };
    });
    for (const label of ["page", "frame"]) {
      if (!got.ref || !got[label]) {
        result.compare[label] = { error: "no picture of " + (!got.ref ? "ref" : label) };
        continue;
      }
      const diffPath = join(out, "diff", c.id + "-" + label + "-vs-ref.png");
      let d = await diffImages(sharp, got.ref.image, got[label].image, lean ? null : diffPath);
      // (lean: the difference image is written only for a difference that is more than the framed-layer noise)
      if (lean && !d.bytesEqual && (label === "page" ? d.changed > 0 || !d.sameSize : !d.sameSize || d.max > 1 || d.changed > 0.005 * d.pixels))
        d = await diffImages(sharp, got.ref.image, got[label].image, diffPath);
      const layout = diffBoxes(got.ref.boxes, got[label].boxes);
      // what the two documents report differently about their surroundings (never the address itself)
      const skip = new Set(["href", "top", "outer", "title"]);
      const envDiffers = Object.keys(got.ref.env).filter(
        (k) => !skip.has(k) && JSON.stringify(got.ref.env[k]) !== JSON.stringify(got[label].env[k]),
      );
      result.compare[label] = {
        bytesEqual: d.bytesEqual,
        pixelIdentical: d.bytesEqual || d.changed === 0,
        sameSize: d.sameSize,
        sizeA: d.sizeA,
        sizeB: d.sizeB,
        pixels: d.pixels,
        changed: d.changed,
        max: d.max,
        sum: d.sum,
        meanOfChanged: d.meanOfChanged,
        meanChannelAll: d.meanChannelAll,
        perChannelMax: d.perChannelMax,
        bounds: d.bounds,
        histogram: d.histogram,
        diffImage: d.diffImage ? rel(d.diffImage) : null,
        layoutSame: layout.same,
        layout,
        surroundingsThatDiffer: Object.fromEntries(envDiffers.map((k) => [k, { ref: got.ref.env[k], [label]: got[label].env[k] }])),
      };
    }
    // lean: is this a case whose pictures are worth their room on the disk?
    const notable =
      !lean ||
      targets.some((t) => !got[t.label]) ||
      ["page", "frame"].some((l) => {
        const r = result.compare[l];
        if (!r || r.error) return true;
        if (r.bytesEqual) return false;
        return l === "page" ? r.changed > 0 || !r.sameSize || !r.layoutSame : !r.sameSize || !r.layoutSame || r.max > 1 || r.changed > 0.005 * r.pixels;
      });
    if (lean) {
      result.picturesWritten = notable;
      if (notable) for (const [file, image] of held) writeFileSync(file, image);
      else for (const t of targets) if (result.targets[t.label] && !result.targets[t.label].error) Object.assign(result.targets[t.label], { file: null, identicalTo: result.targets[t.label].identicalTo ? "(same bytes as " + result.targets[t.label].identicalTo.replace(/^shots\/[^-]+-|\.png$/g, "") + "; not written: lean)" : null, thumb: null });
    }
    // ---- taken again. One address is not always one picture (noise.mjs measures how often it is not), so when a
    // pair differs the same three pictures are taken once more: a difference that is there every time is told
    // apart from one that comes and goes. The verdict stays that of the first take; this is evidence beside it.
    const differing = ["page", "frame"].filter((l) => result.compare[l] && !result.compare[l].error && !result.compare[l].bytesEqual);
    if (recheck > 0 && differing.length) {
      result.again = [];
      for (let k = 1; k <= recheck; k++) {
        const more = await takeAll({ after: 0 });
        const round = { take: k + 1, pictures: {}, pairs: {} };
        const g = {};
        for (let i = 0; i < targets.length; i++) {
          const label = targets[i].label,
            m = more[i];
          if (m.status === "rejected") {
            round.pictures[label] = { error: String(m.reason?.message ?? m.reason).split("\n")[0] };
            continue;
          }
          g[label] = m.value;
          const same = !!got[label] && m.value.image.equals(got[label].image);
          round.pictures[label] = { sha256: sha256(m.value.image), sameAsFirstTake: same };
          if (!same && got[label]) {
            // this address gave a different picture the second time: keep it, and measure it against the first
            const file = join(out, "shots", `${c.id}-${label}-take${k + 1}.png`);
            if (notable) writeFileSync(file, m.value.image);
            const d = await diffImages(sharp, got[label].image, m.value.image, notable ? join(out, "diff", `${c.id}-${label}-take${k + 1}-vs-take1.png`) : null);
            Object.assign(round.pictures[label], { file: notable ? rel(file) : null, changed: d.changed, max: d.max, meanOfChanged: d.meanOfChanged, bounds: d.bounds, diffImage: d.diffImage ? rel(d.diffImage) : null });
          }
        }
        for (const label of ["page", "frame"]) {
          if (!g.ref || !g[label]) continue;
          const d = await diffImages(sharp, g.ref.image, g[label].image, null);
          const first = result.compare[label];
          round.pairs[label] = {
            bytesEqual: d.bytesEqual,
            changed: d.changed,
            max: d.max,
            meanOfChanged: d.meanOfChanged,
            bounds: d.bounds,
            layoutSame: diffBoxes(g.ref.boxes, g[label].boxes).same,
            sameNumbersAsFirstTake: !first.error && d.bytesEqual === first.bytesEqual && d.changed === first.changed && d.max === first.max,
          };
        }
        result.again.push(round);
      }
    }
    // the author recorded the sha256 of the picture their harness took of this address: is ours the same picture?
    if (c.author?.implementation && got.ref)
      result.refReproducesAuthorsPicture = sha256(got.ref.image) === c.author.implementation;
    // thumbnails, and ref | page | frame side by side
    const panels = [];
    for (const t of notable ? targets : []) {
      const v = got[t.label];
      if (!v) continue;
      if (!result.targets[t.label].identicalTo) await thumbnail(sharp, v.image, join(out, "thumbs", c.id + "-" + t.label + ".jpg"));
      const r = result.compare[t.label];
      panels.push({
        title: t.label,
        image: v.image,
        ok: t.label === "ref" ? null : !!r?.pixelIdentical,
        note:
          t.label === "ref"
            ? "sha256 " + short(sha256(v.image))
            : r?.pixelIdentical
              ? "identical to ref"
              : r?.sameSize === false
                ? "DIFFERENT SIZE"
                : "DIFFERS: " + r.changed + " px, max " + r.max + ", mean " + fmt(r.meanOfChanged, 2),
      });
    }
    if (panels.length) {
      const side = join(out, "side", c.id + ".jpg"); // JPEG quality 88: a reading aid; the PNGs are the record
      const scale = c.dims[0] <= 1700 ? 1 : sideScale; // phone-sized pictures are shown whole
      await sideBySide(sharp, panels, side, {
        scale,
        heading: `${c.id} · ${c.name} · ${c.url} · ${result.viewport.join("×")} at 2x · shown at ${Math.round(scale * 100)}%`,
      });
      result.files.side = rel(side);
    }
    result.files.detail = "detail/" + c.id + ".json";
    writeFileSync(join(out, result.files.detail), JSON.stringify(detail, null, 1));
    results.push(result);
    const problems = targets.flatMap((t) => {
      const r = result.targets[t.label];
      return [
        ...(r.error ? [t.label + " CAPTURE FAILED: " + r.error] : []),
        ...(r.errors?.length ? [t.label + " errors: " + r.errors.join(" | ")] : []),
        ...(r.textStill && !r.textStill.same ? [t.label + " TEXT CHANGED after the picture"] : []),
        ...(r.intervalsSlowedInEveryFrame === false ? [t.label + " INIT SCRIPT MISSING in a frame"] : []),
      ];
    });
    const againWords = (result.again ?? []).map((r) => {
      const moved = Object.entries(r.pictures).filter(([, v]) => v.sameAsFirstTake === false).map(([l, v]) => `${l} CHANGED (${v.changed} px, max ${v.max})`);
      const pairs = Object.entries(r.pairs).filter(([l]) => differing.includes(l) || !r.pairs[l].bytesEqual).map(([l, v]) => `${l}/ref ${v.bytesEqual ? "identical" : `${v.changed} px max ${v.max}`}`);
      return `take ${r.take}: ${moved.length ? moved.join(", ") : "same three pictures"}; ${pairs.join(", ")}`;
    });
    say(
      (c.extra ? "extra " : "") + c.id.padEnd(c.extra ? 30 : 16) + " " +
        pairLine("page", result.compare.page) + " | " + pairLine("frame", result.compare.frame) +
        (againWords.length ? " | " + againWords.join(" ; ") : "") +
        (problems.length ? " | " + problems.join(" ; ") : ""),
    );
    writeFileSync(join(out, "comparison.json"), JSON.stringify({ meta, summary: null, cases: results }, null, 1));
  }
} finally {
  await browser.close();
  server.close();
}

// ---- summary
function tally(list, label) {
  const rows = list.map((r) => ({ id: r.id, ...r.compare[label] }));
  const compared = rows.filter((r) => !r.error);
  const differing = compared.filter((r) => !r.pixelIdentical);
  const worst = [...differing].sort(
    (a, b) => (b.changed ?? Infinity) - (a.changed ?? Infinity) || b.max - a.max,
  )[0];
  const worstMax = [...differing].sort((a, b) => b.max - a.max || b.changed - a.changed)[0];
  const pick = (w) =>
    w && {
      id: w.id,
      changed: w.changed,
      pixels: w.pixels,
      max: w.max,
      meanOfChanged: w.meanOfChanged,
      bounds: w.bounds,
      sameSize: w.sameSize,
      layoutSame: w.layoutSame,
    };
  return {
    cases: rows.length,
    notCompared: rows.length - compared.length,
    bytesIdentical: compared.filter((r) => r.bytesEqual).length,
    pixelIdentical: compared.filter((r) => r.pixelIdentical).length,
    layoutIdentical: compared.filter((r) => r.layoutSame).length,
    differing: differing.map((r) => r.id),
    layoutDiffering: compared.filter((r) => !r.layoutSame).map((r) => r.id),
    worstByPixels: pick(worst) ?? null,
    worstByLevel: pick(worstMax) ?? null,
  };
}
const main = results.filter((r) => !r.extra),
  extra = results.filter((r) => r.extra);
const trouble = results.flatMap((r) =>
  Object.entries(r.targets).flatMap(([label, t]) => [
    ...(t.error ? [`${r.id} ${label}: capture failed: ${t.error}`] : []),
    ...(t.errors ?? []).map((e) => `${r.id} ${label}: ${e}`),
    ...(t.textStill && !t.textStill.same ? [`${r.id} ${label}: text changed in the ${t.textStill.ms} ms after the picture`] : []),
    ...(t.intervalsSlowedInEveryFrame === false ? [`${r.id} ${label}: the init script is missing in a frame`] : []),
  ]),
);
const consoleLines = [...new Set(Object.entries(records).flatMap(([label, r]) => r.console.map((l) => label + " " + l)))];
const summary = {
  finished: new Date().toISOString(),
  listed: all.length,
  partial: mainRun !== all.length,
  main: { run: main.length, page: tally(main, "page"), frame: tally(main, "frame") },
  extra: { run: extra.length, page: tally(extra, "page"), frame: tally(extra, "frame") },
  takenAgain: (() => {
    const again = results.filter((r) => r.again?.length);
    const changed = (label) => again.filter((r) => r.again.some((a) => a.pictures[label]?.sameAsFirstTake === false)).map((r) => r.id);
    const pair = (label) => {
      const first = again.filter((r) => r.compare[label] && !r.compare[label].error && !r.compare[label].bytesEqual);
      return {
        differedOnTheFirstTake: first.length,
        differedOnEveryTake: first.filter((r) => r.again.every((a) => a.pairs[label] && !a.pairs[label].bytesEqual)).length,
        identicalOnALaterTake: first.filter((r) => r.again.some((a) => a.pairs[label]?.bytesEqual)).map((r) => r.id),
        sameNumbersOnEveryTake: first.filter((r) => r.again.every((a) => a.pairs[label]?.sameNumbersAsFirstTake)).length,
        differentNumbersOnALaterTake: first.filter((r) => r.again.some((a) => a.pairs[label] && !a.pairs[label].sameNumbersAsFirstTake)).map((r) => r.id),
      };
    };
    return {
      extraTakes: recheck,
      cases: again.length,
      pictureChangedBetweenTakes: { ref: changed("ref"), page: changed("page"), frame: changed("frame") },
      page: pair("page"),
      frame: pair("frame"),
    };
  })(),
  refReproducesAuthorsPicture: {
    of: main.filter((r) => "refReproducesAuthorsPicture" in r).length,
    same: main.filter((r) => r.refReproducesAuthorsPicture === true).length,
    different: main.filter((r) => r.refReproducesAuthorsPicture === false).map((r) => r.id),
  },
  intervalsSlowedInEveryFrameOfEveryPicture: results.every((r) => Object.values(r.targets).every((t) => t.error || t.intervalsSlowedInEveryFrame)),
  textStillAfterEveryPicture: results.every((r) => Object.values(r.targets).every((t) => t.error || !t.textStill || t.textStill.same)),
  trouble,
  stoppedForSpace,
  selected: selected.length,
  done: results.length,
  consoleWarningsAndErrors: consoleLines,
  missingFromBuildServer: server.missing,
};
const pass =
  main.length > 0 &&
  ["page", "frame"].every((l) => summary.main[l].notCompared === 0 && summary.main[l].pixelIdentical === main.length) &&
  !results.some((r) => Object.values(r.targets).some((t) => t.error)) &&
  !stoppedForSpace;
summary.pass = pass;
if (stoppedForSpace) summary.partial = true;
writeFileSync(join(out, "comparison.json"), JSON.stringify({ meta, summary, cases: results }, null, 1));

function worstText(w) {
  if (!w) return "none differ";
  if (w.sameSize === false) return w.id + " (different picture size)";
  return `${w.id}: ${w.changed} of ${w.pixels} px (${((100 * w.changed) / w.pixels).toFixed(4)}%), max ${w.max}, mean ${fmt(w.meanOfChanged)}, box ${w.bounds.slice(0, 2).join(",")}-${w.bounds.slice(2).join(",")}, layout ${w.layoutSame ? "same" : "DIFFERS"}`;
}
function line(label, t, of) {
  return `${label} vs ref: ${t.bytesIdentical} of ${of} byte-identical, ${t.pixelIdentical} of ${of} pixel-identical, ${t.layoutIdentical} of ${of} with identical layout boxes${t.notCompared ? ", " + t.notCompared + " NOT COMPARED" : ""}; worst: ${worstText(t.worstByPixels)}${t.worstByLevel && t.worstByLevel.id !== t.worstByPixels?.id ? "; largest level: " + worstText(t.worstByLevel) : ""}`;
}
const mainTitle = summary.partial ? `THE ${all.length} (PARTIAL RUN: only ${main.length} of them)` : `THE ${all.length}`;
const summaryLines = [
  `${mainTitle}: ` + line("page", summary.main.page, String(main.length)),
  `${mainTitle}: ` + line("frame", summary.main.frame, String(main.length)),
  ...(extra.length
    ? ["EXTRA: " + line("page", summary.extra.page, String(extra.length)), "EXTRA: " + line("frame", summary.extra.frame, String(extra.length))]
    : []),
  ...(summary.takenAgain.cases
    ? [
        `taken again (${summary.takenAgain.cases} cases with a differing pair, ${recheck} more take each): the picture of the same address changed between takes for ref in ${summary.takenAgain.pictureChangedBetweenTakes.ref.length}` +
          (summary.takenAgain.pictureChangedBetweenTakes.ref.length ? " (" + summary.takenAgain.pictureChangedBetweenTakes.ref.join(", ") + ")" : "") +
          `, page in ${summary.takenAgain.pictureChangedBetweenTakes.page.length}` +
          (summary.takenAgain.pictureChangedBetweenTakes.page.length ? " (" + summary.takenAgain.pictureChangedBetweenTakes.page.join(", ") + ")" : "") +
          `, frame in ${summary.takenAgain.pictureChangedBetweenTakes.frame.length}` +
          (summary.takenAgain.pictureChangedBetweenTakes.frame.length ? " (" + summary.takenAgain.pictureChangedBetweenTakes.frame.join(", ") + ")" : "") +
          `; page differed from ref on every take in ${summary.takenAgain.page.differedOnEveryTake} of ${summary.takenAgain.page.differedOnTheFirstTake}, frame in ${summary.takenAgain.frame.differedOnEveryTake} of ${summary.takenAgain.frame.differedOnTheFirstTake} (with the same numbers in ${summary.takenAgain.frame.sameNumbersOnEveryTake})`,
      ]
    : []),
  `harness check: our picture of ref has the sha256 the author recorded for it in ${summary.refReproducesAuthorsPicture.same} of ${summary.refReproducesAuthorsPicture.of}` +
    (summary.refReproducesAuthorsPicture.different.length ? " (not: " + summary.refReproducesAuthorsPicture.different.join(", ") + ")" : ""),
  `init script present in every frame of every picture: ${summary.intervalsSlowedInEveryFrameOfEveryPicture ? "yes" : "NO"}; interface text unchanged ${after} ms after every picture: ${after > 0 ? (summary.textStillAfterEveryPicture ? "yes" : "NO") : "not watched"}`,
  ...(trouble.length ? ["TROUBLE (" + trouble.length + "): " + trouble.slice(0, 12).join(" ; ")] : []),
  ...(stoppedForSpace ? ["NOT FINISHED: " + stoppedForSpace] : []),
  `RESULT: ${pass ? "PASS" : "FAIL"}${summary.partial ? " (partial run)" : ""}`,
];
say("");
for (const l of summaryLines) say(l);

// ---- gallery
function pairCell(r, label, id) {
  const c = r.compare[label];
  if (!c || c.error) return `<td class="pair bad"><b class="mark fail">✕ NOT COMPARED</b><div>${esc(c?.error ?? "")}</div></td>`;
  const mark = c.pixelIdentical
    ? `<b class="mark pass">✓ identical</b>`
    : `<b class="mark fail">✕ DIFFERENT</b>`;
  const rows = [];
  rows.push(["PNG bytes", c.bytesEqual ? "equal" : "differ"]);
  if (!c.sameSize) rows.push(["size", `${c.sizeB.join("×")} against ${c.sizeA.join("×")}`]);
  if (!c.pixelIdentical && c.sameSize) {
    rows.push(["pixels differing", `${c.changed} of ${c.pixels} (${((100 * c.changed) / c.pixels).toFixed(4)}%)`]);
    rows.push(["largest difference", `${c.max} of 255 (R ${c.perChannelMax[0]}, G ${c.perChannelMax[1]}, B ${c.perChannelMax[2]})`]);
    rows.push(["mean over differing", fmt(c.meanOfChanged)]);
    rows.push(["mean over all channels", c.meanChannelAll.toFixed(6)]);
    rows.push(["bounding box", `${c.bounds[0]},${c.bounds[1]} to ${c.bounds[2]},${c.bounds[3]} (${c.bounds[2] - c.bounds[0] + 1}×${c.bounds[3] - c.bounds[1] + 1})`]);
    rows.push(["by size", Object.entries(c.histogram).filter(([, n]) => n).map(([k, n]) => `${k}: ${n}`).join(", ")]);
  }
  rows.push([
    "layout boxes",
    c.layoutSame
      ? `identical (${c.layout.countA})`
      : `<b class="fail">DIFFER</b>: ${c.layout.differing.length} of ${c.layout.countA}/${c.layout.countB}, up to ${c.layout.maxAbsDelta}px`,
  ]);
  const t = r.targets[label];
  rows.push(["sha256", `<code>${short(t.sha256)}</code>`]);
  const moved = c.layoutSame
    ? ""
    : `<details><summary>boxes that differ</summary><pre>${esc(c.layout.differing.slice(0, 40).map((d) => (d.onlyIn ? `${d.index} ${d.name}: only in ${d.onlyIn}` : `${d.index} ${d.name}: Δx ${d.delta[0]} Δy ${d.delta[1]} Δw ${d.delta[2]} Δh ${d.delta[3]}`)).join("\n"))}</pre></details>`;
  for (const a of r.again ?? []) {
    const q = a.pairs[label],
      mine = a.pictures[label],
      base = a.pictures.ref;
    if (q)
      rows.push([
        `take ${a.take}`,
        q.bytesEqual
          ? c.bytesEqual
            ? "identical to ref again"
            : `<b class="pass">identical to ref on this take</b> (it differed on the first)`
          : c.bytesEqual
            ? `<b class="fail">differs on this take</b>: ${q.changed} px, largest ${q.max} (it was identical on the first)`
            : `differs again: ${q.changed} px, largest ${q.max}${q.sameNumbersAsFirstTake ? " (the same numbers)" : " <b class=\"fail\">(other numbers than the first take)</b>"}`,
      ]);
    const shifted = [[label, mine], ["ref", base]].filter(([, v]) => v?.sameAsFirstTake === false);
    if (shifted.length)
      rows.push([`take ${a.take} pictures`, shifted.map(([l, v]) => `<b class="fail">${l} changed between takes</b>: ${v.changed} px, largest ${v.max} (<a href="${esc(v.file)}">picture</a>${v.diffImage ? `, <a href="${esc(v.diffImage)}">difference</a>` : ""})`).join("; ")]);
  }
  const diff = c.diffImage ? `<a href="${esc(c.diffImage)}">difference image</a>` : "";
  return `<td class="pair ${c.pixelIdentical && c.layoutSame ? "" : "bad"}"><div class="head">${label} vs ref ${mark}</div><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>${moved}${diff}</td>`;
}
function row(r) {
  const ok = ["page", "frame"].every((l) => r.compare[l]?.pixelIdentical && r.compare[l]?.layoutSame);
  const pics = ["ref", "page", "frame"]
    .map((l) => {
      const t = r.targets[l];
      if (!t || t.error) return `<td class="pic"><div class="cap">${l}</div><div class="missing">no picture<br>${esc(t?.error ?? "")}</div></td>`;
      if (!t.file) return `<td class="pic"><div class="cap">${l}</div><div class="same">taken and compared, not written (lean run)</div>${t.identicalTo ? `<div class="same">${esc(t.identicalTo)}</div>` : ""}<div class="same"><code>${short(t.sha256)}</code> · ${t.bytes} bytes</div></td>`;
      return `<td class="pic"><div class="cap">${l}</div><a href="${esc(t.file)}"><img loading="lazy" src="${esc(t.thumb ?? `thumbs/${r.id}-${l}.jpg`)}" alt="${esc(r.id)} ${l}"></a>${t.identicalTo ? `<div class="same">identical to <code>${esc(t.identicalTo)}</code> (one file kept)</div>` : ""}<div class="same"><code>${short(t.sha256)}</code></div></td>`;
    })
    .join("");
  const notes = Object.entries(r.targets).flatMap(([l, t]) => [
    ...(t.errors?.length ? [`${l}: ${t.errors.join("; ")}`] : []),
    ...(t.textStill && !t.textStill.same ? [`${l}: text changed after the picture`] : []),
    ...(t.intervalsSlowedInEveryFrame === false ? [`${l}: init script missing in a frame`] : []),
  ]);
  return `<tr class="${ok ? "ok" : "notok"}${r.extra ? " extra" : ""}" id="${esc(r.id)}">
<th scope="row"><div class="verdict ${ok ? "pass" : "fail"}">${ok ? "✓ PASS" : "✕ FAIL"}</div><div class="id">${esc(r.id)}</div><div class="name">${esc(r.name)}</div><code>${esc(r.url)}</code><div class="vp">${r.viewport.join("×")} at 2× → ${r.dims.join("×")}${r.extra ? " · extra" : ""}</div>${r.files.side ? `<a href="${esc(r.files.side)}">side by side</a> · ` : ""}<a href="${esc(r.files.detail)}">boxes + surroundings</a>${notes.length ? `<div class="note">${esc(notes.join(" · "))}</div>` : ""}</th>
${pics}${pairCell(r, "page", r.id)}${pairCell(r, "frame", r.id)}</tr>`;
}
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Astra build against the reference · ${esc(out.split("/").pop())}</title>
<style>
:root{color-scheme:light dark;--bg:#f6f7f9;--panel:#fff;--ink:#16191d;--dim:#5b6470;--line:#d9dde3;--pass:#0b6b3a;--passbg:#e2f5ea;--fail:#a3180f;--failbg:#fde7e4;--link:#0b57c2;--code:#eef0f3}
@media (prefers-color-scheme:dark){:root{--bg:#111418;--panel:#1a1e24;--ink:#e9edf2;--dim:#9aa4b1;--line:#2c333c;--pass:#7fe0a2;--passbg:#12301f;--fail:#ff9a8a;--failbg:#3a1614;--link:#8ab8ff;--code:#232a33}}
*{box-sizing:border-box}
body{margin:0;padding:24px;background:var(--bg);color:var(--ink);font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}
h1{font-size:20px;margin:0 0 6px}
h2{font-size:16px;margin:28px 0 8px}
a{color:var(--link)}
code,pre{font:12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;background:var(--code);border-radius:4px;padding:1px 4px;word-break:break-all}
pre{padding:8px;white-space:pre-wrap;max-height:240px;overflow:auto}
.summary{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:14px 16px;margin:12px 0}
.summary p{margin:4px 0}
.big{font-size:16px;font-weight:700}
.pass{color:var(--pass)}.fail{color:var(--fail)}
.meta{color:var(--dim);font-size:12.5px}
table{border-collapse:separate;border-spacing:0 10px;width:100%;table-layout:fixed}
tr>*{background:var(--panel);border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:10px;vertical-align:top;text-align:left}
tr>*:first-child{border-left:1px solid var(--line);border-radius:10px 0 0 10px;width:14%;font-weight:400;overflow-wrap:anywhere}
tr>*:last-child{border-right:1px solid var(--line);border-radius:0 10px 10px 0}
.verdict{display:inline-block;font-weight:700;border-radius:6px;padding:2px 8px;margin-bottom:6px}
.verdict.pass{background:var(--passbg)}.verdict.fail{background:var(--failbg)}
.id{font-weight:700;font-size:15px}.name,.vp{color:var(--dim)}
.note{margin-top:6px;color:var(--fail)}
.pic{width:15%}.pic img{display:block;max-width:100%;height:auto;border:1px solid var(--line);border-radius:4px}
.cap{font-weight:700;margin-bottom:4px}.same{color:var(--dim);font-size:12px;margin-top:3px;overflow-wrap:anywhere}
.missing{color:var(--fail);border:1px dashed var(--fail);padding:12px;border-radius:4px}
.pair{width:20.5%;overflow-wrap:anywhere}.pair.bad{box-shadow:inset 3px 0 0 var(--fail)}
.head{font-weight:700;margin-bottom:4px}.mark{margin-left:6px}
dl{display:grid;grid-template-columns:auto 1fr;gap:1px 10px;margin:0 0 6px}
dt{color:var(--dim)}dd{margin:0}
label{user-select:none}
body.onlybad tr.ok{display:none}
</style>
</head>
<body>
<h1>Astra build against the reference</h1>
<div class="meta">${esc(meta.started)} to ${esc(summary.finished)} · reference <code>${esc(ref)}</code> · build <code>${esc(build)}</code> · ${esc("Chrome " + meta.chrome)} · WebGL <code>${esc(meta.webgl.renderer ?? "none")}</code> · ${serial ? "one page at a time" : "three pages at the same moment"}</div>
<div class="summary">
<p class="big ${pass ? "pass" : "fail"}">${pass ? "✓ PASS" : "✕ FAIL"}${summary.partial ? " · partial run, " + main.length + " of the " + all.length : ""}</p>
${summaryLines.slice(0, -1).map((l) => `<p>${esc(l)}</p>`).join("\n")}
${consoleLines.length ? `<details><summary>${consoleLines.length} distinct console warnings or errors</summary><pre>${esc(consoleLines.join("\n"))}</pre></details>` : ""}
<p class="meta">A case passes when both the page and the frame are pixel-identical to the reference and their layout boxes are identical. Pictures are ${desktop.width}×${desktop.height} at 2× unless the row says otherwise; thumbnails link to the full-size PNG files. Difference images lift every differing channel to at least half brightness, so a difference of one level is visible; unchanged pixels are a faint, coarse grey copy of the reference. When a pair differs the three pictures are taken again and the second take is shown beside the first: the verdict is the first take's.</p>
<p><label><input type="checkbox" id="onlybad"> show only the rows that fail</label></p>
</div>
<h2>The ${all.length} verified cases${summary.partial ? " (" + main.length + " run)" : ""}</h2>
<table>${main.map(row).join("\n")}</table>
${extra.length ? `<h2>Extra viewports (${extra.length})</h2>\n<table>${extra.map(row).join("\n")}</table>` : ""}
<script>document.getElementById("onlybad").addEventListener("change",function(e){document.body.classList.toggle("onlybad",e.target.checked)})</script>
</body>
</html>
`;
writeFileSync(join(out, "index.html"), html);
say("");
say("written: " + out + "  (open " + join(out, "index.html") + ")");
process.exit(pass ? 0 : 1);
