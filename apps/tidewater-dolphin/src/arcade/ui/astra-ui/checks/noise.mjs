// noise.mjs — the noise floor: is ONE address the same picture every time it is taken? (07 Glass, astra-ui checks)
//
//   node noise.mjs --out=<new folder> [--ref=http://127.0.0.1:4708] [--ids=look,today-light,steer,skim-dark,menu]
//                  [--pages=3] [--rounds=2] [--cases=<comparison.json>] [--tools=<node_modules>]
//                  [--build=<abs dist> [--embedded]]     (a build's index.html, or its embedded.html, instead)
//                  [--save-first]                        (--ids=all for every case of the list)
// Pictures are kept only where something differed (the first picture, the differing one and their difference
// image); --save-first also keeps the first picture of every case.
//
// Takes each chosen case `rounds` times, each time in `pages` pages of one Chrome at the same moment (compare.mjs
// takes its three pictures the same way), all from the SAME address, and compares every picture with the first.
// If any differs, the difference is not something a build can be blamed for. Captures exactly as compare.mjs does
// (lib.mjs `shot`). Writes noise.json, and any picture that differs with the first one and their difference
// image. Exit code 0 only if every picture of every case is byte-identical to that case's first.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  arg,
  newFolder,
  loadTools,
  launch,
  serveStatic,
  readCases,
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

