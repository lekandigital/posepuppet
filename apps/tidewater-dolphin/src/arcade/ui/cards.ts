// The card host (07 Glass): the renderer of the `card` slot. One card at a time.
//
// Three ways a card sits on the screen:
//   card    in the middle, over a veil (the ending, the log, a notice, anything plain)
//   today   low and wide with the bay above it (the Today screen)
//   sheet   down the right-hand side (the one menu and its pages: ui/sheet.ts)
//
// A card closes by its buttons, by Esc, by a click on the veil, or (when it has one obvious
// action) by both arms raised and held. While a card is open the play display stands back.

import type { CardData, Hud } from '../kernel/hud';
import { h, focusTrap, toggle } from './dom';
import { endingCard } from './cards/ending';
import { todayCard } from './cards/today';
import { logCard } from './cards/log';
import { plainCard, noticeCard, creditsCard } from './cards/plain';

export interface CardEnv {
  /** press one of the card's actions (closes it and tells its owner) */
  act(id: string, collected: Record<string, number | undefined>): void;
  /** close without an action */
  dismiss(): void;
}

export interface CardView {
  el: HTMLElement;
  layout: 'card' | 'today' | 'sheet' | 'shell';
  wide?: boolean;
  /** what a screen reader calls it */
  label: string;
  frame?(dt: number, arms: { raised: number; confidence: number } | null): void;
  /** a key was pressed while the card is open: true if the card used it */
  key?(e: KeyboardEvent): boolean;
  primary?(): HTMLButtonElement | null;
  dispose?(): void;
}

export type CardMaker = (card: CardData, env: CardEnv) => CardView;

export class CardHost {
  private scrim: HTMLElement;
  private cardEl: HTMLElement;
  private todayEl: HTMLElement;
  private sideEl: HTMLElement;
  private view: CardView | null = null;
  private trap: { release(): void } | null = null;
  private makers = new Map<string, CardMaker>();
  /** the drawings this file started with (a kind that is re-registered can still reach the original) */
  private builtin = new Map<string, CardMaker>();
  /** called when a card opens or closes (the play display stands back; the module tracks it) */
  onChange: (open: string) => void = () => {};

  constructor(private root: HTMLElement, private hud: Hud, private arms: () => { raised: number; confidence: number } | null) {
    this.scrim = h('div', 'ba-scrim');
    this.cardEl = h('div', 'ba-card ba-panel ba-fade', { role: 'dialog', 'aria-modal': 'true' });
    this.scrim.appendChild(this.cardEl);
    this.todayEl = h('div', 'ba-today ba-panel ba-fade', { role: 'dialog' });
    this.sideEl = h('div', 'ba-side ba-sheet ba-fade', { role: 'dialog' });
    // (Astra Reference: one view fills the window; it brings its own panes, so this host is bare)
    this.shellEl = h('div', 'ba-shell', { role: 'dialog', 'aria-modal': 'true' });
    this.shellEl.style.cssText = 'position:absolute;inset:0;display:none;pointer-events:auto';
    root.append(this.scrim, this.todayEl, this.sideEl, this.shellEl);
    this.scrim.addEventListener('pointerdown', (e) => { if (e.target === this.scrim) this.hud.card.close(true); });

    this.makers.set('ending', endingCard);
    this.makers.set('today', todayCard);
    this.makers.set('guide', logCard);
    this.makers.set('log', logCard);
    this.makers.set('notice', noticeCard);
    this.makers.set('credits', creditsCard);
    for (const [kind, m] of this.makers) this.builtin.set(kind, m);

    hud.card.attach({ show: (c) => this.show(c), close: () => this.close() });
    window.addEventListener('keydown', (e) => this.onKey(e), true);
    root.addEventListener('keydown', (e) => { if (this.view && !(e.ctrlKey || e.metaKey || e.altKey)) e.stopPropagation(); });
  }

  /** a style that draws every card its own way (Astra Reference: the whole interface is one view). Null: each kind's own maker. */
  styleMaker: ((card: CardData) => CardMaker | null) | null = null;
  private shellEl!: HTMLElement;

  /** this host as the card slot's renderer, for an interface that draws most cards itself and hands the rest back
   *  (Astra's: ui/astra-ui) */
  renderer(): { show(card: CardData): void; close(): void } { return { show: (c) => this.show(c), close: () => this.close() }; }

  /** draw the open card again (the style changed: the same card, the other way) */
  redraw(): void { const c = this.hud.card.current; if (c) this.show(c); }

  /** add or replace the drawing of a kind of card (ui/sheet.ts adds 'menu'; 12 and 15 may add their own) */
  register(kind: string, maker: CardMaker): void { this.makers.set(kind, maker); }

  /** another owner has registered its own drawing of this kind (12 and 15 may): theirs is used */
  registered(kind: string): boolean { const m = this.makers.get(kind); return !!m && m !== this.builtin.get(kind); }

