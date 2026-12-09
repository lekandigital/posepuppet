// Onboarding inside play (07 Glass): the body layer's own interface.
//
//   the standing start   an outline to step into, in the middle of the bay, with a ring that closes
//                        while the player stands tall. No set-up screen: the bay goes on behind it.
//   tracking lost        nothing alarming: one small line at the top, and the keyboard always works
//   the camera refused   said plainly, with a way to try again; the keyboard path is unaffected
//   waist up only        said once, in plain words: everything works like this, and stepping back
//                        opens the full leap (01 publishes `body:framing`)
//   what your body does  a few figures for a few seconds when the body changes (the `help` slot's
//                        show()); the whole of it is the menu's "How to play"
//
// The camera is opened only by a press of a button that says so (here, or the Today screen's).

import type { BodyLayer, BodyLayerState } from '../body/BodyLayer';
import { h, button, icon, setText, toggle } from './dom';
import { esc } from './logic/format';
import { figureSvg } from './logic/figure';
import { helpPages, type HelpLineLike } from './logic/help';

const TEXT: Record<string, { h: string; p: string }> = {
  starting: { h: 'Starting the camera', p: 'Its picture is read in this browser and never leaves it.' },
  finding: { h: 'Step into the outline', p: 'Stand back until the camera sees you, head to knees. Light in front of you helps.' },
  standing: { h: 'Stand tall', p: 'Arms relaxed, facing the screen. Hold still for a moment.' },
  ready: { h: 'Got you', p: 'This is your upright. Lean from here.' },
  denied: { h: 'The camera is blocked', p: 'The keyboard still works. To play with your body, allow the camera for this page in the browser.' },
  error: { h: 'The camera did not start', p: 'The keyboard still works.' },
};

const RING = 2 * Math.PI * 92;

export interface BodyUIHooks {
  /** the player asked for the camera (the notice is read first, once) */
  wantCamera(): void;
  /** open "How to play" */
  openHelp(): void;
  /** has the waist-up note been said (and remember that it has) */
  toldFraming(): boolean;
  setToldFraming(): void;
}

export class BodyUI {
  private btn: HTMLButtonElement;
  private stand: HTMLElement;
  private ring: SVGCircleElement;
  private standH: HTMLElement;
  private standP: HTMLElement;
  private retry: HTMLButtonElement;
  private lost: HTMLElement;
  private note: HTMLElement;
  private flash: HTMLElement;
  private flashTimer = 0;
  private noteTimer = 0;
  private readyAt = -1e9;
  private lastPhase = 'off';
  private helpTitle = '';
  private helpLines: HelpLineLike[] = [];

  constructor(root: HTMLElement, corner: HTMLElement, private body: BodyLayer, private opts: { allowCamera: boolean }, private hooks: BodyUIHooks) {
    // ---- the body button, beside the menu button
    this.btn = button('ba-round ba-body-btn', '', () => this.press(), { 'aria-label': 'Play with your body' });
    corner.insertBefore(this.btn, corner.querySelector('.ba-menu-btn'));

    // ---- the standing start: an outline to step into
    this.stand = h('div', 'ba-stand', { role: 'status', 'aria-live': 'polite' });
    this.stand.innerHTML = `
      <div class="outline">
        <svg class="halo" viewBox="0 0 200 200" aria-hidden="true"><circle class="bg" cx="100" cy="100" r="92"/><circle class="fill" cx="100" cy="100" r="92" stroke-dasharray="0 ${RING.toFixed(1)}" transform="rotate(-90 100 100)"/></svg>
        ${figureSvg('stand')}
      </div>
      <div class="ba-pill words"><h3></h3><p></p></div>`;
    this.retry = button('ba-btn', 'Try the camera again', () => this.hooks.wantCamera());
    this.stand.querySelector('.words')!.appendChild(this.retry);
    this.ring = this.stand.querySelector('.fill') as SVGCircleElement;
    this.standH = this.stand.querySelector('h3')!;
    this.standP = this.stand.querySelector('p')!;

    // ---- small lines at the top: tracking lost; the waist-up note
    this.lost = h('div', 'ba-pill ba-lost', { role: 'status', html: `${icon('body')}<span>Looking for you. The dolphin glides until it sees you again; the keyboard still works.</span>` });
    this.note = h('div', 'ba-pill ba-note', { role: 'status', html: `${figureSvg('step-back')}<span></span>` });

    // ---- what your body does, for a few seconds
    this.flash = h('div', 'ba-panel ba-helpflash ba-fade', { 'aria-hidden': 'true' });

    root.append(this.stand, this.lost, this.note, this.flash);
    this.body.onState((s) => this.render(s));
    this.render(this.body.state());
  }

