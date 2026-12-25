// The Pteranodon: what is its own. The flying is the shared core's (core/flight.ts) on the
// definition in species.ts; here is how it stands, walks, vaults into the air, comes back to the
// ground or the sea, dips for a fish, and which of its clips shows when.
//
//   stand     on all fours, wings folded. It turns and walks a little. A squat and a fast stand
//             (or a beat of the arms, or Space) is the vault.
//   launch    the vault: a crouch, the push off the wings' own knuckles, the first stroke. It leaves
//             the ground at a speed set by the push. From a ledge that is flight; from flat ground
//             it needs its burst of beats at once, or it settles back a few metres on. It fails gently.
//   air       the shared core.
//   landing   slow, wings cambered (the flare), onto its feet, then down on all fours. Too fast and
//             it tumbles, picks itself up, and nothing is lost.
//   water     it can come down on the sea. It floats low, and it can leave with a push at a cost in
//             strength (water launch is modelled for small pterosaurs; for this one it is the game's
//             decision). It does not get its strength back as quickly afloat as ashore.
//
// The vault's speed and angle are INVENTED: nobody has published the kinematics of a pterosaur's
// launch (Habib 2008 argues that it was quadrupedal from the strength of the bones, and gives no
// speeds). The species record says so.

import type { CraftContext, CraftHelp } from '../../../kernel/craft';
import { flightStep, trimOf, wingOf } from '../core/flight';
import { G0, clamp, smooth, wrapPi, type Intent, type Species } from '../core/types';
import type { CamSpec } from '../shared/camera';
import type { CourseKind, CourseLaw } from '../shared/course';
import type { RestState } from '../shared/events';
import { FlyingAnimal, type AnimalHost, type Home, type Model } from '../shared/FlyingAnimal';
import { keyFor } from '../shared/settings';
import { PTERANODON, SCALE } from './species';

/** timings inside the model's own launch clip (seconds of clip), read off stills of it in the engine */
export const LAUNCH = {
  /** where the clip is held while the player is crouched (it gathers itself from 0.5 to 1.0 s) */
  crouchAt: 0.85,
  /** the frame the hands leave the ground (the forelimbs are at full stretch at 1.25 s; by 1.5 the wings are opening) */
  pushAt: 1.32,
  /** by here the clip is flying (two a second from 1.5 s on): hand over to the flap and glide clips */
  flyAt: 2.3,
  /** seconds from the player's push to leaving the ground */
  windUp: 0.25,
};
/**
 * The vault's clock, one frame on: still gathering, the frame of the push, or flying. The push is given ONCE, on the
 * first frame at or past the wind-up, and that is remembered, not worked out.
 * (Until 2026-12-20 it was worked out: "the push is this frame if the clock less this frame's time is under the
 * wind-up". Fifteen frames of a sixtieth of a second add up to a hair UNDER a quarter of a second in floating point,
 * the sixteenth less its own time comes to a quarter exactly, and the push was never given: at a steady 60 frames a
 * second the Pteranodon gathered itself, did not leave the ground, and dropped back onto its feet. Frames of 16.7,
 * 16.7 and 16.6 ms did the same. Found in a page on a quiet moment of the box; uneven frames had hidden it.)
 */
export function vaultClock(c: { t: number; pushed: boolean }, dt: number): 'gathering' | 'push' | 'flying' {
  c.t += dt;
  if (c.t < LAUNCH.windUp) return 'gathering';
  if (!c.pushed) { c.pushed = true; return 'push'; }
  return 'flying';
}
/** in the landing clip (the launch reversed): the reach for the ground, the touch, and standing folded */
export const LANDING = { reachAt: 2.85, touchAt: 3.05, end: 4.5 };

const DEG = Math.PI / 180;

