// row-look.mjs — staged stills of the rowing boats, for LOOKING: each boat at her berth, with her
// rower aboard, under way, turning, in the outer bay's sea, holding water and coming in to the
// float; from the chase camera the player has and from a free camera above, abeam and ahead.
//
// It is not a playtest and it is not a policy. It puts a boat somewhere through the page's own
// handles and rows her with the KEYBOARD (W rows, A and D steer, S holds water), so nothing it
// shows is evidence that a body can row her: that is what the row-*.mjs policies are for. What it
// is for: is there sea inside the hull, do the blades meet the water, where is the camera, does
// she sit in the sea or through it. (03 Oars. Takes a play slot like every game run; takes stills,
// not video, so it needs the 8 GiB a run needs and not the 12 a capture does.)
//
//   node tools/playtest/policies/row-look.mjs <out dir> [url] [flags]
//   e.g. node tools/playtest/policies/row-look.mjs .local/look http://127.0.0.1:5203
//   on the box:  tools/playtest/policies/fly-box.sh run 'node tools/playtest/policies/row-look.mjs "$W/out/look"'
//                (04's fly-box.sh sets FLY_MIRROR and TIDEWATER_URL; then fly-box.sh fetch look)
import { mkdirSync } from 'node:fs';
import { launch } from '../lib/browser.mjs';
import { installMirror, mirrorFresh } from './fly-mirror.mjs';
const out = process.argv[2] ?? '.local/look';
const base = process.argv[3] ?? process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5203';
const flags = process.argv[4] ?? 'crafts=scull,rowboat';
mkdirSync(out, { recursive: true });
const { browser, context } = await launch({ label: 'look (03 stills)' });
let n = 0;
const notes = [];
try {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${base}/?noAudio&noCamera&noSave${flags ? '&' + flags : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(2500);
  // on the box the browser presents nothing: 04's mirror paints the engine's finished frame over the canvas
  const mirror = !!process.env.FLY_MIRROR;
  if (mirror) console.log('mirror:', JSON.stringify(await page.evaluate(installMirror, { fps: 30 })));
  const wait = (ms) => page.waitForTimeout(ms);
  // what the boat says of herself at the moment of a still (kept beside the picture)
  const facts = (id) => page.evaluate((id) => {
    const c = window.__ARCADE.fleet.crafts.find((x) => x.id === id), t = c.telemetry();
    return { x: +c.s.x.toFixed(1), z: +c.s.z.toFixed(1), u: t.u, dry: t.dry, wet: t.wet, blade: t.blade, deckSea: t.deckSea, pitch: +(c.float.pitch * 57.3).toFixed(1), roll: +(c.float.roll * 57.3).toFixed(1), keel: +(c.sea.h - c.float.y).toFixed(2) };
  }, id);
  const shot = async (name, id) => {
    const file = `${String(++n).padStart(2, '0')}-${name}.jpg`;
    if (mirror) await page.evaluate(mirrorFresh);
    await page.screenshot({ path: `${out}/${file}`, type: 'jpeg', quality: 86 });
    const f = id ? await facts(id) : null;
    notes.push({ file, ...(f ?? {}) });
    console.log('  ', file, f ? JSON.stringify(f) : '');
  };
  // the free camera at a place given in the boat's own frame (ahead, to port, up), looking at another
  const view = (id, from, to) => page.evaluate(([id, f, t]) => {
    const a = window.__app, c = window.__ARCADE.fleet.crafts.find((x) => x.id === id);
    const fx = Math.sin(c.s.psi), fz = Math.cos(c.s.psi), px = Math.cos(c.s.psi), pz = -Math.sin(c.s.psi);
    const at = (v) => [c.s.x + fx * v[0] + px * v[1], c.float.y + v[2], c.s.z + fz * v[0] + pz * v[1]];
    const F = at(f), T = at(t), dx = T[0] - F[0], dy = T[1] - F[1], dz = T[2] - F[2];
    a.setFreeCam(true);
    a.fly.setPose(a.camera.position.clone().set(F[0], F[1], F[2]), Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
  }, [id, from, to]);
  const chase = async () => { await page.evaluate(() => window.__app.setFreeCam(false)); await wait(700); };
  const VIEWS = {
    above: [[-0.6, 0, 7.5], [0.2, 0, 0]],
    cockpit: [[-0.9, 0.5, 2.4], [0.5, 0, 0.2]],
    well: [[0.2, 0.05, 2.1], [0.25, 0, 0.1]],
    abeam: [[0.4, 6.2, 0.75], [0.2, 0, 0.3]],
    blade: [[-0.3, 5.2, 0.45], [-0.2, 2.4, 0.1]],
    quarter: [[-6.5, 3.4, 1.5], [1, 0, 0.3]],
    ahead: [[8.5, 2.2, 0.8], [0, 0, 0.3]],
  };
  const stills = async (id, tag, which) => { for (const v of which) { await view(id, VIEWS[v][0], VIEWS[v][1]); await wait(350); await shot(`${id}-${tag}-from-${v}`, id); } await chase(); };
  const board = (id) => page.evaluate((id) => { const A = window.__ARCADE; if (A.fleet.active) A.fleet.leave(true); A.fleet.board(id); const c = A.fleet.active; c.pushOff = 0; }, id);
  const place = (id, x, z, psi, u) => page.evaluate(([id, x, z, psi, u]) => { const c = window.__ARCADE.fleet.crafts.find((k) => k.id === id); c.pushOff = 0; c.s.x = x; c.s.z = z; c.s.psi = psi; c.s.u = u; c.s.v = 0; c.s.w = 0; }, [id, x, z, psi, u]);
  const blade = (id, inWater) => page.waitForFunction(([id, w]) => { const c = window.__ARCADE.fleet.crafts.find((k) => k.id === id); const d = Math.max(c.rower.oars[0].depth, c.rower.oars[1].depth); return w ? d > 0.04 : d < 0.001; }, [id, inWater], { timeout: 5000, polling: 16 }).catch(() => {});
  const keys = async (down, up = []) => { for (const k of up) await page.keyboard.up(k); for (const k of down) await page.keyboard.down(k); };
  const berths = await page.evaluate(() => window.__ARCADE.state(['berths']).berths);

  // ---- at rest, nobody aboard (the free camera placed in the world, as tools/arcade/shot.mjs does)
  for (const id of ['scull', 'rowboat']) {
    await view(id, VIEWS.above[0], VIEWS.above[1]); await wait(500); await shot(`${id}-at-rest-from-above`, id);
    await view(id, [0.3, -5.5, 0.9], [0.2, 0, 0.3]); await wait(350); await shot(`${id}-at-rest-from-the-shore-side`, id);
  }
  await chase();

  for (const id of ['scull', 'rowboat']) {
    const fast = id === 'scull' ? 3.2 : 2;
    // ---- aboard at the float: the camera the player has, and down into her
    await board(id); await wait(2600);
    await shot(`${id}-aboard-at-the-float-chase`, id);
    await stills(id, 'aboard-at-the-float', ['cockpit']);
    // ---- under way in the inner bay: the catch, the recovery; then held still and walked round
    await place(id, 0, 42, 0, fast); await keys(['KeyW']); await wait(5000);
    await blade(id, true); await wait(90); await shot(`${id}-under-way-chase-blades-in`, id);
    await blade(id, false); await wait(380); await shot(`${id}-under-way-chase-blades-out`, id);
    await blade(id, true); await wait(140); await keys([], ['KeyW']);
    await stills(id, 'under-way-blades-in', ['above', 'well', 'cockpit', 'abeam', 'blade', 'quarter', 'ahead']);
    // the buried blade again at three later moments (held still, she goes on floating and her blades go on
    // being set against the sea): how often is a blade that should be in the water out of it?
    for (let j = 1; j <= 3; j++) { await view(id, VIEWS.blade[0], VIEWS.blade[1]); await wait(900); await shot(`${id}-under-way-blade-again-${j}`, id); }
    await chase();
    // ---- turning
    await keys(['KeyW', 'KeyD']); await wait(4200); await blade(id, true); await wait(100);
    await shot(`${id}-turning-chase`, id);
    await keys([], ['KeyW', 'KeyD']);
    await stills(id, 'turning', ['above']);
    // ---- the outer bay's sea, heading out
    await place(id, 5, 150, 0, fast); await keys(['KeyW']); await wait(4500);
    await shot(`${id}-in-a-sea-chase-1`, id); await wait(1700); await shot(`${id}-in-a-sea-chase-2`, id);
    await blade(id, true); await wait(120); await keys([], ['KeyW']);
    await stills(id, 'in-a-sea', ['abeam', 'blade', 'above', 'well', 'quarter']);
    // ---- holding water
    await keys(['KeyW']); await wait(2500); await keys(['KeyS'], ['KeyW']); await wait(1100);
    await shot(`${id}-holding-water-chase`, id);
    await keys([], ['KeyS']);
    // ---- coming in to the float, on its sea side, running down
    const b = berths[id];
    await place(id, b.x - 16, b.z + 8.5, Math.PI / 2, 1.4); await wait(1800);
    await shot(`${id}-coming-in-chase`, id);
    await stills(id, 'coming-in', ['quarter']);
  }
  await page.evaluate(() => { const A = window.__ARCADE; if (A.fleet.active) A.fleet.leave(true); });
  if (errors.length) console.log('page errors:', errors.slice(0, 6));
  console.log(JSON.stringify({ stills: n, out, notes }, null, 0));
} finally {
  await browser.close().catch(() => {});
}
