// The play display (07 Glass): what is on screen while the player is moving. Almost nothing.
//
//   bottom centre   the rhythm ring; under it one line of cue, or a prompt
//   upper centre    the one number of an event, with its unit, its marks and its own line
//   in the world    the height of a leap, beside the dolphin (a number whose phase is 'air')
//   top centre      an arrival, a notice: there for a few seconds, then gone
//   bottom left     a craft's read-outs, as its owner supplies them
//   bottom right    a running time (a passage, a lap)
//   top right       who you are and how long you have moved, quietly, and the one menu button
//
// Sizes are set against the viewport (stylesheet: play.css), nothing a player must read sits at an
// edge, and each piece is absent unless its slot holds something. These are renderers attached to
// the kernel's slots (kernel/hud.ts): what other owners set is unchanged.

import type { Hud, BarAction, BarData, CueData, GaugeRow, NumberData, PlaceCardData, PromptData, RingData, ToastData, Projector } from '../kernel/hud';
import type { Marker, Markers } from '../kernel/markers';
import { h, setText, setHtml, toggle, icon, clamp } from './dom';
import { esc, mmss, TIER_NAMES } from './logic/format';
import { figureSvg } from './logic/figure';
import { figureForCue, figureForGlyph } from './logic/help';
import { stackBehind, clampToSafe } from './logic/layout';

export interface HudHooks {
  /** the menu button was pressed */
  openMenu(): void;
  /** a body is playing (prompts are shown as a pose, not a key cap) */
  bodyLive(): boolean;
}

const RING_C = 2 * Math.PI * 46;
const COIL_C = 2 * Math.PI * 33;

export class GlassHud {
  readonly el: HTMLDivElement;
  private who: HTMLElement;
  private act: HTMLElement;
  private live: HTMLElement;
  private presence: HTMLElement;
  private place: HTMLElement;
  private placeTimer = 0;
  private toastEl: HTMLElement;
  private toastTimer = 0;
  private number: HTMLElement;
  private airnum: HTMLElement;
  private timers: HTMLElement;
  private ring: HTMLElement;
  private cue: HTMLElement;
  private prompt: HTMLElement;
  private gauges: HTMLElement;
  private marksEl: HTMLElement;
  private marks = new Map<string, HTMLElement>();
  private gaugeCells: { k: HTMLElement; v: HTMLElement; c: HTMLElement }[] = [];
  private numbers = new Map<string, { n: NumberData; at: number }>();
  private timerEls = new Map<string, HTMLElement>();
  private seq = 0;
  private lastBeat = -1;
  private lastTier = 0;
  private tierTimer = 0;
  private airKey: string | null = null;
  private lastMarkers: Marker[] = [];
  /** the bar's buttons, for the menu to list */
  readonly actions = new Map<string, BarAction>();
  /** called when the list of actions changes (the menu redraws itself) */
  onActions: () => void = () => {};

