// bird-bay-player.mjs — the player that flies the monarch's route in the finished bay: off the lighthouse's rail,
// down to a flower, settle, off again, home to the rail. ONE rule, flown twice: by bird-bay.mjs in a real page, and by
// apps/tidewater-dolphin/test/arcade/bird/bay.ts with no page (the game's own air and flight on the island's terrain).
// Pure numbers: nothing here reads a page or a file.
//
// The player has what a player has: where the animal is and how it heads, its height over the ground, whether it is
// in the air, the wind's direction (the flag on the lighthouse; the read-out's Breeze row), and ordinary controls:
//   keys   A / D turn, W nose up, S nose down (held: the stoop), Space held wings working, Q wings drawn in (settle).
//          A turn or nose key is HELD for a large change and TAPPED for a small one, as a hand does: the player
//          says for how long (`turn.for`, `nose.for`, seconds), and whoever flies it lets the key go then
//   mouse  Mouse Aim laid on a bearing and a slope (counts, as a hand moves it: so much over so long), the left
//          button held for the wings, Space for the first beat off a perch, Q to settle
// It never asks for R, a warp or a debug move, and has no way to.
//
// How it flies a breeze it cannot beat in the open (2026-12-22; a monarch flaps at about 5 m/s, the bay's ordinary
// breeze is 7): as the animal does. Down out of it at once (S held: the stoop), low over the ground where the air is
// slow, to the flower from its sheltered side; home (in a calm: straight, to the place on the rail it lives on) by way of the tower's wind shadow: low to a place eight metres
// down the wind from it, then up the shadow into the wind (slowly over the ground, so exactly), up the wall with the
// nose at the rail, wings in when the rail is within reach. Blown out of the shadow, it goes down and round again.

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const r1 = (x) => Math.round(x * 10) / 10;

/** the game's own reach for settling (src/arcade/craft/bird/butterfly/flowers.ts; the offline test holds these to it) */
export const REACH = 1.1, AIM = 3.0, OVER = 0.8, DROP = 2.0;
/** radians of aim per mouse count at sensitivity 1 (core/aim.ts) */
export const AIM_RAD_PER_COUNT = 0.0022;
/** how fast the monarch turns with a turn key fully on, rad/s (butterfly/species.ts), and how its keys come on and go
 *  off, per second (Butterfly.keyRamp): what a tap of a given length turns it by */
export const YAW_RATE = 3.2, RAMP_ON = 8, RAMP_OFF = 12;
/** how long a turn key is held to turn it by `a` radians (a tap under an eighth of a second never comes fully on) */
export function tapFor(a) {
  const area = a / YAW_RATE, k = RAMP_ON / 2 + (RAMP_ON * RAMP_ON) / (2 * RAMP_OFF), full = 1 / RAMP_ON;
  return area < k * full * full ? Math.sqrt(area / k) : area - k * full * full + full;
}

/**
 * world   home {x,y,z,psi}; rail [{x,y,z}] (the eight places on the lighthouse's rail); axis {x,z} (the tower's);
 *         flowers [{x,y,z,plant,plantIndex}] (the perches there are now); wind {x,z} (the day's, at 10 m);
 *         ground(x, z) (the island's height; under 0 is sea); house {corners: [{x,z} x4], top} (the keeper's house
 *         from above and the height of its roof, if there is one: it is gone round, or flown over, never through)
 * opts    mouse (Mouse Aim, else keys); flower 'nearest' (the plant nearest the rail: the default), 'lee' (the plant
 *         nearest 40 m down the wind from the tower) or 'auto' (lee in a breeze over 5 m/s); sensitivity (the aim's);
 *         knows 'route' (the default: the way described above), 'nothing' (by keys: it flies straight at what it
 *         wants at that thing's own height, wings working, a couple of metres up when far off in a wind, and reads
 *         nothing: the steering rule of bird-route.mjs, 2026-12-20, which a breeze defeats) or 'screen' (a NEWCOMER, by keys: it knows the keys from
 *         the help sheet and what the picture and the read-out show, and nothing of the wind's direction or of where
 *         shelter is. It flies at the flower it can see; when the Breeze row says "stronger than you: slack low down
 *         and behind things" it comes down; it draws its wings in when the Flower or Rail row appears; and to get home
 *         it goes low round the lighthouse the way the breeze is carrying it (it can feel that: where it goes is not
 *         where its nose points), reading the Breeze figure, and climbs where the row says sheltered and the figure
 *         is small. `b` then also carries its speed over the ground (vx, vz) and what those rows say: breeze (m/s),
 *         sheltered, strong, reach)
 * Returns { F, which, breezy, railAt, marks, step(b, t) }.
 *   b     what is seen now: {x, y, z, psi, vy, agl, mode, on, aim: {yaw, pitch} | null} (a newcomer: and breeze,
 *         sheltered, strong, reach: 'flower' | 'rail' | null)
 *   step  → {phase, keys: [...held until the next look], turn: {key, for} | null, nose: {key, for} | null,
 *            mouse: [dx, dy] | null, button, done, fail}
 */
