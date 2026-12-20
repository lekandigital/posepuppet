// Music in layers that follow the body.
//
//   bed      always there: a slow pad with no beat of its own
//   ripple   enters at surge tier 1   ┐ rhythmic: one clock, started ON the player's next kick
//   swell    enters at tier 2         │ when they come in from silence, so the kick sound (which
//   surge    enters at tier 3         ┘ the player makes) sits on the music's beat
//   events   while an event of the outing is in hand (a pulse underneath)
//   peak     the day's biggest event
//   glide    the way home: the bed's calmer sister, no pulse
//   ending   once, at outing:end: a phrase that slopes down
//
// All loops are the same length at 130 beats a minute (./make/music.py) and play at
// (tempo ÷ 130), where the tempo is a simple multiple of the player's own comfortable cadence
// inside 120 to 140 (mix.tempoFor). The top layer thins as the surge decays. Rowing's run tiers
// and the wing beats of a flying animal drive the same layers. Under an engine, and in free
// flight (an animal chosen just to fly, nothing accepted), the music is the bed alone and quiet.
//
// Nothing here is matched to heart rate: the tempo is the rhythm the game wants from the body.

import { clamp, dB, follow } from '../acoustics';
import { Loop } from '../graph/core';
import { MIX, MUSIC_BPM, MUSIC_FREE_FLIGHT_DB, MUSIC_UNDER_ENGINE_DB, QUIETER, tempoFor } from '../mix';
import { num, str, type Data, type Deps, type Part } from '../driver';

type Stem = 'bed' | 'ripple' | 'swell' | 'surge' | 'events' | 'peak' | 'glide';
const RHYTHMIC: Stem[] = ['ripple', 'swell', 'surge', 'events', 'peak'];
const LEVEL: Record<Stem, number> = { bed: MIX.bed, ripple: MIX.ripple, swell: MIX.swell, surge: MIX.surge, events: MIX.phase, peak: MIX.phase + 1, glide: MIX.bed };

type Phase = 'free' | 'warm' | 'event' | 'peak' | 'rest' | 'glide' | 'ended';

export class Music implements Part {
  groups = ['music'];
  private loops = new Map<Stem, Loop>();
  private gain: Record<Stem, number> = { bed: 0, ripple: 0, swell: 0, surge: 0, events: 0, peak: 0, glide: 0 };
  private tier = 0;
  private phase: Phase = 'free';
  private peakNext = false;
  private cadence = 1.2;
  private tempo = tempoFor(1.2);
  private rate = 1;
  private nudge = 0;
  private started = false;
  private lastKick = -99;
  private kickGap = 0;
  private beats = 0;
  private rhythmicIdle = 99;
  private body: 'swim' | 'row' | 'bird' | 'fly' | 'other' = 'swim';
  private accepted = false;
  private wing = 0;
  private endedFor = 0;
  private trim = 0;

  constructor(private d: Deps) {}

  private make(stem: Stem): Loop | null {
    const id = `music.${stem}`;
    if (!this.d.bank.has(id)) return null;
    const l = new Loop(this.d.core, this.d.bank, id, this.d.core.bus.music, LEVEL[stem]);
    l.rateNow(this.rate);
    this.loops.set(stem, l);
    return l;
  }

  onEvent(type: string, e: Data): void {
    const ctx = this.d.core.ctx;
    switch (type) {
      case 'body:calibrated': {
        const k = (e.summary as Data | undefined)?.kick as Data | undefined;
        const c = num(k, 'cadence', 0);
        if (c > 0) this.setCadence(c);
        break;
      }
      case 'kick': case 'stroke': case 'bird:beat': {
        if (type === 'bird:beat') { this.wing = clamp(this.wing + 0.34, 0, 1.4); if (this.body !== 'bird') break; }
        const t = ctx.currentTime;
        const gap = t - this.lastKick;
        this.lastKick = t;
        if (gap > 0.25 && gap < 3) {
          this.kickGap = this.kickGap > 0 ? this.kickGap + (gap - this.kickGap) * 0.3 : gap;
          // the rhythmic layers are sounding: lean the grid a few cents toward where the player's movements fall
          if (this.rhythmicIdle <= 0) {
            const per = (60 / (this.rate * MUSIC_BPM)) * this.tempo.ratio; // seconds to a movement at the tempo now playing
            const ph = ((this.beats / this.tempo.ratio) % 1 + 1) % 1, err = ph > 0.5 ? ph - 1 : ph;
            if (Math.abs(gap - per) < 0.15 * per) this.nudge = clamp(-err * 0.03, -0.006, 0.006);
          }
        }
        if (type === 'stroke') { const r = num(e, 'rate', 0); if (r > 0) this.setCadence(r > 4 ? r / 60 : r); }
        break;
      }
      case 'surge:tier': this.tier = clamp(Math.round(num(e, 'tier', 0)), 0, 3); break;
      case 'row:run': this.tier = clamp(Math.round(num(e, 'tier', 0)), 0, 3); break;
      case 'craft:board': { const k = str(e, 'kind'); this.body = k === 'row' ? 'row' : k === 'fly' ? 'fly' : k === 'bird' ? 'bird' : 'other'; this.tier = 0; this.kickGap = 0; break; }
      case 'craft:leave': this.body = 'swim'; this.tier = 0; this.kickGap = 0; this.setCadence(this.cadence); break;
      case 'outing:start': this.phase = str(e, 'length') === 'free' ? 'free' : 'warm'; this.endedFor = 0; break;
      case 'outing:segment': {
        const n = str(e, 'name');
        this.phase = n === 'event' ? (this.peakNext ? 'peak' : 'event') : n === 'glide' ? 'glide' : n === 'warm' || n === 'skill' ? 'warm' : 'rest';
        this.peakNext = false;
        break;
      }
      case 'outing:peak': this.phase = 'peak'; this.peakNext = false; break;
      case 'outing:glide': this.phase = 'glide'; break;
      case 'event:accept': this.accepted = true; if (this.phase === 'free' || this.phase === 'rest' || this.phase === 'warm') this.phase = 'event'; break;
      case 'event:end': this.accepted = false; if (this.phase === 'event' || this.phase === 'peak') this.phase = 'rest'; break;
      case 'outing:end':
        if (this.phase !== 'ended') {
          this.phase = 'ended'; this.endedFor = 0; this.tier = 0;
          this.d.play('music.ending', { lufs: MIX.bed + 3, dest: this.d.core.bus.music, cat: 'progress', attack: 0.6 });
        }
        break;
    }
  }

