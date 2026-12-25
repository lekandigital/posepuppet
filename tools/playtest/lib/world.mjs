// world.mjs — which world did the page build? (09 Playtest Lab, 2026-12-24)
//
// An integration build has two worlds: the Moanara Isles (the default of the archipelago branch: an 8192 m domain,
// its coast and terrain fetched from /world/moanara/) and Tidewater's own island as vendored (2048 m; ?world=legacy).
// A table that says "both worlds" has to show which world each run was really played in, read from the page and
// from what the page was given, never from the address alone:
//   terrainSize   the engine's own layout object (vendor/tidewater/src/world/WorldLayout.js: WORLD.terrainSize), where
//                 the page serves its modules singly (a dev server); a built game cannot be asked this way
//   app           the app's own word for the world it built (`window.__app.world`), which a built game can still be asked
//   moanaraFiles  how many files under /world/moanara/ the page was given
// `id` is 'archipelago', 'legacy', or null when neither reading can say (never guessed).

/** runs in the page (sent as source); self-contained */
export const worldSrc = `async () => {
  const out = { address: null, terrainSize: null, terrainRes: null, how: null, app: null };
  try { const w0 = window.__app && window.__app.world; out.app = typeof w0 === 'string' ? w0 : null; } catch (e) { /* no app */ }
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
  // three readings, in this order: the engine's own domain size; the app's own word (`app.world`, which a built game
  // can still be asked); the Moanara files given to the page. Two readings that disagree are said, never averaged.
  const app = read && (read.app === 'archipelago' || read.app === 'legacy') ? read.app : null;
  const bySize = size !== null ? (size > 4000 ? 'archipelago' : 'legacy') : null;
  const id = bySize ?? app ?? (moanara > 0 ? 'archipelago' : null);
  const disagree = (bySize && app && bySize !== app) || (id === 'legacy' && moanara > 0) ? `the readings disagree: domain ${size} m, the app says "${read ? read.app : null}", ${moanara} Moanara files` : null;
  return { id: disagree ? null : id, terrainSize: size, terrainRes: read ? read.terrainRes ?? null : null, app: read ? read.app ?? null : null, moanaraFiles: moanara, address: read ? read.address : null, how: read ? read.how : 'not read', disagree };
}
export const worldLine = (w) => (!w ? 'not read' : `${w.id ?? (w.disagree ? `could not be told: ${w.disagree}` : 'could not be told')} (${w.terrainSize !== null ? `the engine's domain is ${w.terrainSize} m` : 'the engine\'s layout could not be read here'}; the app's own word: ${w.app ?? 'none'}; ${w.moanaraFiles} files of /world/moanara/ given to the page; the address names ${w.address})`);
