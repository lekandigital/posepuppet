// Tidewater's host for Astra's interface (07 Glass).
//
// Astra's package (pkg/, mounted by mount.ts) is the interface. It draws every screen, every control and the
// glass, and it holds no game: it takes state through `update()` and says what the player asked for through
// events. This file is the other half, and it is all the game-specific code there is:
//
//   the picture     the game's own canvas is Astra's `scene`. The app draws and submits its frame, then calls the
//                   arcade's per-frame update; `frame()` here runs in that update and calls `present()`, so the
//                   glass refracts the frame that has just been drawn, in the same animation frame.
//   state in        `Game.read()` once a frame: who the player is, speed, the outing's clock, kicks, leaps, the
//                   flight and the float. Session values are sent when they change, at most 20 times a second.
//   requests out    every Astra event is one call on `Game`. Nothing is simulated here.
//   the bay held    while any page but Play is showing, the kernel holds a card of kind 'menu' that pauses the
//                   game (the same seam every other owner's card uses), so other modules see a card open.
//   one owner for   a key pressed in a menu is pressed in the frame's document: the game's listeners, which are
//   each input      on the window of the page, never hear it. During Play a key that is not Astra's own (Escape,
//                   M, Tab) and is not on a focused control is passed to the game once; what Astra itself derives
//                   from that same key (kick from Space, dive from C, a turn from an arrow) is then ignored, so a
//                   press is one action. A press on a button or on the water reaches the game through Astra's
//                   event only. A key that arrives in the page's own document is moved into the frame first.
//   cues            which of Astra's cues has the water, and for how long, follows the timing of Astra's example
//                   host (example/water.ts): this file decides nothing about how a cue looks or where it sits.
//   the body        Astra's "active" character is whoever the player IS in the bay, read every frame. A swimmer who
//                   boards a boat at the float, or a rower the game puts back in the water, changes it (`embark`):
//                   the outing and its clock go on, the display, the dial and the keys become that body's.
//   another         the line another owner has for the player now (the fleet's offer of a craft, a craft's own
//   owner's line    advice, 02's line for the current) is sent as the session's `hint`: Astra shows it where it has
//                   nothing more pressing of its own.

import './host.css';
import { mountFrame, astraSupported, type Astra, type Mounted } from './mount';
import { isOwn } from './own';
import type { AstraEvent, Attempt, Conditions, Journal, Page, Plan, Prefs, Session, SignalAction, Subject, Update, Week } from './pkg/types/index';

export type { Prefs, Plan, Page, Session, Subject, Journal, Week, Attempt, Conditions, SignalAction };
type Notice = NonNullable<Session['notice']>;
export type Dock = Session['dock'];

/** a body or a craft the game can launch */
export interface GameSubject extends Subject {
  id: string;
  /** the top of the speed dial, in km/h */
  limit: number;
}

/** What the game is doing now. Every value is the game's own; null means nothing in this build measures it. */
export interface Reading {
  /** id of who the player is in the bay */
  subject: string;
  speedKmh: number;
  /** seconds of this outing (it holds while the bay is held) */
  elapsed: number;
  /** a director's own clock for the outing, or null: the plan's minutes less `elapsed` */
  remaining: number | null;
  kicks: number;
  leaps: number;
  bestM: number;
  diving: boolean;
  /** how hard the swimmer is working, 0 to 1 */
  power: number;
  turn: number;
  pitch: number;
  flight: { altitude: number; course: 'free' | 'up' | 'down'; landed: boolean } | null;
  dock: { state: Dock; boarded: boolean } | null;
  /** 0 full body, 1 seated, 2 keyboard */
  input: 0 | 1 | 2;
  /** the body is being tracked and has gone out of view */
  lost: boolean;
  /** seconds left of a recentering in progress, or null */
  centering: number | null;
  /** both arms raised and held, 0 to 1 */
  hold: number;
  /** the player is heading out of the bay and near its limit: Astra's "Edge of the bay" is due */
  edge: boolean;
  /** `edge` has just ended because the player turned for home (then "Back on course" is said), not because it was said long enough */
  turnedBack: boolean;
  /** the line another owner has for the player now, or null */
  hint: string | null;
}

/** a part of the game this adapter reads, and whether the build has it */
export interface Provider {
  id: string;
  /** as it is said in `missing()`: '06 sound' */
  name: string;
  present: boolean;
  /** what the interface does without it */
  without: string;
}