  /** draw a card as another kind draws it (the field guide is drawn as the log) */
  make(kind: string, card: CardData, env: CardEnv): CardView { return (this.builtin.get(kind) ?? this.makers.get(kind) ?? plainCard)(card, env); }

  get open(): boolean { return !!this.view; }

  private show(card: CardData): void {
    this.unmount();
    const env: CardEnv = { act: (id, got) => this.hud.card.act(id, got), dismiss: () => this.hud.card.close(true) };
    const own = this.styleMaker ? this.styleMaker(card) : null;
    const make = own ?? (this.makers.get(card.kind) && (card.data !== undefined || card.kind === 'notice') ? this.makers.get(card.kind)! : plainCard);
    let view: CardView;
    try { view = make(card, env); } catch (err) { console.warn(`[ui] the '${card.kind}' card could not be drawn; showing it plain`, err); view = plainCard(card, env); }
    this.view = view;
    const host = view.layout === 'shell' ? this.shellEl : view.layout === 'today' ? this.todayEl : view.layout === 'sheet' ? this.sideEl : this.cardEl;
    host.setAttribute('aria-label', view.label);
    host.dataset.kind = card.kind;
    toggle(host, 'wide', !!view.wide);
    host.appendChild(view.el);
    host.scrollTop = 0;
    // (one host at a time: a card that follows another of a different shape leaves nothing of the first behind)
    for (const el of [this.cardEl, this.todayEl, this.sideEl, this.shellEl]) if (el !== host) el.classList.remove('is-on');
    toggle(this.scrim, 'is-on', view.layout === 'card');
    toggle(this.scrim, 'pauses', view.layout === 'card' && !!card.pauses);
    this.shellEl.style.display = view.layout === 'shell' ? 'block' : 'none';
    host.classList.add('is-on');
    this.root.classList.add('is-modal');
    this.root.dataset.card = view.layout;
    this.trap = focusTrap(host);
    // the keyboard starts on the one obvious action (without scrolling a long card to it)
    const p = view.primary ? view.primary() : null;
    if (p) window.setTimeout(() => { if (this.view === view) p.focus({ preventScroll: true }); }, 60);
    this.onChange(card.kind);
  }

  private unmount(): void {
    if (!this.view) return;
    this.view.dispose?.();
    this.view.el.remove();
    this.view = null;
    this.trap?.release();
    this.trap = null;
  }

  private close(): void {
    const had = !!this.view;
    this.unmount();
    for (const el of [this.cardEl, this.todayEl, this.sideEl, this.shellEl]) el.classList.remove('is-on');
    this.shellEl.style.display = 'none';
    this.scrim.classList.remove('is-on');
    this.root.classList.remove('is-modal');
    delete this.root.dataset.card;
    if (had) this.onChange('none');
  }

  /** once a frame: the hold of both arms on the open card's one obvious action */
  frame(dt: number): void {
    if (this.view && this.view.frame) this.view.frame(dt, this.arms());
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.view) return;
    if (this.view.key && this.view.key(e)) { e.preventDefault(); e.stopPropagation(); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.hud.card.close(true); return; }
    // Enter and Space belong to the button that has the focus, never to the game behind a card
    if (e.key === 'Enter' || e.key === ' ') {
      const a = document.activeElement as HTMLElement | null;
      if (a && this.root.contains(a) && a.tagName === 'BUTTON') return; // (it reaches the button; the layer stops it going on to the game: below)
      const p = this.view.primary ? this.view.primary() : null;
      if (e.key === 'Enter' && p) { e.preventDefault(); e.stopPropagation(); p.click(); return; }
      // The focus is on something of the interface that is not a button (a slider, a field): the key is its own,
      // and the layer stops it as it leaves. The focus is NOWHERE in the interface (a click on the open water took
      // it, or nothing was focused yet): the key has no control to go to, and it must not go to the game. It used
      // to: Space with a menu open and nothing focused kicked the dolphin behind it.
      if (!(a && this.root.contains(a)) && !(e.ctrlKey || e.metaKey || e.altKey)) { e.preventDefault(); e.stopPropagation(); }
      return;
    }
    // One action per input: while a card is open its keys are the card's. The game's own key
    // handler claims Tab, Space, the arrows and the letters (and cancels what the browser would do
    // with them), which would leave a card with no way to move the focus by key. The browser keeps
    // the key (Tab moves the focus, the arrows scroll the sheet); the game does not hear it.
    // Browser chords stay the browser's, and a key's release always reaches the game, so a key
    // held when the card opened is let go there.
    // A key pressed on something in the interface goes to it first (a control's own keys, the focus trap) and is
    // stopped as it leaves the layer; a key pressed with the focus nowhere is stopped here.
    if (!(e.ctrlKey || e.metaKey || e.altKey) && !(e.target instanceof Node && this.root.contains(e.target))) e.stopPropagation();
  }
}
