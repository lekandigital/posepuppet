// served.mjs — is the game being served the game that was meant? (09 Playtest Lab, 2026-12-20)
//
// Before a run is played, the harness asks the game's own server for its source files and its
// assets, hashes the bytes that come back, and compares each with the manifest made from the
// source tree on the Mac (lib/source.mjs). This does not read any marker file and does not look
// at the disk the server reads from: it is the bytes a browser would be given.
//
//   source code    apps/tidewater-dolphin/src/**, vendor/tidewater/src/**, packages/*/src/**
//                  asked for as `<path>?raw` (the dev server answers with the file's text as a string)
//   assets         apps/tidewater-dolphin/public/** and vendor/tidewater/public/** asked for at their own
//                  address (models, textures, audio, credits)
//
// The result goes into every run's record:
//   served: { url, verified, checked, bytes, sha, expected, different: [paths], unreadable: [paths], ms }
// `sha` is the SHA-256 (16 digits) of the sorted "<sha>  <path>" lines of what was served, `expected`
// the same lines taken from the manifest for the same paths. They are equal exactly when every
// checked file was served byte for byte as meant.
//
// A run whose served build differs from the meant one is not played (play.mjs exits 5): its result
// would be a result about some other build. `--allow-unverified` plays it anyway and marks the
// record; a run with no manifest at all is marked `verified: null` ("not checked"), never "ok".
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

/**
 * The text a dev server's `?raw` answer carries: `export default "<the file as a JavaScript string>"`.
 * The string is read by the rules of a JavaScript string literal, not JSON's: the server writes a tab
 * as a tab. Nothing served is ever run as code to find out what it says.
 */
function rawText(body) {
  const i = body.indexOf('export default ');
  if (i < 0) return null;
  const s = body.slice(i + 15);
  const q = s[0];
  if (q !== '"' && q !== "'") return null;
  const SIMPLE = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', 0: '\0' };
  let out = '', from = 1;
  for (let k = 1; k < s.length; k++) {
    const c = s[k];
    if (c === q) return out + s.slice(from, k);
    if (c !== '\\') continue;
    out += s.slice(from, k);
    const e = s[++k];
    if (e === 'x') { out += String.fromCharCode(parseInt(s.slice(k + 1, k + 3), 16)); k += 2; }
    else if (e === 'u' && s[k + 1] === '{') { const end = s.indexOf('}', k); out += String.fromCodePoint(parseInt(s.slice(k + 2, end), 16)); k = end; }
    else if (e === 'u') { out += String.fromCharCode(parseInt(s.slice(k + 1, k + 5), 16)); k += 4; }
    else if (e === '\r' && s[k + 1] === '\n') k++; // a line continuation
    else if (e === '\n' || e === '\r' || e === '\u2028' || e === '\u2029') { /* a line continuation */ }
    else out += e in SIMPLE ? SIMPLE[e] : e;
    from = k + 1;
  }
  return null; // the string never closed
}

/**
 * where a file of the game layer is served, and how (null = not served by the game's server).
 * The game serves two folders of assets at the same addresses, its own public/ first and the
 * vendored engine's second (vite.config.js); a vendored asset the game's own folder shadows is
 * never served, so it is not asked for.
 */