/** the speed it flies at with the wing spread and fully cambered just short of its stall, m/s (8.5): what a landing is judged against */
export function flareSpeed(sp: Species = PTERANODON): number {
  const slow = wingOf(sp, 1, 1);
  return Math.sqrt((2 * sp.massKg * G0) / (1.2 * slow.area * slow.clMax));
}
/** over the ground no faster than this, and sinking no faster than `CLEAN_SINK`, it lands on its feet; else it tumbles */
export const CLEAN_OVER_FLARE = 1.35, CLEAN_SINK = 2.6;
/** does a touch at `vh` m/s over the ground, sinking `sink` m/s, land it on its feet? */
export function landsClean(vh: number, sink: number, sp: Species = PTERANODON): boolean {
  return vh < CLEAN_OVER_FLARE * flareSpeed(sp) && sink < CLEAN_SINK;
}
/** flaring, over the ground faster than this share of its flare speed (10.2 m/s), its player is told to raise the nose */
export const SLOW_OVER_FLARE = 1.2;
/** …once it has been sinking faster than `APPROACH_SINK` m/s under that height for this long, s */
export const APPROACH_AFTER_S = 1.2, APPROACH_SINK = 0.5;
/** below this height over the ground or the sea, coming down, its player is told about the flare, m */
export const APPROACH_M = 14;

/** how it flies a course held for the player (courseLaw below) */
export const COURSE: { climb: CourseLaw; descend: CourseLaw } = {
  climb: { nose: null, beat: true, seconds: 10, reserveToBegin: 0.25, reserveToStop: 0.125 },
  descend: { nose: -0.6, beat: false, seconds: 30, floorM: 8 },
};

export class PteranodonCraft extends FlyingAnimal {
  boardText = 'Fly as the Pteranodon';
  leaveText = 'Leave the Pteranodon';
  private crouch = 0;
  private launchT = 0;
  /** the vault's clock (vaultClock) */
  private launch = { t: 0, pushed: false };
  private launchPower = 0;
  private landT = 0;
  private landClean = true;
  private waterT = 0;
  private walk = 0;
  private wingAct = 0;
  private biteT = 1e9;
  private dipCool = 0;
  /** metres from the soles to the body joint the model is held by, standing; clip facts */
  private readonly footY: number;
  private readonly beatPeriod = 0.5;
  private beatTop = 0;

  constructor(id: string, model: Model, host: AnimalHost, home: Home) {
    super(id, 'Pteranodon', PTERANODON, model, host, home, 0x97e2a);
    this.homeRadius = 30;
    // the model is held by its shoulder girdle: that joint is where "the animal" is, in every clip
    model.anchor = model.node('notarium_40');
    // how high that joint stands above the soles (from the stand clip's first frame)
    model.layer('stand').weight = 1;
    model.tick(0);
    this.footY = (model.nodeLocal(model.anchor)[1] - model.bounds(2).min[1]) * model.scale;
    this.beatTop = this.findBeatTop();
    for (const n of ['stand', 'walk', 'launch', 'flap', 'glide', 'landing', 'bite']) model.layer(n).weight = 0;
    model.layer('stand').weight = 1;
    this.toHome();
  }

  /** where in the flap clip's first beat the wing is highest (so that a beat begins with its downstroke) */
  private findBeatTop(): number {
    const m = this.model, tip = m.node('wing_phalanx_4.L_12');
    if (tip < 0 || !m.has('flap')) return 0;
    const l = m.layer('flap'), st = m.layer('stand');
    const keep = st.weight; st.weight = 0; l.weight = 1; l.auto = false;
    let best = 0, bestY = -1e9;
    for (let i = 0; i < 24; i++) {
      l.time = (i / 24) * this.beatPeriod; m.tick(0);
      const y = m.nodeLocal(tip)[1] - m.nodeLocal(m.anchor)[1];
      if (y > bestY) { bestY = y; best = i / 24; }
    }
    l.weight = 0; st.weight = keep;
    return best;
  }

  protected atHome(): void {
    if (!this.model) return; // (the base constructor calls this before the model's facts are read)
    this.mode = this.aboard ? 'stand' : 'home';
    this.crouch = 0; this.walk = 0; this.wingAct = 0; this.biteT = 1e9; this.launchT = 0;
    this.standAt(this.home.x, this.home.z, this.home.psi);
  }

