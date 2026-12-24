// The approved Tidewater interface (07 Glass): its screens, its navigation and its state, in the game.
//
// A framework-free port of tidewater-design 087e3e8 (application tested at 9521c04): `src/main.tsx` is this file,
// its screens are ./pages/*, its buttons ./kit, its three glass controls ./controls/*, its stylesheets ./styles/*
// (verbatim, scoped to `.apv`). What that prototype simulated is not here: its sample bay, camera, activity, audio,
// timers, tutorial data and storage. Every value comes from the game through `Providers` (./model).
//
// State kept apart, as the design keeps it (model.ts, main.tsx):
//   - the outing under way (`active`): the plan it was launched with; nothing but launching and finishing changes it
//   - the next outing's plan: the game's own length and mood settings, and the character planned (`plan.body`)
//   - the character being looked at in Bodies & craft, and the one whose controls are being read (`topic`)
//   - preferences, which apply at once, and a saved copy of them (Settings, Data)
//   - the outing just completed and the two answers about it

// (the design's own order: Rail.tsx brings rail.css in before main.tsx's list)
import './styles/rail.fit.css';
import './styles/style.fit.css';
import './styles/menus.fit.css';
import './styles/action.fit.css';
import './styles/glass-buttons.fit.css';
import './styles/hubs.fit.css';
import './styles/liquid.fit.css';
import './styles/game.css';
import type { CardData } from '../../kernel/hud';
import type { CardEnv, CardView } from '../cards';
import { HoldToConfirm } from '../logic/hold';
import { openMenu } from './kit';
import { type Page, type Plan, type Outing, type Completed, type Route, type ViewState, type Providers, type Body, type Attempt } from './model';
import { todayPage, summaryPage } from './pages/today';
import { pausePage, infoPage } from './pages/screens';
import { settingsPage, setupPage } from './pages/settings';
import { controlsPage, calibrationPage } from './pages/controls';
import { libraryPage } from './pages/library';

export interface Kept { el: HTMLElement; update(next: Record<string, unknown>): void; destroy(): void }

export class ApprovedApp {
  /** the design's <html>: it carries the theme, the size and `glass-buttons` */
  readonly el: HTMLElement;
  /** the design's <body>: it carries `pointing` while a mouse is over the page */
  readonly bodyEl: HTMLElement;
  page: Page = 'Today';
  /** main.tsx `stack`, `viewState`, `restore` */
  private stack: Route[] = [];
  viewState: ViewState = {};
  private restore: Route | null = null;
  /** the outing under way, if one was launched */
  active: Outing | null = null;
  /** the outing just finished (its results are on screen), and the two answers */
  completed: Completed | null = null;
  reflection = { feeling: -1, effort: -1 };
  /** which of the two questions the player has opened */
  asked = { feeling: false, effort: false };
  /** which of 02's offered looks was taken on this result (-1: none yet) */
  lookChoice = -1;
  /** whose controls are being read (Controls, "Help for") */
  topic = '';
  lastPlace = 0;
  /** Stand tall: the count of calibrations when the player pressed Ready (null: not asked on this visit to the page) */
  calibration: { calibrations: number } | null = null;
  private calSeen = '';
  /** what the Data page last said (Settings) */
  said = '';
  /** once, after the next draw (a list puts the focus back where it was) */
  afterDraw: (() => void) | null = null;
  card: CardData | null = null;
  env: CardEnv | null = null;
  private readonly hold = new HoldToConfirm();
  private ring: SVGRectElement | null = null;
  private kept = new Map<string, Kept>();
  private used = new Set<string>();
  /** session seconds at which play was last seen running (for an outing nobody launched from Today) */
  private drawn = false;

  constructor(readonly p: Providers, private readonly host: { openToday(): void; openPause(): void }) {
    this.el = document.createElement('div');
    this.el.className = 'apv glass-buttons';
    this.bodyEl = document.createElement('div');
    this.bodyEl.className = 'apv-body pointing';
    this.el.append(this.bodyEl);
    // (main.tsx marks the page while a mouse is over it, so hover looks never stick after a touch)
    window.addEventListener('pointerover', (e) => this.bodyEl.classList.toggle('pointing', e.pointerType === 'mouse'));
    for (const t of ['pointerdown', 'mousedown', 'mousemove', 'wheel', 'touchstart', 'touchmove', 'contextmenu'] as const) this.el.addEventListener(t, (e) => e.stopPropagation());
    // (Library.tsx and Controls.tsx lay themselves out differently on a narrow or a short page)
    for (const q of ['(max-width:939px)', '(max-height:530px) and (max-width:939px)']) window.matchMedia(q).addEventListener('change', () => { if (this.env) this.refresh(); });
    this.el.addEventListener('scroll', () => { /* the compositor reads each panel's place every frame */ }, { passive: true });
  }

