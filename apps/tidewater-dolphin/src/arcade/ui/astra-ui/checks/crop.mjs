// crop.mjs — cut the same rectangle out of one or more PNGs and enlarge it without smoothing, to look at a
// difference up close (07 Glass, astra-ui checks; an aid for reading compare.mjs's output).
//   node crop.mjs --out=<new png> --box=x,y,w,h [--zoom=4] <a.png> [<b.png> ...]     (pictures are set side by side)
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { arg, DEFAULT_TOOLS } from "./lib.mjs";
const sharp = createRequire(resolve(arg("tools", DEFAULT_TOOLS), "_"))("sharp");
const out = arg("out");
const box = String(arg("box", "")).split(",").map(Number);
const zoom = Number(arg("zoom", 4));
const inputs = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!out || out === true || existsSync(out) || box.length !== 4 || !inputs.length) {
  console.error("crop: --out=<new png> --box=x,y,w,h [--zoom=4] <png>...");
  process.exit(2);
}
mkdirSync(dirname(resolve(out)), { recursive: true });
const [left, top, width, height] = box;
const gap = 6;
const tiles = [];
for (const file of inputs)
  tiles.push(
    await sharp(file)
      .extract({ left, top, width, height })
      .resize({ width: width * zoom, height: height * zoom, kernel: "nearest" })
      .png()
      .toBuffer(),
  );
await sharp({
  create: {
    width: tiles.length * width * zoom + (tiles.length - 1) * gap,
    height: height * zoom,
    channels: 3,
    background: "#ff00ff",
  },
})
  .composite(tiles.map((input, i) => ({ input, left: i * (width * zoom + gap), top: 0 })))
  .png()
  .toFile(out);
console.log(out);