  private standAt(x: number, z: number, psi: number): void {
    const g = Math.max(this.ground(x, z), this.seaH);
    this.s.x = x; this.s.z = z; this.s.y = g + (this.footY || 1); this.s.psi = psi;
    this.s.vx = this.s.vy = this.s.vz = 0; this.s.bank = 0; this.s.theta = 0;
  }

  enter(ctx: CraftContext): void {
    super.enter(ctx);
    if (this.mode === 'home') this.mode = 'stand';
  }

  leave(ctx: CraftContext): void { super.leave(ctx); }

  grounded(): boolean { return this.mode === 'stand' || this.mode === 'home' || this.mode === 'water'; }
  protected keyBeatHz(): number { return 1.5; }

  /**
   * A course held for the player (shared/course.ts). CLIMB is its beat key held: deep strokes, flat out, the nose left
   * to the player. It is dear, as its own beats are: ten seconds of it is a little under a third of its strength, it
   * is refused on less than a quarter and it stops with an eighth still in hand (what a go-around needs). DESCEND is
   * its nose-down key held at six tenths, wings still: faster, and sinking nearly three metres a second; it has arrived
   * eight metres over the ground or the sea and lets go there (it cannot hold a height by beating): its nose comes up
   * by itself, the speed it gathered carries it level, and the player flares, beats, or lets it glide on.
   */
  protected courseLaw(kind: CourseKind): CourseLaw {
    return kind === 'climb' ? COURSE.climb : COURSE.descend;
  }
  protected groundSpeed(): number { return this.walk * 0.9; }

  protected restState(): RestState | null {
    return this.mode === 'stand' || this.mode === 'home' ? 'standing' : this.mode === 'water' ? 'afloat' : null;
  }

  protected idle(dt: number): void {
    // nobody aboard: it stands where it lives; its strength comes back
    this.s.reserve = Math.min(1, this.s.reserve + dt / this.species.beat.recoverS);
    this.wingAct += (0 - this.wingAct) * (1 - Math.exp(-dt / 0.3));
  }

  // ------------------------------------------------------------------ one frame aboard

