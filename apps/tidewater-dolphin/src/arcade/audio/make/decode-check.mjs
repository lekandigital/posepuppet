#!/usr/bin/env node
// Does this browser decode every sound the arcade ships? Serves the sound folders and one page
// that fetches the manifest, decodes each file with decodeAudioData and reports, for each: whether
// it decoded, its length against the manifest's, and whether its loop region is inside it.
//
//   node src/arcade/audio/make/decode-check.mjs --out=<result.json> [--port=5267]
//        then open http://127.0.0.1:<port>/ in the browser to be checked (Safari: `open -g -a Safari <url>`)
//   node src/arcade/audio/make/decode-check.mjs --out=<result.json> --chrome      (opens headless Chrome itself)
//
// It serves on 127.0.0.1 only, writes one file, refuses to overwrite it, and exits when the page
// has reported (or after three minutes).
import { createServer } from 'node:http';
import { createReadStream, existsSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = join(HERE, '..', '..', '..', '..');
const OWN = join(APP, 'public', 'audio'), VENDOR = join(APP, 'vendor', 'tidewater', 'public', 'audio');
const arg = (k, d = '') => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const out = arg('out'), port = Number(arg('port', '5267'));
if (!out) { console.error('usage: decode-check.mjs --out=<result.json> [--port=5267] [--chrome]'); process.exit(2); }
if (existsSync(out)) { console.error(`REFUSED: ${out} exists (nothing is overwritten)`); process.exit(1); }

const PAGE = `<!doctype html><meta charset="utf-8"><title>Tidewater sound: decode check</title><meta name="color-scheme" content="light dark">
<body style="font:14px system-ui;padding:2em"><h3>Tidewater sound: decode check</h3><p id="s">decoding…</p><script>
(async () => {
  const res = { ua: navigator.userAgent, when: new Date().toISOString(), ok: 0, bad: [], files: 0, seconds: 0, ms: 0 };
  const man = await (await fetch('/audio/arcade/manifest.json')).json();
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new Ctx(2, 48000, 48000);
  const t0 = performance.now();
  for (const [id, s] of Object.entries(man.sounds)) {
    res.files++;
    try {
      const r = await fetch('/audio/arcade/' + s.file);
      if (!r.ok) throw new Error('http ' + r.status);
      const data = await r.arrayBuffer();
      const buf = await new Promise((ok, no) => { const p = ctx.decodeAudioData(data, ok, no); if (p && p.catch) p.catch(no); });
      res.seconds += buf.duration;
      const off = Math.abs(buf.duration - s.duration);
      if (buf.sampleRate !== 48000) throw new Error('rate ' + buf.sampleRate);
      if (off > 0.002 && !(s.meta && s.meta.inPlace)) throw new Error('length ' + buf.duration.toFixed(4) + ' against ' + s.duration);
      if (s.loop && !(s.loop.end <= buf.duration + 1e-3)) throw new Error('loop outside the file');
      let peak = 0; const d = buf.getChannelData(0); for (let i = 0; i < d.length; i += 7) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
      if (!(peak > 1e-4)) throw new Error('silent');
      res.ok++;
    } catch (e) { res.bad.push([id, String(e && e.message || e)]); }
  }
  res.ms = Math.round(performance.now() - t0);
  document.getElementById('s').textContent = res.ok + ' of ' + res.files + ' decoded' + (res.bad.length ? '; failed: ' + res.bad.map((b) => b.join(' ')).join('; ') : '') + '. This tab was opened by the Tidewater sound check; you can close it.';
  await fetch('/result', { method: 'POST', body: JSON.stringify(res) });
})();
</script>`;

const server = createServer((q, s) => {
  const path = decodeURIComponent(q.url.split('?')[0]);
  if (q.method === 'POST' && path === '/result') { const parts = []; q.on('data', (c) => parts.push(c)); q.on('end', () => { writeFileSync(out, Buffer.concat(parts), { flag: 'wx' }); s.end('ok'); const r = JSON.parse(Buffer.concat(parts)); console.log(JSON.stringify({ ua: r.ua, decoded: r.ok, of: r.files, failed: r.bad, seconds: Math.round(r.seconds), tookMs: r.ms })); setTimeout(() => process.exit(r.bad.length ? 1 : 0), 200); }); return; }
  if (path === '/') { s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(PAGE); return; }
  if (!path.startsWith('/audio/')) { s.statusCode = 404; s.end(); return; }
  const rel = normalize(path.slice('/audio/'.length));
  if (rel.startsWith('..')) { s.statusCode = 400; s.end(); return; }
  // the app's own folder first, then Tidewater's (the dev server serves both at the same root)
  const file = [join(OWN, rel), join(VENDOR, rel)].find((f) => existsSync(f));
  if (!file) { s.statusCode = 404; s.end(); return; }
  s.setHeader('content-type', file.endsWith('.json') ? 'application/json' : 'audio/ogg');
  createReadStream(file).pipe(s);
});
server.listen(port, '127.0.0.1', async () => {
  console.error(`decode check on http://127.0.0.1:${port}/`);
  if (process.argv.includes('--chrome')) {
    const { chromium } = await import('playwright');
    const b = await chromium.launch({ channel: process.env.PLAYTEST_CHANNEL || undefined, headless: true, args: ['--disable-gpu'] });
    const p = await b.newPage();
    await p.goto(`http://127.0.0.1:${port}/`);
  }
});
setTimeout(() => { console.error('timed out: no browser reported'); process.exit(2); }, 180000);
