#!/usr/bin/env node
// bay-views.mjs — fixed-position comparisons of the bay, laid from the page's own map so that the
// same command makes the same pictures in either world (Tidewater 08, 2026-12-25).
//
//   node tools/playtest/policies/bay-views.mjs --out=<new folder> [--url=http://127.0.0.1:5208]
//        [--set=places,sand,depth,waterline,shore,visits,leaves|all]
//        [--mood=noon|evening|haze|overcast|moonlit]   (?bayMood=; without it the day is the calendar's)
//        [--flags=<url query>]                         e.g. world=legacy
//        [--settle=36]                                 frames stepped before a still (1/60 s each)
//        [--viewport=1280x720]
//        [--hud]                                       leave the interface in the pictures (default: taken off)
//        [--passes='name|sets|mood|flags|viewport;…']  several passes in one browser and one play slot, each in <out>/<name>/
//
// Sets (each is a question; the cameras are computed in the page from bayMap, the terrain and the
// scenery's own records, never from a table of one world's coordinates):
//   places     every place from where a player comes at it, and close to: is what its words say there?
//   sand       one sightline at five sites from above the water, half through the surface and near the bed
//   depth      the same depth in six habitats; one water column at seven depths
//   waterline  a lens taken down through the surface and back in 0.1 m steps over bright sand; a lens
//              held at the surface while the sea crosses it (in the shallows and under the swell off the
//              stack); a lens carried along the surface
//   shore      an empty coast, standing rock and the float's piles on the home island, and an empty
//              coast and standing rock on the other island (or the far side of the one island)
//   visits     (always first) the temple, the wreck and the kelp wall from the first frame the camera is there, after
//              it has been away, and walked up to in steps: fish and animals inside stone are counted
//              against the solid volumes (a build with 19), levels of detail are read from the scenery
//   figure     the wreck garden's marble soldier, skiff and drums, close to
//   buoys      a mooring buoy and the far buoy, close to
//   lens       the lens held at the sea's own height at two spots while the sea crosses it (thirty pictures a
//              twentieth of a second apart, with the water's height at the lens for each)
//   leaves     a plant by the lighthouse at the monarch's distances: still and carried at its cruising
//              speed, with the lens at 12 mm and at 100 mm, with the shutter open and shut
//
// Deterministic: ?bench (seeded, no render loop of its own); every frame is stepped here. One page,
// one play slot, no camera, no save. On the box the harness's frame mirror supplies the picture.
// The result is <out>/<set>-<name>.jpg and <out>/views.json (every camera, what was counted, the
// build's own account of itself, the page's errors). A set never writes over another.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../lib/browser.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const outRoot = opt('out');
if (!outRoot) { console.error('usage: bay-views.mjs --out=<new folder> [--url=…] [--set=…] [--mood=…] [--flags=…] [--settle=36] [--viewport=1280x720] [--passes=…]'); process.exit(2); }
if (existsSync(resolve(outRoot, 'views.json'))) { console.error(`bay-views: ${outRoot} already holds a set: a set never writes over another (give a new folder)`); process.exit(3); }
const base = opt('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5208');
const settle = Number(opt('settle', '36'));
// one pass (the options above), or several in one browser and one play slot: --passes='name|sets|mood|flags|viewport;…'
// (each pass is a page of its own and a folder of its own under --out; a slot on a shared machine is waited for once)
const passes = opt('passes')
  ? opt('passes').split(';').filter(Boolean).map((p) => { const [name, set, mood, flags, viewport] = p.split('|'); return { name, sets: (set || 'all').split(','), mood: mood || '', flags: flags || '', viewport: viewport || opt('viewport', '1280x720') }; })
  : [{ name: '', sets: opt('set', 'all').split(','), mood: opt('mood', ''), flags: opt('flags', ''), viewport: opt('viewport', '1280x720') }];
let mirror = null;
try { mirror = await import(resolve(HERE, '..', 'lib', 'mirror.mjs')); } catch { mirror = null; }
const mirrored = !!(mirror && mirror.mirrorWanted && mirror.mirrorWanted());
const [vw0, vh0] = passes[0].viewport.split('x').map(Number);
const { browser, context } = await launch({ viewport: { width: vw0, height: vh0 }, label: `bay-views ${outRoot.split('/').pop()}` });
let worst = 0;
for (const ps of passes) { const c = await runPass(ps); if (c > worst) worst = c; }
await browser.close().catch(() => {});
process.exit(worst);