export interface Game {
  canvas(): HTMLCanvasElement | null;
  subjects(): GameSubject[];
  read(): Reading;
  /** the last leap as the game measured it, or null */
  attempt(): Attempt | null;
  week(): Week;
  log(): Journal;
  conditions(): Conditions;
  /** every preference Astra shows, as the game holds it now */
  prefs(): Partial<Prefs>;
  /** the player changed one preference in Astra */
  setPref(key: keyof Prefs, value: Prefs[keyof Prefs]): void;
  /** begin the outing: become the character, with the plan's length and liveliness */
  launch(plan: Plan): void;
  /** end the outing now (the player confirmed) */
  finish(): void;
  /** the results were read and put away */
  ended(): void;
  /** hold or release the bay */
  hold(on: boolean): void;
  /** something in the game ends an outing when its time is up */
  timed(): boolean;
  /** a key of the game's own, pressed for the player by a control on the screen */
  key(code: string, down: boolean): void;
  /** one kick, stroke or beat, for a press of Astra's Kick or Row or a tap on the water */
  kick(): void;
  /** does the game itself act on this key for the body in hand (then Astra's own reading of the key is not used) */
  nativeKey(code: string): boolean;
  /** a key that is nobody's just now (a boat that is tied up is not rowed): it is not passed on */
  blocks?(code: string): boolean;
  /** the pointer was pressed on the open water in flight: the game's own pointer lock is asked for */
  aimStart?(): void;
  aimLocked?(): boolean;
  /** a key the player pressed during play, passed on as it was */
  pass(e: KeyboardEvent): void;
  /** the pointer steering a flight: -1 to 1 */
  steer(turn: number, pitch: number): void;
  /** stop a dive that was being held, without the burst (false: the game has no such thing) */
  cancelDive(): boolean;
  /** one of Astra's on-water actions. False: nothing in this build takes it. */
  signal(action: SignalAction): boolean;
  calibrate(trial: boolean): void;
  /** seconds of a calibration in progress, -1 while idle */
  calibration(): number;
  reflect(feeling: number, effort: number): void;
  backup: { read(): Promise<unknown>; write(value: Prefs): Promise<void> };
  /** the first press of a visit (it wakes the sound) */
  wake(): void;
  /** every part of the game the adapter reads, and whether this build has it */
  providers(): Provider[];
  /** what Astra shows that nothing in this build supplies, in a few words each */
  missing(): string[];
}

export interface HostState {
  mounted: boolean;
  shown: boolean;
  page: Page | null;
  active: Plan | null;
  completed: Plan | null;
  notice: string | null;
  errors: string[];
  missing: string[];
  providers: Provider[];
  /** id of the body in the bay, as last read; and how many times the active character followed it */
  subject: string | null;
  embarked: number;
  /** script-made second clicks stopped after a touch on a small switch */
  doubledClicksStopped: number;
  /** milliseconds `present()` took, averaged; and how many times a second the session was sent */
  presentMs: number;
  feedHz: number;
  passed: number;
  dropped: number;
  remounts: number;
}

const OWN_KEYS = new Set(['Escape', 'KeyM', 'Tab']);
const MINUTES = [4, 10, 18];
const SESSION_MS = 50; // (the example host sends a flight 20 times a second)

/** Which cue has the water. The durations are example/water.ts's. */
class Cues {
  notice: Notice | undefined;
  until = 0;
  pending: 'place' | 'week' | undefined;
  private wasCentering = false;
  private wasLost = false;
  private wasEdge = false;
  private kicks = 0;
  private leaps = 0;
  private armsOffered = false;
  private minuteSaid = false;

  reset(): void {
    this.notice = 'start'; this.until = 7; this.pending = undefined;
    this.wasCentering = this.wasLost = this.wasEdge = false;
    this.kicks = this.leaps = 0; this.armsOffered = false; this.minuteSaid = false;
  }
  quiet(): void { this.notice = undefined; this.until = 0; }
  say(n: Notice, until: number): void { this.notice = n; this.until = until; }
  /** the player has become another body in the middle of an outing: its own tally begins, and nothing is offered again */
  embarked(r: Reading, e: number): void {
    this.kicks = r.kicks; this.leaps = r.leaps; this.armsOffered = true;
    if (this.notice === 'start' || this.notice === 'arms' || !this.notice) { this.notice = undefined; this.until = e; }
  }