  // ------------------------------------------------------------------ the plan and the outing

  /** the next outing: the game's own length and mood, and the character chosen for it */
  get plan(): Plan {
    const t = this.p.today();
    const planned = this.p.ui.get('planBody');
    const bodies = this.p.bodies();
    const body = typeof planned === 'string' && bodies.some((b) => b.id === planned) ? planned : (this.active?.body ?? this.p.who().id);
    return { body, length: t.length, mood: t.mood };
  }
  planBody(id: string): void { this.p.ui.set('planBody', id); }
  body(id: string): Body { return this.p.bodies().find((b) => b.id === id) ?? this.p.who(); }
  minutesOf(length: string): number { return (this.p.today().lengths.find((l) => l.id === length) ?? { minutes: 10 }).minutes; }
  /** seconds into the outing under way */
  get elapsed(): number { return this.active ? Math.max(0, Math.floor(this.p.session().playSec - this.active.startedAt)) : 0; }
  /** main.tsx `attempt`: the last leap, where the game has one that can be compared */
  get attempt(): Attempt { return this.p.leap() ?? { samples: null, meters: [], tier: '', first: this.p.session().leaps === 0 }; }
  /** the bay is being played in and nobody launched from Today (a run that starts in the water): that is an outing too */
  private adopt(): void {
    if (this.active || this.completed) return;
    const t = this.p.today();
    this.active = { body: this.p.who().id, length: t.length, mood: t.mood, minutes: this.minutesOf(t.length), startedAt: 0 };
  }

  // ------------------------------------------------------------------ navigation (main.tsx go, back, reset, launch, resume, finish, home)

  get from(): Page | undefined { return this.stack[this.stack.length - 1]?.page; }
  get exitLabel(): string { const prev = this.from; return prev ? `Back to ${prev}` : 'Return to play'; }

  go(next: Page, state: ViewState = {}): void {
    if (next === this.page) return;
    if (next === 'Today' && this.page === 'Settings' && this.from === 'Today') { this.back(); return; }
    if (next === 'Paused') { this.reset('Paused'); return; }
    if (next === 'Finish') {
      if (!this.active) return;
      this.stack = [{ page: 'Paused', view: {}, focus: 'Finish session' }];
    } else {
      const focus = document.activeElement;
      this.stack.push({ page: this.page, view: this.viewState, scroll: this.el.scrollTop, focus: focus?.getAttribute('data-return') || focus?.getAttribute('aria-label') || focus?.textContent || '' });
    }
    this.viewState = state;
    if (next === 'Controls') this.topic = state.help ?? (this.page === 'Today' ? this.plan.body : (this.active?.body ?? this.plan.body));
    this.show(next);
  }
  back(): void {
    const item = this.stack.pop();
    if (!item) {
      if (this.page === 'Today') return;
      if (this.active) this.resume(); else this.home();
      return;
    }
    this.viewState = item.view;
    this.restore = item;
    this.show(item.page);
  }
  private reset(next: Page): void { this.stack = []; this.restore = null; this.viewState = {}; this.show(next); }
  /** Today's action: begin the planned outing. With one under way it asks first (once) whether to finish it. */
  launch(): void {
    if (this.active) { this.go('Finish'); return; }
    const plan = this.plan;
    if (this.p.ui.get('introduced') !== true) this.p.ui.set('introduced', true);
    if (this.p.who().id !== plan.body) this.p.become(plan.body);
    this.completed = null;
    this.clearResult();
    this.active = { ...plan, minutes: this.minutesOf(plan.length), startedAt: this.p.session().playSec };
    this.stack = []; this.restore = null; this.viewState = {};
    this.p.begin();
    this.env?.dismiss();
  }
  resume(): void { if (this.active) { this.stack = []; this.restore = null; this.viewState = {}; this.env?.dismiss(); } }
  /** end the outing under way: the game answers with its own results (the 'ending' card), which are shown as Summary */
  finish(): void {
    if (!this.active) return;
    this.completed = { ...this.active, elapsedSec: this.elapsed };
    this.clearResult();
    this.active = null;
    this.stack = []; this.restore = null; this.viewState = {};
    this.p.finish();
    // (a build with nothing that answers a finish: the results are what this session measured)
    window.setTimeout(() => { if (this.completed && this.page !== 'Summary') this.show('Summary'); }, 400);
  }
  private clearResult(): void { this.reflection = { feeling: -1, effort: -1 }; this.asked = { feeling: false, effort: false }; this.lookChoice = -1; }
  /** Done on the results: back to Today, with the plan as it was left and a clean history */
  home(): void {
    const env = this.env, card = this.card;
    this.completed = null;
    this.stack = []; this.restore = null; this.viewState = {};
    if (card && card.kind === 'ending' && env) {
      const got: Record<string, number | undefined> = {};
      if (this.reflection.feeling >= 0) got.felt = this.reflection.feeling + 1;
      if (this.reflection.effort >= 0) got.effort = this.reflection.effort + 1;
      const done = (card.actions ?? []).find((a: { id: string; primary?: boolean }) => a.primary) ?? (card.actions ?? [])[0];
      env.act(done ? done.id : 'done', got);
      window.setTimeout(() => this.host.openToday(), 0);
    } else this.show('Today');
  }