  protected step(dt: number, _ctx: CraftContext, it: Intent): void {
    const s = this.s, sp = this.species;
    this.dipCool -= dt;
    switch (this.mode) {
      case 'home':
      case 'stand': {
        // turn where it stands; walk a little (never into the sea)
        s.psi = wrapPi(s.psi - it.turn * 0.8 * dt);
        const fwd = it.source === 'body' ? clamp(-it.pitch * 1.4, 0, 1) : it.pitch > 0 ? 1 : 0; // lean forward, or W
        this.walk += ((it.crouch > 0.15 ? 0 : fwd) - this.walk) * (1 - Math.exp(-dt / 0.25));
        if (this.walk > 0.02) {
          const nx = s.x + Math.sin(s.psi) * this.walk * 0.9 * dt, nz = s.z + Math.cos(s.psi) * this.walk * 0.9 * dt;
          const g = this.ground(nx, nz);
          if (g > this.seaH + 0.15 && Math.abs(g - this.ground(s.x, s.z)) < 0.5) { s.x = nx; s.z = nz; } else this.walk = 0;
        }
        s.y = Math.max(this.ground(s.x, s.z), this.seaH) + this.footY;
        this.crouch += (it.crouch - this.crouch) * (1 - Math.exp(-dt / 0.12));
        s.reserve = Math.min(1, s.reserve + dt / sp.beat.recoverS);
        if (it.vault > 0) this.vault(it.vault, 'ground');
        break;
      }
      case 'water': {
        this.waterT += dt;
        // it lies on the sea, low, and goes where the wind takes it, slowly
        const w = this.airNow;
        s.x += w.x * 0.03 * dt; s.z += w.z * 0.03 * dt;
        s.y = this.seaH + 0.22 * SCALE;
        s.psi = wrapPi(s.psi - it.turn * 0.5 * dt);
        s.reserve = Math.min(1, s.reserve + (0.5 * dt) / sp.beat.recoverS);
        this.crouch += (it.crouch - this.crouch) * (1 - Math.exp(-dt / 0.12));
        if (this.ground(s.x, s.z) > this.seaH - 0.3) { this.mode = 'stand'; this.on = 'ground'; } // washed ashore
        else if (it.vault > 0 && this.waterT > 1.2) {
          if (s.reserve >= 0.4) { s.reserve -= 0.25; this.vault(it.vault * 0.85, 'water'); }
          // (without the strength for it nothing happens: the hint says it is getting its strength back)
        }
        break;
      }
      case 'launch': {
        const due = vaultClock(this.launch, dt);
        this.launchT = this.launch.t;
        if (due === 'gathering') break; // still on the surface
        if (due === 'push') {
          // the push: it leaves the surface along its heading, up at about forty degrees
          const v = 6.4 + 3.4 * this.launchPower, up = 40 * DEG;
          s.vx = Math.sin(s.psi) * v * Math.cos(up); s.vz = Math.cos(s.psi) * v * Math.cos(up); s.vy = v * Math.sin(up);
          s.theta = 0.3; s.open = 0.5; s.camber = 0.6;
          // the vault's own first strokes (the clip shows them): the wings work at the push's strength
          s.beatsLeft = 2; s.beatStrength = clamp(0.5 + 0.5 * this.launchPower, 0, 1); s.phase = 0;
          this.emit('bird:takeoff', { species: sp.id, craft: this.id, from: this.on });
          this.on = 'air';
        }
        this.fly(dt, it);
        if (this.launchT > LAUNCH.windUp + (LAUNCH.flyAt - LAUNCH.pushAt)) this.mode = 'air';
        break;
      }
      case 'air': this.fly(dt, it); break;
      case 'landing': {
        // run out and fold: a second and a bit from the touch to standing
        this.landT += dt;
        const k = Math.exp(-dt / (this.landClean ? 0.35 : 0.6));
        s.vx *= k; s.vz *= k; s.vy = 0;
        const nx = s.x + s.vx * dt, nz = s.z + s.vz * dt;
        if (this.ground(nx, nz) > this.seaH + 0.1) { s.x = nx; s.z = nz; }
        s.y = Math.max(this.ground(s.x, s.z), this.seaH) + this.footY;
        s.bank *= k; s.theta *= k;
        if (this.landT > (this.landClean ? LANDING.end - LANDING.touchAt : 2.6)) { this.mode = 'stand'; this.crouch = 0; this.walk = 0; }
        break;
      }
      default: this.mode = 'stand';
    }
  }

  private vault(power: number, from: 'ground' | 'water'): void {
    this.mode = 'launch'; this.launchT = 0; this.launch.t = 0; this.launch.pushed = false; this.launchPower = clamp(power, 0, 1);
    this.model.restart('launch').time = LAUNCH.pushAt - LAUNCH.windUp;
    this.emit('bird:vault', { species: this.species.id, craft: this.id, power: Math.round(this.launchPower * 100) / 100, from });
  }

  /** how long it has been coming down under APPROACH_M without a wingbeat (approachLine) */
  private approachT = 0;

