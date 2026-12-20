// bird-keys.mjs — the flying animals flown by KEYBOARD ONLY, start to finish, in a real page: real
// key events, the game's own state read back, nothing set from outside once the flight begins.
// (05 Bird. The body's flights are the bird-*.mjs policies run by play.mjs; a policy there presses
// no keys, so the keyboard needs a driver of its own. Takes a play slot like every game run.)
//
//   node tools/playtest/policies/bird-keys.mjs <pteranodon|butterfly> [out dir] [url] [flags]
//
// What it flies:
//   pteranodon   choose it (?animal), vault off its ledge, climb on a burst of beats, glide, turn both
//                ways, find rising air and circle up in it, cross to the beach, flare and land on its
//                feet, walk, vault again from flat ground, come down on the sea, leave the water, leave it.
//   butterfly    choose it, open its wings on its flower, lift off, fly in bursts and glides, change
//                heading, go to another flower and settle on it, lift off, come down on the ground,
//                close its wings, leave it.
// It fails (exit 1) if a step does not happen, and writes result.json, events.json and stills.
import { mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { launch } from '../lib/browser.mjs';
import { installMirror, mirrorFresh } from './fly-mirror.mjs';

const who = process.argv[2] ?? 'pteranodon';
const out = process.argv[3] ?? `.local/bird-keys-${who}`;
const base = process.argv[4] ?? process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5305';
const flags = process.argv[5] ?? '';
// (never over what an earlier run left: evidence is not written over)
if (existsSync(out) && readdirSync(out).length) { console.error(`${out} is not empty: not written over`); process.exit(2); }
mkdirSync(out, { recursive: true });

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
const checks = [], events = [], log = [], track = [];
const ok = (name, cond, detail = null) => { checks.push({ name, ok: !!cond, detail }); console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail !== null ? ' — ' + JSON.stringify(detail) : ''}`); return !!cond; };

const { browser, context } = await launch({ label: `bird-keys ${who} (05, keyboard)` });
let failed = false;
try {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${base}/?noAudio&noCamera&noSave&birdDebug&animal=${who}${flags ? '&' + flags : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(1200);
  if (process.env.FLY_MIRROR) await page.evaluate(installMirror, { fps: 30 });
  const shot = async (name) => { if (process.env.FLY_MIRROR) await page.evaluate(mirrorFresh); await page.screenshot({ path: `${out}/${String(shots++).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 86 }); };
  let shots = 0;

  // ---- the game's state, as a player could see it, and the bus events since last asked
  let lastSeq = 0;
  const read = async () => {
    const st = await page.evaluate((since) => {
      const A = window.__ARCADE, s = A.state(['bird', 'craft', 'mode', 'prompt', 'hud']);
      const ev = A.kernel.bus.recent(64).filter((e) => e.seq > since && (/^bird:|^craft:|^event:/.test(e.type) || e.type === 'glide' || e.type === 'flap' || e.type === 'mode:change'));
      return { bird: s.bird, craft: s.craft, mode: s.mode, prompt: s.prompt, cue: s.hud && s.hud.cue, number: s.hud && s.hud.number, toast: s.hud && s.hud.toast, card: s.hud && s.hud.card, ev };
    }, lastSeq);
    for (const e of st.ev) { lastSeq = Math.max(lastSeq, e.seq); events.push({ t: r2(e.t), type: e.type, ...e.data }); }
    return st;
  };
  const seen = (type, pred = () => true) => events.some((e) => e.type === type && pred(e));

  // ---- keys: the set held now; fly(seconds, fn) asks fn ten times a second which keys to hold
  const held = new Set();
  const hold = async (want) => {
    for (const k of [...held]) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
    for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
  };
  const tap = async (k, ms = 60) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
  const fly = async (seconds, fn, label = '') => {
    const t0 = Date.now(); let st = await read(), n = 0;
    for (;;) {
      const t = (Date.now() - t0) / 1000;
      const r = fn(st, t) || {};
      // (the flight as it was flown, for reading afterwards: track.json)
      if (label && st.bird) track.push([label, r2(t), st.bird.x, st.bird.y, st.bird.z, st.bird.agl, st.bird.airspeed, st.bird.vx, st.bird.vz, st.bird.climb, st.bird.psi, st.bird.wind, st.bird.vigor, (r.keys || []).map((k) => k.replace(/^Key/, '')).join('')]);
      await hold(new Set(r.keys || []));
      if (r.tap) await tap(r.tap);
      if (r.done || t >= seconds) { if (label) log.push({ label, seconds: r1(t), done: !!r.done, bird: st.bird && { mode: st.bird.mode, asl: st.bird.asl, agl: st.bird.agl, airspeed: st.bird.airspeed, reserve: st.bird.reserve, x: st.bird.x, z: st.bird.z } }); await hold(new Set()); return { st, t, done: !!r.done }; }
      await page.waitForTimeout(90);
      st = await read();
      if (++n % 50 === 0 && label) console.log(`     ${label} ${r1(t)} s: ${st.bird ? `${st.bird.mode} asl ${st.bird.asl} agl ${st.bird.agl} v ${st.bird.airspeed} res ${st.bird.reserve}` : st.mode}`);
    }
  };
  // steer: which of A / D to hold to bring the heading to `want` (a right turn lowers the heading)
  const steer = (psi, want, dead = 0.12) => { const e = wrap(want - psi); return e < -dead ? ['KeyD'] : e > dead ? ['KeyA'] : []; };
  const bearing = (b, x, z) => Math.atan2(x - b.x, z - b.z);

  let st = await read();
  ok(`chosen with ?animal=${who}: the player is the animal at once`, st.mode === 'arcade' && st.bird && st.bird.species === who && st.craft && st.craft.id === who, st.bird && { mode: st.bird.mode, on: st.bird.on });
  const world = await page.evaluate((who) => {
    const B = window.__BIRD, c = B.animals.find((a) => a.id === who), g = (x, z) => window.__app.terrainData.heightAt(x, z);
    const th = (B.thermals() || []).map((t) => ({ x: t.x, z: t.z, r: t.radius, w: t.strength, top: t.top }));
    // a place to land: open sand near the head of the home beach (above the wash, well below the grass)
    let beach = null;
    for (let z = -20; z > -90 && !beach; z -= 2) for (const x of [-40, -70, -20, -100, 10]) { const h = g(x, z); if (h > 1.0 && h < 2.2 && Math.abs(g(x + 6, z) - h) < 0.6 && Math.abs(g(x, z - 6) - h) < 1.2) { beach = { x, z, y: h }; break; } }
    return { home: c.home, thermals: th, beach, perches: c.perches ? c.perches.all.map((p) => ({ x: p.x, y: p.y, z: p.z, plant: p.plant, plantIndex: p.plantIndex })) : null, wind: window.__ARCADE.fleet.ctx.wind, size: window.__app.terrainData.size, hour: window.__app.settings.timeOfDay };
  }, who);
  writeFileSync(`${out}/world.json`, JSON.stringify(world, null, 1));
  console.log(`   world ${world.size} m · hour ${world.hour} · wind ${r1(world.wind.x)}, ${r1(world.wind.z)} m/s · home ${r1(world.home.x)}, ${r1(world.home.y)}, ${r1(world.home.z)} · ${world.thermals.length} thermals · beach ${JSON.stringify(world.beach)}`);
  await shot('chosen');

  if (who === 'pteranodon') {
    // ------------------------------------------------------------------ the vault
    ok('it stands where it lives, and the prompt says how to begin', st.bird.mode === 'stand' && st.prompt && /vault/i.test(st.prompt.text), st.prompt && st.prompt.text);
    await hold(new Set(['Space'])); await page.waitForTimeout(650); st = await read();
    ok('Space held: it gathers itself', st.craft.crouch > 0.5, st.craft.crouch);
    await shot('gathered');
    await hold(new Set());
    let r = await fly(4, (s) => ({ done: s.bird.mode === 'air' }), 'vault');
    ok('Space let go: it vaults into the air', r.done && seen('bird:vault') && seen('bird:takeoff'), { mode: r.st.bird.mode, after: r1(r.t) });
    await shot('airborne');
    const h0 = r.st.bird.asl;
    // ------------------------------------------------------------------ a burst of beats: it climbs (out over the water as it left,
    // then toward the rising air: `craft.lift` is where the best of it is at this height, which a player has by feel)
    const upwind = Math.atan2(-world.wind.x, -world.wind.z);
    const toLift = (s, dead = 0.12) => steer(s.bird.psi, s.craft.lift ? bearing(s.bird, s.craft.lift.x, s.craft.lift.z) : upwind, dead);
    const inPlume = (s) => s.bird.thermal > 0.5 && s.bird.rising > 1.2 && s.bird.agl > 45;
    ok('there is warm ground to make rising air', world.thermals.length > 0, world.thermals.length);
    r = await fly(40, (s, t) => ({ keys: ['Space', ...(t < 12 ? [] : toLift(s, 0.2))], done: (t > 14 && inPlume(s)) || s.bird.reserve < 0.3 || s.bird.mode !== 'air' }), 'beating');
    ok('Space held: it beats its wings and climbs', r.st.bird.asl > h0 + 20 && seen('bird:beat', (e) => e.by === 'keyboard'), { from: h0, to: r.st.bird.asl, reserve: r.st.bird.reserve });
    ok('beating is dear: its strength is spent', r.st.bird.reserve < 0.75, r.st.bird.reserve);
    ok('keyboard beats are not counted as the body\'s (no `flap` event)', !seen('flap'));
    await shot('after-the-climb');
    // ------------------------------------------------------------------ rising air: go to it, circle in it wings still, gain height
    r = await fly(120, (s) => {
      const b = s.bird, keys = toLift(s);
      if (b.agl < 40 && b.reserve > 0.05) keys.push('Space');
      return { keys, done: inPlume(s) || b.mode !== 'air' };
    }, 'to the rising air');
    ok('it reaches the rising air', r.st.bird.mode === 'air' && r.done, { thermal: r.st.bird.thermal, asl: r.st.bird.asl, rising: r.st.bird.rising, lift: r.st.craft.lift });
    const hIn = r.st.bird.asl; let best = hIn, risingT = 0;
    await shot('entering-the-thermal');
    // a steady circle at about 25 degrees of bank (a key is all or nothing: held until it is banked, let go until it is not);
    // when the core is slipping away, back toward where it is at this height (a plume slants with the wind)
    r = await fly(200, (s) => {
      const b = s.bird, L = s.craft.lift;
      best = Math.max(best, b.asl); if (b.rising > 0.6) risingT += 0.1;
      const keys = L && (b.thermal < 0.45 || L.d > 45) ? steer(b.psi, bearing(b, L.x, L.z), 0.35) : b.bank < 0.42 ? ['KeyD'] : [];
      if (b.airspeed > 12.3) keys.push('KeyW');
      if (b.agl < 35 && b.reserve > 0.05) keys.push('Space');
      return { keys, done: b.mode !== 'air' || b.asl > hIn + 90 };
    }, 'circling');
    ok('circling in it, wings still, it gains height: 40 m or more', best > hIn + 40 && r.st.bird.mode === 'air', { from: hIn, to: r1(best), seconds: r1(r.t) });
    ok('entering rising air was published', seen('bird:air', (e) => e.kind === 'thermal'));
    await shot('top-of-the-climb');
    // ------------------------------------------------------------------ a glide, and turns both ways
    r = await fly(5, () => ({}), 'glide');
    ok('left alone it glides: 10 to 14 m/s, sinking 0.5 to 2 m/s through its air', r.st.bird.gliding && r.st.bird.airspeed > 10 && r.st.bird.airspeed < 14 && r.st.bird.sink > 0.4 && r.st.bird.sink < 2.2 && seen('glide'), { v: r.st.bird.airspeed, sink: r.st.bird.sink });
    let turned = 0, last = r.st.bird.psi;
    r = await fly(6, (s) => { turned += wrap(s.bird.psi - last); last = s.bird.psi; return { keys: ['KeyD'] }; }, 'turn right');
    ok('D: it banks and turns to the right, wide and slow', turned < -1.3 && turned > -4.2 && r.st.bird.bank > 0.4, { turnedDeg: Math.round(turned * 57.3), bankDeg: Math.round(r.st.bird.bank * 57.3) });
    await shot('banked-right');
    turned = 0; last = r.st.bird.psi;
    r = await fly(6, (s) => { turned += wrap(s.bird.psi - last); last = s.bird.psi; return { keys: ['KeyA'] }; }, 'turn left');
    ok('A: to the left', turned > 0.9, { turnedDeg: Math.round(turned * 57.3) });
    // ------------------------------------------------------------------ nose up and down: slower and faster; wings swept
    await fly(2, () => ({}));
    r = await fly(5, () => ({ keys: ['KeyW'] }), 'nose up');
    const slow = r.st.bird.airspeed;
    ok('W lifts the nose: it slows to about 10 m/s and does not stall', slow < 11 && !r.st.bird.stalled, slow);
    r = await fly(2.5, () => ({ keys: ['KeyS'] }), 'nose down');
    ok('S lowers it and it quickens', r.st.bird.airspeed > slow + 2, { slow, fast: r.st.bird.airspeed });
    r = await fly(2.5, () => ({ keys: ['KeyQ'] }), 'wings swept');
    ok('Q sweeps the wings back', r.st.bird.open < 0.4, r.st.bird.open);
    await fly(2, () => ({}));
    // ------------------------------------------------------------------ the crossing, and the landing on the beach
    const T = world.beach;
    ok('there is open sand to land on', !!T, T);
    if (T) {
      // out over the bay first (so as to come in to the beach over the water, into whatever the wind is), then in
      const gate = { x: T.x, z: T.z + 170 };
      r = await fly(240, (s) => {
        const b = s.bird, d = Math.hypot(gate.x - b.x, gate.z - b.z);
        // (at the gate it must be low enough for the run in: 22 m or under. Arriving higher, it goes round over the
        // gate with its wings swept until it is. On 2026-12-20 it came off a 150 m climb, was let through the gate
        // at 34 m, dived to the sand at 15 m/s and touched at 12.8: the driver's approach, not the animal's flare)
        if (d < 70 && b.asl > 22) return { keys: ['KeyD', 'KeyQ'], done: b.mode !== 'air' };
        const keys = steer(b.psi, bearing(b, gate.x, gate.z));
        // lose height on the way: nose down and wings swept while far too high
        if (b.asl > 30 + d * 0.1) keys.push('KeyS', 'KeyQ');
        else if (b.asl < 14 && b.reserve > 0.1) keys.push('Space');
        return { keys, done: (d < 45 && b.asl <= 22) || b.mode !== 'air' };
      }, 'the crossing');
      ok('it crosses the water to the bay', r.st.bird.mode === 'air', { asl: r.st.bird.asl, x: r.st.bird.x, z: r.st.bird.z });
      await shot('over-the-bay');
      let flared = false;
      r = await fly(120, (s) => {
        const b = s.bird, d = Math.hypot(T.x - b.x, T.z - b.z);
        if (b.mode !== 'air') return { done: true };
        const keys = steer(b.psi, bearing(b, T.x, T.z), 0.08);
        const want = Math.min(40, 1.2 + d * 0.11); // a slope down to the sand
        // (the flare is for the sand: low over the water and still far out, it beats back up to the slope. On 2026-12-20
        // it flared at three metres over the bay a hundred metres out and came down, cleanly and at 9.4 m/s, in the sea)
        if (d < 40 || (b.agl < 3.2 && d < 60)) { keys.push('ShiftLeft'); flared = true; if (b.agl < 2.2) keys.push('KeyW'); else if (b.agl > want + 2) keys.push('KeyS'); }
        else if (b.agl < Math.max(want - 1.5, 4.5)) { if (b.reserve > 0.05) keys.push('Space'); keys.push('KeyW'); }
        else if (b.agl > want + 4) keys.push('KeyS', 'KeyQ');
        return { keys };
      }, 'the approach');
      st = await read();
      await page.waitForTimeout(400); await shot('touchdown');
      const land = events.filter((e) => e.type === 'bird:land').at(-1);
      ok('it comes down on land, slowly, on its feet (a clean landing)', !!land && land.on === 'ground' && land.clean === true, land);
      ok('the flare was used: wings cambered at the touch', flared && land && land.speed < 12, land && land.speed);
      r = await fly(5, (s) => ({ done: s.bird.mode === 'stand' }), 'standing up');
      ok('and stands, folded, on all fours', r.done, r.st.bird.mode);
      await shot('standing-on-the-beach');
      // ---------------------------------------------------------------- a walk, and a vault from flat ground
      const p0 = { x: r.st.bird.x, z: r.st.bird.z };
      r = await fly(3, () => ({ keys: ['KeyW'] }), 'walking');
      ok('W on the ground: it walks', Math.hypot(r.st.bird.x - p0.x, r.st.bird.z - p0.z) > 1.2, r2(Math.hypot(r.st.bird.x - p0.x, r.st.bird.z - p0.z)));
      // face the sea (down the beach) and wait for strength
      r = await fly(8, (s) => { const k = steer(s.bird.psi, 0, 0.1); return { keys: k, done: k.length === 0 }; }, 'turning to the sea');
      r = await fly(60, (s) => ({ done: s.bird.reserve > 0.7 }), 'getting its strength back');
      await hold(new Set(['Space'])); await page.waitForTimeout(650); await hold(new Set());
      r = await fly(3, (s) => ({ done: s.bird.mode === 'air' }), 'vault from the beach');
      const yb = r.st.bird.asl;
      r = await fly(9, () => ({ keys: ['Space'] }), 'climbing off the beach');
      ok('from flat ground a vault and a burst of beats is enough to fly', r.st.bird.mode === 'air' && r.st.bird.asl > yb + 8, { from: yb, to: r.st.bird.asl });
      await shot('off-the-beach');
    }
    // ------------------------------------------------------------------ the sea: a dip, then down onto it, and off again
    r = await fly(90, (s) => {
      const b = s.bird;
      if (b.mode !== 'air') return { done: true };
      // out over deep water, then down to skim
      const keys = steer(b.psi, 0, 0.15);
      if (b.z < 60) { if (b.asl < 8 && b.reserve > 0.1) keys.push('Space'); return { keys }; }
      if (b.asl > 6) keys.push('KeyS'); else if (b.asl > 2.2) { /* let it sink */ } else keys.push('ShiftLeft');
      return { keys };
    }, 'down to the sea');
    st = await read();
    ok('low over the sea it dips its head to the surface', seen('bird:dip'));
    const wl = events.filter((e) => e.type === 'bird:land' && e.on === 'water').at(-1);
    ok('it can come down on the sea', st.bird.mode === 'water' && !!wl, wl);
    await page.waitForTimeout(600); await shot('on-the-water');
    r = await fly(70, (s) => ({ done: s.bird.reserve >= 0.5 }), 'afloat');
    await hold(new Set(['Space'])); await page.waitForTimeout(500); await hold(new Set());
    r = await fly(4, (s) => ({ done: s.bird.mode === 'air' }), 'off the water');
    ok('and leave it again with a push, at a cost in strength', r.done && seen('bird:vault', (e) => e.from === 'water'), { mode: r.st.bird.mode, reserve: r.st.bird.reserve });
    r = await fly(6, () => ({ keys: ['Space'] }));
    await shot('off-the-water');
  } else {
    // ------------------------------------------------------------------ on its flower
    ok('it sits on a flower where it lives, wings closed', st.bird.mode === 'perched' && st.bird.on === 'flower' && st.craft.wingsOpen < 0.2, { on: st.bird.on, plant: st.bird.plant });
    let r = await fly(3, () => ({ keys: ['ShiftLeft'] }), 'wings open');
    ok('Shift: it opens its wings to the sun (basking)', r.st.craft.wingsOpen > 0.8 && seen('bird:rest', (e) => e.state === 'basking'), r.st.craft.wingsOpen);
    await shot('basking');
    await fly(1.5, () => ({}));
    // ------------------------------------------------------------------ away
    await tap('Space', 80);
    r = await fly(2, (s) => ({ done: s.bird.mode === 'air' }), 'lifting off');
    ok('Space: it lifts off the flower', r.done && seen('bird:takeoff', (e) => e.from === 'flower'), r.st.bird.mode);
    await shot('lifted-off');
    let vmax = 0, ymin = 1e9, ymax = -1e9;
    r = await fly(1.4, (s) => { vmax = Math.max(vmax, s.bird.airspeed); ymin = Math.min(ymin, s.bird.y); ymax = Math.max(ymax, s.bird.y); return { keys: ['Space', 'KeyW'] }; }, 'bursts, nose up');
    ok('Space and W: bursts of beats, and it climbs', r.st.bird.beating && ymax > ymin + 0.4, { climbed: r2(ymax - ymin) });
    r = await fly(2.5, (s) => { vmax = Math.max(vmax, s.bird.airspeed); return { keys: ['Space'] }; }, 'bursts');
    ok('Space held: burst after burst; it flies at a few metres a second', vmax > 2 && vmax < 8, { vmax });
    ok('its wings beat at the insect\'s rate, not the key\'s', Math.abs(r.st.bird.beatHz - 9.8) < 0.3, r.st.bird.beatHz);
    r = await fly(1.2, () => ({}), 'glide');
    ok('let go: it glides, wings open, sinking', r.st.bird.gliding && r.st.bird.climb < 0, { v: r.st.bird.airspeed, climb: r.st.bird.climb });
    await shot('gliding');
    let turned = 0, last = r.st.bird.psi;
    r = await fly(1.2, (s) => { turned += wrap(s.bird.psi - last); last = s.bird.psi; return { keys: ['Space', 'KeyD'] }; }, 'turn');
    ok('D with the wings beating: a new heading at once (over 150° in a little over a second)', turned < -2.6, Math.round(turned * 57.3));
    // ------------------------------------------------------------------ to another flower
    st = await read();
    // (another plant's flower, the nearest to where it lives: a butterfly's world is a few metres)
    const others = world.perches.filter((p) => Math.hypot(p.x - world.home.x, p.z - world.home.z) > 2.5).map((p) => ({ ...p, d: Math.hypot(p.x - world.home.x, p.z - world.home.z) })).sort((a, b) => a.d - b.d);
    const F = others[0];
    ok('there is another flower to go to', !!F, F && { plant: F.plant, d: r1(F.d), y: r1(F.y) });
    // to a point by the keys (the rule test/arcade/bird/_keys.ts flies offline, kept the same by hand): steer at it; hold its
    // own height (nose down when above it, up when below, wings working); within its aim (beside the flower, over it, or
    // flying at it from under three metres: what the read-out's Flower row shows) draw the wings in, and the animal does
    // the rest; having passed it, straight on until there is room, then round and at it again; far off and making no way
    // against the wind, low over the ground. `aim`: is P a flower to settle on (else a place to fly to)
    const goTo = (P, aim) => { const mem = {}; return (s) => {
      const b = s.bird;
      if (b.mode !== 'air') return { done: true };
      const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), dy = b.y - P.y, d3 = Math.hypot(d, dy);
      const fx = Math.sin(b.psi), fz = Math.cos(b.psi), e = wrap(Math.atan2(dx, dz) - b.psi);
      const toward = d > 1e-3 ? (dx * fx + dz * fz) / d : 1;
      const turn = e < -0.15 ? ['KeyD'] : e > 0.15 ? ['KeyA'] : [];
      if (aim && (d3 < 0.93 || (d < 0.64 && dy > 0 && dy < 1.8) || (d3 < 2.7 && (dx * fx + dz * fz) / Math.max(d3, 1e-3) > 0.866))) return { keys: [...turn, 'KeyQ'] };
      if (b.agl < 0.12) return { keys: [...turn, 'KeyW', 'Space'] };
      if (!mem.away && d < 2.5 && toward < 0.2) mem.away = true; else if (mem.away && (d > 4.5 || toward > 0.8)) mem.away = false;
      const keys = mem.away ? [] : turn;
      const closing = d > 1e-3 ? (b.vx * dx + b.vz * dz) / d : 0;
      let pitch = 0;
      if (!mem.away && closing < 1 && d > 6 && Math.abs(e) < 0.5) pitch = b.agl > 0.9 ? -1 : b.agl < 0.4 ? 1 : 0;
      else pitch = dy > 0.35 ? -1 : dy < -0.15 ? 1 : 0;
      if (pitch > 0) keys.push('KeyW'); else if (pitch < 0) keys.push('KeyS');
      keys.push('Space');
      return { keys };
    }; };
    if (F) {
      r = await fly(90, goTo(F, true), 'to the flower');
      const tookS = r.t;
      r = await fly(4, (s) => ({ done: s.bird.mode === 'perched' }), 'settling');
      r.t = tookS;
      const land = events.filter((e) => e.type === 'bird:land').at(-1);
      ok('Q near a flower: it goes to it and settles, feet first', r.done && !!land && land.on === 'flower', land);
      st = await read();
      // (the plant it flew at: a heliconia has several bracts, and it takes the one most nearly ahead)
      const sat = world.perches.map((p) => ({ p, d: Math.hypot(p.x - st.bird.x, p.y - st.bird.y, p.z - st.bird.z) })).sort((a, b) => a.d - b.d)[0];
      ok('it sits on the plant it aimed at, wings closed (feeding)', st.bird.on === 'flower' && sat && sat.d < 0.2 && sat.p.plant === F.plant && sat.p.plantIndex === F.plantIndex && seen('bird:rest', (e) => e.state === 'feeding'), { plant: st.bird.plant, off: r2(Math.hypot(st.bird.x - F.x, st.bird.z - F.z)), after: r1(r.t) });
      await page.waitForTimeout(500); await shot('on-the-flower');
    }
    // ------------------------------------------------------------------ away again, and down onto the ground
    await page.waitForTimeout(600);
    await tap('Space', 80);
    r = await fly(2, (s) => ({ done: s.bird.mode === 'air' }));
    const G = { x: (st.bird.x + world.home.x) / 2 + 1.5, z: (st.bird.z + world.home.z) / 2 + 1.5 };
    const Gp = await page.evaluate(([x, z]) => ({ x, y: window.__app.terrainData.heightAt(x, z) + 0.05, z }), [G.x, G.z]);
    const toGround = goTo({ x: Gp.x, y: Gp.y + 0.25, z: Gp.z }, false);
    r = await fly(60, (s) => {
      const b = s.bird;
      if (b.mode !== 'air') return { done: true };
      const d = Math.hypot(Gp.x - b.x, Gp.z - b.z);
      // low over the ground near the place: wings in, and it comes down on it
      if (d < 6 && b.agl < 0.5) return { keys: ['KeyQ'] };
      return toGround(s);
    }, 'down to the ground');
    r = await fly(4, (s) => ({ done: s.bird.mode === 'perched' }));
    const gl = events.filter((e) => e.type === 'bird:land').at(-1);
    ok('low over the ground, Q: it comes down on the ground and closes its wings (resting)', r.done && !!gl && gl.on === 'ground' && seen('bird:rest', (e) => e.state === 'resting'), gl);
    await page.waitForTimeout(400); await shot('on-the-ground');
  }

  // ------------------------------------------------------------------ nothing was asked, and leaving
  st = await read();
  const asked = events.filter((e) => /^event:|^craft:refuse/.test(e.type));
  ok('in all of it nothing was asked of the player: no event began, no card, no cue, no number', asked.length === 0 && (!st.card || st.card === 'none' || st.card.kind === undefined) && !(st.cue && st.cue.text) && !(st.number && Object.keys(st.number).length), { asked: asked.length, cue: st.cue, number: st.number });
  await tap('Backspace', 80);
  await page.waitForTimeout(700);
  st = await read();
  ok('Backspace: the player is the dolphin again, the animal back where it lives', st.mode === 'dolphin' && !st.bird, st.mode);
  await shot('left');
  if (errors.length) console.log('page errors:', [...new Set(errors)].slice(0, 6));
  ok('no page error', errors.length === 0, errors.slice(0, 3));
} catch (e) {
  failed = true; console.log('STOPPED:', String(e && e.stack ? e.stack : e).slice(0, 600));
} finally {
  await browser.close().catch(() => {});
}
const bad = checks.filter((c) => !c.ok);
const verdict = failed ? 'STOPPED by an error' : bad.length ? `FAIL: ${bad.map((c) => c.name).join('; ')}` : `PASS: ${checks.length} checks`;
writeFileSync(`${out}/result.json`, JSON.stringify({ who, flags, verdict, checks, log }, null, 1));
writeFileSync(`${out}/events.json`, JSON.stringify(events, null, 1));
writeFileSync(`${out}/track.json`, JSON.stringify({ columns: ['phase', 't', 'x', 'y', 'z', 'agl', 'airspeed', 'vx', 'vz', 'climb', 'psi', 'wind', 'vigor', 'keys'], rows: track }));
console.log(`\n${verdict}\n${out}`);
process.exit(failed || bad.length ? 1 : 0);