// --build=<dist>: measure a build instead of the reference (served here, read only); with --embedded, its embedded.html
const buildDir = arg("build");
const server = buildDir && buildDir !== true ? await serveStatic(buildDir) : null;
const base = server ? server.url : String(arg("ref", DEFAULT_REF)).replace(/\/$/, "");
const embedded = !!arg("embedded", false);
const saveAll = !!arg("save-first", false); // (--no-save, the old spelling of the default, is accepted and ignored)
const ids = String(arg("ids", "look,today-light,steer,skim-dark,menu")).split(",");
const pagesN = Number(arg("pages", 3));
const rounds = Number(arg("rounds", 2));
let out;
try {
  out = newFolder(arg("out"));
} catch (e) {
  console.error("noise: " + e.message);
  process.exit(2);
}
mkdirSync(join(out, "tmp"));
const { chromium, sharp, versions } = loadTools(arg("tools", DEFAULT_TOOLS), join(out, "tmp"));
const all = readCases(arg("cases", DEFAULT_CASES));
const cases = ids[0] === "all" ? all : ids.map((id) => {
  const c = all.find((x) => x.id === id);
  if (!c) throw new Error("no case " + id);
  return c;
});
const browser = await launch(chromium);
const meta = {
  tool: "astra-ui/checks/noise.mjs",
  started: new Date().toISOString(),
  address: base + (embedded ? "/embedded.html" : "/"),
  build: server ? String(buildDir) : null,
  pagesAtOnce: pagesN,
  rounds,
  chrome: browser.version(),
  versions: { node: process.version, ...versions },
  webgl: await rendererOf(browser),
};
console.log(`noise  ${meta.address}  ${cases.length} cases x ${rounds} rounds x ${pagesN} pages at once  chrome ${meta.chrome}`);
const record = { errors: [], console: [] };
const pages = [];
for (let i = 0; i < pagesN; i++) pages.push(await makePage(browser, record));
const target = { label: "ref", base, embedded };
const results = [];
try {
  for (const c of cases) {
    const shots = [];
    for (let r = 0; r < rounds; r++) {
      const settled = await Promise.allSettled(pages.map((p) => shot(p, target, c, { after: 0 })));
      settled.forEach((s, i) =>
        shots.push({ round: r + 1, page: i + 1, ...(s.status === "fulfilled" ? { v: s.value } : { error: String(s.reason?.message ?? s.reason).split("\n")[0] }) }),
      );
    }
    const first = shots.find((s) => s.v);
    const row = { id: c.id, url: c.url, viewport: [c.width ?? 1535, c.height ?? 1024], pictures: [] };
    const kept = new Map(); // sha256 -> file, for this case
    let firstSaved = false;
    const saveFirst = () => {
      if (first && !firstSaved) writeFileSync(join(out, `${c.id}-r${first.round}p${first.page}.png`), first.v.image);
      firstSaved = true;
    };
    if (saveAll) saveFirst(); // by default pictures are kept only for a case in which something differed
    for (const s of shots) {
      const name = `r${s.round}p${s.page}`;
      if (!s.v) {
        row.pictures.push({ name, error: s.error });
        continue;
      }
      const entry = { name, sha256: sha256(s.v.image), bytes: s.v.image.length };
      if (s !== first) {
        const diffPath = kept.has(sha256(s.v.image)) ? null : join(out, `${c.id}-${name}-vs-first-diff.png`);
        entry.tookMs = s.v.tookMs;
        const d = await diffImages(sharp, first.v.image, s.v.image, diffPath);
        const layout = diffBoxes(first.v.boxes, s.v.boxes);
        Object.assign(entry, {
          bytesEqual: d.bytesEqual,
          changed: d.changed,
          max: d.max,
          meanOfChanged: d.meanOfChanged,
          bounds: d.bounds,
          histogram: d.histogram,
          layoutSame: layout.same,
        });
        if (!d.bytesEqual) {
          saveFirst();
          // each distinct picture is kept once
          if (!kept.has(entry.sha256)) {
            kept.set(entry.sha256, `${c.id}-${name}.png`);
            writeFileSync(join(out, `${c.id}-${name}.png`), s.v.image);
          } else entry.identicalTo = kept.get(entry.sha256);
        }
      }
      row.pictures.push(entry);
    }
    const others = row.pictures.slice(1);
    row.taken = row.pictures.filter((p) => !p.error).length;
    row.failed = row.pictures.filter((p) => p.error).length;
    row.identicalToFirst = others.filter((p) => p.bytesEqual).length;
    row.differing = others.filter((p) => p.bytesEqual === false).length;
    row.worstChanged = Math.max(0, ...others.map((p) => p.changed ?? 0));
    row.worstMax = Math.max(0, ...others.map((p) => p.max ?? 0));
    row.layoutAllSame = others.every((p) => p.error || p.layoutSame);
    row.distinctPictures = new Set(row.pictures.filter((p) => p.sha256).map((p) => p.sha256)).size;
    results.push(row);
    console.log(
      c.id.padEnd(16),
      `${row.taken} pictures, ${row.identicalToFirst} of ${others.length} others byte-identical to the first` +
        (row.differing ? `; ${row.differing} DIFFER: up to ${row.worstChanged} px, max level ${row.worstMax}` : "") +
        (row.failed ? `; ${row.failed} FAILED` : "") +
        (row.layoutAllSame ? "" : "; LAYOUT DIFFERS"),
    );
    writeFileSync(join(out, "noise.json"), JSON.stringify({ meta, cases: results }, null, 1));
  }
} finally {
  await browser.close();
  server?.close();
}
const summary = {
  finished: new Date().toISOString(),
  cases: results.length,
  pictures: results.reduce((n, r) => n + r.taken, 0),
  failed: results.reduce((n, r) => n + r.failed, 0),
  casesWithAnyDifference: results.filter((r) => r.differing).map((r) => r.id),
  worstChanged: Math.max(0, ...results.map((r) => r.worstChanged)),
  worstMax: Math.max(0, ...results.map((r) => r.worstMax)),
  errors: record.errors,
};
summary.deterministic = summary.failed === 0 && summary.casesWithAnyDifference.length === 0;
writeFileSync(join(out, "noise.json"), JSON.stringify({ meta, summary, cases: results }, null, 1));
console.log(
  `NOISE FLOOR: ${summary.deterministic ? "zero" : "NOT zero"} — ${summary.pictures} pictures of ${summary.cases} cases; ` +
    `${summary.casesWithAnyDifference.length} cases had a picture that differed from their first` +
    (summary.casesWithAnyDifference.length ? ` (${summary.casesWithAnyDifference.join(", ")}): up to ${summary.worstChanged} px, max level ${summary.worstMax}` : "") +
    (summary.failed ? `; ${summary.failed} captures failed` : "") +
    (record.errors.length ? `; errors: ${record.errors.slice(0, 5).join(" | ")}` : ""),
);
console.log("written: " + out);
process.exit(summary.deterministic ? 0 : 1);