  private fly(dt: number, it: Intent): void {
    const s = this.s, sp = this.species;
    flightStep(sp, s, it, this.airNow, dt, this.rand);
    const surf = this.surface(s.x, s.z), h = s.y - surf.h;
    this.approachT = this.mode === 'air' && h < APPROACH_M && s.vy < -APPROACH_SINK && s.beatsLeft <= 0 ? this.approachT + dt : s.vy > 0 || h >= APPROACH_M || s.beatsLeft > 0 ? 0 : this.approachT;
    // ---- the dip: skimming low over the sea, the head goes down to the surface for a fish
    if (surf.water && h < 1.5 * SCALE && h > 0.45 * SCALE && this.dipCool <= 0 && s.vy < 0.5) {
      this.dipCool = 5; this.biteT = 0; this.model.restart('bite');
      this.emit('bird:dip', { species: sp.id, craft: this.id, speed: Math.round(s.airspeed * 10) / 10 });
    }
    // ---- the surface
    const feet = 0.75 * this.footY;
    if (h <= feet && s.vy <= 0.2) {
      const vh = Math.hypot(s.vx, s.vz), sinkNow = -s.vy;
      const clean = landsClean(vh, sinkNow, sp);
      if (surf.water) {
        this.mode = 'water'; this.waterT = 0; this.on = 'water';
        s.vx *= 0.2; s.vz *= 0.2; s.vy = 0; s.y = this.seaH + 0.22 * SCALE; s.bank = 0; s.theta = 0; s.beatsLeft = 0;
        this.emit('bird:land', { species: sp.id, craft: this.id, on: 'water', clean, speed: Math.round(Math.hypot(vh, sinkNow) * 10) / 10 });
      } else {
        this.mode = 'landing'; this.landT = 0; this.landClean = clean; this.on = 'ground';
        s.y = surf.h + this.footY; s.vy = 0; s.beatsLeft = 0;
        // the landing clip from the touch: onto its feet and down on all fours (a tumble plays it slowly: it picks itself up)
        const l = this.model.restart('landing'); l.time = LANDING.touchAt; l.speed = clean ? 1 : (LANDING.end - LANDING.touchAt) / 2.6;
        this.emit('bird:land', { species: sp.id, craft: this.id, on: 'ground', clean, speed: Math.round(Math.hypot(vh, sinkNow) * 10) / 10 });
      }
    }
  }

  // ------------------------------------------------------------------ drawing

  protected animate(dt: number): void {
    const m = this.model, s = this.s, d = this.draw;
    const want: Record<string, number> = {};
    let tau = 0.25;
    d.x = s.x; d.y = s.y; d.z = s.z; d.psi = s.psi; d.theta = 0; d.bank = 0;
    const flying = this.mode === 'air' || (this.mode === 'launch' && this.launchT >= LAUNCH.windUp);
    if (this.mode === 'home' || this.mode === 'stand') {
      // standing; the crouch is the launch clip held where the animal is gathered; a walk when it walks
      const c = smooth(0.1, 0.7, this.crouch);
      if (c > 0.01) { const l = m.layer('launch'); l.auto = false; l.time = LAUNCH.crouchAt * c; }
      want.launch = c; want.walk = (1 - c) * smooth(0.05, 0.6, this.walk); want.stand = 1 - want.launch - want.walk;
      tau = 0.15;
    } else if (this.mode === 'water') {
      want.stand = 1; // low in the water: the body awash, the folded wings and the legs under
    } else if (this.mode === 'launch' && !flying) {
      m.layer('launch').auto = true; want.launch = 1; tau = 0.06;
    } else if (this.mode === 'landing') {
      m.layer('landing').auto = true; want.landing = 1; tau = 0.12;
    } else {
      // in the air: the flap clip shows as much as the wings are working; the glide clip the rest
      const beating = s.beatsLeft > 0;
      this.wingAct += ((beating ? 1 : 0) - this.wingAct) * (1 - Math.exp(-dt / (beating ? 0.1 : 0.35)));
      const fl = m.layer('flap');
      fl.auto = false; fl.time = ((this.beatTop + s.phase) % 1) * this.beatPeriod;
      let launch = 0;
      if (this.mode === 'launch') { m.layer('launch').auto = true; launch = 1 - smooth(LAUNCH.windUp + 0.35, LAUNCH.windUp + (LAUNCH.flyAt - LAUNCH.pushAt), this.launchT); }
      // the bite, over the top of whatever the wings are doing
      let bite = 0;
      if (this.biteT < 1e8) { this.biteT += dt; const T = m.clipDuration('bite'); bite = this.biteT < T ? Math.sin(Math.PI * clamp(this.biteT / T, 0, 1)) * 0.85 : 0; if (this.biteT >= T) this.biteT = 1e9; }
      // the flare: the landing clip held where it reaches for the ground (wings raised and cupped, feet down), by how far the wing is cambered
      const flare = 0.85 * smooth(0.1, 0.9, s.camber) * (1 - launch) * (1 - bite) * (1 - this.wingAct);
      if (flare > 0.01) { const fl2 = m.layer('landing'); fl2.auto = false; fl2.time = LANDING.reachAt; }
      want.landing = flare;
      want.launch = launch * (1 - bite);
      want.bite = bite;
      want.flap = (1 - launch) * (1 - bite) * this.wingAct;
      want.glide = (1 - launch) * (1 - bite) * (1 - this.wingAct) - flare;
      d.theta = s.theta; d.bank = s.bank;
      tau = 0.12;
    }
    m.blend(want, dt, tau);
  }