function addressOf(path, gameDir, files) {
  const app = 'apps/tidewater-dolphin/', vpub = `${app}vendor/tidewater/public/`;
  // An HTML page under src/ (07's gallery, 06's listening page) is rewritten by the dev server on its way out (its own
  // client script is put in), so its bytes can never match the file: it is not asked for. It is still checked where it
  // lies: box.sh hashes every file of the copy the server reads from, each time. (Found 2026-12-20: two tables were
  // refused as "not the meant build" for exactly these pages. The lab's defect, not the owners'.)
  if (path.endsWith('.html')) return null;
  if (path.startsWith(`${app}src/`) || path.startsWith(`${app}vendor/tidewater/src/`)) return { path: `/${path.slice(app.length)}`, raw: true };
  if (path.startsWith(`${app}public/`)) return { path: `/${path.slice(app.length + 7)}`, raw: false };
  if (path.startsWith(vpub)) return files[`${app}public/${path.slice(vpub.length)}`] ? null : { path: `/${path.slice(vpub.length)}`, raw: false };
  if (/^packages\/[^/]+\/src\//.test(path) && gameDir) return { path: `/@fs${gameDir.startsWith('/') ? '' : '/'}${gameDir}/${path}`, raw: true };
  return null;
}

/**
 * Hash what `url` serves against the manifest's game layer.
 *   manifest   the object, or a path to the manifest file
 *   gameDir    the absolute path of the tree the server serves (for packages/, which the dev server
 *              only serves by absolute path); without it packages are left out
 *   only       a filter on paths (default: every servable file)
 *   addressOf  another game's own map from a file to where it is served (a game adapter's `addressOf`)
 */
export async function verifyServed({ url, manifest, gameDir = process.env.PLAYTEST_GAME_DIR ?? null, only = null, concurrency = 12, addressOf: where = null }) {
  const t0 = Date.now();
  const m = typeof manifest === 'string' ? JSON.parse(readFileSync(manifest, 'utf8')) : manifest;
  const files = Object.entries(m.layers.game.files).filter(([p]) => !only || only(p)).map(([p, want]) => ({ p, want, at: (where ?? addressOf)(p, gameDir, m.layers.game.files) })).filter((x) => x.at);
  const got = new Map(), different = [], unreadable = [];
  let bytes = 0, i = 0;
  const work = async () => {
    for (;;) {
      const f = files[i++]; if (!f) return;
      try {
        const res = await fetch(url.replace(/\/$/, '') + encodeURI(f.at.path).replace(/#/g, '%23').replace(/\?/g, '%3F') + (f.at.raw ? '?raw' : ''), { cache: 'no-store' });
        if (!res.ok) { unreadable.push(`${f.p} (HTTP ${res.status})`); continue; }
        // a source file comes back either as it is, or wrapped as a module carrying its text: both are the file's bytes
        let buf = Buffer.from(await res.arrayBuffer());
        if (f.at.raw && sha(buf) !== f.want) { const text = rawText(buf.toString('utf8')); if (text !== null) buf = Buffer.from(text, 'utf8'); }
        bytes += buf.length;
        const h = sha(buf);
        got.set(f.p, h);
        if (h !== f.want) different.push(f.p);
      } catch (e) { unreadable.push(`${f.p} (${String(e.message || e).slice(0, 60)})`); }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, work));
  const lines = (pick) => files.filter((f) => got.has(f.p)).map((f) => `${pick(f)}  ${f.p}`).sort().join('\n');
  const servedSha = sha(lines((f) => got.get(f.p))).slice(0, 16), expected = sha(lines((f) => f.want)).slice(0, 16);
  different.sort(); unreadable.sort();
  // verified: every file asked for came back and matched. A few files a server cannot give as text (none are known
  // today) would make it false: a check that silently skipped what it could not read would be a check of nothing.
  return { url, verified: files.length > 0 && different.length === 0 && unreadable.length === 0, checked: got.size, asked: files.length, bytes, sha: servedSha, expected, game: m.layers.game.fp, different: different.slice(0, 20), differentCount: different.length, unreadable: unreadable.slice(0, 20), unreadableCount: unreadable.length, ms: Date.now() - t0 };
}

/** one line for a report */
export function servedLine(s) {
  if (!s) return 'not checked: no manifest of the meant source was given (the record cannot say which build this was)';
  if (s.verified) return `verified: ${s.checked} served files (${(s.bytes / 2 ** 20).toFixed(1)} MB) match the meant source byte for byte (served ${s.sha} = expected ${s.expected}; game layer ${s.game})`;
  return `**NOT the meant build**: ${s.differentCount} of ${s.asked} served files differ${s.unreadableCount ? `, ${s.unreadableCount} could not be read` : ''} (served ${s.sha}, expected ${s.expected}). First: ${[...s.different, ...s.unreadable].slice(0, 5).join(', ')}`;
}