  constructor(private root: HTMLElement, private hud: Hud, markers: Markers, private hooks: HudHooks) {
    const el = this.el = h('div', 'ba-play');
    el.innerHTML = `
      <div class="ba-corner">
        <div class="ba-pill ba-presence" aria-live="off"><span class="live"></span><span class="who"></span><span class="act num">0:00</span></div>
        <button type="button" class="ba-round ba-menu-btn" aria-label="Menu" title="Menu (Esc)">${icon('menu')}</button>
      </div>
      <div class="ba-top">
        <div class="ba-pill ba-place" role="status"><span class="k"></span><span class="n"></span><span class="b"></span></div>
        <div class="ba-pill ba-toast" role="status"></div>
      </div>
      <div class="ba-number" aria-live="off">
        <div class="k"></div>
        <div class="v"><span class="val num"></span><span class="unit"></span></div>
        <div class="meter"><i></i><span class="pips"></span></div>
        <div class="c"></div>
        <div class="f"></div>
      </div>
      <div class="ba-airnum num" aria-hidden="true"><span class="val"></span><span class="unit"></span></div>
      <div class="ba-foot">
        <div class="ba-ring" aria-hidden="true">
          <svg viewBox="0 0 120 120">
            <circle class="pulse" cx="60" cy="60" r="46"/>
            <circle class="track" cx="60" cy="60" r="46"/>
            <circle class="arc" cx="60" cy="60" r="46" stroke-dasharray="0 ${RING_C.toFixed(1)}" transform="rotate(-90 60 60)"/>
            <circle class="coil" cx="60" cy="60" r="33" stroke-dasharray="0 ${COIL_C.toFixed(1)}" transform="rotate(-90 60 60)"/>
            <circle class="core" cx="60" cy="60" r="15"/>
          </svg>
          <span class="tier"></span>
        </div>
        <div class="ba-pill ba-prompt" role="status"><span class="g"></span><span class="t"></span></div>
        <div class="ba-pill ba-cue" role="status"><span class="g"></span><span class="t"></span></div>
      </div>
      <div class="ba-pill ba-gauges" aria-hidden="true"></div>
      <div class="ba-timers"></div>
      <div class="ba-marks" aria-hidden="true"></div>`;
    root.appendChild(el);
    const q = <T extends HTMLElement>(s: string): T => el.querySelector(s) as T;
    this.presence = q('.ba-presence'); this.who = q('.ba-presence .who'); this.act = q('.ba-presence .act'); this.live = q('.ba-presence .live');
    this.place = q('.ba-place'); this.toastEl = q('.ba-toast');
    this.number = q('.ba-number'); this.airnum = q('.ba-airnum'); this.timers = q('.ba-timers');
    this.ring = q('.ba-ring'); this.cue = q('.ba-cue'); this.prompt = q('.ba-prompt');
    this.gauges = q('.ba-gauges'); this.marksEl = q('.ba-marks');
    q<HTMLButtonElement>('.ba-menu-btn').addEventListener('click', (e) => { e.stopPropagation(); this.hooks.openMenu(); });

    hud.bar.attach({ update: (b) => this.setBar(b) });
    hud.actions.attach({ update: (key, a) => { if (a) this.actions.set(key, a); else this.actions.delete(key); this.onActions(); } });
    hud.place.attach({ show: (p) => this.showPlace(p) });
    hud.number.attach({ update: (key, n) => this.setNumber(key, n) });
    hud.gauges.attach({ update: (rows) => this.setGauges(rows) });
    hud.cue.attach({ update: (c) => this.setCue(c) });
    hud.ring.attach({ update: (r) => this.setRing(r) });
    hud.prompt.attach({ update: (p) => this.setPrompt(p) });
    hud.toast.attach({ show: (t) => this.showToast(t) });
    markers.attach({ sync: (list) => this.syncMarks(list, hud.project) });
  }

  /** a card is open: the play display stands back (it is not hidden: the bay goes on behind a card that does not pause) */
  setQuiet(on: boolean): void { toggle(this.el, 'is-quiet', on); }

  // ------------------------------------------------------------------ who, and for how long

  private setBar(b: BarData | null): void {
    toggle(this.presence, 'is-on', !!b);
    if (!b) return;
    setText(this.who, b.label);
    setText(this.act, mmss(b.activeSec));
    toggle(this.live, 'on', b.activeNow);
  }

  // ------------------------------------------------------------------ arriving, and notices

  private showPlace(p: PlaceCardData): void {
    setHtml(this.place.querySelector('.k'), p.first ? `<b>First visit</b> · ${p.found} of ${p.total}` : 'You are at');
    setText(this.place.querySelector('.n'), p.name);
    setText(this.place.querySelector('.b'), p.first ? p.text : '');
    toggle(this.place, 'is-first', p.first);
    this.place.classList.add('is-on');
    window.clearTimeout(this.placeTimer);
    this.placeTimer = window.setTimeout(() => this.place.classList.remove('is-on'), p.first ? 6500 : 2600);
  }

