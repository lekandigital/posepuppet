// clock-probe.mjs — does the init script that slows the 1000 ms and 50 ms intervals really reach the framed
// example? (07 Glass, astra-ui checks; the control experiment behind compare.mjs's "text still" column)
//
//   node clock-probe.mjs --build=<abs dist> --out=<new folder> [--ids=speed,steer | --url=<query address>] [--watch=2600]
//
// In the framed example the two intervals live in the HOST page (host-embedded.js) and the clock they drive is
// drawn inside the iframe. Each case is opened four ways: top-level and framed, with and without the init script.
// The session clock's text is read when compare.mjs would take its picture and again `watch` ms later.
// Expected: without the script the clock advances; with it, it does not, in both documents.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, newFolder, loadTools, launch, serveStatic, readCases, makePage, DEFAULT_TOOLS, DEFAULT_CASES } from "./lib.mjs";

const build = arg("build");
if (!build || build === true) {
  console.error("clock-probe: --build=<abs dist> --out=<new folder>");
  process.exit(2);
}
let out;
try {
  out = newFolder(arg("out"));
} catch (e) {
  console.error("clock-probe: " + e.message);
  process.exit(2);
}
mkdirSync(join(out, "tmp"));
const { chromium } = loadTools(arg("tools", DEFAULT_TOOLS), join(out, "tmp"));
const watch = Number(arg("watch", 2600));
const ids = String(arg("ids", "speed,steer")).split(",");
const all = readCases(arg("cases", DEFAULT_CASES));
// --url=/?view=play&preview=light : an address outside the list. The listed play cases are fixed studies whose
// clock stands still with or without the script (clock-01 found that), so they cannot show the script at work;
// a plain play session can: its clock counts seconds.
const url = arg("url");
const cases = url && url !== true ? [{ id: "(url)", url: String(url) }] : ids.map((id) => all.find((c) => c.id === id) ?? (() => { throw new Error("no case " + id); })());
const server = await serveStatic(build);
const browser = await launch(chromium);
const results = [];
let ok = true;
try {
  for (const c of cases)
    for (const embedded of [false, true])
      for (const initScript of [true, false]) {
        const record = { errors: [], console: [] };
        const p = await makePage(browser, record, { initScript });
        await p.goto(server.url + (embedded ? "/embedded.html" + c.url.slice(1) : c.url));
        const element = embedded ? p.frameLocator("iframe") : p;
        await element.locator("#bay[data-ready]").waitFor();
        const frame = embedded ? await (await p.locator("iframe").elementHandle()).contentFrame() : p.mainFrame();
        await frame.evaluate(() => document.fonts.ready);
        await p.mouse.move(2, 2);
        await p.waitForTimeout(430);
        const read = () =>
          frame.evaluate(() => ({
            clock: document.querySelector('[data-surface="clock"]')?.innerText ?? null,
            speed: document.querySelector('[data-surface="speed"]')?.getAttribute("aria-label") ?? null,
            all: document.querySelector("#root").innerText,
          }));
        const before = await read();
        await p.waitForTimeout(watch);
        const later = await read();
        const patched = [];
        for (const f of p.frames())
          patched.push({ url: f.url().replace(server.url, ""), main: f === p.mainFrame(), intervalPatched: await f.evaluate(() => !/native code/.test(String(window.setInterval))) });
        const row = {
          id: c.id,
          document: embedded ? "framed (embedded.html)" : "top-level (index.html)",
          initScript,
          clockBefore: before.clock,
          clockAfter: later.clock,
          speedBefore: before.speed,
          speedAfter: later.speed,
          textChanged: before.all !== later.all,
          frames: patched,
          errors: record.errors,
        };
        // with the script nothing may move; without it the clock must (otherwise the test proves nothing)
        row.asExpected = initScript ? !row.textChanged && patched.every((f) => f.intervalPatched) : row.textChanged;
        ok &&= row.asExpected;
        results.push(row);
        console.log(
          `${c.id.padEnd(8)} ${row.document.padEnd(24)} init script ${initScript ? "ON " : "OFF"}  clock ${JSON.stringify(before.clock)} -> ${JSON.stringify(later.clock)} after ${watch} ms  ` +
            `text ${row.textChanged ? "CHANGED" : "unchanged"}  script in frames: ${patched.map((f) => (f.main ? "host/main" : "iframe") + "=" + (f.intervalPatched ? "yes" : "no")).join(", ")}  ${row.asExpected ? "as expected" : "NOT AS EXPECTED"}`,
        );
        await p.close();
      }
} finally {
  await browser.close();
  server.close();
}
writeFileSync(join(out, "clock.json"), JSON.stringify({ tool: "astra-ui/checks/clock-probe.mjs", build, watchMs: watch, ok, results }, null, 1));
console.log(
  ok
    ? "OK: the init script holds the clock in the top-level page and in the frame; without it the clock runs"
    : "NOT AS EXPECTED in at least one row above (a clock that stands still even without the script proves nothing about the script: try --url with a plain play session)",
);
console.log("written: " + out);
process.exit(ok ? 0 : 1);
