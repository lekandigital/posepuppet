// bird-qa.mjs — two things looked for in a real page on 2026-12-22 (the completion pass), neither of them a flight
// to be passed: what the picture does, and what another owner's system does over an animal.
//
//   node tools/playtest/policies/bird-qa.mjs <plan> <out dir> [url] [--flags=<query>]
//
//   plan  shadow    The Pteranodon's shadows, frame by frame. 18 Flight found (2026-12-20) that the engine redraws its
//                   nearest shadow map every frame, the next every 2nd and the far one every 4th, so a caster that
//                   moves fast is shaded from a map a frame or more behind and its shadows flash every other frame.
//                   An aircraft does 65 m/s; the Pteranodon glides at 11.8. Here: it is put in the air, and in the near
//                   view and the far view (V) twelve CONSECUTIVE frames are read back from the card, first with the
//                   engine's own redraw periods and then with every map redrawn every frame (`shadows.periods`, the
//                   engine's own public setting; put back afterwards). Written: the frames, and for each a measure of
//                   how much the picture round the animal alternates from one frame to the next.
//         passage   02's passage clock over an animal. The Pteranodon is put in the air over one of the game's places
//                   heading for another and left to glide; every look writes down what the interface was told to show
//                   (number, cue, card, the fleet's line), the `passage` state block, and the bus. --height=<m> is how
//                   far over the sea it is put (default 45: over the place; 12 is INSIDE a sunken place as 02's rule
//                   counts it, height by half, and leaving a place is what starts a passage); --beat holds Space.
//
// Both need the frame mirror (the box: FLY_MIRROR) for the shadow frames. Nothing is deleted or overwritten; the run
// refuses a folder that already has a result. Takes a play slot like every game run.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { launch } from '../lib/browser.mjs';
import { installMirror, mirrorFresh } from './fly-mirror.mjs';