  private showToast(t: ToastData): void {
    setText(this.toastEl, t.text);
    this.toastEl.classList.add('is-on');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('is-on'), t.ms ?? 2600);
  }

  // ------------------------------------------------------------------ the one number; running times

  private setNumber(key: string, n: NumberData | null): void {
    if (!n) { this.numbers.delete(key); const t = this.timerEls.get(key); if (t) { t.remove(); this.timerEls.delete(key); } }
    else {
      const had = this.numbers.get(key);
      this.numbers.set(key, { n, at: had ? had.at : ++this.seq });
    }
    this.drawNumbers();
  }

  private drawNumbers(): void {
    // one big number at a time: the one set most recently. A number in the air is drawn in the world.
    let big: { key: string; n: NumberData; at: number } | null = null;
    for (const [key, e] of this.numbers) {
      if (e.n.style === 'timer') { this.drawTimer(key, e.n); continue; }
      const t = this.timerEls.get(key); if (t) { t.remove(); this.timerEls.delete(key); }
      if (!big || e.at > big.at) big = { key, n: e.n, at: e.at };
    }
    const air = big && big.n.phase === 'air' ? big : null;
    this.airKey = air ? air.key : null;
    toggle(this.airnum, 'is-on', !!air);
    if (air) { setText(this.airnum.querySelector('.val'), air.n.value); setText(this.airnum.querySelector('.unit'), air.n.unit ?? ''); this.placeAir(); }
    const n = big && !air ? big.n : null;
    toggle(this.number, 'is-on', !!n);
    toggle(this.el, 'has-number', !!n);
    if (!n) return;
    this.number.dataset.phase = n.phase ?? '';
    this.number.dataset.tone = n.tone ?? '';
    setText(this.number.querySelector('.k'), n.label);
    setText(this.number.querySelector('.val'), n.value);
    setText(this.number.querySelector('.unit'), n.unit ?? '');
    const meter = this.number.querySelector('.meter') as HTMLElement;
    toggle(meter, 'is-off', n.meter === undefined && !(n.marks && n.marks.length));
    (meter.querySelector('i') as HTMLElement).style.transform = `scaleX(${clamp(n.meter ?? 0, 0, 1).toFixed(3)})`;
    toggle(meter, 'no-fill', n.meter === undefined);
    setHtml(meter.querySelector('.pips'), n.marks && n.marks.length ? n.marks.map((m, i) => `<span class="pip p${i + 1}"><i></i>${esc(String(Math.round(m * 10) / 10))}</span>`).join('') : '');
    setText(this.number.querySelector('.c'), n.cue ?? '');
    setHtml(this.number.querySelector('.f'), n.foot ? esc(n.foot).replace('{}', `<b>${esc(n.footStrong ?? '')}</b>`) : '');
  }

  private drawTimer(key: string, n: NumberData): void {
    let el = this.timerEls.get(key);
    if (!el) {
      el = h('div', 'ba-pill ba-timer', { html: '<span class="k"></span><span class="v num"></span><span class="f"></span>' });
      this.timers.appendChild(el);
      this.timerEls.set(key, el);
    }
    el.dataset.tone = n.tone ?? '';
    setText(el.querySelector('.k'), n.label);
    setText(el.querySelector('.v'), n.value);
    setHtml(el.querySelector('.f'), n.foot ? esc(n.foot).replace('{}', `<b>${esc(n.footStrong ?? '')}</b>`) : '');
  }

  /** the number of a leap sits beside the dolphin: at the label marker `<area>:height` when its owner set one */
  private placeAir(): void {
    if (!this.airKey) return;
    const area = this.airKey.split(':')[0];
    const m = this.lastMarkers.find((x) => x.id === `${area}:height`);
    const p = m ? this.hud.project(m.x, m.y, m.z) : null;
    const W = window.innerWidth, H = window.innerHeight;
    if (p) {
      const s = clampToSafe(p.x + W * 0.035, p.y - H * 0.03, W, H, 0.16, 0.14);
      this.airnum.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      this.airnum.classList.remove('is-loose');
    } else {
      this.airnum.style.transform = `translate(${(W / 2).toFixed(1)}px, ${(H * 0.24).toFixed(1)}px) translateX(-50%)`;
      this.airnum.classList.add('is-loose');
    }
  }

  // ------------------------------------------------------------------ the ring

  private setRing(r: RingData | null): void {
    toggle(this.ring, 'is-on', !!r);
    if (!r) { this.lastBeat = -1; return; }
    const tier = clamp(Math.round(r.tier), 0, 3);
    this.ring.dataset.tier = String(tier);
    const arc = this.ring.querySelector('.arc') as SVGCircleElement;
    arc.setAttribute('stroke-dasharray', `${(RING_C * (tier / 3)).toFixed(1)} ${RING_C.toFixed(1)}`);
    const coil = clamp(r.coil, 0, 1);
    toggle(this.ring, 'is-coil', coil > 0.02);
    toggle(this.ring, 'is-full', coil >= 0.999);
    (this.ring.querySelector('.coil') as SVGCircleElement).setAttribute('stroke-dasharray', `${(COIL_C * coil).toFixed(1)} ${COIL_C.toFixed(1)}`);
    if (r.beat !== this.lastBeat) {
      const first = this.lastBeat < 0;
      this.lastBeat = r.beat;
      if (!first) {
        const q = clamp(r.quality, 0, 1);
        this.ring.style.setProperty('--q', q.toFixed(2));
        toggle(this.ring, 'is-weak', q < 0.3);
        this.ring.classList.remove('beat');
        void this.ring.getBoundingClientRect();
        this.ring.classList.add('beat');
      }
    }
    if (tier !== this.lastTier) {
      const up = tier > this.lastTier;
      this.lastTier = tier;
      const name = this.ring.querySelector('.tier') as HTMLElement;
      setText(name, TIER_NAMES[tier] ?? '');
      window.clearTimeout(this.tierTimer);
      toggle(name, 'is-on', up && tier > 0);
      if (up) this.tierTimer = window.setTimeout(() => name.classList.remove('is-on'), 2200);
    }
  }

  // ------------------------------------------------------------------ one line: a cue, a prompt

  private line(el: HTMLElement, text: string, fig: string | null, key: string | null): void {
    const g = el.querySelector('.g') as HTMLElement;
    setHtml(g, fig ? figureSvg(fig as never) : key ? `<kbd>${esc(key)}</kbd>` : '');
    toggle(g, 'is-off', !fig && !key);
    setText(el.querySelector('.t'), text);
    toggle(el, 'is-long', text.length > 44);
  }

  private setCue(c: CueData | null): void {
    toggle(this.cue, 'is-on', !!c && !!c.text);
    if (c && c.text) this.line(this.cue, c.text, figureForGlyph(c.glyph) ?? figureForCue(c.text), null);
  }

  private setPrompt(p: PromptData | null): void {
    toggle(this.prompt, 'is-on', !!p && !!p.text);
    toggle(this.el, 'has-prompt', !!p && !!p.text);
    if (!p || !p.text) return;
    // someone playing by body is shown the pose, not a key; the words after "·" about keys are dropped for them
    const body = this.hooks.bodyLive();
    const fig = body ? figureForCue(p.text) : null;
    const text = body && fig ? p.text.replace(/\s+·\s+[A-Z] for the next craft.*$/, '').replace(/\s+·\s+N .*$/, '') : p.text;
    const key = fig ? null : p.key && !/^[≈~●·…]$/.test(p.key) ? p.key : null;
    this.line(this.prompt, text, fig, key);
  }

  // ------------------------------------------------------------------ a craft's read-outs

  private setGauges(rows: GaugeRow[] | null): void {
    if (!rows || !rows.length) { this.gauges.classList.remove('is-on'); return; }
    while (this.gaugeCells.length < rows.length) {
      const c = h('div', 'c'), k = h('small'), v = h('b', 'num');
      c.append(k, v); this.gauges.append(c); this.gaugeCells.push({ k, v, c });
    }
    this.gaugeCells.forEach((cell, i) => {
      const r = rows[i];
      cell.c.hidden = !r;
      if (!r) return;
      setText(cell.k, r[0]);
      setText(cell.v, r[1]);
    });
    this.gauges.classList.add('is-on');
  }

  // ------------------------------------------------------------------ marks in the world (kernel/markers: label, ghost)

  private syncMarks(list: Marker[], project: Projector): void {
    this.lastMarkers = list;
    if (this.airKey) this.placeAir();
    const seen = new Set<string>();
    const W = window.innerWidth, H = window.innerHeight;
    const behind: { id: string; el: HTMLElement }[] = [];
    const airArea = this.airKey ? this.airKey.split(':')[0] : null;
    for (const m of list) {
      if (m.kind !== 'label' && m.kind !== 'ghost') continue;
      // the height of a leap is drawn as the number in the world, not as a second label
      if (airArea && m.id === `${airArea}:height`) continue;
      seen.add(m.id);
      let el = this.marks.get(m.id);
      if (!el) {
        el = h('div', m.kind === 'ghost' ? 'ba-mark is-ghost' : 'ba-mark', { html: '<i></i><span></span>' });
        this.marksEl.appendChild(el);
        this.marks.set(m.id, el);
      }
      const p = project(m.x, m.y, m.z);
      const span = el.querySelector('span') as HTMLElement;
      if (m.kind === 'ghost') {
        if (!p) { el.classList.remove('is-on'); continue; }
        setText(span, m.label ?? '');
        const s = clamp(14 / Math.max(p.dist, 1), 0.6, 1.5);
        el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) scale(${s.toFixed(2)})`;
        el.classList.remove('is-behind', 'is-edge');
        el.classList.add('is-on');
        continue;
      }
      if (!p) {
        if (!m.clamp) { el.classList.remove('is-on'); continue; }
        setText(span, m.label ?? '');
        behind.push({ id: m.id, el });
        continue;
      }
      setText(span, m.label ?? '');
      const s = m.clamp ? clampToSafe(p.x, p.y, W, H, 0.07, 0.12) : { x: p.x, y: p.y, clamped: false };
      el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      toggle(el, 'is-edge', s.clamped);
      el.classList.remove('is-behind');
      el.classList.add('is-on');
    }
    // marks behind the player: one line each, stacked upward (never one on top of another)
    const slots = stackBehind(behind.length, W, H);
    behind.forEach((b, i) => {
      b.el.style.transform = `translate(${slots[i].x.toFixed(1)}px, ${slots[i].y.toFixed(1)}px)`;
      b.el.classList.add('is-on', 'is-behind');
      b.el.classList.remove('is-edge');
    });
    for (const [id, el] of this.marks) if (!seen.has(id)) { el.remove(); this.marks.delete(id); }
  }
}
