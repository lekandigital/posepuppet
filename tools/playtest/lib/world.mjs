// world.mjs — which world did the page build? (09 Playtest Lab, 2026-12-24)
//
// An integration build has two worlds: the Moanara Isles (the default of the archipelago branch: an 8192 m domain,
// its coast and terrain fetched from /world/moanara/) and Tidewater's own island as vendored (2048 m; ?world=legacy).
// A table that says "both worlds" has to show which world each run was really played in, read from the page and
// from what the page was given, never from the address alone:
//   terrainSize   the engine's own layout object (vendor/tidewater/src/world/WorldLayout.js: WORLD.terrainSize), where
//                 the page serves its modules singly (a dev server); a built game cannot be asked this way
//   moanaraFiles  how many files under /world/moanara/ the page was given
// `id` is 'archipelago', 'legacy', or null when neither reading can say (never guessed).

/** runs in the page (sent as source); self-contained */
export const worldSrc = `async () => {
  const out = { address: null, terrainSize: null, terrainRes: null, how: null };
  const qs = new URLSearchParams(location.search), w = (qs.get('world') || '').toLowerCase();
  out.address = qs.has('legacy') || ['legacy', 'tidewater', 'original'].includes(w) ? 'legacy' : w || 'none named';
  try { const m = await import('/vendor/tidewater/src/world/WorldLayout.js'); if (m && m.WORLD) { out.terrainSize = m.WORLD.terrainSize ?? null; out.terrainRes = m.WORLD.terrainRes ?? null; out.how = 'the engine layout object'; } else out.how = 'the layout module has no WORLD'; }
  catch (e) { out.how = 'the layout module could not be read (a built game serves no single modules): ' + String(e && e.message).slice(0, 80); }
  return out;
}`;

/** the reading and the requests, as one answer */
export function worldOf(read, requested = []) {
  const moanara = requested.filter((u) => /\/world\/moanara\//.test(u)).length;
  const size = read && Number.isFinite(read.terrainSize) ? read.terrainSize : null;
  const id = size !== null ? (size > 4000 ? 'archipelago' : 'legacy') : moanara > 0 ? 'archipelago' : null;
  return { id, terrainSize: size, terrainRes: read ? read.terrainRes ?? null : null, moanaraFiles: moanara, address: read ? read.address : null, how: read ? read.how : 'not read' };
}
export const worldLine = (w) => (!w ? 'not read' : `${w.id ?? 'could not be told'} (${w.terrainSize !== null ? `the engine's domain is ${w.terrainSize} m` : 'the engine\'s layout could not be read'}; ${w.moanaraFiles} files of /world/moanara/ given to the page; the address names ${w.address})`);
