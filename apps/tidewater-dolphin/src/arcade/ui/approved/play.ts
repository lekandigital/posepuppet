// The play display (07 Glass): tidewater-design 087e3e8 `src/Screens.tsx` Play, in the game.
//
// Top right: who the player is and how long the outing has run, Pause, and the gear (the source's gear lens over
// open water). Bottom: one line about what to do, then Controls, and for the dolphin Kick (pearl) and Dive (the light
// Post blue). Kick and Dive are the keyboard's own keys, pressed for a hand that is on the screen and not on the
// keys: Space, and the dive key of the build in hand (C where 01's verb is merged, so that letting go bursts; W where
// it is not). The game hears them through the same path as the keys themselves. Nothing here takes a press on the
// open water: that stays the bay's.
//
// The game's other play slots (the place, a number, the ring, cues, prompts, gauges, timers, markers) belong to their
// owners and stay where ui/hud.ts draws them.

import type { ApprovedApp } from './app';
import { action, gear, row, el, ico } from './kit';
import { typeOf, clock } from './model';

export class PlayHud {
  readonly el: HTMLElement;
  private readonly body: HTMLElement;
  private name!: HTMLElement;
  private hint!: HTMLElement;
  private dive: HTMLButtonElement | null = null;
  private built = '';
  private diving = false;
  /** the key the Dive button is holding: 01's C where its verb is in the build, Tidewater's own W where it is not */
  private diveKey = 'KeyC';
  private shown = false;
  private t = 0;

  constructor(private readonly app: ApprovedApp, private readonly host: { pause(): void; settings(): void; controls(): void }) {
    this.el = el('div', 'apv glass-buttons apv-play', { hidden: true });
    this.body = el('div', 'apv-body pointing');
    this.el.append(this.body);
    window.addEventListener('pointerover', (e) => this.body.classList.toggle('pointing', e.pointerType === 'mouse'));
    // a press on one of these is the button's, never also the bay's (a click that would take the pointer, a key that would kick)
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click', 'touchstart'] as const) this.el.addEventListener(type, (e) => e.stopPropagation());
    this.el.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && e.target instanceof HTMLButtonElement) e.stopPropagation(); });
    window.addEventListener('blur', () => this.release());
  }

  private release(): void {
    if (!this.diving) return;
    this.diving = false;
    this.app.p.key(this.diveKey, false);
    if (this.dive) this.dive.querySelector('.composer-caption')!.textContent = 'Dive';
  }

  private build(): void {
    const app = this.app, p = app.p;
    const who = p.who();
    const dolphin = who.id === 'dolphin';
    const blurAfter = (fn: () => void) => (e: MouseEvent): void => { fn(); (e.currentTarget as HTMLElement | null)?.blur(); };
    this.name = el('span');
    const hud = el('div', 'hud', {}, this.name,
      action(ico('Pause', { size: 17, fill: 'currentColor' }), { round: true, pale: true, onClick: blurAfter(() => { this.release(); this.host.pause(); }), attrs: { 'aria-label': 'Pause' } }),
      gear(() => { this.release(); this.host.settings(); }));
    this.hint = el('strong', '', { 'aria-live': 'polite' });
    const buttons = row('', action('Controls', { pale: true, navigation: 'link', onClick: blurAfter(() => { this.release(); this.host.controls(); }) }));
    this.dive = null;
    if (dolphin) {
      buttons.append(action('Kick', { pale: true, onClick: blurAfter(() => { p.key('Space', true); window.setTimeout(() => p.key('Space', false), 70); }) }));
      const verb = p.verb();
      const dive = this.dive = action('Dive', { attrs: { 'aria-label': verb ? 'Hold to dive and release to burst' : 'Hold to dive' } });
      dive.style.touchAction = 'none';
      const down = (): void => { if (this.diving) return; this.diving = true; this.diveKey = p.verb() ? 'KeyC' : 'KeyW'; p.key(this.diveKey, true); if (p.verb()) dive.querySelector('.composer-caption')!.textContent = 'Burst'; };
      dive.addEventListener('pointerdown', (e) => { try { dive.setPointerCapture(e.pointerId); } catch { /* a pointer that cannot be held */ } down(); });
      dive.addEventListener('pointerup', () => { this.release(); dive.blur(); });
      dive.addEventListener('pointercancel', () => this.release());
      dive.addEventListener('lostpointercapture', () => this.release());
      dive.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(); });
      dive.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') this.release(); });
      dive.addEventListener('blur', () => this.release());
      buttons.append(dive);
    }
    this.body.replaceChildren(el('main', 'play', {}, hud, el('div', 'player', {}, this.hint, buttons)));
  }

  /** once a frame. `playing`: the bay is being played in and no card is open. */
  frame(dt: number, playing: boolean): void {
    if (playing !== this.shown) {
      this.shown = playing;
      this.el.hidden = !playing;
      if (!playing) this.release();
      this.t = 1;
    }
    if (!playing) return;
    this.t += dt;
    if (this.t < 0.2) return;
    this.t = 0;
    const app = this.app, p = app.p;
    const who = p.who();
    const theme = p.ui.dark() ? 'dark' : 'light';
    if (this.el.dataset.theme !== theme) this.el.dataset.theme = theme;
    const large = p.ui.large();
    if (this.el.classList.contains('large') !== large) this.el.classList.toggle('large', large);
    if (who.id !== this.built) { this.built = who.id; this.release(); this.build(); }
    const s = p.session();
    const name = `${who.name} · ${clock(app.active ? app.elapsed : s.playSec)}`;
    if (this.name.textContent !== name) this.name.textContent = name;
    const input = p.input();
    let hint: string;
    if (who.id === 'dolphin') {
      const verb = p.verb();
      hint = this.diving ? (verb ? 'Release to burst' : 'Then climb fast to leap')
        : s.kicks || s.leaps ? `${s.kicks} ${s.kicks === 1 ? 'kick' : 'kicks'} · ${s.leaps} ${s.leaps === 1 ? 'leap' : 'leaps'}`
          : input === 2 ? (verb ? 'Tap Space to kick · Hold C to dive' : 'Hold Space to swim · W dives, S climbs')
            : !verb ? 'Kick in rhythm · Lean to dive and climb' : input === 1 ? 'Kick in rhythm · Dip to dive' : 'Kick in rhythm · Squat to dive';
    } else if (typeOf(who) === 'Fly') {
      const aim = p.mouseAim();
      hint = !aim ? (input === 2 ? 'Fly with the keys' : 'Lean to turn') : !aim.get() ? 'Mouse aim is off' : document.pointerLockElement ? 'Esc to release' : 'Click the view to steer';
    } else if (typeOf(who) === 'Row') hint = input === 2 ? 'Row with the keys' : 'Pull in rhythm · Lean to turn';
    else hint = input === 2 ? 'Tap Space to swim' : 'Kick in rhythm · Lean to turn';
    if (this.hint.textContent !== hint) this.hint.textContent = hint;
  }
}