  step(r: Reading, e: number, limit: number, who: GameSubject | undefined): void {
    const dock = r.dock?.state ?? 'open', fly = who?.type === 'Fly';
    // a cue's time is up (a recentering ends as "Centered")
    if (this.notice && e >= this.until) this.notice = undefined;
    // ---- the body: recentering, then out of view. These hold the water while they last.
    const centering = r.input !== 2 && r.centering !== null;
    if (centering) this.say('center', e + Math.max(1, Math.ceil(r.centering as number)));
    else if (this.wasCentering) this.say('ready', e + 3);
    this.wasCentering = centering;
    const lost = r.input !== 2 && r.lost && !centering;
    if (lost) this.say('frame', Number.POSITIVE_INFINITY);
    else if (this.wasLost && this.notice === 'frame') this.quiet();
    this.wasLost = lost;
    if (this.notice === 'frame' || this.notice === 'center') return;
    // ---- the edge of the bay, and the way back
    if (r.edge && !this.wasEdge) this.say('edge', Number.POSITIVE_INFINITY);
    else if (!r.edge && this.wasEdge && this.notice === 'edge') { if (r.turnedBack) this.say('return', e + 3); else this.quiet(); }
    this.wasEdge = r.edge;
    // ---- a kick or a leap: the tally shows for five seconds, and the opening hint has done its work
    if (r.kicks !== this.kicks || r.leaps !== this.leaps) {
      this.kicks = r.kicks; this.leaps = r.leaps;
      if (!this.notice || this.notice === 'start' || this.notice === 'arms') { this.notice = undefined; this.until = e + 5; }
    }
    if (this.notice === 'start' && (r.turn || r.pitch)) this.quiet();
    // ---- something found, or a day of the week earned: said when the water is quiet
    if (this.pending && !this.notice && dock === 'open' && !r.diving &&
      (!fly || (!!r.flight && r.flight.altitude > 0.45 && r.flight.course === 'free' && Math.abs(r.pitch) < 0.1 && Math.abs(r.turn) < 0.25))) {
      this.say(this.pending, e + 5);
      this.pending = undefined;
    }
    // ---- the body's own pause, offered once to a dolphin that has not yet moved
    if (!this.armsOffered && dock === 'open' && !this.notice && !r.diving && r.input !== 2 && e === 8 && !r.kicks && !r.leaps && who?.name === 'Dolphin') {
      this.armsOffered = true;
      this.say('arms', e + 7);
    }
    if (this.notice === 'arms' && r.input === 2) this.notice = undefined;
    // ---- one minute left
    if (!this.minuteSaid && limit > 60 && (r.remaining ?? limit - e) <= 60 && (r.remaining ?? limit - e) > 55 && !this.notice) {
      this.minuteSaid = true;
      this.say('minute', e + 5);
    }
  }
}

export class AstraHost {
  private m: Mounted | null = null;
  private ui: Astra | null = null;
  private el: HTMLElement;
  private shown = false;
  private page: Page = 'Today';
  private prefs: Prefs | null = null;
  private cues = new Cues();
  private subjects: GameSubject[] = [];
  private subjectsKey = '';
  private sent: Partial<Session> = {};
  private sentAt = 0;
  private sentOther = '';
  private otherAt = 0;
  private attempt: Attempt | null = null;
  /** the outing that has ended: its figures stay as they were while its results are read */
  private frozen = false;
  /** the game ended the outing itself (its time was up): Astra's `finish` is then only an echo */
  private ending = false;
  private held = new Set<string>();
  private diving = false;
  private woke = false;
  private errors: string[] = [];
  private presentMs = 0;
  private feeds = 0;
  private feedHz = 0;
  private hzAt = 0;
  private passed = 0;
  private dropped = 0;
  private remounts = 0;
  private subjectNow: string | null = null;
  /** script-made clicks stopped after a touch on a switch (oneTouchOneSwitch) */
  private doubled = 0;
  private otherBody = 0;
  private embarkedN = 0;
  private calibrating: 'stand' | 'trial' | null = null;
  /** the outing under way, as Astra launched it (names, as Astra holds them) */
  private active: Plan | null = null;
  private sentRemaining: number | null = null;
  private sentHold = 0;
  private sentCal = -1;
  private sentLimit = 0;
  /** a card of another owner's is open over the interface: the keys are that card's */
  private yielding = false;
  /** Astra is steering a flight by the pointer (it was pressed on the open water, and not yet released) */
  private aiming = false;
  /** the outing's whole seconds, as last read (the game is read once a frame, in `frame`, and nowhere else) */
  private elapsedNow = 0;
  /** called when the page changes (the module keeps the kernel's card in step) */
  onPage: (page: Page) => void = () => {};

  constructor(private game: Game, private opts: { preview?: boolean; exact?: boolean } = {}) {
    this.el = document.createElement('div');
    this.el.className = 'ba-astra';
    // (laid out at full size from the start, so that Astra measures its controls as they will be; only not seen yet)
    this.el.dataset.up = '0';
  }

  static supported(): boolean { return astraSupported(); }
  get element(): HTMLElement { return this.el; }
  get mounted(): boolean { return !!this.ui; }
  get isShown(): boolean { return this.shown; }
  get current(): Page { return this.page; }
  get api(): Astra | null { return this.ui; }
  get frameWindow(): Window | null { return this.m ? this.m.win : null; }