  // ------------------------------------------------------------------ the card slot

  /** the view of a card (cards.ts mounts it; the same element every time) */
  view(card: CardData, env: CardEnv): CardView {
    const wasOpen = !!this.env;
    this.card = card; this.env = env;
    this.hold.reset();
    const next = this.pageOf(card);
    if (next === 'Paused' || (next !== 'Today' && next !== 'Summary' && next !== 'Notice' && next !== 'Card')) this.adopt();
    if (card.kind === 'ending') {
      // (the game ended the outing itself: its time was up, or its own Finish was pressed)
      if (!this.completed) {
        const was = this.active ?? { body: this.p.who().id, length: this.plan.length, mood: this.plan.mood, minutes: this.minutesOf(this.plan.length), startedAt: 0 };
        this.completed = { ...was, elapsedSec: Math.max(0, Math.floor(this.p.session().playSec - was.startedAt)) };
        this.clearResult();
      }
      this.active = null;
    }
    if (!wasOpen || next === 'Summary' || next === 'Notice' || next === 'Card' || next === 'Today') { this.stack = []; this.restore = null; this.viewState = this.stateOf(card); }
    else this.viewState = this.stateOf(card);
    this.show(next, true);
    return {
      el: this.el, layout: 'shell', label: next,
      frame: (dt, arms) => this.tick(dt, arms),
      key: (e) => this.key(e),
      primary: () => null,
      dispose: () => { this.env = null; openMenu()?.close(); },
    };
  }
  private pageOf(card: CardData): Page {
    if (card.kind === 'today') return 'Today';
    if (card.kind === 'log' || card.kind === 'guide') return 'The log';
    if (card.kind === 'ending') return 'Summary';
    if (card.kind === 'notice') return 'Notice';
    if (card.kind === 'credits') return 'Credits';
    if (card.kind === 'menu') {
      const page = ((card.data ?? {}) as { page?: string }).page ?? 'menu';
      if (page === 'bodies') return 'Bodies & craft';
      if (page === 'help') return 'Help';
      if (page === 'keys') return 'Controls';
      if (page === 'gear') return 'Settings';
      return 'Paused';
    }
    return 'Card';
  }
  private stateOf(card: CardData): ViewState {
    if (card.kind === 'guide') return { tab: 1 };
    return {};
  }

  // ------------------------------------------------------------------ drawing