async function runPass(ps) {
  const out = ps.name ? resolve(outRoot, ps.name) : resolve(outRoot);
  if (existsSync(resolve(out, 'views.json'))) { console.error(`bay-views: ${out} already holds a set: not written over`); return 3; }
  const sets = ps.sets, mood = ps.mood, flags = ps.flags;
  const has = (s) => sets.includes('all') || sets.includes(s);
  const [vw, vh] = ps.viewport.split('x').map(Number);
  mkdirSync(out, { recursive: true });
  const record = { pass: ps.name || null, url: '', mood: mood || null, settle, viewport: [vw, vh], mirrored, sets, about: null, shots: [], counts: {}, errors: [], started: new Date().toISOString() };
  let code = 0, page = null;
  try {
  const url = `${base}/?noAudio&noCamera&noSave&bench${mood ? `&bayMood=${mood}` : ''}${flags ? '&' + flags : ''}`;
  record.url = url;
  page = await context.newPage();
  await page.setViewportSize({ width: vw, height: vh });
  page.on('pageerror', (e) => record.errors.push(String(e).slice(0, 300)));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 20 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 120000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(400);
  if (mirrored) await page.evaluate(mirror.installMirror, { fps: 30 });
  // The interface. Under Astra (07) the bay is the frame's own scene: where the canvas is never presented (the box) the
  // frame shows black over the mirror. For these pictures the interface is taken off the page (the engine's finished
  // frame is what is photographed); with --hud it is left on and given the mirror's picture as its scene, as 02's
  // cur-frame does.
  record.hud = argv.includes('--hud');
  record.interface = await page.evaluate(async (hud) => {
    const astra = !!document.querySelector('.ba-astra');
    if (hud) { try { if (window.__GLASS && window.__GLASS.astra && window.__GLASS.astra.remount) { await window.__GLASS.astra.remount(document.querySelector('#fly-mirror') ?? undefined); return { astra, shown: true, remounted: true }; } } catch (e) { return { astra, shown: true, remounted: String(e && e.message) }; } return { astra, shown: true, remounted: false }; }
    let hidden = 0;
    for (const sel of ['.ba-astra', '.ba-layer', '.tw-root']) for (const e of document.querySelectorAll(sel)) { e.style.visibility = 'hidden'; hidden++; }
    return { astra, shown: false, hidden };
  }, record.hud);

  // ---- the page's own account, and the helpers that live in the page
  const about = await page.evaluate(() => {
    const a = window.__app, A = window.__ARCADE;
    const st = A && A.state ? A.state(['bay', 'bayMap', 'deep']) : {};
    const M = st.bayMap || null;
    const T = a.terrainData;
    const V = {
      M, T,
      bed: (x, z) => T.heightAt(x, z),
      n: { x: 0, y: 0, z: 0 },
      // the solid volumes of a build with 19 (stone a body cannot be in); null without them
      solid: A && A.underwater && A.underwater.world ? (x, y, z) => A.underwater.world.solid(x, y, z, V.n) : null,
      near0: a.camera.near, fov0: a.camera.fov,
      shutter0: a.post && a.post.motionBlur && a.post.motionBlur.shutter ? a.post.motionBlur.shutter.value : null,
      async step(n) { for (let i = 0; i < n; i++) { a.frame(1 / 60); await a.gpu.queue.onSubmittedWorkDone(); await new Promise((r) => setTimeout(r, 0)); } },
      pose(eye, at, near, fov) {
        const dx = at[0] - eye[0], dy = at[1] - eye[1], dz = at[2] - eye[2];
        if (!a.freeCam) a.setFreeCam(true);
        // the free camera's yaw 0 looks toward −z and turns toward −x
        a.fly.setPose(a.camera.position.clone().set(eye[0], eye[1], eye[2]), Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
        const wantNear = near || V.near0, wantFov = fov || V.fov0;
        if (Math.abs(a.camera.near - wantNear) > 1e-6 || Math.abs(a.camera.fov - wantFov) > 0.01) { a.camera.near = wantNear; a.camera.fov = wantFov; a.camera.updateProjectionMatrix(); }
      },
      // every fish the page simulates: the reef's and the bay's schools, and each scenery category's own
      schools() {
        const L = [];
        if (a.reef && a.reef.fish && a.reef.fish.pos) L.push(['reef and bay', a.reef.fish]);
        if (a.additions && a.additions.categories) for (const c of a.additions.categories.values()) for (const f of c.fish || []) if (f && f.pos) L.push([c.def.id, f]);
        return L;
      },
      // fish within `r` m of a point: how many, how many inside stone (the solid volumes), how many under the sand
      fishNear(x, y, z, r) {
        const o = { fish: 0, inStone: 0, deepestInStoneM: 0, underSand: 0, bySchool: {} };
        for (const [name, f] of V.schools()) {
          const n = f.n || f.fishCount || 0;
          let c = 0, s = 0, u = 0;
          for (let i = 0; i < n; i++) {
            const px = f.pos[i * 3], py = f.pos[i * 3 + 1], pz = f.pos[i * 3 + 2];
            if (Math.hypot(px - x, py - y, pz - z) > r) continue;
            c++;
            if (V.solid) { const d = V.solid(px, py, pz); if (d < -0.02) { s++; if (-d > o.deepestInStoneM) o.deepestInStoneM = Math.round(-d * 100) / 100; } }
            if (py < T.heightAt(px, pz) - 0.05) u++;
          }
          if (c) o.bySchool[name] = { fish: c, inStone: s, underSand: u };
          o.fish += c; o.inStone += s; o.underSand += u;
        }
        return o;
      },
      // the scenery's swimmers (the manatees, the hammerhead): where each is and whether its middle is in stone
      swimmers() {
        const L = [];
        if (a.additions && a.additions.categories) for (const c of a.additions.categories.values()) for (const sw of c.swimmers || []) {
          const p = (sw.group && sw.group.position) || sw.position || null;
          if (!p) continue;
          const d = V.solid ? V.solid(p.x, p.y, p.z) : null;
          L.push({ id: sw.id || (sw.def && sw.def.id) || c.def.id, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, z: Math.round(p.z * 10) / 10, toStoneM: d === null ? null : Math.round(d * 100) / 100, overBedM: Math.round((p.y - T.heightAt(p.x, p.z)) * 100) / 100 });
        }
        return L;
      },
      lod() { const s = a.additions && a.additions.stats ? a.additions.stats() : null; return s ? Object.fromEntries(Object.entries(s.categories).map(([k, v]) => [k, { tris: v.visibleTriangles, draws: v.drawCalls }])) : null; },
    };
    window.__BAYV = V;
    const fly = ((a.arcadeWorld && a.arcadeWorld.crafts) || []).find((c) => c && c.id === 'butterfly');
    const rec = (a.vegetation && a.vegetation.records) || {};
    const plants = [...(rec.heliconias || []).map((p) => ({ kind: 'heliconia', x: p.x, y: p.y, z: p.z, s: p.s, bay: !!p.bay })), ...(rec.strelitzias || []).map((p) => ({ kind: 'strelitzia', x: p.x, y: p.y, z: p.z, s: p.s, bay: !!p.bay }))];
    return {
      world: T.size > 4000 ? 'moanara' : 'legacy', terrainSize: T.size, hour: a.settings.timeOfDay,
      bay: st.bay || null, deep: st.deep ? { ready: st.deep.ready, built: st.deep.built, of: st.deep.of } : null,
      map: M, hasSolid: !!V.solid, near: V.near0, fov: V.fov0, shutter: V.shutter0,
      reef: a.reef && a.reef.center ? { x: a.reef.center.x, z: a.reef.center.z, r: a.reef.radius } : null,
      butterflyHome: fly ? fly.home ?? null : null,
      plants: plants.filter((p) => p.bay).slice(0, 40), plantCount: plants.length,
      schools: V.schools().map(([name, f]) => [name, f.n || f.fishCount || 0]),
    };
  });
  record.about = about;
  const M = about.map;
  if (!M) throw new Error('this build publishes no bayMap: it is not game/08-bay or a merge of it');
  const S = M.sites || {};
  const P = Object.fromEntries((M.places || []).map((p) => [p.id, p]));
  const bedAt = (x, z) => page.evaluate(([x, z]) => window.__BAYV.bed(x, z), [x, z]);
  const dock = P.pier ? { x: P.pier.x, z: P.pier.z } : { x: 64.5, z: 36.5 };
  const r2 = (v) => Math.round(v * 100) / 100;

  // a still: the lens at `eye` looking at `at`, after `n` stepped frames
  const still = async (set, name, eye, at, o = {}) => {
    const n = o.settle ?? settle;
    const info = await page.evaluate(async ([eye, at, n, near, fov]) => {
      const V = window.__BAYV, a = window.__app;
      V.pose(eye, at, near, fov);
      const t0 = performance.now();
      await V.step(n);
      return { ms: Math.round(performance.now() - t0), cam: [a.camera.position.x, a.camera.position.y, a.camera.position.z].map((v) => Math.round(v * 100) / 100) };
    }, [eye, at, n, o.near ?? 0, o.fov ?? 0]);
    let lagMs = -1;
    if (mirrored) { await page.evaluate(mirror.mirrorFresh).catch(() => -1); lagMs = await page.evaluate(mirror.mirrorFresh).catch(() => -1); }
    const file = `${set}-${name}.jpg`;
    await page.screenshot({ path: resolve(out, file), type: 'jpeg', quality: 92 });
    record.shots.push({ file, set, name, eye: eye.map(r2), at: at.map(r2), frames: n, ...info, lagMs, ...(o.note ? { note: o.note } : {}), ...(o.data ? { data: o.data } : {}) });
    console.log(`[bay-views] ${file} · ${info.ms} ms for ${n} frames${lagMs >= 0 ? ` · mirror ${lagMs} ms` : ''}`);
  };
  // a point `d` m from (x, z) toward (tx, tz)
  const toward = (x, z, tx, tz, d) => { const l = Math.hypot(tx - x, tz - z) || 1; return [x + (tx - x) / l * d, z + (tz - z) / l * d]; };
  const save = () => writeFileSync(resolve(out, 'views.partial.json'), JSON.stringify(record, null, 1));

  // ================================================================ visits: first frames, a return, a walk up
  if (has('visits')) {
    const sites = [];
    if (P.temple) sites.push(['temple', P.temple.x, P.temple.y, P.temple.z, 16]);
    if (P.wreck) sites.push(['wreck', P.wreck.x, P.wreck.y, P.wreck.z, 12]);
    if (P.kelp) sites.push(['kelp-wall', P.kelp.x, P.kelp.y, P.kelp.z, 14]);
    const count = (x, y, z, r) => page.evaluate(([x, y, z, r]) => { const V = window.__BAYV; return { ...V.fishNear(x, y, z, r), lod: V.lod() }; }, [x, y, z, r]);
    // the stone a fish is counted against has to exist: the volumes are built a little each frame. They are waited
    // for with the camera far out to sea, so that no fish near a site has been woken before its first picture
    if (about.hasSolid) {
      const w = await page.evaluate(async () => {
        const V = window.__BAYV, A = window.__ARCADE;
        V.pose([60, 40, 900], [60, 0, 400]);
        let n = 0;
        while (n < 6000 && !(A.underwater && A.underwater.ready && A.underwater.ready())) { await V.step(20); n += 20; }
        return { frames: n, ready: !!(A.underwater && A.underwater.ready && A.underwater.ready()) };
      });
      record.counts.stoneWait = w;
      console.log(`[bay-views] the solid volumes: ${w.ready ? 'whole' : 'NOT whole'} after ${w.frames} frames`);
    }
    record.counts.swimmersAtStart = await page.evaluate(() => window.__BAYV.swimmers());
    for (const [name, x, y, z, off] of sites) {
      const [ex, ez] = toward(x, z, dock.x, dock.z, off);
      const eg = await bedAt(ex, ez);
      const eye = [ex, Math.max(y + 2.5, eg + 1.5), ez], at = [x, y, z];
      const log = [];
      // (a) the first frames the camera is there (fish further than 65 m from the camera are held still until then)
      let done = 0;
      for (const f of [1, 6, 30, 90, 180, 360]) {
        await still('visits', `${name}-a-first-${String(f).padStart(3, '0')}`, eye, at, { settle: f - done, note: `frame ${f} with the camera there (${r2(f / 60)} s)` });
        done = f;
        log.push({ when: `first ${f}`, ...(await count(x, y, z, 22)) });
      }
      // (b) away for five seconds (400 m off, over the sea), and back
      await page.evaluate(async ([x, z]) => { const V = window.__BAYV; V.pose([x + 40, 30, z + 400], [x, 0, z]); await V.step(300); }, [x, z]);
      done = 0;
      for (const f of [1, 6, 30, 120]) {
        await still('visits', `${name}-b-back-${String(f).padStart(3, '0')}`, eye, at, { settle: f - done, note: `frame ${f} after coming back` });
        done = f;
        log.push({ when: `back ${f}`, ...(await count(x, y, z, 22)) });
      }
      // (c) walked up to: from 130 m to 6 m along one line, the levels of detail read at each step
      for (const d of [130, 100, 75, 55, 40, 28, 18, 11, 6]) {
        const [sx, sz] = toward(x, z, dock.x, dock.z, d);
        const sg = await bedAt(sx, sz);
        await still('visits', `${name}-c-walk-${String(d).padStart(3, '0')}m`, [sx, Math.max(y + 2.5, sg + 1.5, -6), sz], at, { settle: 12, note: `${d} m off along the line from the dock` });
        log.push({ when: `walk ${d} m`, ...(await count(x, y, z, 22)) });
      }
      record.counts[`visits-${name}`] = log;
      save();
    }
    record.counts.swimmersAtEnd = await page.evaluate(() => window.__BAYV.swimmers());
  }

  // ================================================================ places
  if (has('places')) {
    for (const p of M.places || []) {
      if (p.x === null) continue;
      const g = await bedAt(p.x, p.z);
      const under = p.y < -1.5;
      if (p.moves) { await still('places', `${p.id}-where-she-is`, [p.x - 30, Math.min(-3, p.y + 3), p.z - 20], [p.x, p.y, p.z], { note: 'the humpback, from 36 m' }); continue; }
      // from where a player comes at it: 70 m (a landmark above water) or 28 m (a place under water) back toward the dock, an eye at the surface
      const [fx, fz] = toward(p.x, p.z, dock.x, dock.z, under ? 28 : p.id === 'pier' ? -55 : 70);
      const far = p.id === 'pier' ? [p.x + 10, 1.7, p.z + 55] : [fx, 1.7, fz];
      await still('places', `${p.id}-coming-at-it`, far, [p.x, under ? p.y : Math.max(p.y, 2), p.z], { note: `from ${Math.round(Math.hypot(far[0] - p.x, far[2] - p.z))} m, an eye 1.7 m over the water` });
      if (under) {
        // close to: 11 m off toward the dock, a metre and a half over the place's own depth
        const [cx, cz] = toward(p.x, p.z, dock.x, dock.z, 11);
        const cb = await bedAt(cx, cz);
        await still('places', `${p.id}-close-to`, [cx, Math.max(p.y + 1.5, cb + 1.2), cz], [p.x, Math.max(p.y, g + 0.8), p.z], { note: `11 m off, ${r2(-Math.max(p.y + 1.5, cb + 1.2))} m down; the bed at the place is ${r2(-g)} m` });
      } else if (p.id === 'stack' && S.stack) {
        await still('places', 'stack-close-to', [p.x, 1.7, p.z], [S.stack.x, 7, S.stack.z], { note: 'from the place itself (the water at its foot)' });
        await still('places', 'stack-foot-under-water', [p.x, -3.5, p.z], [S.stack.x, -4, S.stack.z], { note: 'the same, 3.5 m down' });
      } else if (p.id === 'lighthouse') {
        const r = M.route && M.route.start ? M.route.start : null;
        if (r) await still('places', 'lighthouse-from-the-route-start', [r.x, 1.5, r.z], [p.x, p.y + 12, p.z], { note: `from the first route's start ("below the lighthouse"), ${Math.round(Math.hypot(r.x - p.x, r.z - p.z))} m from the tower` });
        await still('places', 'lighthouse-from-the-float', [30, 3.2, 24], [p.x, p.y + 12, p.z], { note: 'from the float' });
      } else if (p.id === 'buoy') {
        await still('places', 'buoy-close-to', [p.x - 9, 1.9, p.z + 12], [p.x, 2.2, p.z], { note: '15 m off' });
        if (M.lamp) await still('places', 'buoy-looking-home', [p.x, 2.2, p.z + 6], [M.lamp.x, M.lamp.y, M.lamp.z], { note: 'from the buoy toward the lighthouse ("the lighthouse is still in sight"; "the whole island fits in one look")' });
      } else if (p.id === 'moorings') {
        await still('places', 'moorings-close-to', [p.x + 16, 1.8, p.z + 14], [p.x, 0.6, p.z], { note: '21 m off' });
      } else if (p.id === 'village') {
        await still('places', 'village-from-the-water', [p.x + 4, 1.6, p.z + 78], [p.x, 4, p.z], { note: 'from the nearest swimmable water off the beach' });
      }
      save();
    }
  }

  // ================================================================ sand: one sightline, three heights
  if (has('sand')) {
    const sites = [];
    if (S.meadow) sites.push(['meadow', S.meadow.x, S.meadow.z]);
    if (S.garden) sites.push(['garden', S.garden.statue ? S.garden.statue.x : S.garden.x, S.garden.statue ? S.garden.statue.z : S.garden.z]);
    if (P.kelp) sites.push(['kelp', P.kelp.x, P.kelp.z]);
    if (S.stack) sites.push(['stack-foot', S.stack.x - 9, S.stack.z + 4]);
    if (S.bridge) sites.push(['bridge', S.bridge.x, S.bridge.z]);
    sites.push(['spawn-shallows', 20, 62]);
    if (about.reef) sites.push(['reef', about.reef.x, about.reef.z]);
    for (const [name, x, z] of sites) {
      const g = await bedAt(x, z);
      // the lens 9 m off on the dock's side (the stack's foot: on the open side), looking at a point half a metre over the bed
      const [ex, ez] = name === 'stack-foot' ? [x - 8, z + 4] : toward(x, z, dock.x, dock.z, 9);
      const eg = await bedAt(ex, ez);
      const at = [x, g + 0.5, z];
      await still('sand', `${name}-1-above`, [ex, 1.6, ez], at, { note: `1.6 m over the water, looking down at the bed (${r2(-g)} m of water)` });
      await still('sand', `${name}-2-half`, [ex, 0.0, ez], at, { note: 'the lens half through the surface' });
      await still('sand', `${name}-3-near-bed`, [ex, Math.min(-0.8, eg + 1.1), ez], [x, g + 0.7, z], { note: `1.1 m over the bed, ${r2(-Math.min(-0.8, eg + 1.1))} m down` });
      save();
    }
  }

  // ================================================================ depth: habitats at one depth; one column at seven
  if (has('depth')) {
    const hab = [];
    if (S.meadow) hab.push(['meadow', S.meadow.x, S.meadow.z]);
    if (P.kelp) hab.push(['kelp-wall', P.kelp.x, P.kelp.z]);
    if (S.roof) hab.push(['colonnade', S.roof.x, S.roof.z - 24]);
    if (S.bowl) hab.push(['bowl', S.bowl.x, S.bowl.z]);
    if (S.stack) hab.push(['off-the-stack', S.stack.x - 15, S.stack.z + 6]);
    if (about.reef) hab.push(['reef', about.reef.x, about.reef.z]);
    for (const [name, x, z] of hab) {
      const g = await bedAt(x, z);
      const y = Math.max(-4, g + 1.2);
      await still('depth', `at-4m-${name}-level-seaward`, [x, y, z], [x, y, z + 30], { note: `${r2(-y)} m down over ${r2(-g)} m of water, level, looking to seaward (+z)`, data: { depthM: r2(-y), bedM: r2(-g) } });
      await still('depth', `at-4m-${name}-down-shoreward`, [x, y, z], [x, y - 12, z - 20], { note: 'the same place, 31 degrees down, looking shoreward (-z)', data: { depthM: r2(-y), bedM: r2(-g) } });
      save();
    }
    if (S.bowl) {
      const x = S.bowl.x, z = S.bowl.z, g = await bedAt(x, z);
      for (const d of [1, 4, 8, 12, 16, 20, 24]) {
        if (-d < g + 1.2) continue;
        await still('depth', `column-${String(d).padStart(2, '0')}m-level-shoreward`, [x, -d, z], [x, -d, z - 30], { note: `the deep bowl, ${d} m down over ${r2(-g)} m, level, looking shoreward`, data: { depthM: d, bedM: r2(-g) } });
        await still('depth', `column-${String(d).padStart(2, '0')}m-up`, [x, -d, z], [x + 4, 0, z - 6], { note: 'the same place, looking up at the surface', data: { depthM: d, bedM: r2(-g) } });
      }
      save();
    }
    if (S.roof) {
      // down the colonnade: the same lens looking along the aisle at the roof stone and the temple, at four depths over the falling floor
      const x = S.roof.x, z = S.roof.z - 26, g = await bedAt(x, z);
      for (const d of [2, 6, 10, 14, 18]) {
        if (-d < g + 1.0) continue;
        await still('depth', `colonnade-${String(d).padStart(2, '0')}m-along-the-aisle`, [x, -d, z], [S.roof.x, Math.min(-d, S.roof.under - 1), S.roof.z + 8], { note: `the head of the colonnade, ${d} m down over ${r2(-g)} m, looking down the aisle at the roof stone (26 m) and the temple`, data: { depthM: d, bedM: r2(-g) } });
      }
      save();
    }
  }

  // ================================================================ waterline
  if (has('waterline')) {
    // bright sand: the first route's clear shallows where the map has them, else the water by the spawn
    const leg = M.route ? (M.route.legs || []).find((l) => /clear shallows/.test(l.name)) : null;
    const wx = leg ? leg.x : 20, wz = leg ? leg.z : 62;
    const wg = await bedAt(wx, wz);
    const look = [wx + 14, Math.max(wg + 0.3, -2.5), wz + 5];
    // (1) a lens taken down through the surface and back: dry, split, submerged, split, dry
    const ys = [];
    for (let k = 0; k <= 12; k++) ys.push(r2(0.6 - k * 0.1));
    for (let k = 11; k >= 0; k--) ys.push(r2(0.6 - k * 0.1));
    let i = 0;
    for (const y of ys) { i++; await still('waterline', `a-down-and-back-${String(i).padStart(2, '0')}-${y >= 0 ? 'p' : 'm'}${Math.abs(y).toFixed(1)}`, [wx, y, wz], [look[0], y - 1.2, look[2]], { settle: i === 1 ? settle : 6, note: `over bright sand (${r2(-wg)} m of water), the lens ${y} m from the still waterline`, data: { y } }); }
    save();
    // (2) a lens held at the still waterline while the sea crosses it: a tenth of a second between pictures
    for (let k = 1; k <= 16; k++) await still('waterline', `b-held-in-the-shallows-${String(k).padStart(2, '0')}`, [wx, 0.02, wz], [look[0], -1.0, look[2]], { settle: k === 1 ? settle : 6, note: 'held 0.02 m over the still waterline; 0.1 s between pictures' });
    save();
    if (S.stack) {
      // (3) the same under the swell off the stack, the rock in the picture: a crest passing
      const sx = S.stack.x - 22, sz = S.stack.z + 10;
      for (let k = 1; k <= 16; k++) await still('waterline', `c-held-off-the-stack-${String(k).padStart(2, '0')}`, [sx, 0.15, sz], [S.stack.x, 2.5, S.stack.z], { settle: k === 1 ? settle : 6, note: 'held 0.15 m over the still waterline 24 m off the stack; 0.1 s between pictures' });
      save();
    }
    // (4) a lens carried along the still waterline at 3 m/s (a swimmer's eye)
    for (let k = 1; k <= 14; k++) { const t = (k - 1) * 0.1 * 3; await still('waterline', `d-carried-${String(k).padStart(2, '0')}`, [wx + t, 0.0, wz], [look[0] + t, -1.0, look[2]], { settle: k === 1 ? settle : 6, note: 'carried 0.3 m between pictures along the still waterline' }); }
    save();
  }

  // ================================================================ shore
  if (has('shore')) {
    // the coast is found in the page: from a point at sea walk in along a bearing until the bed is 0.6 m under
    const findShore = (x0, z0, dx, dz, max = 4000) => page.evaluate(([x0, z0, dx, dz, max]) => {
      const V = window.__BAYV; let x = x0, z = z0, was = V.bed(x, z);
      if (was > -0.6) return null;
      for (let d = 0; d < max; d += 2) { x += dx * 2; z += dz * 2; const g = V.bed(x, z); if (g > -0.6) return { x, z, g, d, slope: (g - was) / 2 }; was = g; }
      return null;
    }, [x0, z0, dx, dz, max]);
    const coast = async (name, hit, dx, dz, note) => {
      if (!hit) { record.counts[`shore-${name}`] = 'no coast found along that line'; return; }
      // the lens 16 m to seaward of the 0.6 m line and 14 m along the shore, 1.5 m up, looking along the wash
      const ax = -dz, az = dx;
      await still('shore', `${name}-along-the-wash`, [hit.x - dx * 16 + ax * 14, 1.5, hit.z - dz * 16 + az * 14], [hit.x + dx * 4 - ax * 14, 0.2, hit.z + dz * 4 - az * 14], { note: `${note}; the 0.6 m line at ${Math.round(hit.x)}, ${Math.round(hit.z)}, slope ${r2(hit.slope)}`, data: hit });
      await still('shore', `${name}-square-on`, [hit.x - dx * 22, 1.5, hit.z - dz * 22], [hit.x + dx * 6, 0.3, hit.z + dz * 6], { note: 'the same shore square on from 22 m to seaward' });
      await still('shore', `${name}-under-the-wash`, [hit.x - dx * 9, Math.min(-0.5, hit.g - 0.2), hit.z - dz * 9], [hit.x + dx * 3, -0.2, hit.z + dz * 3], { note: 'from under water, 9 m off, looking in at the wash' });
    };
    // home island: the home beach east of the pier (surf, swash), and the cove's west shore (no breaker station)
    await coast('home-beach', await findShore(110, 60, 0, -1, 400), 0, -1, 'the home beach, east of the pier');
    await coast('home-cove-west', await findShore(0, 120, -1, 0, 600), -1, 0, 'the west shore of the home cove');
    save();
    if (S.stack) {
      const p = S.stack;
      await still('shore', 'stack-rocks-awash', [p.x - 20, 1.4, p.z + 13], [p.x, 0.4, p.z], { note: 'standing rock: the sea stack and its rocks awash, from 24 m' });
      await still('shore', 'stack-waterline-close', [p.x - 11, 0.7, p.z - 6], [p.x - 5, 0.0, p.z - 4], { note: 'the waterline round the stack rocks, from 6 m' });
    }
    await still('shore', 'float-and-pier-piles', [dock.x + 26, 1.2, dock.z + 22], [dock.x - 10, 0.2, dock.z], { note: 'standing timber: the pier, the float and the moored craft, from 34 m' });
    save();
    // the other island (Moanara Iti lies north of Nui); on the one island: its far, north side
    const north = about.world === 'moanara' ? await findShore(60, -2600, 0, 1, 2400) : await findShore(0, -1000, 0, 1, 900);
    await coast(about.world === 'moanara' ? 'iti-north' : 'island-north', north, 0, 1, about.world === 'moanara' ? 'Moanara Iti from the north' : 'the far (north) side of the island');
    const south = about.world === 'moanara' ? await findShore(300, -700, 0, -1, 1500) : await findShore(-420, 60, 1, 0, 600);
    await coast(about.world === 'moanara' ? 'iti-south' : 'island-west', south, about.world === 'moanara' ? 0 : 1, about.world === 'moanara' ? -1 : 0, about.world === 'moanara' ? 'Moanara Iti from the channel (its south side)' : 'the west side of the island');
    save();
  }

  // ================================================================ figure: the wreck garden's things, close to
  if (has('figure') && S.garden) {
    const st = S.garden.statue || S.garden, gx = S.garden.x, gz = S.garden.z;
    const g = await bedAt(st.x, st.z);
    await still('figure', 'figure-from-the-side-5m', [st.x + 4, g + 1.6, st.z + 3], [st.x, g + 0.5, st.z], { note: `the marble soldier from 5 m, 1.6 m over the bed (${r2(-g)} m of water)` });
    await still('figure', 'figure-from-above-4m', [st.x + 0.6, g + 4.2, st.z + 0.6], [st.x, g + 0.3, st.z], { note: 'from 4 m over it, looking down' });
    await still('figure', 'figure-and-skiff-from-9m', [(st.x + gx) / 2 + 6, g + 2.4, (st.z + gz) / 2 + 7], [(st.x + gx) / 2, g + 0.4, (st.z + gz) / 2], { note: 'the figure, the skiff and the drums of a column from 9 m' });
    await still('figure', 'garden-from-the-surface-over-it', [st.x - 2, -0.9, st.z + 2], [st.x, g + 0.3, st.z], { note: 'from just under the surface straight over it (what a swimmer passing over sees)' });
    save();
  }

  // ================================================================ buoys: the mooring field and the far buoy, close to
  if (has('buoys')) {
    const mo = S.moorings;
    if (mo && mo.buoys && mo.buoys.length) {
      const b = mo.buoys[0];
      await still('buoys', 'mooring-buoy-from-6m', [b.x + 4.5, 1.3, b.z + 4], [b.x, 0.8, b.z], { note: 'one mooring buoy from 6 m, an eye 1.3 m over the water' });
      await still('buoys', 'mooring-field-from-22m', [mo.x + 14, 1.8, mo.z + 17], [mo.x, 0.6, mo.z], { note: 'the five from 22 m to seaward' });
      await still('buoys', 'mooring-field-from-the-pier-head', [dock.x - 4, 2.6, dock.z + 2], [mo.x, 0.6, mo.z], { note: 'from the pier head' });
    }
    if (S.buoy) await still('buoys', 'far-buoy-from-12m', [S.buoy.x - 8, 2, S.buoy.z + 9], [S.buoy.x, 2.4, S.buoy.z], { note: 'the far buoy from 12 m' });
    save();
  }

  // ================================================================ lens: held where the sea really is, while it crosses the lens
  if (has('lens')) {
    const spots = [];
    const leg = M.route ? (M.route.legs || []).find((l) => /clear shallows/.test(l.name)) : null;
    spots.push(['shallows', leg ? leg.x : 20, leg ? leg.z : 62, null]);
    if (S.stack) spots.push(['off-the-stack', S.stack.x - 22, S.stack.z + 10, [S.stack.x, 3, S.stack.z]]);
    for (const [name, x, z, at] of spots) {
      // the water's height at the lens over a second and a half (the engine's own figure for the camera), then the lens held at its middle
      const sea = await page.evaluate(async ([x, z]) => {
        const V = window.__BAYV, a = window.__app; V.pose([x, 0.3, z], [x + 14, -0.9, z + 5]);
        const hs = []; for (let i = 0; i < 90; i++) { await V.step(1); hs.push(typeof a.cameraWaterHeight === 'number' ? a.cameraWaterHeight : 0); }
        const lo = Math.min(...hs), hi = Math.max(...hs); return { lo, hi, mid: (lo + hi) / 2, has: typeof a.cameraWaterHeight === 'number' };
      }, [x, z]);
      record.counts[`lens-${name}`] = { sea, stills: [] };
      const look = at || [x + 14, sea.mid - 1.0, z + 5];
      for (let k = 1; k <= 30; k++) {
        await still('lens', `${name}-${String(k).padStart(2, '0')}`, [x, sea.mid, z], at ? look : [look[0], sea.mid - 1.0, look[2]], { settle: k === 1 ? 12 : 3, note: `the lens held at ${r2(sea.mid)} m (the sea at it ran from ${r2(sea.lo)} to ${r2(sea.hi)} m); a twentieth of a second between pictures` });
        const wh = await page.evaluate(() => { const a = window.__app; return typeof a.cameraWaterHeight === 'number' ? a.cameraWaterHeight : null; });
        record.counts[`lens-${name}`].stills.push({ k, seaAtLensM: wh === null ? null : r2(wh), lensUnderM: wh === null ? null : r2(wh - sea.mid) });
      }
      save();
    }
  }

  // ================================================================ leaves: the monarch's distances
  if (has('leaves')) {
    // a flowering plant of the bay's own nearest the butterfly's home (else the first there is)
    const home = about.butterflyHome;
    const plant = await page.evaluate((home) => {
      const a = window.__app, rec = (a.vegetation && a.vegetation.records) || {};
      const L = [...(rec.heliconias || []).map((p) => ({ kind: 'heliconia', x: p.x, y: p.y, z: p.z, s: p.s, bay: !!p.bay })), ...(rec.strelitzias || []).map((p) => ({ kind: 'strelitzia', x: p.x, y: p.y, z: p.z, s: p.s, bay: !!p.bay }))];
      if (!L.length) return null;
      const hx = home ? home.x : L[0].x, hz = home ? home.z : L[0].z;
      const pick = (kind) => L.filter((p) => p.kind === kind).sort((p, q) => Math.hypot(p.x - hx, p.z - hz) - Math.hypot(q.x - hx, q.z - hz))[0] || null;
      return { heliconia: pick('heliconia'), strelitzia: pick('strelitzia') };
    }, home);
    record.counts.leaves = { home, plant, lens: { fov: 58, near: 0.012, note: "the monarch's own lens (craft/bird/butterfly/Butterfly.ts); the free camera's is the engine's 0.1 m" } };
    const shut = (v) => page.evaluate((v) => { const a = window.__app; if (a.post && a.post.motionBlur && a.post.motionBlur.shutter) a.post.motionBlur.shutter.value = v; }, v);
    for (const kind of ['heliconia', 'strelitzia']) {
      const pl = plant && plant[kind];
      if (!pl) continue;
      const s = typeof pl.s === 'number' ? pl.s : 1;
      const T0 = [pl.x, pl.y + 0.85 * s, pl.z];
      // the lens comes at the plant along +x (from the west), level with a leaf
      const eyeAt = (d) => [pl.x - d, T0[1] + 0.05, pl.z];
      // (a) still, the monarch's lens: 3 m to 0.15 m
      for (const d of [3, 1.5, 0.8, 0.5, 0.3, 0.15]) await still('leaves', `${kind}-a-still-12mm-${d.toFixed(2).replace('.', 'p')}m`, eyeAt(d), T0, { near: 0.012, fov: 58, settle: d === 3 ? settle : 20, note: `still, lens 12 mm, 58 degrees, ${d} m from the plant's middle` });
      // (b) still, the engine's own 100 mm lens at the three nearest
      for (const d of [0.5, 0.3, 0.15]) await still('leaves', `${kind}-b-still-100mm-${d.toFixed(2).replace('.', 'p')}m`, eyeAt(d), T0, { near: 0.1, fov: 58, settle: 20, note: `still, lens 100 mm, ${d} m` });
      // (b2) still, the monarch's lens, with the wind taken off the leaves (the engine's wind is one number; the leaves'
      // sway is not in the motion vectors, so the temporal filter cannot follow it: this is the control for that)
      {
        const w0 = await page.evaluate(async () => { const { G } = await import('/vendor/tidewater/src/core/Globals.js'); const w = G.windSpeed.value; G.windSpeed.value = 0; window.__BAYV.G = G; return w; });
        record.counts.leaves.windWas = w0;
        for (const d of [0.8, 0.5, 0.3, 0.15]) await still('leaves', `${kind}-b2-still-12mm-no-wind-${d.toFixed(2).replace('.', 'p')}m`, eyeAt(d), T0, { near: 0.012, fov: 58, settle: 45, note: `still, lens 12 mm, the wind set to nothing (it was ${w0} m/s), ${d} m` });
        await page.evaluate((w) => { window.__BAYV.G.windSpeed.value = w; }, w0);
        // (and the same four again in the wind, after the same number of frames, so that the pair differs by the wind alone)
        for (const d of [0.8, 0.5, 0.3, 0.15]) await still('leaves', `${kind}-b3-still-12mm-in-the-wind-${d.toFixed(2).replace('.', 'p')}m`, eyeAt(d), T0, { near: 0.012, fov: 58, settle: 45, note: `still, lens 12 mm, the wind back at ${w0} m/s, ${d} m` });
      }
      // (c) carried at the monarch's cruising speed (4.3 m/s) from 3 m to 0.3 m, shutter open (the engine's 0.5): a picture at 1.5, 0.8, 0.5, 0.3 m
      for (const [tag, sh] of [['c-carried-shutter-open', about.shutter ?? 0.5], ['d-carried-shutter-shut', 0]]) {
        await shut(sh);
        await page.evaluate(async ([e, at]) => { const V = window.__BAYV; V.pose(e, at, 0.012, 58); await V.step(20); }, [eyeAt(3), T0]);
        let d = 3;
        for (const stop of [1.5, 0.8, 0.5, 0.3]) {
          // step a frame at a time, the lens moving 4.3 / 60 m a frame, until it is at `stop`; the picture is of the last frame, still moving
          const steps = Math.max(1, Math.round((d - stop) / (4.3 / 60)));
          await page.evaluate(async ([px, y, pz, d0, steps, at]) => { const V = window.__BAYV; for (let k = 1; k <= steps; k++) { V.pose([px - (d0 - k * 4.3 / 60), y, pz], at, 0.012, 58); await V.step(1); } }, [pl.x, T0[1] + 0.05, pl.z, d, steps, T0]);
          d = d - steps * 4.3 / 60;
          await still('leaves', `${kind}-${tag}-${stop.toFixed(2).replace('.', 'p')}m`, eyeAt(d - 4.3 / 60), T0, { near: 0.012, fov: 58, settle: 1, note: `moving at 4.3 m/s toward the plant, ${r2(d)} m off, shutter ${sh}` });
          d = d - 4.3 / 60;
        }
      }
      await shut(about.shutter ?? 0.5);
      // (e) turning: the view swung past the plant at 150 degrees a second from 0.5 m (the turn 05's record names), shutter open and shut
      for (const [tag, sh] of [['e-turning-shutter-open', about.shutter ?? 0.5], ['f-turning-shutter-shut', 0]]) {
        await shut(sh);
        const e = eyeAt(0.5);
        for (let k = -6; k <= 0; k++) { const ang = k * (150 / 60) * Math.PI / 180; await page.evaluate(async ([e, at]) => { const V = window.__BAYV; V.pose(e, at, 0.012, 58); await V.step(1); }, [e, [e[0] + Math.cos(ang) * 0.5, T0[1], e[2] + Math.sin(ang) * 0.5]]); }
        await still('leaves', `${kind}-${tag}`, e, [e[0] + Math.cos(2.5 * Math.PI / 180) * 0.5, T0[1], e[2] + Math.sin(2.5 * Math.PI / 180) * 0.5], { near: 0.012, fov: 58, settle: 1, note: `the view turning at 150 degrees a second, 0.5 m from the plant, shutter ${sh}` });
      }
      await shut(about.shutter ?? 0.5);
      save();
    }
  }
} catch (e) {
  record.errors.push('bay-views: ' + String(e && e.stack ? e.stack : e).slice(0, 800));
  code = 6;
} finally {
  record.ended = new Date().toISOString();
  writeFileSync(resolve(out, 'views.json'), JSON.stringify(record, null, 1));
  if (page) await page.close().catch(() => {});
}
if (record.errors.length) console.log('[bay-views] errors:', record.errors.slice(0, 5));
console.log(`[bay-views] ${record.shots.length} pictures in ${out}`);
return code;
}
