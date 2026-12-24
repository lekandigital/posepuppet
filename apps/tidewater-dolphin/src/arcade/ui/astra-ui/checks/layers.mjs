// layers.mjs — how Chrome's compositor cuts one case into layers, top-level against framed (07 Glass, astra-ui
// checks; an investigation aid). Pixels that differ by a level or two in gradients and filtered shapes point at
// where and in what pieces the content was rasterised, so this lists the compositor's layers for both.
//
//   node layers.mjs --ref-dist=<abs reference dist> --out=<new folder> [--ids=steer,look,menu]
//        [--variants=refdist-page,refdist-iframe] [--chrome-args="..."] [--snap [--box=x0,y0,x1,y1]] [--inject=<css>]
//   --snap also saves what each layer alone paints (layers/), and with --box counts how much of it lies in that
//   rectangle of the full picture (device pixels): which layer holds the pixels that differ.
//
// The reference's dist is only read (served here; the framing page lives in the server's memory). For each case
// and variant: the picture's sha256 (taken exactly as compare.mjs takes it),
// then (switched on after the picture) the layers as Chrome's DevTools protocol reports them: the element each belongs to,
// its offset and size in CSS pixels, whether it draws, how many times it was painted, and why it is composited.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, newFolder, loadTools, launch, serveStatic, readCases, extraCases, makePage, shot, sha256, DEFAULT_TOOLS, DEFAULT_CASES } from "./lib.mjs";

