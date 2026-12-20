// The Pteranodon's vault at exact frame times, in a page. Each frame of the game is given the time step the cadence
// names (the page's own clock still paces the frames; what each one is TOLD has passed is fixed), so a fault that needs
// even frames shows on a loaded machine too. For each cadence: Space held, let go; does it leave the ground?
//
//   node tools/playtest/policies/bird-vault.mjs <new out dir> [url]
//
// Why (2026-12-20): until that day the push of the vault was worked out from the frame's time, and at a steady sixty
// frames a second it was never given (docs/arcade/05-bird.md, finding 20). Every flight of the animals had been made
// on a box that shares its card, with uneven frames. This flies the vault at sixty exactly.
// It writes result.json and fails (exit 1) if a vault at any cadence does not leave the ground. Nothing is deleted.
import { mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { launch } from '../lib/browser.mjs';

const out = process.argv[2];
const base = process.argv[3] ?? process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5205';
if (!out) { console.error('usage: bird-vault.mjs <new out dir> [url]'); process.exit(2); }
if (existsSync(out) && readdirSync(out).length) { console.error(`${out} is not empty: not written over`); process.exit(2); }
mkdirSync(out, { recursive: true });

/** the time steps a frame is told, in turn (seconds) */
const CADENCES = [
  ['60 a second exactly', [1 / 60]],
  ['60 a second as a browser gives it (16.7, 16.7, 16.6 ms)', [0.0167, 0.0167, 0.0166]],
  ['120 a second', [1 / 120]],
  ['50 a second', [1 / 50]],
  ['30 a second', [1 / 30]],
  ['uneven (12, 21, 16, 33, 9 ms)', [0.012, 0.021, 0.016, 0.033, 0.009]],
];
const checks = [];
const ok = (name, cond, detail = null) => { checks.push({ name, ok: !!cond, detail }); console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail !== null ? ' — ' + JSON.stringify(detail) : ''}`); return !!cond; };

const { browser, context } = await launch({ label: 'bird-vault (05)' });
let failed = false, build = null;
try {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${base}/?noAudio&noCamera&noSave&birdDebug&animal=pteranodon`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(1500);
  build = await page.evaluate(() => fetch('/bird-build.json').then((r) => (r.ok ? r.json() : null)).catch(() => null));
  console.log(`   build ${build ? `${build.id} (${build.made})` : 'not said'}`);
  // every frame is told the time step of the cadence in force (set from here); the frames told so are counted
  await page.evaluate(() => {
    const app = window.__app, real = app.frame.bind(app);
    window.__VAULT = { pat: null, i: 0, frames: 0 };
    app.frame = (dt, t) => { const V = window.__VAULT; if (V.pat) { dt = V.pat[V.i++ % V.pat.length]; V.frames++; } return real(dt, t); };
  });
  const state = () => page.evaluate(() => { const s = window.__ARCADE.state(['bird', 'craft']); return { mode: s.bird && s.bird.mode, on: s.bird && s.bird.on, agl: s.bird && s.bird.agl, crouch: s.craft && s.craft.crouch }; });
  const eventsSince = (seq) => page.evaluate((since) => window.__ARCADE.kernel.bus.recent(64).filter((e) => e.seq > since && /^bird:(vault|takeoff|land)$/.test(e.type)).map((e) => ({ seq: e.seq, type: e.type.slice(5), t: Math.round(e.t * 100) / 100, on: e.data.on, speed: e.data.speed })), seq);
  const lastSeq = () => page.evaluate(() => { const r = window.__ARCADE.kernel.bus.recent(1); return r.length ? r[r.length - 1].seq : 0; });
  const rows = [];
  for (const [name, pat] of CADENCES) {
    // home first (R), standing on its rock
    await page.keyboard.press('KeyR'); await page.waitForTimeout(700);
    const before = await state(), seq = await lastSeq();
    await page.evaluate((p) => { const V = window.__VAULT; V.pat = p; V.i = 0; V.frames = 0; }, pat);
    await page.keyboard.down('Space'); await page.waitForTimeout(900);
    const gathered = await state();
    await page.keyboard.up('Space');
    // watch it for three seconds: was it ever in the air?
    let air = false, highest = 0;
    for (let i = 0; i < 20; i++) { await page.waitForTimeout(150); const s = await state(); if (s.mode === 'air' || s.mode === 'launch') { air = air || s.mode === 'air'; highest = Math.max(highest, s.agl || 0); } }
    const ev = await eventsSince(seq), frames = await page.evaluate(() => window.__VAULT.frames);
    await page.evaluate(() => { window.__VAULT.pat = null; });
    const types = ev.map((e) => e.type), took = types.includes('takeoff');
    rows.push({ cadence: name, standingBefore: before.mode, gathered: gathered.crouch, events: ev.map((e) => `${e.type}${e.speed !== undefined ? ` at ${e.speed} m/s` : ''}`), seenInTheAir: air, highestAglM: Math.round(highest * 10) / 10, framesTold: frames });
    // (it stands 1.2 m over the rock on its limbs; a vault alone is a hop of two metres and more)
    ok(`${name}: Space held and let go, it vaults and leaves the ground`, types.includes('vault') && took && highest > (before.agl || 0) + 0.8, { events: rows.at(-1).events, stoodAtM: before.agl, highestAglM: rows.at(-1).highestAglM, framesTold: frames });
    // down again before the next (it comes down by itself; R takes it home)
    await page.waitForTimeout(600);
  }
  ok('no page error', errors.length === 0, errors);
  failed = checks.some((c) => !c.ok);
  writeFileSync(`${out}/result.json`, JSON.stringify({ build, verdict: failed ? `FAIL: ${checks.filter((c) => !c.ok).map((c) => c.name).join('; ')}` : `PASS: ${checks.length} checks`, checks, rows }, null, 1));
  console.log(`\n${failed ? 'FAIL' : 'PASS'}: ${checks.filter((c) => c.ok).length} of ${checks.length} checks\n${out}`);
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