  /** keep a live control (a selector, a switch, a rail, tabs) across redraws of its page, so a lens in flight carries on.
   *  While a page is being drawn again in place, what comes back stands in for the control (a slot): the control
   *  itself never leaves the document, so nothing of its motion is cut. */
  keep(key: string, make: () => Kept, next: Record<string, unknown>): { el: HTMLElement } {
    this.used.add(key);
    let k = this.kept.get(key);
    if (k) k.update(next); else { k = make(); this.kept.set(key, k); }
    if (this.patching && k.el.isConnected) {
      const slot = document.createElement('apv-slot');
      this.slots.set(slot, k.el);
      return { el: slot };
    }
    return { el: k.el };
  }
  private patching = false;
  private slots = new Map<Element, HTMLElement>();
  /** put every kept control where its slot stands in a tree that is not on the page yet */
  private settle(tree: Element): void {
    for (const slot of Array.from(tree.querySelectorAll('apv-slot'))) { const real = this.slots.get(slot); if (real) slot.replaceWith(real); else slot.remove(); }
  }
  /** make `old` (on the page) into `next` (just built). Everything is replaced by its new node, with its new
   *  listeners, except the kept controls and the elements they stand in, which stay exactly where they are. */
  private morph(old: Element, next: Element): void {
    for (const a of Array.from(old.attributes)) if (!next.hasAttribute(a.name)) old.removeAttribute(a.name);
    for (const a of Array.from(next.attributes)) if (old.getAttribute(a.name) !== a.value) old.setAttribute(a.name, a.value);
    const had = Array.from(old.childNodes);
    const want: Node[] = [];
    for (const n of Array.from(next.childNodes)) {
      if (n instanceof Element && n.localName === 'apv-slot') { const real = this.slots.get(n); if (real) want.push(real); continue; }
      const inner = n instanceof Element ? n.querySelector('apv-slot') : null;
      if (n instanceof Element && inner) {
        const real = this.slots.get(inner);
        const o = real ? had.find((c): c is Element => c instanceof Element && c !== real && c.contains(real)) : undefined;
        if (o && o.nodeName === n.nodeName && !want.includes(o)) { this.morph(o, n); want.push(o); continue; }
        this.settle(n);
      }
      want.push(n);
    }
    let cursor: ChildNode | null = old.firstChild;
    const move = (old as unknown as { moveBefore?: (n: Node, ref: Node | null) => void }).moveBefore;
    for (const w of want) {
      if (w === cursor) { cursor = cursor.nextSibling; continue; }
      if (move && w.isConnected && old.isConnected && w.parentNode) { try { move.call(old, w, cursor); continue; } catch { /* not movable in place: inserted below */ } }
      old.insertBefore(w, cursor);
    }
    while (cursor) { const gone: ChildNode = cursor; cursor = cursor.nextSibling; gone.remove(); }
  }
  private show(next: Page, fresh = false): void {
    const changed = next !== this.page || fresh || !this.drawn;
    if (changed) { for (const k of this.kept.values()) k.destroy(); this.kept.clear(); }
    if (next !== this.page) { this.calibration = null; this.said = ''; }
    this.page = next;
    this.draw(changed);
  }
  /** draw the page again in place (a preference changed something it shows) */
  refresh(): void { this.draw(false); }
  private draw(changed: boolean): void {
    const p = this.p;
    this.drawn = true;
    this.el.dataset.theme = p.ui.dark() ? 'dark' : 'light';
    const large = p.ui.large();
    if (this.el.classList.contains('large') !== large) { this.el.classList.toggle('large', large); window.dispatchEvent(new Event('resize')); }
    this.el.dataset.page = this.page;
    const active = document.activeElement as HTMLElement | null;
    const inside = active && this.bodyEl.contains(active) && !active.closest('dialog') ? active : null;
    const label = inside ? inside.getAttribute('data-return') || inside.getAttribute('aria-label') || inside.textContent || '' : '';
    const top = this.el.scrollTop;
    this.used = new Set();
    this.onEscape = null;
    const before = this.bodyEl.querySelector(':scope > main');
    this.patching = !changed && !!before;
    this.slots.clear();
    let main: HTMLElement;
    try { main = this.build(); } finally { this.patching = false; }
    if (!changed && before && before.className === main.className) this.morph(before, main);
    else {
      this.settle(main);
      openMenu()?.close();
      this.bodyEl.replaceChildren(main);
    }
    this.slots.clear();
    for (const [key, k] of Array.from(this.kept)) if (!this.used.has(key)) { k.destroy(); this.kept.delete(key); }
    this.ring = null;
    if (changed) {
      // main.tsx: scroll and focus return to where the player was; a new page starts at its title
      const r = this.restore; this.restore = null;
      this.el.scrollTop = r?.scroll ?? 0;
      const found = r?.focus ? this.byLabel(r.focus) : null;
      const title = this.el.querySelector<HTMLElement>('h1');
      if (found) found.focus({ preventScroll: true });
      else if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
    } else {
      this.el.scrollTop = top;
      if (inside) { if (inside.isConnected) inside.focus({ preventScroll: true }); else this.byLabel(label)?.focus({ preventScroll: true }); }
    }
    const after = this.afterDraw; this.afterDraw = null;
    if (after) after();
  }
  private byLabel(label: string): HTMLElement | null {
    return Array.from(this.el.querySelectorAll<HTMLElement>('button,a')).find((e) => (e.getAttribute('data-return') || e.getAttribute('aria-label') || e.textContent) === label) ?? null;
  }
  private build(): HTMLElement {
    switch (this.page) {
      case 'Today': return todayPage(this);
      case 'Summary': return summaryPage(this);
      case 'Paused': return pausePage(this);
      case 'Settings': return settingsPage(this);
      case 'Input': case 'Flight': return setupPage(this);
      case 'Controls': return controlsPage(this);
      case 'Stand tall': case 'Sea trial': return calibrationPage(this);
      case 'The log': case 'Bodies & craft': return libraryPage(this);
      default: return infoPage(this);
    }
  }