const args = process.argv.slice(2), opt = (n, d = null) => { const a = args.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const pos = args.filter((a) => !a.startsWith('--'));
const plan = pos[0] ?? 'shadow', out = pos[1] ?? `.local/bird-qa-${plan}`, base = pos[2] ?? process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5405';
const extra = opt('flags', '');
if (!['shadow', 'passage'].includes(plan)) { console.error(`no such plan: ${plan}`); process.exit(2); }
if (existsSync(`${out}/result.json`)) { console.error(`${out} already holds a result: not written over`); process.exit(2); }
mkdirSync(out, { recursive: true });
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
const notes = {}, findings = [];
const say = (name, detail = null) => { findings.push({ name, detail }); console.log(`--   ${name}${detail !== null ? ' — ' + JSON.stringify(detail) : ''}`); };

/** twelve frames in a row, read back from the card (runs in the page; needs the mirror's output texture) */
async function burst({ n = 12, crop = { cx: 0.5, cy: 0.58, w: 0.5, h: 0.6 } } = {}) {
  const st = window.__FLY_MIRROR;
  if (!st || !st.out) return { error: 'no frame mirror: the canvas is presented here and its frames cannot be read back this way' };
  const { GPU } = await import('/vendor/tidewater/src/engine/gpu/GPU.js');
  const w = st.w, h = st.h, padded = st.padded, bufs = [], at = [];
  const B = window.__BIRD, c = B.animals.find((a) => a.aboard) || B.animals[0];
  await new Promise((resolve) => {
    let i = 0;
    const tick = () => {
      const b = GPU.device.createBuffer({ label: 'bird-qa burst', size: padded * h, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
      const enc = GPU.device.createCommandEncoder();
      enc.copyTextureToBuffer({ texture: st.out.getGPU() }, { buffer: b, bytesPerRow: padded, rowsPerImage: h }, { width: w, height: h, depthOrArrayLayers: 1 });
      GPU.device.queue.submit([enc.finish()]);
      bufs.push(b); at.push({ t: performance.now(), x: c.s.x, y: c.s.y, z: c.s.z });
      if (++i < n) requestAnimationFrame(tick); else resolve();
    };
    requestAnimationFrame(tick);
  });
  const swap = String(GPU.format).startsWith('bgra');
  const x0 = Math.round((crop.cx - crop.w / 2) * w), y0 = Math.round((crop.cy - crop.h / 2) * h), cw = Math.round(crop.w * w), ch = Math.round(crop.h * h);
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const g = cv.getContext('2d'), img = g.createImageData(cw, ch);
  const GX = 12, GY = 9, frames = [];
  for (let k = 0; k < bufs.length; k++) {
    const b = bufs[k];
    await b.mapAsync(GPUMapMode.READ);
    const src = new Uint8Array(b.getMappedRange()), d = img.data, cells = new Float64Array(GX * GY), counts = new Float64Array(GX * GY);
    for (let y = 0; y < ch; y++) {
      let i = (y0 + y) * padded + x0 * 4, o = y * cw * 4; const gy = Math.min(GY - 1, Math.floor((y * GY) / ch));
      for (let x = 0; x < cw; x++, i += 4, o += 4) {
        const r = swap ? src[i + 2] : src[i], gg = src[i + 1], bl = swap ? src[i] : src[i + 2];
        d[o] = r; d[o + 1] = gg; d[o + 2] = bl; d[o + 3] = 255;
        const cell = gy * GX + Math.min(GX - 1, Math.floor((x * GX) / cw)); cells[cell] += 0.299 * r + 0.587 * gg + 0.114 * bl; counts[cell]++;
      }
    }
    g.putImageData(img, 0, 0);
    frames.push({ jpeg: cv.toDataURL('image/jpeg', 0.9), cells: Array.from(cells, (v, i) => Math.round((v / Math.max(counts[i], 1)) * 100) / 100), dtMs: k ? Math.round((at[k].t - at[k - 1].t) * 10) / 10 : 0, movedM: k ? Math.round(Math.hypot(at[k].x - at[k - 1].x, at[k].y - at[k - 1].y, at[k].z - at[k - 1].z) * 1000) / 1000 : 0 });
    b.unmap(); b.destroy();
  }
  return { w: cw, h: ch, grid: [GX, GY], frames };
}
/** how much each part of the picture alternates: for every cell, the mean of |L(i) − (L(i−1) + L(i+1)) / 2| over the
 *  run (a steady change gives nothing; a flash every other frame gives its whole size), and the largest cell's */
function alternation(frames) {
  const n = frames.length, cells = frames[0].cells.length, per = new Array(cells).fill(0);
  for (let c = 0; c < cells; c++) { let s = 0; for (let i = 1; i < n - 1; i++) s += Math.abs(frames[i].cells[c] - (frames[i - 1].cells[c] + frames[i + 1].cells[c]) / 2); per[c] = s / (n - 2); }
  const worst = per.indexOf(Math.max(...per));
  return { worstCell: worst, worst: r2(per[worst]), mean: r2(per.reduce((a, b) => a + b, 0) / cells), series: frames.map((f) => Math.round(f.cells[worst] * 10) / 10) };
}

const who = 'pteranodon';
const { browser, context } = await launch({ label: `bird-qa ${plan} (05)` });
let failed = false, build = null, env = null, query = '';
try {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  const open = async (q) => {
    query = q;
    await page.goto(`${base}/?${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
    await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
    build = await page.evaluate(async () => { try { return await (await fetch('/bird-build.json')).json(); } catch { return null; } });
    env = await page.evaluate(async () => { const a = navigator.gpu ? await navigator.gpu.requestAdapter() : null; return { gpu: a && a.info ? `${a.info.vendor} ${a.info.architecture}` : null, size: [innerWidth, innerHeight] }; });
    await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
    await page.waitForTimeout(1500);
    if (process.env.FLY_MIRROR) await page.evaluate(installMirror, { fps: 30 });
  };
  const tap = async (k, ms = 70) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
  const bird = () => page.evaluate(() => window.__ARCADE.state(['bird']).bird);
  const save = (name, set) => { set.frames.forEach((f, i) => writeFileSync(`${out}/${name}-${String(i + 1).padStart(2, '0')}.jpg`, Buffer.from(f.jpeg.split(',')[1], 'base64'))); };

  if (plan === 'shadow') {
    // over the bay's mouth at 120 m, up the bay, at its cruising speed (bird-route.mjs glide's start): sun on it, land and sea under it
    await open(`noAudio&noCamera&noSave&birdDebug&animal=${who}&birdAt=150,120,330,215,11.5${extra ? '&' + extra : ''}`);
    console.log(`   build ${build ? build.id : 'unknown'} · ${env.gpu}`);
    await page.waitForTimeout(4000);
    const sh0 = await page.evaluate(() => { const s = window.__app.shadows; return s ? { enabled: s.enabled, periods: s.periods ? [...s.periods] : null, splits: s.splits ? [...s.splits] : null } : null; });
    notes.engine = sh0;
    say('the engine\'s shadow maps: how often each is redrawn (its own setting)', sh0);
    const takes = {};
    for (const view of ['near', 'far']) {
      if (view === 'far') { await tap('KeyV', 70); await page.waitForTimeout(2600); }
      const b = await bird(), cam = await page.evaluate(() => { const c = window.__app.camera.position, s = window.__ARCADE.state(['bird']).bird; return Math.hypot(c.x - s.x, c.y - s.y, c.z - s.z); });
      if (process.env.FLY_MIRROR) await page.evaluate(mirrorFresh);
      await page.screenshot({ path: `${out}/view-${view}.jpg`, type: 'jpeg', quality: 86 });
      const asIs = await page.evaluate(burst, {});
      if (asIs.error) { say(asIs.error); break; }
      await page.evaluate(() => { const s = window.__app.shadows; window.__QA_PERIODS = [...s.periods]; s.periods = s.periods.map(() => 1); });
      await page.waitForTimeout(500);
      const every = await page.evaluate(burst, {});
      await page.evaluate(() => { window.__app.shadows.periods = window.__QA_PERIODS; });
      await page.waitForTimeout(300);
      save(`${view}-engine`, asIs); save(`${view}-every-frame`, every);
      const A = alternation(asIs.frames), E = alternation(every.frames);
      takes[view] = { view: b.view, cameraM: r1(cam), airspeed: b.airspeed, asl: b.asl, frameMs: asIs.frames.slice(1).map((f) => f.dtMs), movedPerFrameM: r2(asIs.frames.slice(1).reduce((s, f) => s + f.movedM, 0) / (asIs.frames.length - 1)), enginePeriods: A, everyFrame: E };
      say(`${view} view (${r1(cam)} m from the camera, ${b.airspeed} m/s): how much the picture round it alternates frame to frame, of 255`, { enginePeriods: { worst: A.worst, mean: A.mean, worstCellFrameByFrame: A.series }, everyMapEveryFrame: { worst: E.worst, mean: E.mean, worstCellFrameByFrame: E.series } });
    }
    notes.takes = takes;
    const after = await page.evaluate(() => window.__app.shadows && window.__app.shadows.periods ? [...window.__app.shadows.periods] : null);
    say('the engine\'s periods are put back as they were', { before: sh0 && sh0.periods, after });
  } else {
    // ---- the passage clock: first the places of this build, then the Pteranodon over one heading for another
    await open(`noAudio&noCamera&noSave&birdDebug${extra ? '&' + extra : ''}`);
    const places = await page.evaluate(() => { const P = window.__ARCADE.kernel.registry.places; return P && P.list ? P.list.map((p) => { const q = P.pos(p); return { id: p.id, name: p.name, r: p.radius, x: q ? q.x : null, y: q ? q.y : null, z: q ? q.z : null }; }) : []; });
    notes.places = places.map((p) => ({ ...p, x: p.x === null ? null : r1(p.x), y: p.y === null ? null : r1(p.y), z: p.z === null ? null : r1(p.z) }));
    say('the places this build has', notes.places.map((p) => `${p.id} (${p.x}, ${p.z})`));
    const byId = (re) => places.find((p) => re.test(p.id) && p.x !== null);
    const from = byId(/temple/i) || places.find((p) => p.x !== null), to = byId(/pier|float|dock/i) || places.find((p) => p.x !== null && p !== from);
    if (!from || !to) throw new Error('this build has no two places to fly between');
    const hdg = Math.round((Math.atan2(to.x - from.x, to.z - from.z) * 180) / Math.PI);
    const g = await page.evaluate(([x, z]) => Math.max(window.__app.terrainData.heightAt(x, z), 0), [from.x, from.z]);
    // (02's places count height by half: a place 16.5 m down with a radius of 17 m holds an animal up to 17.5 m over the
    // sea above it, and LEAVING a place is what starts a passage. --height=12 flies it through the place; 45 is over it)
    const up = Number(opt('height', 45));
    const y = Math.round(g + up);
    const reach = (p, at) => Math.hypot(p.x - at.x, (p.y - at.y) * 0.5, p.z - at.z);
    say(`the Pteranodon is put ${up} m over "${from.id}" heading for "${to.id}" (${Math.round(Math.hypot(to.x - from.x, to.z - from.z))} m off, bearing ${hdg})`, { insideThePlaceAsItsRuleCountsIt: reach(from, { x: from.x, y, z: from.z }) <= from.r, itsReach: r1(reach(from, { x: from.x, y, z: from.z })), itsRadius: from.r });
    await open(`noAudio&noCamera&noSave&birdDebug&animal=${who}&birdAt=${Math.round(from.x)},${y},${Math.round(from.z)},${hdg},11.5${extra ? '&' + extra : ''}`);
    console.log(`   build ${build ? build.id : 'unknown'} · ${env.gpu}`);
    // (--beat: Space held, so that a low start stays in the air long enough to arrive)
    if (args.includes('--beat')) await page.keyboard.down('Space');
    const rows = [], shown = []; let lastSeq = 0; const events = [];
    const t0 = Date.now();
    for (;;) {
      const t = (Date.now() - t0) / 1000;
      const s = await page.evaluate((since) => {
        const A = window.__ARCADE, q = A.state(['bird', 'mode', 'hud', 'prompt', 'passage', 'outing']);
        const ev = A.kernel.bus.recent(64).filter((e) => e.seq > since && /^passage:|^outing:|^event:|^craft:|^current:/.test(e.type));
        return { bird: q.bird && { mode: q.bird.mode, x: q.bird.x, y: q.bird.y, z: q.bird.z, asl: q.bird.asl, airspeed: q.bird.airspeed }, mode: q.mode, number: q.hud && q.hud.number, cue: q.hud && q.hud.cue, card: q.hud && q.hud.card, prompt: q.prompt || null, passage: q.passage || null, ev };
      }, lastSeq);
      for (const e of s.ev) { lastSeq = Math.max(lastSeq, e.seq); events.push({ at: r1(t), type: e.type, ...e.data }); }
      const numberText = s.number && Object.keys(s.number).length ? JSON.stringify(s.number).slice(0, 200) : '', cueText = s.cue && s.cue.text ? s.cue.text : '', promptText = s.prompt && s.prompt.text ? s.prompt.text : '', pass = s.passage && Object.keys(s.passage).length ? JSON.stringify(s.passage).slice(0, 240) : '';
      const line = `${numberText}|${cueText}|${promptText}|${pass}`;
      if (!shown.length || shown.at(-1).line !== line) { shown.push({ t: r1(t), line, number: numberText, cue: cueText, prompt: promptText, passage: pass, at: s.bird && [r1(s.bird.x), r1(s.bird.asl), r1(s.bird.z)], mode: s.bird && s.bird.mode }); if (numberText) { if (process.env.FLY_MIRROR) await page.evaluate(mirrorFresh); await page.screenshot({ path: `${out}/number-at-${Math.round(t)}s.jpg`, type: 'jpeg', quality: 86 }); } }
      rows.push([r1(t), s.bird && s.bird.mode, s.bird && r1(s.bird.x), s.bird && r1(s.bird.asl), s.bird && r1(s.bird.z), numberText ? 1 : 0]);
      if (t > 110 || !s.bird || (s.bird.mode !== 'air' && t > 8)) break;
      await page.waitForTimeout(200);
    }
    if (args.includes('--beat')) await page.keyboard.up('Space');
    notes.shown = shown; notes.events = events; notes.seconds = rows.at(-1)[0];
    const numbered = shown.filter((q) => q.number), passages = events.filter((e) => /^passage:/.test(e.type));
    say('a number was put up over the animal in flight', numbered.length ? numbered.slice(0, 3) : 'no: none in the whole flight');
    say('passage events on the bus while it flew', passages.length ? passages.slice(0, 6) : 'none');
    say('the fleet\'s line in the air', shown.filter((q) => q.prompt && q.mode === 'air').map((q) => q.prompt).slice(0, 3));
    writeFileSync(`${out}/rows.json`, JSON.stringify({ columns: ['t', 'mode', 'x', 'asl', 'z', 'numberShown'], rows }));
  }
  if (errors.length) say('page errors', errors.slice(0, 3));
  notes.errors = errors;
} catch (e) {
  failed = true; console.log('STOPPED:', String(e && e.stack ? e.stack : e).slice(0, 900));
} finally {
  await browser.close().catch(() => {});
}
writeFileSync(`${out}/result.json`, JSON.stringify({ plan, query, build, env, verdict: failed ? 'STOPPED by an error' : 'looked (this plan finds, it does not pass or fail)', findings, notes }, null, 1));
console.log(`\n${failed ? 'STOPPED' : 'done'}\n${out}`);
process.exit(failed ? 1 : 0);
