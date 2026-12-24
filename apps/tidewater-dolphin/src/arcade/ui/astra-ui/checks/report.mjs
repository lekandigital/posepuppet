// report.mjs — print a run of compare.mjs as plain tables (07 Glass, astra-ui checks). Reads only.
//   node report.mjs <path to a run folder or its comparison.json>
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
const where = process.argv[2];
if (!where) {
  console.error("report: <run folder | comparison.json>");
  process.exit(2);
}
const file = statSync(where).isDirectory() ? join(where, "comparison.json") : where;
const { meta, summary, cases } = JSON.parse(readFileSync(file, "utf8"));
const pad = (s, n) => String(s).padEnd(n);
const cell = (c) => {
  if (!c || c.error) return "NOT COMPARED";
  if (c.bytesEqual) return "identical";
  if (!c.sameSize) return "DIFFERENT SIZE";
  return `${c.changed} px, max ${c.max}, mean ${c.meanOfChanged.toFixed(3)}, box ${c.bounds.join(",")}`;
};
const again = (r, label) => {
  const a = r.again?.[0];
  if (!a) return "";
  const q = a.pairs[label];
  const moved = ["ref", label].filter((l) => a.pictures[l]?.sameAsFirstTake === false);
  return (
    (q ? (q.bytesEqual ? "take 2 identical" : q.sameNumbersAsFirstTake ? "take 2 same numbers" : `take 2: ${q.changed} px max ${q.max}`) : "") +
    (moved.length ? ` [${moved.join("+")} changed between takes]` : "")
  );
};
console.log(`${meta.started}  ref ${meta.ref}  build ${meta.build}`);
console.log(`Chrome ${meta.chrome}  WebGL ${meta.webgl.renderer}  ${meta.parallel ? "three pages at once" : "serial"}\n`);
for (const [title, list] of [["THE VERIFIED CASES", cases.filter((r) => !r.extra)], ["EXTRA VIEWPORTS", cases.filter((r) => r.extra)]]) {
  if (!list.length) continue;
  console.log(title + " (" + list.length + ")");
  console.log(pad("id", 30) + pad("viewport", 11) + pad("page vs ref", 14) + pad("layout", 8) + pad("frame vs ref", 62) + pad("layout", 8) + "second take (frame)");
  for (const r of list) {
    const p = r.compare.page,
      f = r.compare.frame;
    console.log(
      pad(r.id, 30) + pad(r.viewport.join("x"), 11) + pad(cell(p).slice(0, 13), 14) + pad(p?.layoutSame ? "same" : "DIFFERS", 8) +
        pad(cell(f), 62) + pad(f?.layoutSame ? "same" : "DIFFERS", 8) + again(r, "frame") + (p && !p.bytesEqual ? "  | page: " + cell(p) + " " + again(r, "page") : ""),
    );
  }
  for (const label of ["page", "frame"]) {
    const done = list.map((r) => r.compare[label]).filter((c) => c && !c.error);
    const diff = done.filter((c) => !c.bytesEqual);
    const hist = {};
    for (const c of diff) for (const [k, n] of Object.entries(c.histogram ?? {})) hist[k] = (hist[k] ?? 0) + n;
    const px = diff.reduce((n, c) => n + (c.changed ?? 0), 0),
      total = done.reduce((n, c) => n + c.pixels, 0);
    const maxes = diff.map((c) => c.max).sort((a, b) => a - b);
    console.log(
      `  ${label}: ${done.length - diff.length} of ${done.length} byte-identical, ${done.filter((c) => c.pixelIdentical).length} pixel-identical, ${done.filter((c) => c.layoutSame).length} layout-identical` +
        (diff.length
          ? `; differing pixels in all: ${px} of ${total} (${((100 * px) / total).toFixed(5)}%); by size ${JSON.stringify(hist)}; largest level per differing case: min ${maxes[0]}, median ${maxes[maxes.length >> 1]}, max ${maxes.at(-1)}`
          : ""),
    );
    const env = list.filter((r) => Object.keys(r.compare[label]?.surroundingsThatDiffer ?? {}).length);
    console.log(
      `  ${label}: surroundings (window size, device pixel ratio, canvas size, media queries, focus, hover, theme, backgrounds) reported the same as ref in ${list.length - env.length} of ${list.length}` +
        (env.length ? "; NOT in: " + env.map((r) => r.id + " (" + Object.keys(r.compare[label].surroundingsThatDiffer).join(",") + ")").join(", ") : ""),
    );
  }
  console.log("");
}
if (summary) {
  console.log("summary: " + JSON.stringify({ pass: summary.pass, partial: summary.partial, takenAgain: summary.takenAgain, refReproducesAuthorsPicture: summary.refReproducesAuthorsPicture, trouble: summary.trouble, stoppedForSpace: summary.stoppedForSpace }, null, 1));
}