  private press(): void {
    const st = this.body.state();
    if (st.source === 'none' || st.phase === 'denied' || st.phase === 'error') { if (this.opts.allowCamera) this.hooks.wantCamera(); else this.hooks.openHelp(); }
    else this.hooks.openHelp();
  }

  // ------------------------------------------------------------------ the `help` slot

  setHelp(title: string, lines: HelpLineLike[]): void {
    this.helpTitle = title;
    this.helpLines = lines;
  }

  /** a few figures at the side for a few seconds (the whole of it is the menu's "How to play") */
  showHelp(ms = 9000): void {
    const p = helpPages(this.helpTitle, this.helpLines);
    if (!p.body.length) return;
    this.flash.innerHTML = `<div class="in"><span class="ba-kicker">${esc(p.title)}</span><div class="figs">${p.body.slice(0, 5).map((f) => `<div class="fig">${figureSvg(f.figure)}<b>${esc(f.move)}</b></div>`).join('')}</div></div>`;
    this.flash.classList.add('is-on');
    window.clearTimeout(this.flashTimer);
    this.flashTimer = window.setTimeout(() => this.flash.classList.remove('is-on'), ms);
  }

  hideHelp(): void { window.clearTimeout(this.flashTimer); this.flash.classList.remove('is-on'); }

  /** 01 says how the camera frames the player. Waist up or seated is said once, in plain words. */
  framing(f: string): void {
    if (f === 'full' || this.hooks.toldFraming()) return;
    this.hooks.setToldFraming();
    setText(this.note.querySelector('span'), f === 'seated'
      ? 'I can see you sitting down, and everything works like this. Standing back where your knees show opens the full squat-and-leap.'
      : 'I can see you from the waist up, and everything works like this. Step back until your knees show and the full squat-and-leap opens.');
    this.note.classList.add('is-on');
    window.clearTimeout(this.noteTimer);
    this.noteTimer = window.setTimeout(() => this.note.classList.remove('is-on'), 9000);
  }

  /** a card is open over the bay: the outline waits behind it */
  setQuiet(on: boolean): void { toggle(this.stand, 'is-quiet', on); toggle(this.flash, 'is-quiet', on); }

  private render(s: BodyLayerState): void {
    const now = performance.now();
    if (s.phase === 'ready' && this.lastPhase !== 'ready') {
      this.readyAt = now;
      window.setTimeout(() => this.render(this.body.state()), 950);
    }
    this.lastPhase = s.phase;

    // the button: the camera's until a body is in view, then "how to play"
    const none = s.source === 'none';
    this.btn.style.display = s.source === 'inject' || (none && !this.opts.allowCamera) ? 'none' : '';
    this.btn.dataset.phase = s.phase;
    const label = none ? 'Play with your body (uses the camera)' : s.phase === 'ready' ? 'Your body is playing. How to play' : s.phase === 'denied' ? 'The camera is blocked. Try again' : s.phase === 'error' ? 'The camera did not start. Try again' : 'Getting ready';
    if (this.btn.getAttribute('aria-label') !== label) { this.btn.setAttribute('aria-label', label); this.btn.title = label; this.btn.innerHTML = icon(none || s.phase === 'denied' || s.phase === 'error' ? 'camera' : 'arms') + '<i class="dot"></i>'; }

    const justReady = s.phase === 'ready' && now - this.readyAt < 900;
    const show = !none && (s.phase === 'starting' || s.phase === 'finding' || s.phase === 'standing' || s.phase === 'denied' || s.phase === 'error' || justReady);
    toggle(this.stand, 'is-on', show);
    this.stand.dataset.phase = s.phase;
    const t = TEXT[s.phase];
    if (t) { setText(this.standH, t.h); setText(this.standP, t.p); }
    this.retry.style.display = (s.phase === 'denied' || s.phase === 'error') && this.opts.allowCamera ? '' : 'none';
    const prog = s.phase === 'ready' ? 1 : s.phase === 'standing' ? s.standing : 0;
    this.ring.setAttribute('stroke-dasharray', `${(RING * prog).toFixed(1)} ${RING.toFixed(1)}`);
    toggle(this.lost, 'is-on', s.phase === 'lost');
  }
}