export function bayPlayer(world, opts = {}) {
  const { home: H, rail, axis: AX, flowers, wind, ground } = world;
  // ('guide': a newcomer in the game's DEFAULT interface, which draws no read-out. It has the keys, the picture, the one
  // line the monarch says (`b.hint`: how to settle; in a breeze stronger than it is, where the wind is from and to fly
  // low) and the one mark it puts up (`b.mark`: "Sheltered side", then "Rail", or "Lighthouse" from far off:
  // butterfly/guide.ts). Outbound it flies as 'screen' does, taking "stronger than you" and "to settle" from the line;
  // home, it flies at the mark and climbs when the mark is the rail. It knows nothing of the wind or the place.)
  const guided = opts.knows === 'guide';
  const byMouse = !!opts.mouse, sens = opts.sensitivity ?? 1, newcomer = opts.knows === 'screen' || guided, naive = opts.knows === 'nothing';
  const W = Math.hypot(wind.x, wind.z), wx = W > 1e-6 ? wind.x / W : 0, wz = W > 1e-6 ? wind.z / W : 1;
  const breezy = W > 5;
  const g0 = (x, z) => Math.max(ground(x, z), 0);
  const nearestTo = (x, z) => flowers.reduce((b, p) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(b.x - x, b.z - z) ? p : b));
  const which = opts.flower === 'lee' || (opts.flower === 'auto' && breezy) ? 'lee' : 'nearest';
  const F = which === 'lee' ? nearestTo(AX.x + wx * 40, AX.z + wz * 40) : nearestTo(H.x, H.z);
  // the place on the rail most in the tower's own lee: the one it comes home to
  const railAt = rail.reduce((best, q) => ((q.x - AX.x) * wx + (q.z - AX.z) * wz > (best.x - AX.x) * wx + (best.z - AX.z) * wz ? q : best));
  const marks = {}, felt = { x: 0, z: 0 };
  let phase = 'rest', t0 = null, tPhase = 0, tLast = null, mem = {}, done = false, fail = '', strays = 0, rounds = 0;
  const go = (p, t) => { marks[p] = r1(t - t0); phase = p; tPhase = t; mem = {}; };
  const bearing = (b, x, z) => Math.atan2(x - b.x, z - b.z);

  // ---- the keeper's house: seen, and gone round
  const HOUSE = world.house && world.house.corners && world.house.corners.length >= 3 ? world.house : null;
  const hc = HOUSE ? { x: HOUSE.corners.reduce((a, q) => a + q.x, 0) / HOUSE.corners.length, z: HOUSE.corners.reduce((a, q) => a + q.z, 0) / HOUSE.corners.length } : null;
  /** its outline pushed out by `m` metres (from its middle: near enough for a block) */
  const grown = (m) => HOUSE.corners.map((q) => { const dx = q.x - hc.x, dz = q.z - hc.z, n = Math.hypot(dx, dz) || 1; return { x: q.x + (dx / n) * m, z: q.z + (dz / n) * m }; });
  const wall = HOUSE ? grown(0.7) : null, wide = HOUSE ? grown(2.2) : null;
  const crosses = (ax, az, bx, bz, poly) => {
    const side = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const d1 = side(ax, az, bx, bz, p.x, p.z), d2 = side(ax, az, bx, bz, q.x, q.z), d3 = side(p.x, p.z, q.x, q.z, ax, az), d4 = side(p.x, p.z, q.x, q.z, bx, bz);
      if (d1 * d2 < 0 && d3 * d4 < 0) return true;
    }
    return false;
  };
  /** the place to fly at for P: P itself, or, with the house in the way and the monarch not over its roof, the corner
   *  of the house to go round (the one that makes the shorter way; never the corner that is against the tower) */
  // (the corner it has set out for is kept while it can still be seen and is not much the longer way: a player who has
  // chosen a way round goes round. Until 2026-12-25 the shorter of two nearly equal ways was chosen afresh at every
  // look: blown out over the house's far side in one offline flight, the aim was laid on one corner and then the other
  // five times a second and the monarch flew off between them)
  let going = null;
  const round = (b, P) => {
    if (!HOUSE || b.y > HOUSE.top + 0.8 || !crosses(b.x, b.z, P.x, P.z, wall)) { going = null; return P; }
    let best = null, kept = null;
    for (const c of wide) {
      if (Math.hypot(c.x - AX.x, c.z - AX.z) < 6.5) continue;                       // (against the tower: no way through)
      if (crosses(b.x, b.z, c.x, c.z, wall)) continue;                               // (not to be seen from here)
      const len = Math.hypot(c.x - b.x, c.z - b.z) + Math.hypot(P.x - c.x, P.z - c.z) + (crosses(c.x, c.z, P.x, P.z, wall) ? 8 : 0);
      if (!best || len < best.len) best = { c, len };
      if (c === going) kept = { c, len };
    }
    if (kept && best && kept.len < best.len + 4) best = kept;
    going = best ? best.c : null;
    return best ? { x: best.c.x, y: P.y, z: best.c.z } : P;
  };
  /** the height that is "low" where it is: under a metre over the ground here and the ground it is about to be over
   *  (a bank ahead is seen coming) */
  const lowAt = (b) => { const fx = Math.sin(b.psi), fz = Math.cos(b.psi); return Math.max(g0(b.x, b.z), g0(b.x + fx * 2, b.z + fz * 2), g0(b.x + fx * 4, b.z + fz * 4)) + 0.9; };
  /** where it is from the tower's axis: `along` the wind (+ = in its lee) and `across` it, m */
  const lane = (b) => ({ along: (b.x - AX.x) * wx + (b.z - AX.z) * wz, across: Math.abs(-(b.x - AX.x) * wz + (b.z - AX.z) * wx) });

  /** is P within its aim (beside it, over it, or flown at from under three metres)? Then: wings in */
  const within = (b, P) => {
    const dx = P.x - b.x, dz = P.z - b.z, dy = b.y - P.y, d = Math.hypot(dx, dz), d3 = Math.hypot(d, dy), fx = Math.sin(b.psi), fz = Math.cos(b.psi);
    return d3 < 0.85 * REACH || (d < 0.8 * OVER && dy > 0 && dy < 0.9 * DROP) || (d3 < 0.9 * AIM && (dx * fx + dz * fz) / Math.max(d3, 1e-3) > 0.866);
  };

  // ---- the hands
  /** keys: turn to a bearing. Half of what is wanted each look (what is seen is a moment old, and the turn already
   *  asked for is not in it yet): a hold while it is far round, taps as it comes on */
  const turnKey = (b, want, dead = 0.06) => { const e = wrap(want - b.psi); return Math.abs(e) < dead ? null : { key: e < 0 ? 'KeyD' : 'KeyA', for: tapFor(Math.abs(e) * 0.5) }; };
  /** keys: the nose for a height. Level inside the band (no nose key: Space held holds the height it has). Above it S:
   *  held well above (the stoop), tapped just above (a dip); never while the ground is within half a second of its
   *  fall. Below it W (a tap when just below). Never into the ground */
  const noseKey = (b, over, band) => {
    const sink = Math.max(-(b.vy || 0), 0), clear = Math.min(b.agl, b.y - (lowAt(b) - 0.9)); // (over the ground here, and over the ground coming)
    if (b.agl < 0.2) return { key: 'KeyW', for: 9 };
    if (over > band && clear > 0.9 + 0.5 * sink) return { key: 'KeyS', for: clamp(over * 0.14, 0.07, 9) };
    if (over < -band) return { key: 'KeyW', for: clamp(-over * 0.3, 0.1, 9) };
    return null;
  };
  /** keys to a point, keeping its height */
  const keysTo = (b, P, band = 0.5, straight = false) => ({ keys: ['Space'], turn: straight ? null : turnKey(b, bearing(b, P.x, P.z)), nose: noseKey(b, b.y - P.y, band) });
  /** the mouse: move the aim toward a bearing and a slope, most of the way in a quarter of a second */
  // (turning right round, a hand keeps turning the way it began. What is seen of the aim is a moment old, and the
  // shorter way to a bearing dead astern changes sides as the aim passes half-way: until 2026-12-25 a monarch that had
  // flown past the tower with its aim on the far side had its aim moved fifty degrees one way and then the other at
  // every look, and flew straight on, away from where the hand meant it to go)
  let turning = 0;
  const lay = (b, dtLook, yaw, pitch) => {
    const A = b.aim || { yaw: b.psi, pitch: 0 }, f = 1 - Math.exp(-dtLook / 0.25), k = AIM_RAD_PER_COUNT * sens;
    let e = wrap(yaw - A.yaw);
    if (Math.abs(e) > 2.2 && turning && Math.sign(e) !== turning) e += turning * 2 * Math.PI;
    turning = Math.abs(e) > 0.5 ? Math.sign(e) : Math.abs(e) < 0.3 ? 0 : turning;
    return [clamp((-e * f) / k, -400, 400), clamp((-(clamp(pitch, -1.1, 1.1) - A.pitch) * f) / k, -300, 300)];
  };
  /** the aim to a point, keeping its height: far off, the height first (well above it the aim goes steeply down: the
   *  stoop); close, the slope straight to it. The left button held: wings working */
  const aimTo = (b, dtLook, P, straight = false) => {
    const d = Math.hypot(P.x - b.x, P.z - b.z), dy = P.y - b.y;
    const slope = Math.atan2(dy, Math.max(d, 1.2)), hold = clamp(dy * 0.3, -1.0, 0.5);
    let pitch = d > 6 ? (dy < 0 ? Math.min(hold, slope) : Math.max(hold, slope)) : slope;
    if (b.agl < 0.25) pitch = Math.max(pitch, 0.35);
    else if (Math.min(b.agl, b.y - (lowAt(b) - 0.9)) < 0.9 + 0.5 * Math.max(-(b.vy || 0), 0)) pitch = Math.max(pitch, -0.15);
    return { keys: [], button: true, mouse: lay(b, dtLook, straight ? (b.aim ? b.aim.yaw : b.psi) : bearing(b, P.x, P.z), pitch) };
  };
  const to = (b, dtLook, P0, band, straight) => { const P = straight ? P0 : round(b, P0); return byMouse ? aimTo(b, dtLook, P, straight) : keysTo(b, P, band, straight); };
  /** wings in, nose at it */
  const settle = (b, dtLook, P) => (byMouse
    ? { keys: ['KeyQ'], button: false, mouse: lay(b, dtLook, bearing(b, P.x, P.z), Math.atan2(P.y - b.y, Math.max(Math.hypot(P.x - b.x, P.z - b.z), 0.6))) }
    : { keys: ['KeyQ'], turn: turnKey(b, bearing(b, P.x, P.z)) });

  /** the rule of 2026-12-20 (bird-route.mjs goTo, by keys): at the point, in its height's band; far off in a wind, a
   *  couple of metres over the ground; W and S by the look when out of the band */
  const straightAt = (b, P, m) => {
    const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), dy = b.y - P.y, ahead = d > 1e-3 ? (dx * Math.sin(b.psi) + dz * Math.cos(b.psi)) / d : 1;
    if (!m.away && d < 2.5 && ahead < 0.2) m.away = true; else if (m.away && (d > 4.5 || ahead > 0.8)) m.away = false;
    const low = !m.away && d > 15 && b.breeze > 2.2, over = low ? b.agl - 2.2 : dy;
    const want = b.agl < 0.8 && d > 4 ? 1 : over > (low ? 0.8 : 0.35) ? -1 : over < (low ? -0.7 : -0.15) ? 1 : 0;
    return { keys: ['Space'], turn: m.away ? null : turnKey(b, bearing(b, P.x, P.z), 0.15), nose: want > 0 ? { key: 'KeyW', for: 9 } : want < 0 ? { key: 'KeyS', for: 9 } : null };
  };

  function step(b, t) {
    if (t0 === null) { t0 = t; tPhase = t; }
    const dtLook = clamp(tLast === null ? 0.1 : t - tLast, 0.02, 0.5); tLast = t;
    let out = { keys: [] };
    const flying = b.mode === 'air';
    // (where the air is carrying it, as a player feels it: the part of its going that its nose does not explain)
    if (newcomer && flying && b.vx !== undefined) { const f = 1 - Math.exp(-dtLook / 2), V = b.airspeed || 0; felt.x += (b.vx - V * Math.sin(b.psi) - felt.x) * f; felt.z += (b.vz - V * Math.cos(b.psi) - felt.z) * f; }
    switch (phase) {
      case 'rest':
        // at rest on the rail: a moment, then one beat
        if (t - tPhase > 1.5) { out = { keys: ['Space'] }; go('lift', t); }
        break;
      case 'lift':
        // (a second with nothing asked: the lift-off is the animal's own; the rule of 12-20 waited two and a fifth)
        if (t - tPhase > (naive ? 2.2 : 1.0) && flying) go(naive ? 'flower' : 'down', t);
        else if (t - tPhase > 3) { fail = 'it did not lift off the rail'; done = true; }
        break;
      case 'down': {
        // off the rail. In a breeze: down out of it first, toward the flower's sheltered side. In a calm: straight at it
        const P = newcomer ? { x: F.x, y: b.strong ? Math.min(b.y, lowAt(b) + 0.6) : F.y + 0.3, z: F.z } : breezy ? { x: F.x + wx * 5, y: F.y + 1.0, z: F.z + wz * 5 } : { x: F.x, y: F.y + 0.3, z: F.z };
        out = to(b, dtLook, P);
        if (!flying) { if (b.mode === 'perched') { strays++; marks['stray@' + Math.round(t - t0)] = { on: b.on, phase }; out = { keys: ['Space'] }; } break; }
        if (b.y - F.y < 2.2 || Math.hypot(F.x - b.x, F.z - b.z) < 6 || t - tPhase > 60) go('flower', t);
        break;
      }
      case 'flower': {
        if (b.mode === 'perched') {
          if (b.on === 'flower') { marks.landed = { t: r1(t - t0), off: r1(Math.hypot(F.x - b.x, F.z - b.z)) }; go('on-flower', t); }
          else { strays++; marks['stray@' + Math.round(t - t0)] = { on: b.on, phase }; out = { keys: ['Space'] }; }
          break;
        }
        if (!flying) break;
        const dx = F.x - b.x, dz = F.z - b.z, d = Math.hypot(dx, dz), ahead = d > 1e-3 ? (dx * Math.sin(b.psi) + dz * Math.cos(b.psi)) / d : 1;
        if (newcomer ? b.reach === 'flower' : within(b, F)) { out = settle(b, dtLook, F); break; }
        if (naive) { out = straightAt(b, F, mem); if (t - tPhase > 240) { fail = 'the flower was not reached'; done = true; } break; }
        // having passed it (abeam or behind, and near): straight on until there is room, then round and at it again
        if (!mem.away && d < 2.5 && ahead < 0.2) mem.away = true; else if (mem.away && (d > 4.5 || ahead > 0.8)) mem.away = false;
        // far off: low (within a metre of the ground, or the flower's height if that is lower); near: the flower's height
        const gh = g0(b.x, b.z), want = d > 8 ? Math.min(F.y + 0.3, lowAt(b)) : F.y + 0.15;
        out = to(b, dtLook, { x: F.x, y: Math.max(want, gh + 0.45), z: F.z }, 0.3, !!mem.away);
        if (t - tPhase > 150) { fail = 'the flower was not reached'; done = true; }
        break;
      }
      case 'on-flower':
        // a few seconds on it, then a beat
        if (t - tPhase > 3) { out = { keys: ['Space'] }; go('lift2', t); }
        break;
      case 'lift2':
        // (in a calm the way home is the straight one, to the place it lives on: the wind shadow is for a breeze)
        if (t - tPhase > 0.6 && flying) go(guided ? 'marked' : newcomer ? 'seek' : naive || !breezy ? 'straight-home' : 'to-lee', t);
        else if (t - tPhase > 3) { fail = 'it did not fly again from the flower'; done = true; }
        break;
      case 'straight-home': {
        if (b.mode === 'perched') {
          if (b.on === 'lighthouse') { marks.home = { t: r1(t - t0) }; done = true; break; }
          strays++; marks['stray@' + Math.round(t - t0)] = { on: b.on, phase }; out = { keys: ['Space'] }; break;
        }
        if (!flying) break;
        if (within(b, H)) { out = settle(b, dtLook, H); break; }
        out = byMouse ? aimTo(b, dtLook, { x: H.x, y: H.y + 0.15, z: H.z }) : straightAt(b, H, mem);
        // (not home in forty seconds by the straight way, one who knows the route takes the sheltered one)
        if (!naive && t - tPhase > 40) { rounds++; go('to-lee', t); break; }
        if (t - tPhase > 300) { fail = 'the rail was not reached'; done = true; }
        break;
      }
      case 'seek': case 'orbit': case 'best': case 'climb': {
        // ---- a newcomer's way home, by what the read-out says
        if (b.mode === 'perched') {
          if (b.on === 'lighthouse') { marks.home = { t: r1(t - t0) }; done = true; break; }
          strays++; marks['stray@' + Math.round(t - t0)] = { on: b.on, phase }; out = { keys: ['Space'] }; break;
        }
        if (!flying) break;
        const off = Math.hypot(b.x - AX.x, b.z - AX.z), ang = Math.atan2(b.x - AX.x, b.z - AX.z), R = 6.5;
        const T = rail.reduce((best, q) => (Math.hypot(q.x - b.x, q.z - b.z) < Math.hypot(best.x - b.x, best.z - b.z) ? q : best));
        if (b.reach === 'rail') { out = settle(b, dtLook, T); break; }
        if (t - (marks.lift2 + t0) > 300) { fail = 'the rail was not reached'; done = true; break; }
        const on = (a) => ({ x: AX.x + Math.sin(a) * R, y: lowAt(b) + 0.4, z: AX.z + Math.cos(a) * R });
        if (phase === 'seek') {
          // to the lighthouse, low if the read-out says the breeze is stronger than it is
          out = to(b, dtLook, { x: AX.x, y: b.strong || b.agl < 3 ? lowAt(b) + 0.4 : b.y, z: AX.z }, 0.5);
          if (off < R + 2.5) { mem.keep = { from: ang, turned: 0, last: ang, best: null, dir: 0 }; const k = mem.keep; go('orbit', t); mem.keep = k; }
          break;
        }
        const k = mem.keep;
        if (phase === 'orbit') {
          // round it, low, the way the breeze carries it (in a calm, either way), reading the Breeze figure: slack air
          // close under the lighthouse for most of a second is the place to go up
          if (!k.dir) { const tx = Math.cos(ang), tz = -Math.sin(ang); k.dir = felt.x * tx + felt.z * tz >= 0 ? 1 : -1; }
          const step = wrap(ang - k.last); k.turned += step; k.last = ang;
          const slack = b.sheltered && b.breeze < 1.6 && off < R + 3 && b.agl < 4;
          k.slack = slack ? (k.slack || 0) + dtLook : 0;
          if (slack && (!k.best || b.breeze < k.best.breeze)) k.best = { ang, breeze: b.breeze };
          out = to(b, dtLook, on(ang + k.dir * 0.7), 0.5);
          if (k.slack > 0.7 && (Math.abs(k.turned) > 0.5 || W < 1)) { marks.found = { t: r1(t - t0), breeze: r1(b.breeze), bearingFromTowerDeg: Math.round(ang * 57.3), afterTurningDeg: Math.round(Math.abs(k.turned) * 57.3) }; k.best = { ang, breeze: b.breeze }; go('climb', t); mem.keep = k; }
          else if (t - tPhase > 45) { k.dir = -k.dir; tPhase = t; k.flips = (k.flips || 0) + 1; if (k.flips > 3) { fail = 'it found no slack air round the lighthouse'; done = true; } }
          break;
        }
        if (phase === 'best') {
          // back to where it found the slack air
          const P = on(k.best.ang), d = Math.hypot(P.x - b.x, P.z - b.z);
          out = to(b, dtLook, P, 0.5);
          if (d < 2.2) { go('climb', t); mem.keep = k; }
          else if (t - tPhase > 40) { go('orbit', t); mem.keep = { ...k, turned: 0, last: ang, best: null, dir: 0, slack: 0 }; }
          break;
        }
        // climb there, nose at the rail; out of the slack air (the row no longer says sheltered, or carried off): down and back
        const over = b.y - T.y;
        mem.out = !b.sheltered && b.breeze > 3 ? (mem.out || 0) + dtLook : 0;
        if (off > 12 || mem.out > 1.2) { rounds++; marks['blown-out@' + Math.round(t - t0)] = { off: r1(off), breeze: r1(b.breeze) }; go('best', t); mem.keep = k; break; }
        out = { keys: ['Space'], turn: turnKey(b, bearing(b, T.x, T.z)), nose: over < -0.6 ? { key: 'KeyW', for: 9 } : noseKey(b, over, 0.6) };
        break;
      }
      case 'marked': {
        // ---- a newcomer's way home by the mark alone (the game's default interface)
        if (b.mode === 'perched') {
          if (b.on === 'lighthouse') { marks.home = { t: r1(t - t0) }; done = true; break; }
          strays++; marks['stray@' + Math.round(t - t0)] = { on: b.on, phase }; out = { keys: ['Space'] }; break;
        }
        if (!flying) break;
        const T = rail.reduce((best, q) => (Math.hypot(q.x - b.x, q.z - b.z) < Math.hypot(best.x - b.x, best.z - b.z) ? q : best));
        if (b.reach === 'rail') { out = settle(b, dtLook, T); break; }
        if (t - (marks.lift2 + t0) > 300) { fail = 'the rail was not reached'; done = true; break; }
        const M = b.mark;
        if (M && mem.label !== M.label) { mem.label = M.label; marks[`mark:${M.label}@${Math.round(t - t0)}`] = { x: r1(M.x), y: r1(M.y), z: r1(M.z) }; if (M.label === 'Sheltered side' && mem.wasRail) rounds++; mem.wasRail = M.label === 'Rail'; }
        if (!M) {
          // nothing is marked (a calm, near home): straight at the lighthouse it can see, at the rail's height
          out = byMouse ? aimTo(b, dtLook, { x: H.x, y: H.y + 0.15, z: H.z }) : straightAt(b, H, mem);
        } else if (M.label === 'Rail') {
          // in the slack air: up, nose at the mark
          const over = b.y - M.y, d = Math.hypot(M.x - b.x, M.z - b.z), yaw = bearing(b, M.x, M.z);
          out = byMouse
            ? { keys: [], button: true, mouse: lay(b, dtLook, yaw, over < -0.7 ? (d < 2.6 ? Math.atan2(-over + 0.2, Math.max(d, 0.5)) : 0.03) : over > 0.9 ? -0.7 : Math.atan2(-over, Math.max(d, 0.6))) }
            : { keys: ['Space'], turn: turnKey(b, yaw), nose: over < -0.7 ? (d < 2.6 ? { key: 'KeyW', for: 9 } : null) : noseKey(b, over, 0.9) };
        } else {
          // at the mark: low on the way when it is the sheltered side or the line says the wind is the stronger
          const low = M.label === 'Sheltered side' || b.strong;
          out = to(b, dtLook, { x: M.x, y: low ? Math.max(Math.min(M.y, b.y), lowAt(b) - 0.4) : M.y, z: M.z }, 0.45);
        }
        break;
      }
      case 'to-lee': {
        if (b.mode === 'perched') {
          if (b.on === 'lighthouse') { marks.home = { t: r1(t - t0) }; done = true; break; }
          strays++; marks['stray@' + Math.round(t - t0)] = { on: b.on, phase }; out = { keys: ['Space'] }; break;
        }
        if (!flying) break;
        // home: low, to a place eight metres down the wind from the tower (in its wind shadow), to come up it from there
        const R = 8.0, px = AX.x + wx * R, pz = AX.z + wz * R, d = Math.hypot(px - b.x, pz - b.z), w = lane(b);
        out = to(b, dtLook, { x: px, y: lowAt(b), z: pz }, 0.45);
        if (d < 2.5 || (w.along > 4.5 && w.along < 11 && w.across < 1.8)) go('up', t);
        if (t - tPhase > 240) { fail = 'the tower was not reached'; done = true; }
        break;
      }
      case 'up': {
        if (b.mode === 'perched') {
          if (b.on === 'lighthouse') { marks.home = { t: r1(t - t0) }; done = true; break; }
          strays++; marks['stray@' + Math.round(t - t0)] = { on: b.on, phase }; out = { keys: ['Space'] }; break;
        }
        if (!flying) break;
        // up the wind shadow to the place on the rail most in the lee, nose at it: still far from the wall, low; nearer,
        // level and in; close under it, climbing up the wall; within reach, wings in. Blown out of the shadow (far off,
        // or well to one side of it): down and round again
        const T = railAt, dx = T.x - b.x, dz = T.z - b.z, d = Math.hypot(dx, dz), over = b.y - T.y, w = lane(b), off = Math.hypot(AX.x - b.x, AX.z - b.z);
        if (within(b, T)) { out = settle(b, dtLook, T); break; }
        if (off > 13 || (off > 6 && w.across > 4.5) || w.along < -3) { rounds++; marks['blown-out@' + Math.round(t - t0)] = { off: r1(off), across: r1(w.across), y: r1(b.y) }; go('to-lee', t); break; }
        const yaw = bearing(b, T.x, T.z);
        if (over < -0.7 && d > 5) out = to(b, dtLook, { x: T.x, y: lowAt(b), z: T.z }, 0.45);
        else if (byMouse) {
          const pitch = over < -0.7 ? (d < 2.6 ? Math.atan2(-over + 0.2, Math.max(d, 0.5)) : 0.03) : over > 0.9 ? -0.7 : Math.atan2(-over, Math.max(d, 0.6));
          out = { keys: [], button: true, mouse: lay(b, dtLook, yaw, pitch) };
        } else {
          out = { keys: ['Space'], turn: turnKey(b, yaw), nose: over < -0.7 ? (d < 2.6 ? { key: 'KeyW', for: 9 } : null) : noseKey(b, over, 0.9) };
        }
        if (t - tPhase > 180) { fail = 'the rail was not reached'; done = true; }
        break;
      }
    }
    return { phase, keys: out.keys || [], turn: out.turn || null, nose: out.nose || null, mouse: out.mouse || null, button: !!out.button, done, fail };
  }
  return { F, which, breezy, railAt, marks, step, get strays() { return strays; }, get rounds() { return rounds; } };
}
