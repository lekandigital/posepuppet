#!/usr/bin/env node
// Offline renders, driven from Node: opens listen/render.html in a headless browser, asks it to
// render sequences (or a tape recorded in the game) through the real driver, and receives each WAV
// and its trace. No sound is played, and no graphics card is needed: this is not a run of the game.
//
//   node src/arcade/audio/make/render.mjs --url=http://127.0.0.1:<port> --out=<folder> [--seq=a,b | --seq=all] [--tape=<tape.json> --name=<name>] [--settings='{"quieter":true}']
//
// It never overwrites: a name that already exists in <out> is refused.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const arg = (k, d = '') => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url'), out = arg('out');
if (!url || !out) { console.error('usage: render.mjs --url=http://127.0.0.1:<port> --out=<folder> [--seq=ids|all] [--tape=file --name=n] [--settings=json]'); process.exit(2); }
mkdirSync(out, { recursive: true });
const settings = JSON.parse(arg('settings', '{}'));

const server = createServer((q, s) => {
  s.setHeader('access-control-allow-origin', '*'); s.setHeader('access-control-allow-headers', '*');
  if (q.method === 'OPTIONS') { s.end(); return; }
  const name = new URL(q.url, 'http://x').searchParams.get('name') ?? '';
  if (q.method !== 'POST' || !/^[A-Za-z0-9._-]+$/.test(name)) { s.statusCode = 400; s.end('no'); return; }
  const dest = join(out, name);
  if (existsSync(dest)) { s.statusCode = 409; s.end('exists'); console.error(`REFUSED: ${dest} exists (nothing is overwritten)`); return; }
  const parts = []; q.on('data', (c) => parts.push(c)); q.on('end', () => { writeFileSync(dest, Buffer.concat(parts)); s.end('ok'); });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const to = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ channel: process.env.PLAYTEST_CHANNEL || undefined, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--disable-gpu'] });
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error(`[page ${m.type()}] ${m.text()}`.slice(0, 300)); });
await page.goto(`${url}/src/arcade/audio/listen/render.html`);
await page.waitForFunction(() => !!window.__render, null, { timeout: 60000 });
const all = await page.evaluate(() => window.__render.list());
let code = 0;
try {
  if (arg('tape')) {
    const tape = JSON.parse(readFileSync(arg('tape'), 'utf8')), name = arg('name', 'tape');
    const t0 = Date.now();
    const r = await page.evaluate(([n, dest, st, tp]) => window.__render.run(n, dest, st, tp, n), [name, to, settings, tape]);
    console.log(JSON.stringify({ ...r, tookS: Math.round((Date.now() - t0) / 100) / 10 }));
  } else {
    const want = arg('seq', 'all');
    const ids = want === 'all' ? all.map((s) => s.id) : want.split(',');
    for (const id of ids) {
      const name = arg('name') ? `${arg('name')}-${id}` : id;
      if (existsSync(join(out, `${name}.wav`))) { console.error(`skipped ${name}: already rendered`); continue; }
      const t0 = Date.now();
      const r = await page.evaluate(([i, dest, st, n]) => window.__render.run(i, dest, st, undefined, n), [id, to, settings, name]);
      console.log(JSON.stringify({ ...r, name, tookS: Math.round((Date.now() - t0) / 100) / 10 }));
    }
  }
} catch (e) { console.error(String(e).slice(0, 600)); code = 1; }
await browser.close();
server.close();
process.exit(code);