const refDist = arg("ref-dist");
if (!refDist || refDist === true) {
  console.error("layers: --ref-dist=<abs reference dist> --out=<new folder>");
  process.exit(2);
}
let out;
try {
  out = newFolder(arg("out"));
} catch (e) {
  console.error("layers: " + e.message);
  process.exit(2);
}
mkdirSync(join(out, "tmp"));
mkdirSync(join(out, "layers"));
const { chromium, sharp } = loadTools(arg("tools", DEFAULT_TOOLS), join(out, "tmp"));
const snapWanted = !!arg("snap", false);
const inject = arg("inject") && arg("inject") !== true ? String(arg("inject")) : null; // CSS added to the interface's document before the picture (an experiment, never part of a comparison)
const box = arg("box") ? String(arg("box")).split(",").map(Number) : null; // x0,y0,x1,y1 in device pixels
const FRAME = "display:block;width:100%;height:100%;border:0;background:transparent";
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
frame.style.cssText = ${JSON.stringify(FRAME)};
frame.src = "/" + location.search;
stage.append(frame);
document.body.append(stage);
</script>
</body>
</html>
`;
const server = await serveStatic(refDist, 0, { "/__iframe.html": wrapper });
const VARIANTS = {
  "refdist-page": { base: server.url, embedded: false },
  "refdist-iframe": { base: server.url, embedded: true, path: "/__iframe.html" },
};
const names = String(arg("variants", "refdist-page,refdist-iframe")).split(",");
const ids = String(arg("ids", "steer,look,menu")).split(",");
const chromeArgs = arg("chrome-args") ? String(arg("chrome-args")).split(/\s+/).filter(Boolean) : [];
const all = readCases(arg("cases", DEFAULT_CASES));
const pool = [...all, ...extraCases(all)];
const cases = ids.map((id) => pool.find((c) => c.id === id) ?? (() => { throw new Error("no case " + id); })());
const browser = await launch(chromium, chromeArgs);
const report = { tool: "astra-ui/checks/layers.mjs", started: new Date().toISOString(), chrome: browser.version(), extraChromeArgs: chromeArgs, injectedCss: inject, cases: [] };
try {
  for (const c of cases) {
    const entry = { id: c.id, url: c.url, variants: {} };
    for (const n of names) {
      const record = { errors: [], console: [] };
      const p = await makePage(browser, record);
      const cdp = await p.context().newCDPSession(p);
      let latest = null,
        changes = 0;
      cdp.on("LayerTree.layerTreeDidChange", (e) => {
        changes++;
        if (e.layers) latest = e.layers;
      });
      // the listing is switched on only after the picture is taken, so it cannot have changed the picture
      const v = await shot(p, { label: n, ...VARIANTS[n] }, c, { after: 0, prepare: inject ? (frame) => frame.addStyleTag({ content: inject }) : null });
      await cdp.send("DOM.enable");
      await cdp.send("LayerTree.enable");
      for (let i = 0; i < 20 && !latest; i++) await p.waitForTimeout(100);
      const layers = [];
      for (const l of latest ?? []) {
        let node = null;
        if (l.backendNodeId) {
          try {
            const d = (await cdp.send("DOM.describeNode", { backendNodeId: l.backendNodeId })).node;
            const at = {};
            for (let i = 0; i < (d.attributes?.length ?? 0); i += 2) at[d.attributes[i]] = d.attributes[i + 1];
            node =
              d.nodeName.toLowerCase() +
              (at.id ? "#" + at.id : "") +
              (at.class ? "." + at.class.trim().split(/\s+/).join(".") : "") +
              (at["data-surface"] ? `[data-surface=${at["data-surface"]}]` : "");
          } catch (e) {
            node = "?" + l.backendNodeId;
          }
        }
        let reasons = [];
        try {
          reasons = (await cdp.send("LayerTree.compositingReasons", { layerId: l.layerId })).compositingReasonIds ?? [];
        } catch {}
        // --snap: what this layer alone paints (Chrome replays the layer's own paint record), and how much of it
        // falls inside --box (device pixels of the full picture), so a difference can be traced to its layer
        let snap = null;
        if (snapWanted && l.drawsContent && l.width && l.height) {
          try {
            const { snapshotId } = await cdp.send("LayerTree.makeSnapshot", { layerId: l.layerId });
            const { dataURL } = await cdp.send("LayerTree.replaySnapshot", { snapshotId, scale: 2 });
            await cdp.send("LayerTree.releaseSnapshot", { snapshotId });
            const png = Buffer.from(dataURL.split(",")[1], "base64");
            const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
            const ox = Math.round((l.transform ? l.transform[12] : 0) * 2 + l.offsetX * 2),
              oy = Math.round((l.transform ? l.transform[13] : 0) * 2 + l.offsetY * 2);
            let painted = 0,
              inBox = 0,
              partlyClear = 0;
            const sums = [0, 0, 0, 0];
            for (let y = 0; y < info.height; y++)
              for (let x = 0; x < info.width; x++) {
                const i = (y * info.width + x) * 4,
                  alpha = data[i + 3];
                if (!alpha) continue;
                painted++;
                const X = x + ox,
                  Y = y + oy;
                if (box && X >= box[0] && X <= box[2] && Y >= box[1] && Y <= box[3]) {
                  inBox++;
                  if (alpha < 255) partlyClear++;
                  for (let k = 0; k < 4; k++) sums[k] += data[i + k];
                }
              }
            const file = `${c.id}-${n}-${String(layers.length).padStart(2, "0")}-${(node ?? "layer").replace(/[^a-z0-9#._=-]+/gi, "_").slice(0, 40)}.png`;
            writeFileSync(join(out, "layers", file), png);
            snap = {
              file: "layers/" + file,
              sha256: sha256(png),
              pixels: [info.width, info.height],
              origin: [ox, oy],
              painted,
              ...(box ? { inBox, partlyClearInBox: partlyClear, meanRGBAInBox: inBox ? sums.map((v) => +(v / inBox).toFixed(3)) : null } : {}),
            };
          } catch (e) {
            snap = { error: String(e.message ?? e).split("\n")[0].slice(0, 120) };
          }
        }
        layers.push({
          snap,
          id: l.layerId,
          parent: l.parentLayerId ?? null,
          node,
          offset: [l.offsetX, l.offsetY],
          size: [l.width, l.height],
          transform: l.transform ?? null,
          draws: l.drawsContent,
          invisible: !!l.invisible,
          paintCount: l.paintCount,
          reasons,
        });
      }
      entry.variants[n] = { sha256: sha256(v.image), treeChanges: changes, layers, errors: record.errors };
      await p.close();
    }
    report.cases.push(entry);
    console.log("\n" + c.id + "  " + c.url);
    for (const n of names) {
      const e = entry.variants[n];
      console.log(`  ${n}: picture ${e.sha256.slice(0, 16)}, ${e.layers.length} layers (${e.layers.filter((l) => l.draws).length} draw), tree changed ${e.treeChanges} times`);
      for (const l of e.layers)
        console.log(
          "    " +
            [
              (l.node ?? "(no element)").slice(0, 58).padEnd(58),
              ("at " + l.offset.join(",")).padEnd(16),
              l.size.join("x").padEnd(10),
              l.draws ? "draws" : "     ",
              "painted " + String(l.paintCount).padEnd(3),
              l.transform ? "T[" + [l.transform[0], l.transform[5], l.transform[12], l.transform[13]].join(",") + "]" : "",
              l.reasons.join("+"),
              l.snap ? (l.snap.error ? "snap: " + l.snap.error : `| paints ${l.snap.painted} px` + (box ? `, ${l.snap.inBox} in the box (${l.snap.partlyClearInBox} part-clear, mean rgba ${l.snap.meanRGBAInBox?.join(",") ?? "-"})` : "") + " " + l.snap.sha256.slice(0, 10)) : "",
            ].join(" "),
        );
    }
  }
} finally {
  await browser.close();
  server.close();
}
writeFileSync(join(out, "layers.json"), JSON.stringify(report, null, 1));
console.log("\nwritten: " + join(out, "layers.json"));
