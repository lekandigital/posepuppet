#!/usr/bin/env node
// Does the onset probe measure what it says? Opens listen/onset-check.html in a headless browser
// (a real, running AudioContext; nothing audible), which starts 64 sounds whose first sample is at a
// known time over a tone that never stops, and compares the probe's reports with what is known.
//
//   node src/arcade/audio/make/onset-check.mjs --url=http://127.0.0.1:<port> [--out=<result.json>]
//
// Exit 0 when every sound was measured and none is off by more than one device buffer. It writes at
// most one file and refuses to overwrite it.
import { existsSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const arg = (k, d = '') => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url'), out = arg('out');
if (!url) { console.error('usage: onset-check.mjs --url=http://127.0.0.1:<port> [--out=<result.json>]'); process.exit(2); }
if (out && existsSync(out)) { console.error(`REFUSED: ${out} exists (nothing is overwritten)`); process.exit(1); }
const browser = await chromium.launch({ channel: process.env.PLAYTEST_CHANNEL || undefined, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--disable-gpu'] });
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error(`[page ${m.type()}] ${m.text()}`.slice(0, 300)); });
page.on('pageerror', (e) => console.error(`[page error] ${String(e).slice(0, 300)}`));
let r;
try {
  await page.goto(`${url}/src/arcade/audio/listen/onset-check.html`);
  await page.waitForFunction(() => !!window.__onsetCheck, null, { timeout: 120000 });
  r = await page.evaluate(() => window.__onsetCheck);
} catch (e) { r = { ok: false, why: String(e).slice(0, 400) }; }
await browser.close();
if (out) writeFileSync(out, JSON.stringify(r, null, 1));
const { rows, ...short } = r;
console.log(JSON.stringify(short, null, 1));
process.exit(r.ok ? 0 : 1);