  camSpec(): CamSpec {
    const span = this.species.spanM, far = this.settings.view === 1;
    if (this.mode === 'air' || this.mode === 'launch' || this.mode === 'landing') {
      const dist = (far ? 2.6 : 1.5) * span;
      return { dist, height: 0.26 * dist, lookAhead: 0.8 * dist, lookUp: 0.4, yawLag: 0.9, posLag: 0.22, bobLag: 0.06, clear: 0.9, clearSea: 0.6, fov: 60, near: 0.1 };
    }
    // on the ground or the water: nearer, a little to one side of astern is not needed; it turns slowly
    const dist = (far ? 2.0 : 1.25) * span;
    return { dist, height: 0.4 * dist, lookAhead: 2, lookUp: 0.9, yawLag: 0.7, posLag: 0.3, bobLag: 0.1, clear: 0.9, clearSea: 0.6, fov: 60, near: 0.1 };
  }

  // ------------------------------------------------------------------ words

  help(): CraftHelp {
    return { title: 'Your body, as a Pteranodon', lines: [
      { move: 'Squat, then stand fast', does: 'The vault: it pushes off all fours into the air. A beat of the arms does it too.' },
      { move: 'Arms held wide', does: 'Soar. It rises in warm air over the land and where the wind meets a slope.' },
      { move: 'Beat your arms', does: 'A few deep strokes to climb. They are dear: it tires, and cannot hold height by flapping.' },
      { move: 'Lean sideways (or tilt your arms)', does: 'Bank. It turns wide and answers late.' },
      { move: 'Lean back / forward', does: 'Slower, nose up / faster, nose down.' },
      { move: 'Arms wide and high, held', does: 'The flare: cambered wings, slow, for landing on its feet.' },
      { move: 'Arms down', does: 'Wings swept back: faster, and it sinks.' },
      { move: 'Both arms straight up, held, at rest', does: 'Leave it.' },
      { move: 'Mouse (click the picture)', does: 'Mouse Aim: point where to go. The view follows your hand and it banks round to it, wide and slow. The left button beats. Esc lets the pointer go.' },
      { move: 'Keys', does: 'Space vault / beat · A D turn · W S nose up / down · Shift flare · Q sweep the wings · V view · hold C to look round · hold X to look back · R home · Backspace leave' },
    ] };
  }

  status(): string {
    const s = this.s;
    switch (this.mode) {
      case 'home': case 'stand': return this.walk > 0.1 ? 'walking' : this.crouch > 0.3 ? 'gathered' : 'standing';
      case 'launch': return 'vaulting';
      case 'landing': return this.landClean ? 'landed' : 'tumbled';
      case 'water': return 'on the water';
      default: return s.stalled ? 'stalled' : s.beatsLeft > 0 ? 'beating' : this.airNow.thermal > 0.4 ? 'circling in warm air' : this.airNow.ridge > 0.4 ? 'on the slope\'s lift' : 'soaring';
    }
  }