  // ------------------------------------------------------------------ keys and the held pose

  /** main.tsx's key handler: Esc goes back (from play it pauses, which the game's own Esc does); M is the sound */
  private key(e: KeyboardEvent): boolean {
    if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return false;
    const menu = openMenu();
    if (menu) { if (e.key === 'Escape') { menu.close(); return true; } return false; }
    const t = e.target as HTMLElement | null;
    if (t instanceof HTMLInputElement && (t.type !== 'range' || e.key !== 'Escape')) {
      if (e.key === 'Escape' && this.onEscape && this.onEscape()) return true;
      return false;
    }
    if (e.key !== 'Escape') return false;
    if (e.repeat) return true;
    if (this.onEscape && this.onEscape()) return true;
    if (this.page === 'Paused') this.resume();
    else if (this.page === 'Summary') this.home();
    else if (this.page === 'Notice' || this.page === 'Card') this.env?.dismiss();
    else if (this.page === 'Today' && !this.stack.length) { /* Today has nowhere to go back to: the outing starts from its own button */ }
    else this.back();
    return true;
  }
  /** a page may take Esc first (a list puts its Find away) */
  onEscape: (() => boolean) | null = null;

  /** both arms raised and held presses the page's one action, where it has one */
  private tick(dt: number, arms: { raised: number; confidence: number } | null): void {
    const live = this.p.input() !== 2;
    const fired = this.hold.update(dt, live && arms ? arms.raised : null, arms ? arms.confidence : 0);
    const primary = this.el.querySelector<HTMLElement>('main [data-primary]');
    const progress = this.hold.progress;
    if (primary && progress > 0.02) {
      if (!this.ring || !this.ring.isConnected) {
        primary.insertAdjacentHTML('beforeend', '<svg class="apv-hold" preserveAspectRatio="none" aria-hidden="true"><rect x="1.5" y="1.5" rx="22" pathLength="100" stroke-dasharray="0 100"/></svg>');
        this.ring = primary.querySelector('.apv-hold rect');
      }
      this.ring?.setAttribute('stroke-dasharray', `${(progress * 100).toFixed(1)} 100`);
    } else if (this.ring) { this.ring.ownerSVGElement?.remove(); this.ring = null; }
    if (fired && primary) primary.click();
    // Stand tall shows the body layer's own progress: drawn again when it moves
    if (this.page === 'Stand tall' && this.calibration) {
      const s = this.p.standTall();
      const seen = s ? `${s.phase}|${s.calibrations}|${Math.round(s.progress * 20)}` : 'none';
      if (seen !== this.calSeen) { this.calSeen = seen; this.refresh(); }
    }
  }

  /** a card of the interface is on the screen */
  get isOpen(): boolean { return !!this.env; }
  /** for the game's own Esc while playing: open Paused */
  pause(): void { this.host.openPause(); }
}
