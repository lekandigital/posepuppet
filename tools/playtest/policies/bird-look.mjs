// bird-look.mjs — staged stills of the flying animals, for LOOKING: each model in the bay's light in
// each of its clips, where each lives, and the views from aboard. It uses the page's own handles to
// hold an animal in a pose; nothing here is a playtest, and nothing it shows is evidence that a
// body can fly one. (05 Bird, after 04's fly-look.mjs. Takes a play slot like every game run.)
//
//   node tools/playtest/policies/bird-look.mjs <out dir> [url] [plan] [flags]
//   plans: clips (default) · clip:<animal>:<clip>:<n>[:<from>:<to>] · wing · homes · air · survey · all
// On the box run it through fly-box.sh (FLY_MIRROR is set there: see fly-mirror.mjs).
import { mkdirSync, writeFileSync } from 'node:fs';
import { launch } from '../lib/browser.mjs';
import { installMirror, mirrorFresh } from './fly-mirror.mjs';
const out = process.argv[2] ?? '.local/bird-look';
const base = process.argv[3] ?? process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5305';
const plan = process.argv[4] ?? 'clips';
const flags = process.argv[5] ?? '';
mkdirSync(out, { recursive: true });
const { browser, context } = await launch({ label: `bird-look ${plan} (05 stills)` });
let worstLag = 0;
const notes = [];
const shot = async (page, name) => {
  const lag = process.env.FLY_MIRROR ? await page.evaluate(mirrorFresh) : 0; worstLag = Math.max(worstLag, lag);
  await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88 });
  console.log('  ', name, lag > 250 ? `(the picture was ${lag} ms late)` : '');
};
try {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 240)); });
  await page.goto(`${base}/?noAudio&noCamera&noSave&birdDebug${flags ? '&' + flags : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(1500);
  if (process.env.FLY_MIRROR) console.log('mirror:', JSON.stringify(await page.evaluate(installMirror, { fps: 30 })));
  const wait = (ms) => page.waitForTimeout(ms);
  // the free camera at `from`, looking at `to` (its yaw 0 looks toward −z, and turns toward −x as it grows)
  const look = (from, to, near = 0.1, fov = 0) => page.evaluate(([f, t, near, fov]) => {
    const a = window.__app, dx = t[0] - f[0], dy = t[1] - f[1], dz = t[2] - f[2];
    if (!a.freeCam) a.setFreeCam(true);
    a.fly.setPose(a.camera.position.clone().set(f[0], f[1], f[2]), Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
    if (Math.abs(a.camera.near - near) > 1e-6 || (fov && Math.abs(a.camera.fov - fov) > 0.01)) { a.camera.near = near; if (fov) a.camera.fov = fov; a.camera.updateProjectionMatrix(); }
  }, [from, to, near, fov]);
  const info = await page.evaluate(() => {
    const B = window.__BIRD, A = window.__ARCADE;
    return {
      fleet: A.state(['fleet']).fleet, birds: A.state(['birds']).birds, berths: A.state(['berths']).berths,
      thermals: (B.thermals() || []).map((t) => ({ x: Math.round(t.x), z: Math.round(t.z), r: Math.round(t.radius), w: +t.strength.toFixed(1), top: Math.round(t.top) })),
      animals: B.animals.map((c) => ({ id: c.id, clips: [...c.model.clips.keys()].map((n) => [n, +c.model.clipDuration(n).toFixed(3)]), scale: c.model.scale, span: c.species.spanM, home: c.home, footY: c.footY, beatTop: c.beatTop ?? null, perches: c.perches ? c.perches.all.length : null, plants: c.plants ? c.plants.count : null })),
      wind: A.fleet.ctx.wind, hour: window.__app.settings.timeOfDay, world: window.__app.terrainData.size,
    };
  });
  console.log(JSON.stringify(info, null, 1));
  writeFileSync(`${out}/info.json`, JSON.stringify(info, null, 1));
  const A = Object.fromEntries(info.animals.map((a) => [a.id, a]));
  // hold an animal in one clip at one time, somewhere (null clips = live again)
  const stage = (id, st) => page.evaluate(([id, st]) => { const c = window.__BIRD.animals.find((x) => x.id === id); c.stage = st; }, [id, st]);

  if (plan === 'clips' || plan === 'all') {
    // ---- every clip of each model, at a few times, from the side and from three quarters ahead, where it lives
    for (const a of info.animals) {
      const h = a.home, big = a.span > 1;
      const r = big ? a.span * 1.15 : 0.22, up = big ? 1.2 : 0.05, near = big ? 0.1 : 0.01;
      const fx = Math.sin(h.psi), fz = Math.cos(h.psi), lx = Math.cos(h.psi), lz = -Math.sin(h.psi);   // ahead, and to its left
      // lifted clear of the ground so that a flying pose is not half buried
      const lift = big ? 3.2 : 0.25;
      const at = [h.x, h.y + lift, h.z];
      for (const [clip, dur] of a.clips) {
        const n = dur <= 0.01 ? 1 : dur < 0.2 ? 4 : dur < 1.5 ? 5 : 6;
        for (let i = 0; i < n; i++) {
          const t = n === 1 ? 0 : (i / (n - (dur < 1.5 ? 0 : 1))) * dur * (dur < 1.5 ? 1 : 0.999);
          await stage(a.id, { clips: { [clip]: 1 }, time: { [clip]: t }, x: at[0], y: at[1], z: at[2], psi: h.psi });
          const tag = `${a.id}-${clip.replace(/[^a-z0-9]+/gi, '_')}-t${t.toFixed(2)}`;
          await look([at[0] + lx * r, at[1] + up * 0.4, at[2] + lz * r], at, near); await wait(500); await shot(page, `${tag}-side`);
          if (i % 2 === 0) { await look([at[0] + fx * r * 0.8 + lx * r * 0.55, at[1] + up, at[2] + fz * r * 0.8 + lz * r * 0.55], at, near); await wait(400); await shot(page, `${tag}-front34`); }
        }
      }
      // from above and from behind, in its flying clip
      const flyClip = a.clips.find(([n]) => n === 'glide')[0];
      await stage(a.id, { clips: { [flyClip]: 1 }, time: { [flyClip]: 0 }, x: at[0], y: at[1], z: at[2], psi: h.psi });
      await look([at[0] - fx * 0.01, at[1] + r * 1.1, at[2] - fz * 0.01], at, near); await wait(500); await shot(page, `${a.id}-glide-from-above`);
      await look([at[0] - fx * r, at[1] + up * 0.6, at[2] - fz * r], at, near); await wait(500); await shot(page, `${a.id}-glide-from-behind`);
      await stage(a.id, null);
    }
  }

  if (plan.startsWith('clip:')) {
    // ---- one clip of one animal at n evenly spaced times (or over a stretch of it): clip:<animal>:<clip>:<n>[:<from>:<to>]
    // seen from the side the sun is on, a little ahead of abeam, and near enough to read
    const [, id, clip, nS, fromS, toS] = plan.split(':');
    const a = A[id], h = a.home, big = a.span > 1, n = Number(nS) || 8;
    const dur = a.clips.find(([c]) => c === clip)[1];
    const t0 = fromS !== undefined ? Number(fromS) : 0, t1 = toS !== undefined ? Number(toS) : dur * 0.999;
    const sun = await page.evaluate(() => { const d = window.__app.atmosphere.sunDir.value; return [d.x, d.y, d.z]; });
    const fx = Math.sin(h.psi), fz = Math.cos(h.psi), lx = Math.cos(h.psi), lz = -Math.sin(h.psi);
    const side = lx * sun[0] + lz * sun[2] >= 0 ? 1 : -1;
    const r = big ? a.span * 0.95 : 0.2, near = big ? 0.1 : 0.01, lift = big ? 3.2 : 0.25;
    const at = [h.x, h.y + lift, h.z];
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? t0 : t0 + (i / (n - 1)) * (t1 - t0);
      await stage(id, { clips: { [clip]: 1 }, time: { [clip]: t }, x: at[0], y: at[1], z: at[2], psi: h.psi });
      await look([at[0] + side * lx * r + fx * r * 0.35, at[1] + (big ? 0.8 : 0.03), at[2] + side * lz * r + fz * r * 0.35], [at[0], at[1] - (big ? 0.3 : 0), at[2]], near); await wait(450);
      await shot(page, `${id}-${clip}-${String(i).padStart(2, '0')}-t${t.toFixed(2)}`);
    }
    await stage(id, null);
  }

  if (plan === 'wing') {
    // ---- the Pteranodon's wing membrane, folded and in flight: from where the player's camera is, and close to the
    // knuckle where the lab's audit puts the crossings (wing_phalanx_1), on the side the sun is on
    const a = A.pteranodon, h = a.home, at = [h.x, h.y + 3.2, h.z];
    const sun = await page.evaluate(() => { const d = window.__app.atmosphere.sunDir.value; return [d.x, d.y, d.z]; });
    const sh = Math.hypot(sun[0], sun[2]) || 1, sx = sun[0] / sh, sz = sun[2] / sh;
    const fx = Math.sin(h.psi), fz = Math.cos(h.psi);
    const joint = (name) => page.evaluate(([name]) => {
      const c = window.__BIRD.animals.find((x) => x.id === 'pteranodon'), v = window.__app.camera.position.clone();
      const q = c.model.nodeWorld(c.model.node(name), v); return q ? [q.x, q.y, q.z] : null;
    }, [name]);
    for (const [clip, t, air] of [['stand', 0, 0], ['walk', 0.3, 0], ['launch', 0.3, 0], ['landing', 4.0, 0], ['flap', 0.29, 1], ['glide', 0, 1]]) {
      await stage('pteranodon', { clips: { [clip]: 1 }, time: { [clip]: t }, x: at[0], y: at[1], z: at[2], psi: h.psi });
      await wait(350);
      // where the chase camera is: 1.25 spans behind on the ground, 1.5 in the air (Pteranodon.camSpec)
      const d = air ? 9 : 7.5, up = air ? 2.3 : 3.0;
      await look([at[0] - fx * d, at[1] + up, at[2] - fz * d], [at[0] + fx * 2, at[1] + 0.9, at[2] + fz * 2]); await wait(450); await shot(page, `wing-${clip}-0-as-played`);
      const L = await joint('wing_phalanx_1.L_15'), R = await joint('wing_phalanx_1.R_29');
      if (!L || !R) { notes.push('wing joints not found'); continue; }
      const k = L[0] * sx + L[2] * sz >= R[0] * sx + R[2] * sz ? L : R;
      for (const r of [2.2, 1.1]) {
        await look([k[0] + sx * r * 0.85 - fx * r * 0.4, k[1] + r * 0.3, k[2] + sz * r * 0.85 - fz * r * 0.4], k, 0.05); await wait(450);
        await shot(page, `wing-${clip}-${r > 2 ? '1-from-2m' : '2-from-1m'}`);
      }
    }
    await stage('pteranodon', null);
  }

  if (plan === 'survey') {
    // ---- the ground and what stands on it, for working out offline where the air rises and where an animal might live
    const survey = await page.evaluate(() => {
      const app = window.__app, B = window.__BIRD, site = app.vegetation && app.vegetation.site, c = {};
      const g = (x, z) => app.terrainData.heightAt(x, z), r2 = (v) => Math.round((v || 0) * 100) / 100;
      const half = app.terrainData.size > 4000 ? 900 : 640;
      const cells = [];
      for (let z = -half - 200; z <= 420; z += 20) for (let x = -half; x <= half; x += 20) {
        const h = g(x, z); let f = null;
        if (site && h > 0.5) { try { site.cover(x, z, c); f = [r2(c.forest), r2(c.rock), r2(c.bare), r2(c.sand), r2(c.path), r2(c.slope)]; } catch (e) { f = null; } }
        cells.push([x, z, Math.round(h * 10) / 10, f]);
      }
      const rec = app.vegetation ? app.vegetation.records : {};
      const trees = [];
      for (const k of ['trees', 'palms', 'bananas']) for (const r of rec[k] || []) if (Math.abs(r.x) < half + 50 && r.z > -half - 250 && r.z < 450) trees.push([Math.round(r.x * 10) / 10, Math.round(r.z * 10) / 10, r2(r.s), k[0]]);
      const sun = app.atmosphere.sunDir.value;
      return { size: app.terrainData.size, cells, trees, counts: Object.fromEntries(Object.entries(rec).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length])), thermals: B.thermals(), wind: window.__ARCADE.fleet.ctx.wind, sun: [sun.x, sun.y, sun.z], hour: app.settings.timeOfDay, windDirDeg: app.settings.windDir, windSet: app.settings.wind, footprints: site && site.footprints ? site.footprints.length : 0 };
    });
    writeFileSync(`${out}/survey.json`, JSON.stringify(survey));
    console.log('survey:', survey.cells.length, 'cells,', survey.trees.length, 'trees; sun', survey.sun.map((v) => v.toFixed(2)).join(','), 'wind', JSON.stringify(survey.wind), 'windDir', survey.windDirDeg, survey.windSet, 'plants', JSON.stringify(survey.counts), 'footprints', survey.footprints);
  }

  if (plan === 'homes' || plan === 'all') {
    // ---- where each lives: from afar, from near, and what is round it
    for (const a of info.animals) {
      const h = a.home, big = a.span > 1;
      const fx = Math.sin(h.psi), fz = Math.cos(h.psi), lx = Math.cos(h.psi), lz = -Math.sin(h.psi);
      const at = [h.x, h.y + (big ? 1 : 0.02), h.z];
      for (const [name, d, up, near] of big ? [['far', 60, 18, 0.1], ['mid', 16, 5, 0.1], ['near', 7, 2.2, 0.1], ['ahead', -9, 2, 0.1]] : [['far', 6, 2.2, 0.05], ['mid', 1.2, 0.5, 0.02], ['near', 0.3, 0.1, 0.01], ['ahead', -0.3, 0.06, 0.01]]) {
        const from = d > 0 ? [at[0] + lx * d * 0.7 - fx * d * 0.7, at[1] + up, at[2] + lz * d * 0.7 - fz * d * 0.7] : [at[0] + fx * -d, at[1] + up, at[2] + fz * -d];
        await look(from, at, near); await wait(900); await shot(page, `${a.id}-home-${name}`);
      }
    }
    // the float's west end, where either can be chosen
    const c = await page.evaluate(() => window.__BIRD.CHOOSE);
    await look([c.x - 9, 4, c.z + 9], [c.x + 3, 0.5, c.z]); await wait(900); await shot(page, 'float-west-end');
  }

  if (plan === 'air' || plan === 'all') {
    // ---- aboard: the chase views. (The free camera off; the animal flies itself with no input.)
    for (const a of info.animals) {
      await page.evaluate((id) => { const app = window.__app, A = window.__ARCADE; if (app.freeCam) app.setFreeCam(false); if (A.fleet.active) A.fleet.leave(true); A.fleet.board(id); }, a.id);
      await wait(1200); await shot(page, `${a.id}-aboard-at-home`);
      await page.evaluate(() => { const c = window.__ARCADE.fleet.active; c.settings.view = 1; });
      await wait(1500); await shot(page, `${a.id}-aboard-at-home-far`);
      await page.evaluate(() => { const c = window.__ARCADE.fleet.active; c.settings.view = 0; });
      // put it in the air ahead of its home and let it glide
      await page.evaluate(() => {
        const c = window.__ARCADE.fleet.active, s = c.s, h = c.home, big = c.species.spanM > 1;
        const v = c.polar.bestV * 1.15, up = big ? 30 : 0.9, out = big ? 60 : 0.6;
        s.x = h.x + Math.sin(h.psi) * out; s.z = h.z + Math.cos(h.psi) * out; s.y = h.y + up; s.psi = h.psi;
        s.vx = Math.sin(h.psi) * v; s.vz = Math.cos(h.psi) * v; s.vy = 0; s.open = 1; c.mode = 'air'; c.on = 'air'; c.cam.reset();
      });
      await wait(1500); await shot(page, `${a.id}-air-glide-1`);
      await wait(2500); await shot(page, `${a.id}-air-glide-2`);
      notes.push([a.id, await page.evaluate(() => window.__ARCADE.state(['bird']).bird)]);
      await page.evaluate(() => { window.__ARCADE.fleet.leave(true); });
      await wait(600);
    }
  }
  if (notes.length) writeFileSync(`${out}/states.json`, JSON.stringify(notes, null, 1));
  if (errors.length) { console.log('page errors:'); for (const e of [...new Set(errors)].slice(0, 12)) console.log('  ', e); }
  console.log(`done: ${out}${worstLag > 250 ? ` (the picture ran up to ${worstLag} ms late)` : ''}`);
} finally {
  await browser.close();
}
