#!/usr/bin/env node
// Receives what the sound's probe records in a run of the game (module.ts under ?soundProbe&soundTapeTo=<port>):
// every five seconds one chunk (the tape of what the sound was told, and what it measured), written as one line of
// JSON each. The bulk goes here and not onto the game's bus, where the harness would copy it into every sample.
//
//   node src/arcade/audio/make/tape-receiver.mjs --out=<file.ndjson> [--port=0]
//
// Prints "PORT <n>" when it is listening (127.0.0.1 only). Refuses a file that exists. Ends on SIGTERM or SIGINT.
import { createServer } from 'node:http';
import { appendFileSync, existsSync, writeFileSync } from 'node:fs';

const arg = (k, d = '') => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const out = arg('out'), port = Number(arg('port', '0'));
if (!out) { console.error('usage: tape-receiver.mjs --out=<file.ndjson> [--port=0]'); process.exit(2); }
if (existsSync(out)) { console.error(`REFUSED: ${out} exists (nothing is overwritten)`); process.exit(1); }
writeFileSync(out, '', { flag: 'wx' });
let chunks = 0, bytes = 0;
const server = createServer((q, s) => {
  s.setHeader('access-control-allow-origin', '*'); s.setHeader('access-control-allow-headers', '*');
  if (q.method === 'OPTIONS') { s.end(); return; }
  if (q.method !== 'POST') { s.statusCode = 405; s.end(); return; }
  const parts = [];
  q.on('data', (c) => parts.push(c));
  q.on('end', () => {
    const body = Buffer.concat(parts).toString('utf8');
    try { JSON.parse(body); } catch { s.statusCode = 400; s.end('not JSON'); return; }
    appendFileSync(out, body.replace(/\n/g, ' ') + '\n');
    chunks++; bytes += body.length;
    s.end('ok');
  });
});
server.listen(port, '127.0.0.1', () => { console.log(`PORT ${server.address().port}`); });
const end = () => { console.error(`${chunks} chunks, ${bytes} bytes -> ${out}`); server.close(); process.exit(0); };
process.on('SIGTERM', end); process.on('SIGINT', end);