  hint(): { key: string; text: string } | null {
    // In the air nothing is said, except on the way down to a landing (F035, 2026-12-25): under fourteen metres and
    // sinking, how to flare; flaring, whether it will land on its feet as it is going, and that a beat goes round again.
    // (The flare was in the help sheet and nowhere else: a first landing was a tumble.) Never over the fleet's own line
    if (this.mode === 'air' && !this.leaving) return this.approachLine();
    // otherwise only how to begin, and only while it is at rest
    if (this.mode === 'stand') return { key: '␣', text: this.intent.source === 'body' ? 'Squat and stand fast to vault into the air' : 'Hold Space and let go to vault into the air' };
    if (this.mode === 'water') return this.s.reserve < 0.4 ? { key: '…', text: 'Afloat: it is getting its strength back' } : { key: '␣', text: 'A push will lift it off the water' };
    return null;
  }

  /** the line for a landing: nothing above APPROACH_M, nothing while it climbs or beats its way up, and nothing for a
   *  soarer that is merely low (along a slope, skimming the sea for a fish): only once it has been coming DOWN, under
   *  that height, for a second and more, or is flaring */
  private approachLine(): { key: string; text: string } | null {
    const s = this.s, h = this.agl();
    if (h > APPROACH_M || s.beatsLeft > 0) return null;
    if (s.camber < 0.35 && this.approachT < APPROACH_AFTER_S) return null;
    const body = this.intent.source === 'body';
    if (s.camber < 0.35) return { key: body ? '↑' : keyFor(this.settings, 'flare') || 'Shift', text: body ? 'Arms wide and high to flare for landing' : `Hold ${keyFor(this.settings, 'flare') || 'Shift'} to flare for landing` };
    const vh = Math.hypot(s.vx, s.vz), beat = body ? 'beat your arms' : keyFor(this.settings, 'beat') || 'Space', up = body ? 'lean back' : `hold ${keyFor(this.settings, 'noseUp') || 'W'}`;
    if (!landsClean(vh, -s.vy, this.species)) return { key: '!', text: `Too fast to land on its feet: ${up}, or ${beat} to go round again` };
    // (a flare with the nose left where it was arrives a hair inside what a clean landing allows: say so while there is height to use)
    if (vh > SLOW_OVER_FLARE * flareSpeed(this.species)) return { key: '↑', text: `Flaring: ${up} to slow it` };
    return { key: '✓', text: 'Flaring: it will land on its feet' };
  }

  readout(): string[][] {
    const s = this.s, a = this.airNow, rise = a.ridge + a.thermal;
    if (this.mode !== 'air' && this.mode !== 'launch') return [['Strength', `${Math.round(s.reserve * 100)} %`]];
    return [
      ['Height', `${Math.round(this.asl())} m`],
      ['Airspeed', `${s.airspeed.toFixed(1)} m/s`],
      ['Climb', `${s.climb >= 0 ? '+' : '−'}${Math.abs(s.climb).toFixed(1)} m/s`],
      ['Air', rise > 0.3 ? `rising ${rise.toFixed(1)}` : rise < -0.3 ? `sinking ${(-rise).toFixed(1)}` : 'still'],
      ['Strength', `${Math.round(s.reserve * 100)} %`],
    ];
  }

  telemetry(): Record<string, unknown> {
    const tr = trimOf(this.species, wingOf(this.species, this.s.open, this.s.camber));
    // for a policy steering to rising air: the best plume at its height, as a place and a distance (a player has the feel of the air)
    const p = this.mode === 'air' ? this.air.plumeNear(this.s.x, this.s.y, this.s.z) : null;
    return {
      ...this.state(), crouch: Math.round(this.crouch * 100) / 100, launchT: Math.round(this.launchT * 100) / 100, trimV: Math.round(tr.v * 10) / 10, wingAct: Math.round(this.wingAct * 100) / 100, walk: Math.round(this.walk * 100) / 100,
      lift: p ? { x: Math.round(p.x), z: Math.round(p.z), up: Math.round(p.up * 10) / 10, d: Math.round(p.d) } : null,
    };
  }
}
