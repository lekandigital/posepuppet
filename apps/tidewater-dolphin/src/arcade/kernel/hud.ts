// The interface seam — typed slots on arcade.hud.
//
// No prompt other than 07 Glass writes DOM or CSS. Everyone else says WHAT to show by setting a
// slot with plain data; a renderer attached to that slot decides how it looks. Keel ships a plain
// default renderer for every slot (src/arcade/ui/default/, made from the interface as it was at
// 31a2e4e), so each agent sees its work at once; Glass replaces the renderers without changing
// the slots.
//
//   hud.bar        who the player is and how long they have moved          Slot<BarData>
//   hud.actions    the buttons on the bar (Places, Breach, Finish …)        KeyedSlot<BarAction>
//   hud.ring       the rhythm ring: pulse, quality, tier, coil              Slot<RingData>
//   hud.number     the one number during an event, or a running time       KeyedSlot<NumberData>
//   hud.cue        one line of instruction in world terms                   Slot<CueData>
//   hud.place      an arrival card                                          Signal<PlaceCardData>
//   hud.prompt     "Raise both arms to board the scull"                     Slot<PromptData>
//   hud.gauges     a craft's read-outs, as label and value pairs            Slot<GaugeRow[]>
//   hud.toast      a small notice                                           Signal<ToastData>
//   hud.card       ending, log, calibration, welcome back, as data          CardSlot
//   hud.help       what the body does in the current activity               HelpSlot
//
// World-anchored marks (a ghost, a buoy, a gate) are kernel.markers, not a slot.
// Everything in a slot is data: window.__ARCADE.state().hud shows it to the harness, so a playtest
// can check what the player was told without reading the page.

export interface SlotRenderer<T> { update(value: T | null): void; dispose?(): void }
export interface KeyedRenderer<T> { update(key: string, value: T | null): void; dispose?(): void }
export interface SignalRenderer<T> { show(value: T): void; dispose?(): void }

/** one value, or nothing */
export class Slot<T> {
  private value: T | null = null;
  private renderer: SlotRenderer<T> | null = null;

  set(v: T | null): void {
    this.value = v;
    this.renderer?.update(v);
  }

  get(): T | null {
    return this.value;
  }

  /** take over the drawing of this slot (the previous renderer is disposed) */
  attach(r: SlotRenderer<T>): void {
    this.renderer?.dispose?.();
    this.renderer = r;
    r.update(this.value);
  }
}

/** several values at once, each under its owner's key ('breach', 'passage', 'row:powerten') */
export class KeyedSlot<T> {
  private values = new Map<string, T>();
  private renderer: KeyedRenderer<T> | null = null;

  set(key: string, v: T | null): void {
    if (v === null) this.values.delete(key);
    else this.values.set(key, v);
    this.renderer?.update(key, v);
  }

  get(key: string): T | null {
    return this.values.get(key) ?? null;
  }

  entries(): [string, T][] {
    return [...this.values.entries()];
  }

  attach(r: KeyedRenderer<T>): void {
    this.renderer?.dispose?.();
    this.renderer = r;
    for (const [k, v] of this.values) r.update(k, v);
  }
}

/** something that happens once and fades by itself (an arrival, a toast) */
export class Signal<T> {
  private renderer: SignalRenderer<T> | null = null;
  /** the last one shown, and when (performance.now) */
  last: { value: T; ms: number } | null = null;

  show(v: T): void {
    this.last = { value: v, ms: typeof performance !== 'undefined' ? performance.now() : 0 };
    this.renderer?.show(v);
  }

  attach(r: SignalRenderer<T>): void {
    this.renderer?.dispose?.();
    this.renderer = r;
  }
}

// ------------------------------------------------------------------ what each slot carries

export interface BarData {
  /** who the player is: 'Dolphin', 'Single scull', 'On foot' */
  label: string;
  activeSec: number;
  /** the body is doing counted work right now (the live dot) */
  activeNow: boolean;
}

export interface BarAction {
  label: string;
  /** left to right (default 100) */
  order?: number;
  /** false hides the button (Breach is offered only to a dolphin) */
  visible?: boolean;
  /** a toggle: true or false; a plain button: undefined */
  pressed?: boolean;
  onPress(): void;
}

export interface RingData {
  /** counts up by one on every counted kick, stroke or wing beat: the ring pulses when it changes */
  beat: number;
  /** 0..1 quality of the last beat */
  quality: number;
  /** 0..3: ripple, swell, surge */
  tier: number;
  /** 0..1 fill of the coil during a dive */
  coil: number;
}

export interface NumberData {
  /** 'big': one large number with a unit and a meter (an event). 'timer': a small running time (a passage) */
  style: 'big' | 'timer';
  /** what it is: 'Breach · sprint', 'The colonnade run' */
  label: string;
  /** the number as text: '7.4', '0:31.2', '—' */
  value: string;
  unit?: string;
  /** 0..1, or omitted for no meter */
  meter?: number;
  /** one line under it: what to do now */
  cue?: string;
  /** a small last line: 'best 2.1 m · round 3' (plain text; put what matters most in `footStrong`) */
  foot?: string;
  footStrong?: string;
  /** 'ahead' colours the foot line as good news */
  tone?: 'ahead' | 'behind' | '';
  /** the mark thresholds for this number, lowest first (the default renderer does not draw them yet) */
  marks?: number[];
  /** a word the renderer may style by: 'rhythm', 'sprint', 'air', 'result' */
  phase?: string;
}

