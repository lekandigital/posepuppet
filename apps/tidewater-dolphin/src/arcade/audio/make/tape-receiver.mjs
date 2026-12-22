#!/usr/bin/env node
// Receives what the sound's probe records in a run of the game (module.ts under ?soundProbe&soundTapeTo=<port>):
// every five seconds one chunk (the tape of what the sound was told, and what it measured), written as one line of
// JSON each. The bulk goes here and not onto the game's bus, where the harness would copy it into every sample.
//
//   node src/arcade/audio/make/tape-receiver.mjs --out=<file.ndjson> [--port=0]
//
// Prints "PORT <n>" when it is listening (127.0.0.1 only). Refuses a file that exists. Ends on SIGTERM or SIGINT.
//
// It also takes the game's recorded output when a run asks for one (make/harness/tidewater-sound.mjs with
// SOUND_RECORD_TO=<this port>): numbered pieces of one WebM stream posted to /audio?seq=<n>, written in order to
// <file>.webm beside the tape (a piece that arrives early waits for the one before it). And the marks of a hand on
// the settings during a line (SOUND_DURING): one line of JSON each, posted to /marks, written to <file>.marks.ndjson.
import { createServer } from 'node:http';
import { appendFileSync, existsSync, writeFileSync } from 'node:fs';

const arg = (k, d = '') => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const out = arg('out'), port = Number(arg('port', '0'));
if (!out) { console.error('usage: tape-receiver.mjs --out=<file.ndjson> [--port=0]'); process.exit(2); }
if (existsSync(out)) { console.error(`REFUSED: ${out} exists (nothing is overwritten)`); process.exit(1); }
writeFileSync(out, '', { flag: 'wx' });
let chunks = 0, bytes = 0;
const webm = out.replace(/\.ndjson$/, '') + '.webm';
const audio = { next: 0, waiting: new Map(), pieces: 0, bytes: 0 };
const server = createServer((q, s) => {
  s.setHeader('access-control-allow-origin', '*'); s.setHeader('access-control-allow-headers', '*');
  if (q.method === 'OPTIONS') { s.end(); return; }
  if (q.method !== 'POST') { s.statusCode = 405; s.end(); return; }
  const parts = [];
  q.on('data', (c) => parts.push(c));
  if ((q.url || '').startsWith('/marks')) {
    q.on('end', () => { const body = Buffer.concat(parts).toString('utf8'); try { JSON.parse(body); } catch { s.statusCode = 400; s.end('not JSON'); return; } appendFileSync(out.replace(/\.ndjson$/, '') + '.marks.ndjson', body.replace(/\n/g, ' ') + '\n'); s.end('ok'); });
    return;
  }
  if ((q.url || '').startsWith('/audio')) {
    q.on('end', () => {
      const seq = Number(new URL(q.url, 'http://x').searchParams.get('seq'));
      if (!Number.isInteger(seq) || seq < 0) { s.statusCode = 400; s.end('no seq'); return; }
      if (audio.pieces === 0 && existsSync(webm)) { s.statusCode = 409; s.end('exists'); return; }
      audio.waiting.set(seq, Buffer.concat(parts));
      while (audio.waiting.has(audio.next)) { const b = audio.waiting.get(audio.next); appendFileSync(webm, b); audio.waiting.delete(audio.next); audio.next++; audio.pieces++; audio.bytes += b.length; }
      s.end('ok');
    });
    return;
  }
  q.on('end', () => {
    const body = Buffer.concat(parts).toString('utf8');
    try { JSON.parse(body); } catch { s.statusCode = 400; s.end('not JSON'); return; }
    appendFileSync(out, body.replace(/\n/g, ' ') + '\n');
    chunks++; bytes += body.length;
    s.end('ok');
  });
});
server.listen(port, '127.0.0.1', () => { console.log(`PORT ${server.address().port}`); });
const end = () => { console.error(`${chunks} chunks, ${bytes} bytes -> ${out}${audio.pieces ? `; ${audio.pieces} pieces of recorded output, ${audio.bytes} bytes -> ${webm}${audio.waiting.size ? ` (${audio.waiting.size} later pieces never placed: one before them did not arrive)` : ''}` : ''}`); server.close(); process.exit(0); };
process.on('SIGTERM', end); process.on('SIGINT', end);
