#!/usr/bin/env node
// A static file server for the lab's fixture (09 Playtest Lab, 2026-12-20). It binds 127.0.0.1 only,
// on a free port unless one is given, serves one folder, and writes nothing.
//
//   node tools/playtest/tests/fixture/server.mjs <folder> [--port=0]
//       prints "serving <folder> on http://127.0.0.1:<port>" and stays up until it is stopped
//
// tests/lab-pipeline.mjs imports serve() for the fixture game, and starts this file as a process
// of its own to stand for "some other service on the machine" that a run must leave alone.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg', '.mp4': 'video/mp4' };

/** serve `root` on 127.0.0.1 → { url, port, hits(), close() } */
export function serve(root, { port = 0 } = {}) {
  root = resolve(root);
  let hits = 0;
  const server = createServer((req, res) => {
    hits++;
    let path = decodeURIComponent((req.url ?? '/').split('?')[0]);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(root, path));
    if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) { res.statusCode = 404; res.end('not found'); return; }
    res.setHeader('Content-Type', MIME[extname(file)] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    createReadStream(file).pipe(res);
  });
  return new Promise((done, fail) => {
    server.on('error', fail);
    server.listen(port, '127.0.0.1', () => { const p = server.address().port; done({ url: `http://127.0.0.1:${p}`, port: p, hits: () => hits, close: () => new Promise((r) => server.close(r)) }); });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = process.argv.slice(2).find((a) => !a.startsWith('--'));
  const port = Number((process.argv.find((a) => a.startsWith('--port=')) ?? '--port=0').slice(7));
  if (!root || !existsSync(root)) { console.error('usage: server.mjs <folder> [--port=0]'); process.exit(2); }
  const s = await serve(root, { port });
  console.log(`serving ${resolve(root)} on ${s.url}`);
}