  private setCadence(perSecond: number): void {
    this.cadence = clamp(perSecond, 0.3, 3);
    this.tempo = tempoFor(this.cadence);
  }

  frame(dt: number): void {
    const d = this.d, ctx = d.core.ctx;
    if (!this.started) {
      if (!d.bank.ready('music')) return;
      this.started = true;
      const when = ctx.currentTime + 0.05;
      for (const s of ['bed', 'glide'] as Stem[]) this.make(s)?.start(when);
    }
    // ---- tempo: toward the player's own, slowly (a change of tempo is a change of pitch here)
    this.nudge = follow(this.nudge, 0, dt, 1.5);
    this.rate = follow(this.rate, this.tempo.bpm / MUSIC_BPM, dt, 2.5);
    const r = this.rate * (1 + this.nudge);
    for (const l of this.loops.values()) l.rate(r, 0.3);
    this.beats += dt * r * (MUSIC_BPM / 60);
    this.wing = follow(this.wing, 0, dt, 4);

    // ---- what the moment asks for
    const tier = this.body === 'bird' ? (this.wing > 0.9 ? 1 : 0) : this.body === 'fly' ? 0 : this.tier;
    const ev = this.phase === 'event' || this.phase === 'peak';
    const want: Record<Stem, number> = {
      bed: this.phase === 'glide' ? 0.35 : this.phase === 'ended' ? 0 : 1,
      glide: this.phase === 'glide' ? 1 : 0,
      ripple: tier >= 1 ? 1 : 0, swell: tier >= 2 ? 1 : 0, surge: tier >= 3 ? 1 : 0,
      events: ev ? 1 : 0, peak: this.phase === 'peak' ? 1 : 0,
    };
    if (this.phase === 'ended') {
      // the ending slopes down; the bed comes back, lower, for whoever swims on
      this.endedFor += dt;
      for (const s of RHYTHMIC) want[s] = 0;
      want.bed = this.endedFor > 24 ? 0.5 : 0;
    }
    // under an engine and in free flight the music steps back to the bed alone
    const s = d.settings();
    const freeFlight = this.body === 'bird' && !this.accepted;
    const trimDb = (s.quieter ? QUIETER.musicDb : 0) + (this.body === 'fly' ? MUSIC_UNDER_ENGINE_DB : freeFlight ? MUSIC_FREE_FLIGHT_DB : 0);
    if (this.body === 'fly' || freeFlight) for (const st of RHYTHMIC) want[st] = 0;
    this.trim = follow(this.trim, trimDb, dt, 0.8);
    const trim = dB(this.trim);

    // ---- the rhythmic layers come in on the player's own beat
    const anyRhythm = RHYTHMIC.some((st) => want[st] > 0);
    const sounding = RHYTHMIC.some((st) => this.gain[st] > 0.003);
    this.rhythmicIdle = sounding || anyRhythm ? 0 : this.rhythmicIdle + dt;
    if (anyRhythm && !RHYTHMIC.some((st) => this.loops.has(st))) {
      let when = ctx.currentTime + 0.05;
      if (this.kickGap > 0 && ctx.currentTime - this.lastKick < 2.5 * this.kickGap) {
        when = this.lastKick + this.kickGap;
        while (when < ctx.currentTime + 0.04) when += this.kickGap;
      }
      for (const st of RHYTHMIC) this.make(st)?.start(when);
      this.beats = -(when - ctx.currentTime) * r * (MUSIC_BPM / 60);
    } else if (!anyRhythm && this.rhythmicIdle > 3) {
      for (const st of RHYTHMIC) { const l = this.loops.get(st); if (l) { l.stop(0.05); this.loops.delete(st); } }
    }

    // ---- levels: a layer comes in over about a second and thins over three
    for (const st of Object.keys(want) as Stem[]) {
      const up = want[st] > this.gain[st];
      this.gain[st] = follow(this.gain[st], want[st], dt, up ? (st === 'bed' || st === 'glide' ? 1.5 : 0.35) : (st === 'bed' ? 2 : 1.1));
      this.loops.get(st)?.gain(this.gain[st] * trim, 0.1);
    }
  }

  state(): Record<string, unknown> {
    const g: Record<string, number> = {};
    for (const st of Object.keys(this.gain) as Stem[]) g[st] = Math.round(this.gain[st] * 100) / 100;
    return { phase: this.phase, tier: this.tier, bpm: Math.round(this.tempo.bpm * 10) / 10, ratio: this.tempo.ratio, invites: Math.round(this.tempo.invites * 100) / 100, rate: Math.round(this.rate * 1000) / 1000, body: this.body, gain: g };
  }
}