  /** Mount once. Rejects when Astra's surface cannot start here (the caller falls back to the earlier interface). */
  async mount(before: Node | null): Promise<void> {
    document.body.insertBefore(this.el, before);
    const g = this.game;
    this.subjects = g.subjects();
    this.subjectsKey = this.rosterKey(this.subjects);
    const prefs = g.prefs();
    await this.open(g.canvas() ?? undefined, { page: 'Today', preferences: prefs, speedLimit: (this.sentLimit = this.limitOf(prefs.animal)) });
    // a key that arrives in the page itself belongs in the frame: that is where the interface listens
    window.addEventListener('keydown', (e) => this.onPageKey(e), true);
    window.addEventListener('keyup', (e) => this.onPageKey(e), true);
    window.addEventListener('focus', () => { if (this.shown) this.focus(); });
    // the pointer given back by the browser (its own Escape): Astra is told as its own Escape would tell it, so the
    // first Escape releases the aim and the next one pauses
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement || !this.aiming || !this.m) return;
      this.aiming = false;
      const W = this.m.win as Window & { KeyboardEvent: typeof KeyboardEvent };
      this.m.doc.body.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
      this.focus();
    });
  }

  /** start Astra's surface in a new frame, and listen in that frame */
  private async open(scene: HTMLCanvasElement | undefined, first: Update & { page: Page; active?: Plan | null; completed?: Plan | null }): Promise<void> {
    const g = this.game;
    this.m = await mountFrame(this.el, {
      scene,
      manualFrames: !!scene,
      preview: !!this.opts.preview,
      subjects: this.subjects.map(({ name, group, type, note, floats }) => ({ name, group, type, note, floats })),
      week: g.week(),
      log: g.log(),
      conditions: g.conditions(),
      backup: g.backup,
      onEvent: (e) => this.onEvent(e),
      ...first,
    }, !!this.opts.exact);
    this.ui = this.m.ui;
    this.prefs = this.ui.read().preferences;
    const w = this.m.win;
    w.addEventListener('error', (e) => this.fail(String((e as ErrorEvent).message || e)));
    w.addEventListener('unhandledrejection', (e) => this.fail(String((e as PromiseRejectionEvent).reason)));
    w.addEventListener('keydown', (e) => this.onFrameKey(e), true);
    w.addEventListener('keyup', (e) => this.onFrameKey(e), true);
    // (the first press of a visit wakes the sound: a mouse's press counts as the player's act when it goes down, a
    // finger's when it lifts)
    w.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') this.wake(); this.onFramePointer(e); }, true);
    w.addEventListener('pointerup', () => this.wake(), true);
    w.addEventListener('blur', () => this.release());
    this.oneTouchOneSwitch(w);
  }

  /** One touch, one switch. Astra's small switch (Liquid.tsx, one of its protected files) is turned by its drag
   *  library when a touch ends on it, and then a second time by its own click handler: on every touch browser but
   *  Android's that library follows a tap with `element.click()`, a script-made click whose `detail` is 0, and the
   *  handler takes a click of detail 0 for a keyboard press. The switch ends where it began (measured on Astra's own
   *  reference build with no game, 10 touches of 10, and in the game, 5 of 5: checks/touch-probe.mjs). A keyboard
   *  press is a TRUSTED click, so the two can be told apart: a script-made click on a switch within 400 ms of a touch
   *  ending on that same switch is stopped here, in the frame's window, before Astra's handler hears it. Nothing of
   *  Astra's is changed; a mouse, a keyboard and a drag are untouched. */
  private oneTouchOneSwitch(w: Window): void {
    let touched: Element | null = null, at = 0;
    const SWITCH = '.switch-root.binary .liquid-toggle';
    const onSwitch = (e: Event): Element | null => { const t = e.target as Element | null; return t && t.closest ? t.closest(SWITCH) : null; };
    const ended = (e: Event): void => { const t = onSwitch(e); if (t) { touched = t; at = performance.now(); } };
    w.addEventListener('touchend', ended, true);
    w.addEventListener('pointerup', (e) => { if ((e as PointerEvent).pointerType === 'touch' || (e as PointerEvent).pointerType === 'pen') ended(e); }, true);
    w.addEventListener('click', (e) => {
      if (e.isTrusted || (e as MouseEvent).detail !== 0 || !touched || performance.now() - at > 400 || onSwitch(e) !== touched) return;
      touched = null;
      e.stopImmediatePropagation();
      e.preventDefault();
      this.doubled++;
    }, true);
  }

  /** Take Astra's surface down and put it up again where it was: the page, the outing under way and its figures, the
   *  preferences. (Its frame, its React tree, its WebGL context and every listener in the frame go with the old one.)
   *  `scene` gives it another picture to draw under the glass: a machine whose browser presents no WebGPU canvas
   *  (the box) has the playtest harness's mirror canvas instead. The back stack is not kept. */
  async remount(scene?: HTMLCanvasElement): Promise<void> {
    const old = this.ui;
    if (!old) return;
    const snap = old.read(), page = this.page;
    this.release();
    this.ui = null;
    old.destroy();
    this.sent = {}; this.sentOther = ''; this.otherAt = 0;
    await this.open(scene ?? this.game.canvas() ?? undefined, {
      page, active: snap.active, completed: snap.completed, preferences: snap.preferences, session: snap.session, attempt: snap.attempt,
      speedLimit: snap.speedLimit, remaining: snap.remaining, calibration: snap.calibration,
    });
    this.remounts++;
    if (this.shown) { this.m?.win.dispatchEvent(new Event('resize')); this.focus(); }
  }

  private fail(message: string): void {
    if (this.errors.length < 12) this.errors.push(message.slice(0, 240));
    console.warn('[ui] Astra:', message);
  }

  /** bring the interface up over the bay (the bay is running behind it) */
  show(): void {
    if (!this.ui || this.shown) return;
    this.shown = true;
    this.el.dataset.up = '1';
    this.m?.win.dispatchEvent(new Event('resize'));
    document.documentElement.setAttribute('data-ba-ui', 'astra');
    this.focus();
    this.onPage(this.page);
  }
  focus(): void { if (this.shown && this.m && !this.yielding) { this.m.frame.focus({ preventScroll: true }); this.ui?.focus(); } }

  /** go to one of Astra's pages (a request from the rest of the game: the field guide key, a finished outing) */
  go(page: Page, view: Parameters<Astra['show']>[1] = {}): void { this.ui?.show(page, view); }

  // ------------------------------------------------------------------ once a frame

  frame(now: number): void {
    const ui = this.ui;
    if (!ui || !this.shown) return;
    const g = this.game;
    const r = g.read();
    this.elapsedNow = Math.max(0, Math.floor(r.elapsed));
    let active = this.active;
    const who = this.subjects.find((s) => s.id === r.subject);
    this.subjectNow = r.subject;
    // ---- the body: the outing's character is whoever the player is in the bay now (three frames running, so that
    // the frame in which a craft is being boarded or left decides nothing)
    if (active && !this.frozen && who && who.name !== active.animal) {
      if (++this.otherBody >= 3) {
        this.otherBody = 0;
        this.active = active = { ...active, animal: who.name };
        ui.embark(who.name);
        this.embarkedN++;
        this.release(); this.otherAt = 0;
        this.cues.embarked(r, Math.max(0, Math.floor(r.elapsed)));
      }
    } else this.otherBody = 0;
    // ---- the outing's figures
    if (active && !this.frozen) {
      const e = Math.max(0, Math.floor(r.elapsed));
      const limit = MINUTES[active.duration] * 60;
      if (this.page === 'Play') this.cues.step(r, e, limit, who);
      // a leap the game has measured since the last frame
      const a = g.attempt();
      const upd: Update = {};
      if (a && a !== this.attempt) {
        this.attempt = a;
        upd.attempt = a;
        const peak = a.samples ? Math.max(...a.samples) : 0;
        if (this.cues.notice !== 'frame' && this.cues.notice !== 'center') this.cues.say(peak > 0 ? 'leap' : 'tryAgain', e + 5);
      }
      const s: Partial<Session> = {
        speed: Math.max(0, Math.round(r.speedKmh * 10) / 10),
        elapsed: e,
        kick: r.kicks, leaps: r.leaps, best: Math.round(r.bestM * 100) / 100,
        dive: r.diving, power: Math.round(r.power * 100) / 100,
        turn: Math.round(r.turn * 50) / 50, pitch: Math.round(r.pitch * 50) / 50,
        altitude: r.flight ? Math.round(Math.max(0, Math.min(1, r.flight.altitude)) * 200) / 200 : 0,
        course: r.flight ? r.flight.course : 'free',
        landed: r.flight ? r.flight.landed : false,
        dock: r.dock ? r.dock.state : 'open',
        boarded: r.dock ? r.dock.boarded : false,
        notice: this.cues.notice, until: this.cues.until, pending: this.cues.pending,
        hint: this.page === 'Play' && r.hint ? r.hint : undefined,
        // (an outing under way has not ended: the last outing's word is taken down)
        ended: undefined,
      };
      const delta: Partial<Session> = {};
      let changed = false, urgent = false;
      for (const key of Object.keys(s) as (keyof Session)[]) {
        // (a value not sent yet is sent even when it is "nothing": a line that has ended must be taken down)
        if (key in this.sent && s[key] === this.sent[key]) continue;
        (delta as Record<string, unknown>)[key] = s[key];
        changed = true;
        if (key !== 'speed' && key !== 'turn' && key !== 'pitch' && key !== 'altitude' && key !== 'power') urgent = true;
      }
      if (changed && (urgent || now - this.sentAt >= SESSION_MS)) {
        Object.assign(this.sent, delta);
        this.sentAt = now;
        upd.session = delta;
      }
      const remaining = r.remaining === null ? null : Math.max(0, Math.ceil(r.remaining));
      if (remaining !== this.sentRemaining) upd.remaining = this.sentRemaining = remaining;
      const hold = Math.round(Math.max(0, Math.min(1, r.hold)) * 50) / 50;
      if (hold !== this.sentHold) upd.hold = this.sentHold = hold;
      if (upd.session || upd.attempt || upd.remaining !== undefined || upd.hold !== undefined) { ui.update(upd); this.feeds++; }
      // both arms raised and held: Astra draws the hold; when it is complete the pause (or the resume) is done here, once
      if (hold > 0 && this.page === 'Play' && this.cues.notice !== 'frame' && this.cues.notice !== 'center' && (!this.cues.notice || this.cues.notice === 'arms' || this.cues.notice === 'start')) this.cues.say('arms', e + 2);
      if (hold >= 1) { if (this.page === 'Play') { this.cues.quiet(); ui.show('Paused', { gesture: true }); } else if (this.page === 'Paused') ui.resume(); }
      // the plan's time is up and nothing else in the game ends an outing: the interface's clock does
      if (!g.timed() && e >= limit && this.page === 'Play') ui.finish();
    } else if (!active) {
      const hold = Math.round(Math.max(0, Math.min(1, r.hold)) * 50) / 50;
      if (hold !== this.sentHold) ui.update({ hold: (this.sentHold = hold) });
    }
    // ---- a calibration in progress
    if (this.calibrating) {
      const c = g.calibration();
      if (c !== this.sentCal) ui.update({ calibration: (this.sentCal = c) });
      const done = this.calibrating === 'trial' ? 40 : 3;
      if (c >= done) {
        ui.update({ preferences: { upright: true, ...(this.calibrating === 'trial' ? { calibrated: true } : {}) } });
        this.prefs = ui.read().preferences;
        this.calibrating = null;
      }
    }
    // ---- what changes slowly: the roster, the week, the log, the bay, and preferences changed by the game itself
    if (now - this.otherAt > 500) {
      this.otherAt = now;
      const upd: Update = {};
      const subjects = g.subjects();
      const key = this.rosterKey(subjects);
      if (key !== this.subjectsKey) {
        this.subjects = subjects; this.subjectsKey = key;
        upd.subjects = subjects.map(({ name, group, type, note, floats }) => ({ name, group, type, note, floats }));
      }
      const other = { week: g.week(), log: g.log(), conditions: g.conditions() };
      const sig = JSON.stringify(other);
      if (sig !== this.sentOther) { this.sentOther = sig; Object.assign(upd, other); }
      const mine = this.prefs, theirs = g.prefs();
      if (mine) {
        const diff: Partial<Prefs> = {};
        let any = false;
        for (const k of Object.keys(theirs) as (keyof Prefs)[]) if (theirs[k] !== undefined && theirs[k] !== mine[k]) { (diff as Record<string, unknown>)[k] = theirs[k]; any = true; }
        if (any) upd.preferences = diff;
      }
      const limit = this.limitOf((active ?? mine ?? { animal: undefined }).animal);
      if (limit !== this.sentLimit) upd.speedLimit = this.sentLimit = limit;
      if (Object.keys(upd).length) {
        ui.update(upd);
        if (upd.preferences) this.prefs = ui.read().preferences;
      }
    }
    if (now - this.hzAt >= 1000) { this.feedHz = Math.round((this.feeds * 1000) / (now - this.hzAt)); this.feeds = 0; this.hzAt = now; }
    // ---- the frame just drawn, under the glass
    const t = performance.now();
    ui.present();
    this.presentMs += (performance.now() - t - this.presentMs) * 0.05;
  }

  private rosterKey(list: GameSubject[]): string { return list.map((s) => `${s.id}:${s.name}:${s.group}:${s.type}:${s.floats ? 1 : 0}:${s.limit}:${s.note ?? ''}`).join('|'); }
  private limitOf(name: string | undefined): number { return this.subjects.find((s) => s.name === name)?.limit ?? 24; }
  private idOf(name: string): string { return this.subjects.find((s) => s.name === name)?.id ?? name; }

  // ------------------------------------------------------------------ what the player asked for

  /** was Astra's event raised by a key press in the frame (the game has that key already) */
  private fromKey(): boolean {
    const ev = (this.m?.win as (Window & { event?: Event }) | undefined)?.event;
    return !!ev && (ev.type === 'keydown' || ev.type === 'keyup');
  }

  private onEvent(e: AstraEvent): void {
    const g = this.game;
    switch (e.type) {
      case 'navigate': {
        const was = this.page;
        this.page = e.page;
        if (was === 'Play' && e.page !== 'Play') this.release();
        if (e.page !== 'Stand tall' && e.page !== 'Sea trial') this.calibrating = null;
        // Play reached with no outing begun (the game was asked to start on the water, with no Today): it begins now
        if (e.page === 'Play' && !this.active && !this.frozen && this.prefs) this.begin({ animal: this.prefs.animal, duration: this.prefs.duration, energy: this.prefs.energy });
        // Back on the water, the keys are the game's. Astra returns the focus to the button that opened the page
        // that was left (Controls, the gear): during play that would make Space press that button again, not kick.
        // As Astra itself does after a press on Kick or on the water, the focus is taken off the play display.
        if (e.page === 'Play') this.m?.win.requestAnimationFrame(() => { const a = this.m?.doc.activeElement as HTMLElement | null; if (this.page === 'Play' && a && a !== this.m?.doc.body && a.closest('main.play')) a.blur(); });
        if (this.shown) this.onPage(e.page);
        break;
      }
      case 'preferences': {
        const prev = this.prefs, next = e.preferences;
        this.prefs = { ...next };
        if (prev) for (const k of Object.keys(next) as (keyof Prefs)[]) if (next[k] !== prev[k]) g.setPref(k, next[k]);
        break;
      }
      case 'launch': this.begin(e.plan); break;
      case 'finish': {
        // the figures on the results page are this outing's, as they stood when it ended
        const mine = !this.ending;
        // (the player's own Finish is "early"; the interface's own clock, where nothing else in the game ends an
        // outing, is "time")
        if (mine) this.pushFinal(undefined, this.elapsedNow >= MINUTES[e.plan.duration] * 60 ? 'time' : 'early');
        this.frozen = true; this.ending = false; this.active = null;
        if (mine) g.finish();
        break;
      }
      case 'home': this.frozen = false; this.sent = {}; g.ended(); break;
      case 'resume': break;
      case 'kick':
        // (Space pressed during play has already gone to the game, where the game has a use for it)
        if (this.fromKey() && g.nativeKey('Space')) { this.dropped++; break; }
        g.kick();
        break;
      case 'dive':
        if (this.fromKey() && this.focusedControl() === null) { this.dropped++; break; }
        this.diving = true; g.key('KeyC', true);
        break;
      case 'burst':
        if (!this.diving) { this.dropped++; break; }
        this.diving = false; g.key('KeyC', false);
        break;
      case 'cancel':
        if (this.diving) { this.diving = false; if (!g.cancelDive()) g.key('KeyC', false); }
        break;
      case 'turn':
        if (this.fromKey()) { this.dropped++; break; }
        g.steer(e.turn, e.pitch);
        break;
      case 'signal': this.onSignal(e.action); break;
      case 'calibrate': this.calibrating = e.trial ? 'trial' : 'stand'; this.sentCal = -1; g.calibrate(e.trial); break;
      case 'reflect': g.reflect(e.feeling, e.effort); break;
    }
  }

  private begin(plan: Plan): void {
    const g = this.game;
    this.active = plan;
    this.sentRemaining = null; this.sentHold = 0;
    this.frozen = false; this.ending = false; this.attempt = g.attempt();
    this.sent = {}; this.diving = false;
    this.cues.reset();
    g.launch({ ...plan, animal: this.idOf(plan.animal) });
  }

  private onSignal(action: SignalAction): void {
    const g = this.game, c = this.cues, e = this.elapsedNow;
    switch (action) {
      case 'dismiss': c.quiet(); break;
      // (sound has its own control in the corner: it never replaces a cue. example/water.ts)
      case 'sound': if (!c.notice || c.notice === 'sound') c.say('sound', e + 3); break;
      case 'keys': g.signal(action); c.say('keys', e + 3); break;
      // ("Back on course" is said when she has turned: by the edge's own end for a swimmer, at once for an aircraft
      // whose aim was put on the float)
      case 'homeward':
        if (g.signal(action)) { if (c.notice !== 'edge' || this.subjects.find((x) => x.id === this.subjectNow)?.type === 'Fly') c.say('return', e + 3); } else c.quiet();
        // The player goes on swimming while she turns: the keys are the game's again at once. Astra leaves the focus
        // on the cue's button, where the next Space (a kick) would press "Turn back" a second time; as Astra itself
        // does after a press on Kick, the focus is taken off the play display.
        this.unfocusPlay();
        break;
      case 'released': this.aiming = false; g.signal(action); g.steer(0, 0); if (c.notice !== 'edge' && c.notice !== 'place') c.say('released', e + 3); break;
      case 'cast': if (g.signal(action)) c.say('cast', e + 4); break;
      case 'level': this.aiming = false; g.signal(action); g.steer(0, 0); break;
      default: if (g.signal(action)) c.quiet(); break;
    }
  }

  /** take the focus off whatever control of the play display has it, so that the next key is the game's */
  private unfocusPlay(): void {
    const m = this.m;
    if (!m) return;
    const blur = (): void => { const a = m.doc.activeElement as HTMLElement | null; if (this.page === 'Play' && a && a !== m.doc.body && a.closest('main.play')) a.blur(); };
    blur();
    m.win.requestAnimationFrame(blur);
  }

  /** something the game says while playing (a place found, a day of the week earned, a float passed, a best) */
  cue(kind: 'place' | 'week' | 'passed' | 'streak' | 'breach' | 'cast'): void {
    const c = this.cues, e = this.elapsedNow;
    if (kind === 'place' || kind === 'week') { if (!c.pending) c.pending = kind; return; }
    if (c.notice === 'frame' || c.notice === 'center') return;
    c.say(kind, e + (kind === 'passed' ? 3 : kind === 'breach' ? 5 : 4));
  }

  /** The game has ended the outing itself (its time was up, or another part of the game finished it): Astra goes to
   *  the results. `final` is the ended outing's own figures where the game gives them with its ending; without it
   *  they are read now. False: Astra has no outing under way, so the results are not Astra's to show. */
  ended(final?: { elapsed: number; kicks: number; leaps: number; bestM: number }, by?: string): boolean {
    const ui = this.ui;
    if (!ui) return false;
    if (this.frozen) return true; // (the player finished it from the interface: this is the game's answer to that)
    if (!this.active) return false;
    // How it ended is the game's to say (02: 'arrived' home, its 'time' ran out, or 'finish' was asked for by some
    // other part of the game). An outing the game ended itself is never "finished early": Astra's own guess, the
    // clock against the length's round minutes, called a current swum to its end early (02, 2026-12-25).
    this.pushFinal(final, by === 'finish' ? 'early' : 'time');
    this.frozen = true; this.ending = true;
    ui.finish();
    return true;
  }
  /** the last figures of the outing, sent whole before its results are shown */
  private pushFinal(final?: { elapsed: number; kicks: number; leaps: number; bestM: number }, ended?: 'time' | 'early'): void {
    const ui = this.ui;
    if (!ui) return;
    const r = final ?? this.game.read();
    this.cues.quiet();
    ui.update({ session: { elapsed: Math.max(0, Math.floor(r.elapsed)), kick: r.kicks, leaps: r.leaps, best: Math.round(r.bestM * 100) / 100, notice: undefined, until: 0, dive: false, speed: 0, hint: undefined, ended } });
    this.sent.ended = ended; this.sent.hint = undefined;
  }

  /** a card of another owner's opened over the interface (true) or closed (false): while it is open the keys are its own */
  yield(on: boolean): void {
    if (on === this.yielding) return;
    this.yielding = on;
    if (on) { this.release(); window.focus(); } else this.focus();
  }

  // ------------------------------------------------------------------ keys

  private focusedControl(): Element | null {
    const a = this.m?.doc.activeElement;
    return a && /^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(a.tagName) ? a : null;
  }
  private wake(): void { if (!this.woke) { this.woke = true; this.game.wake(); } }

  /** a press on the open water during a flight with mouse aim on: Astra begins to aim, and the game's own pointer
   *  lock is asked for in the same press (18's and 05's rule: a press on the game's canvas) */
  private onFramePointer(e: PointerEvent): void {
    if (this.page !== 'Play' || !this.active || e.button !== 0 || e.pointerType !== 'mouse' || !this.prefs?.aim) return;
    const t = e.target as Element | null;
    if (!t || !t.matches || !t.matches('main.play')) return;
    if (this.subjects.find((s) => s.name === this.active!.animal)?.type !== 'Fly') return;
    this.aiming = true;
    this.game.aimStart?.();
  }

  /** a key in the frame: during Play, a key that is the game's is given to the game, once */
  private onFrameKey(e: KeyboardEvent): void {
    if (e.type === 'keydown') this.wake();
    if (this.yielding) { e.stopImmediatePropagation(); e.preventDefault(); window.focus(); return; }
    const down = e.type === 'keydown';
    if (!down && this.held.has(e.code)) { this.held.delete(e.code); this.game.pass(e); this.passed++; return; }
    if (!down) return;
    if (this.page !== 'Play' || !this.shown) return;
    if (e.ctrlKey || e.metaKey || e.altKey || OWN_KEYS.has(e.code)) return;
    if (this.focusedControl()) return; // the key belongs to the control that has the focus
    if (this.game.blocks?.(e.code)) return; // nobody's just now (a boat that is tied up)
    // (a key that went down in a menu and is still down is not the game's: only a press made during play is)
    if (e.repeat && !this.held.has(e.code)) return;
    this.held.add(e.code);
    this.game.pass(e);
    this.passed++;
  }

  /** let go of everything the game was given (the window lost the focus, or a menu opened) */
  private release(): void {
    for (const code of this.held) this.game.key(code, false);
    this.held.clear();
    if (this.diving) { this.diving = false; if (!this.game.cancelDive()) this.game.key('KeyC', false); }
  }

  /** a key in the page itself, not from here: the interface is in the frame, so the key goes there */
  private onPageKey(e: KeyboardEvent): void {
    // (a key the interface itself gave the game is the game's: it goes on. Any other key, a person's or a playtest's,
    // belongs to the interface first.)
    if (!this.shown || !this.m || isOwn(e) || this.yielding) return;
    const t = e.target as HTMLElement | null;
    // (another owner's own field or dialog in the page keeps its keys)
    if (t && t !== document.body && t !== document.documentElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || !!t.closest('.ba-layer .is-on, dialog[open], .fly-sheet.open'))) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    e.stopImmediatePropagation();
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    this.focus();
    const W = this.m.win as Window & { KeyboardEvent: typeof KeyboardEvent };
    this.m.doc.body.dispatchEvent(new W.KeyboardEvent(e.type, { key: e.key, code: e.code, repeat: e.repeat, shiftKey: e.shiftKey, bubbles: true, cancelable: true }));
  }

  // ------------------------------------------------------------------ for checks and the state block

  state(): HostState {
    const snap = this.ui ? this.ui.read() : null;
    return {
      mounted: !!this.ui, shown: this.shown, page: this.ui ? this.page : null,
      active: this.active, completed: snap ? snap.completed : null,
      notice: this.cues.notice ?? null, errors: [...this.errors], missing: this.game.missing(), providers: this.game.providers(),
      subject: this.subjectNow, embarked: this.embarkedN, doubledClicksStopped: this.doubled,
      presentMs: Math.round(this.presentMs * 1000) / 1000, feedHz: this.feedHz, passed: this.passed, dropped: this.dropped, remounts: this.remounts,
    };
  }

  destroy(): void {
    this.release();
    this.ui?.destroy();
    this.ui = null; this.m = null; this.shown = false;
    this.el.remove();
    if (document.documentElement.getAttribute('data-ba-ui') === 'astra') document.documentElement.removeAttribute('data-ba-ui');
  }
}