export interface CueData {
  text: string;
  /** a pose to show beside it: 'squat' | 'stand' | 'arms-up' | 'lean' | … (the default renderer shows the text only) */
  glyph?: string;
}

export interface PlaceCardData {
  name: string;
  text: string;
  first: boolean;
  /** places found so far, of how many */
  found: number;
  total: number;
}

export interface PromptData { key: string; text: string }
export type GaugeRow = [label: string, value: string];
export interface ToastData { text: string; ms?: number }
export interface HelpLine { move: string; does: string }

export interface CardData {
  /** which card: 'ending', 'guide', or a kind of your own. A kind the renderer does not know is drawn as a plain card from `plain` */
  kind: string;
  /** whatever that kind needs (see the default renderer for 'ending' and 'guide') */
  data?: unknown;
  /** the game holds still behind it (the ending); otherwise it runs on */
  pauses?: boolean;
  /** a card of any kind can always be drawn from this */
  plain?: { kicker?: string; title: string; sub?: string; rows?: [string, string][]; lines?: string[] };
  /** buttons: the first `primary` one is the default. The card closes after any of them */
  actions?: { id: string; label: string; primary?: boolean }[];
  /** called with the action's id (and anything the card collected, e.g. the two taps) when a button is pressed */
  onAction?(id: string, collected: Record<string, number | undefined>): void;
  /** called when the card is dismissed without a button (a click outside it) */
  onDismiss?(): void;
}

export interface CardRenderer { show(card: CardData): void; close(): void; dispose?(): void }

/** one modal card at a time */
export class CardSlot {
  private renderer: CardRenderer | null = null;
  current: CardData | null = null;

  /** 'none', or the kind of the card that is open */
  get open(): string {
    return this.current ? this.current.kind : 'none';
  }

  /** the open card holds the game still */
  get pauses(): boolean {
    return !!this.current && !!this.current.pauses;
  }

  show(card: CardData): void {
    this.current = card;
    this.renderer?.show(card);
  }

  /** close the card. `dismissed` = without a button (calls the card's onDismiss) */
  close(dismissed = false): void {
    const c = this.current;
    if (!c) return;
    this.current = null;
    this.renderer?.close();
    if (dismissed) c.onDismiss?.();
  }

  /** a button on the card was pressed (called by the renderer) */
  act(id: string, collected: Record<string, number | undefined> = {}): void {
    const c = this.current;
    if (!c) return;
    this.current = null;
    this.renderer?.close();
    c.onAction?.(id, collected);
  }

  attach(r: CardRenderer): void {
    this.renderer?.dispose?.();
    this.renderer = r;
    if (this.current) r.show(this.current);
  }
}

export interface HelpRenderer { set(title: string, lines: HelpLine[]): void; show(ms: number): void; dispose?(): void }

/** what the body does in the current activity: kept, and shown for a few seconds when asked */
export class HelpSlot {
  private renderer: HelpRenderer | null = null;
  title = '';
  lines: HelpLine[] = [];

  set(title: string, lines: HelpLine[]): void {
    this.title = title;
    this.lines = lines;
    this.renderer?.set(title, lines);
  }

  show(ms = 9000): void {
    this.renderer?.show(ms);
  }

  attach(r: HelpRenderer): void {
    this.renderer?.dispose?.();
    this.renderer = r;
    r.set(this.title, this.lines);
  }
}

/** world point → CSS pixels and distance, or null when it is behind the camera */
export type Projector = (x: number, y: number, z: number) => { x: number; y: number; dist: number } | null;

export class Hud {
  readonly bar = new Slot<BarData>();
  readonly actions = new KeyedSlot<BarAction>();
  readonly ring = new Slot<RingData>();
  readonly number = new KeyedSlot<NumberData>();
  readonly cue = new Slot<CueData>();
  readonly place = new Signal<PlaceCardData>();
  readonly prompt = new Slot<PromptData>();
  readonly gauges = new Slot<GaugeRow[]>();
  readonly toast = new Signal<ToastData>();
  readonly card = new CardSlot();
  readonly help = new HelpSlot();
  /** set by the arcade: where a world point is on screen */
  project: Projector = () => null;

  /** every slot as plain data, for window.__ARCADE.state().hud */
  snapshot(): Record<string, unknown> {
    return {
      bar: this.bar.get(),
      actions: Object.fromEntries(this.actions.entries().map(([k, a]) => [k, { label: a.label, visible: a.visible !== false, pressed: a.pressed ?? null }])),
      ring: this.ring.get(),
      number: Object.fromEntries(this.number.entries()),
      cue: this.cue.get(),
      place: this.place.last ? this.place.last.value : null,
      prompt: this.prompt.get(),
      gauges: this.gauges.get(),
      toast: this.toast.last ? this.toast.last.value : null,
      card: this.card.current ? { kind: this.card.current.kind, pauses: !!this.card.current.pauses, plain: this.card.current.plain ?? null, actions: this.card.current.actions ?? [] } : null,
      help: { title: this.help.title, lines: this.help.lines.length },
    };
  }
}
