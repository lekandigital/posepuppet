// Hand-written stand-ins for the gsap 3.13.0 features tidewater-design's src/Liquid.tsx uses (the game has no
// gsap): gsap.to / gsap.delayedCall on gsap's ticker, and Draggable.create(proxy, { type: "x", trigger, ... }).
// Each constant is quoted from tidewater-design/node_modules/gsap/src (3.13.0) beside its use.
//
// Not carried over from Draggable, on purpose:
//   - its duplicate mouse* / touch* listeners. Pointer events only, as every current browser takes that path
//     (Draggable ignores the duplicate touch events itself: their identifiers do not match the pointer id);
//   - its synthetic click 50 ms after a tap ("gsap.delayedCall(0.05, syntheticClick)"): the browser's own
//     click always arrives first, and Liquid's track only acts on keyboard clicks (detail 0);
//   - bounds, snapping, inertia, auto-scroll and the z-index boost of the (never attached) proxy element.

// ------------------------------------------------------------------ ticker (gsap-core.js 891-945)

type Tick = (time: number) => void;

/** gsap's root timeline: tweens and delayed calls, in the order they were made */
const animations: Tick[] = [];
/** Draggable's `_renderQueue`: drags render after the timeline, once a frame */
const renders: Array<() => void> = [];
let startTime = Date.now();
let lastUpdate = startTime;
/** seconds; `gsap.ticker.time` */
let time = 0;
let frame = 0;
let dispatching = false;

function advance(): void {
  const elapsed = Date.now() - lastUpdate;
  // "_lagThreshold = 500, _adjustedLag = 33": after a stall, time moves on by 33 ms only
  if (elapsed > 500 || elapsed < 0) startTime += elapsed - 33;
  lastUpdate += elapsed;
  time = (lastUpdate - startTime) / 1000;
}

function loop(): void {
  advance();
  // (gsap asks for the next frame before it dispatches this one)
  frame = requestAnimationFrame(loop);
  dispatching = true;
  for (const fn of animations.slice()) fn(time);
  for (const fn of renders.slice()) fn();
  dispatching = false;
  rest();
}

/**
 * gsap's ticker sleeps after 120 idle frames (`autoSleep: 120`). This one stops at the end of the first frame
 * that finds nothing left, or at once when a tween or a drag is killed, so a destroyed control leaves no frame
 * behind. A drag's release does not stop it: the settle made in that release starts from the last frame's time,
 * as it does on gsap's running ticker.
 */
function rest(): void {
  if (frame && !dispatching && !animations.length && !renders.length) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
}

/** `_ticker.wake()`: time is brought up to date before anything is placed on the timeline */
function wake(): void {
  if (frame) return;
  advance();
  frame = requestAnimationFrame(loop);
}

function drop<T>(list: T[], item: T): void {
  const i = list.indexOf(item);
  if (i >= 0) list.splice(i, 1);
}

export interface Killable {
  kill(): void;
}

export interface TweenVars {
  /** seconds */
  duration: number;
  /** seconds */
  delay: number;
  /** the value now; read when the tween first renders, as gsap reads its start value */
  get(): number;
  /** the value to reach */
  to: number;
  set(value: number): void;
  onUpdate?(): void;
  onComplete?(): void;
}

/** `gsap.to(target, { [property]: to, duration, delay, onUpdate, onComplete })` for one number */
export function tween(vars: TweenVars): Killable {
  wake();
  // a tween starts at the timeline's time when it is made (the last frame's, while frames are running) plus its delay
  const startAt = time + vars.delay;
  let from = 0;
  let change = 0;
  let initted = false;
  let dead = false;
  const kill = (): void => {
    if (dead) return;
    dead = true;
    drop(animations, tick);
    rest();
  };
  const tick: Tick = (now) => {
    if (dead) return;
    const t = now - startAt;
    if (t < 0) return;
    if (!initted) {
      initted = true;
      from = vars.get();
      change = vars.to - from;
    }
    const done = t >= vars.duration;
    // the default ease: "_defaults.ease = _easeMap["quad.out"]", "p => 1 - (1 - p) ** power" with power 2
    const ratio = done ? 1 : 1 - (1 - t / vars.duration) ** 2;
    // _renderPlain: "Math.round((data.s + data.c * ratio) * 1000000) / 1000000"
    vars.set(Math.round((from + change * ratio) * 1000000) / 1000000);
    vars.onUpdate?.();
    if (done && !dead) {
      kill();
      vars.onComplete?.();
    }
  };
  animations.push(tick);
  return { kill };
}

/** `gsap.delayedCall(delay, fn)` */
export function delayedCall(delay: number, fn: () => void): Killable {
  wake();
  const at = time + delay;
  let dead = false;
  const kill = (): void => {
    if (dead) return;
    dead = true;
    drop(animations, tick);
    rest();
  };
  const tick: Tick = (now) => {
    if (dead || now < at) return;
    kill();
    fn();
  };
  animations.push(tick);
  return { kill };
}

/** `gsap.set(el, { [name]: value })` for a custom property: gsap writes numbers rounded to six places (_renderPlain) */
export function setVar(el: HTMLElement, name: string, value: number): number {
  const rounded = Math.round(value * 1000000) / 1000000;
  el.style.setProperty(name, String(rounded));
  return rounded;
}

/** `gsap.utils.clamp`: "value < min ? min : value > max ? max : value" */
export const clamp = (min: number, max: number, value: number): number => (value < min ? min : value > max ? max : value);

// ------------------------------------------------------------------ Draggable (Draggable.js), type "x"

export interface Drag {
  /** page coordinates of the pointer, as Draggable reports them */
  pointerX: number;
  pointerY: number;
  /** how far the dragged x moved since the frame before */
  deltaX: number;
  isPressed: boolean;
  isDragging: boolean;
  /** `Draggable.startDrag(event)`: press whatever the 30 ms rule says, and count it as a drag */
  startDrag(e: PointerEvent): void;
  kill(): void;
}

export interface DragVars {
  onPress(drag: Drag): void;
  onDrag(drag: Drag): void;
  onRelease(drag: Drag): void;
}

/** "minimumMovement = vars.minimumMovement || 2" */
const MINIMUM_MOVEMENT = 2;
/** "_round = value => Math.round(value * 10000) / 10000" */
const round4 = (value: number): number => Math.round(value * 10000) / 10000;
/** `_touchEventLookup`: the event types Draggable treats as a touch or its pointer twin */
const TOUCH_EVENT_LOOKUP: Record<string, true> = { touchstart: true, touchmove: true, touchend: true, touchcancel: true, pointerdown: true, pointermove: true, pointerup: true, pointercancel: true };
/** "_isAndroid = (nav && nav.userAgent.toLowerCase().indexOf("android") !== -1)" */
const IS_ANDROID = typeof navigator !== 'undefined' && navigator.userAgent.toLowerCase().indexOf('android') !== -1;
/** "capture = capture || (_supportsPassive ? {passive: false} : null)" */
const NOT_PASSIVE: AddEventListenerOptions = { passive: false };
/**
 * Draggable listens on the document as events bubble up to it. The game's page stops some events from
 * leaving it (touchstart and contextmenu among them), so the document's listeners here take them on the
 * way down instead; nothing else about them differs.
 */
const ON_DOCUMENT: AddEventListenerOptions = { capture: true, passive: false };
const preventDefault = (e: Event): void => e.preventDefault();
/** "_emptyFunc = () => false" */
const emptyFunc = (): boolean => false;

/** `_dragCount` and `_isMultiTouching`, shared by every drag as they are in Draggable */
let dragCount = 0;
let isMultiTouching = false;

/**
 * What `Draggable.create(document.createElement("div"), { type: "x", trigger, allowContextMenu: true,
 * dragClickables: true, onPress, onDrag, onRelease })` does to `trigger`, for pointer events. The detached
 * proxy element only ever held a number (its x); here that number is `x` / `renderedX`.
 */
export function createDrag(trigger: HTMLElement, vars: DragVars): Drag {
  const doc = trigger.ownerDocument;
  const win = doc.defaultView ?? window;
  let enabled = false;
  let startPointerX = 0;
  let startPointerY = 0;
  let startElementX = 0;
  /** the proxy's x (`self.x`), and the x last rendered (`gsCache.x`) */
  let x = 0;
  let renderedX = 0;
  let dirty = false;
  let dragged = false;
  let isDispatching = false;
  let listening = false;
  let touchID: number | null = null;
  let touchDragAxis: 'x' | 'y' | null = null;
  let allowNativeTouchScrolling: false | 'y' = false;
  let isPreventingDefault = false;
  let pointerEvent: MouseEvent | null = null;
  let clickTime = 0;
  let dragEndTime = 0;
  let clickDispatch = 0;
  let trustedClickDispatch = 0;

  // "this method gets called on every tick ... it's better than applying the values inside the mousemove"
  const render = (): void => {
    if (dirty) {
      self.deltaX = x - renderedX; // "self.deltaX = x - parseFloat(gsCache.x)"
      renderedX = x;
      if (!isDispatching) {
        isDispatching = true;
        vars.onDrag(self);
        isDispatching = false;
      }
    }
    dirty = false;
  };

  const setPointerPosition = (pointerX: number, pointerY: number): void => {
    self.pointerX = pointerX;
    self.pointerY = pointerY;
    let yChange = pointerY - startPointerY;
    let xChange = pointerX - startPointerX;
    if (yChange < MINIMUM_MOVEMENT && yChange > -MINIMUM_MOVEMENT) yChange = 0;
    if (xChange < MINIMUM_MOVEMENT && xChange > -MINIMUM_MOVEMENT) xChange = 0;
    const nx = round4(startElementX + xChange);
    // type "x" never moves the proxy's y, which stays 0: any 2 px of vertical travel also counts as a move
    const ny = round4(yChange);
    if (x !== nx || ny !== 0) {
      x = nx;
      dirty = true;
      if (!self.isDragging && self.isPressed) self.isDragging = dragged = true;
    }
  };

  // `_onMultiTouchDocument`: a second finger anywhere stops the drag following the first
  const countTouches = (e: TouchEvent): void => {
    isMultiTouching = dragCount < e.touches.length;
  };

  const listen = (): void => {
    if (listening) return;
    listening = true;
    // "pointer-based touches ... don't remain locked to the original target ... so we must use the document instead"
    doc.addEventListener('pointerup', onUp, ON_DOCUMENT);
    doc.addEventListener('pointermove', onMove, ON_DOCUMENT);
    doc.addEventListener('pointercancel', onUp, ON_DOCUMENT);
    doc.addEventListener('touchstart', countTouches, ON_DOCUMENT);
    doc.addEventListener('touchend', countTouches, ON_DOCUMENT);
    doc.addEventListener('touchcancel', countTouches, ON_DOCUMENT);
  };
  const unlisten = (): void => {
    if (!listening) return;
    listening = false;
    doc.removeEventListener('pointerup', onUp, true);
    doc.removeEventListener('pointermove', onMove, true);
    doc.removeEventListener('pointercancel', onUp, true);
    doc.removeEventListener('touchstart', countTouches, true);
    doc.removeEventListener('touchend', countTouches, true);
    doc.removeEventListener('touchcancel', countTouches, true);
    win.removeEventListener('touchforcechange', preventDefault);
    isMultiTouching = false;
  };

  // "called when the mouse is pressed (or touch starts)"
  const onPress = (e: PointerEvent, force?: boolean): void => {
    // "_getTime() - clickTime < 30": a press within 30 ms of the last click is taken for the same gesture
    if (!enabled || self.isPressed || (e.type === 'pointerdown' && !force && Date.now() - clickTime < 30 && pointerEvent && TOUCH_EVENT_LOOKUP[pointerEvent.type])) {
      if (isPreventingDefault && enabled) e.preventDefault();
      return;
    }
    dragged = false;
    pointerEvent = e;
    listen();
    touchDragAxis = null;
    // type "x" leaves vertical panning to the browser, unless this press is for a context menu (allowContextMenu: true)
    allowNativeTouchScrolling = e.ctrlKey || e.which > 2 ? false : 'y';
    isPreventingDefault = !allowNativeTouchScrolling;
    if (isPreventingDefault) {
      e.preventDefault();
      win.addEventListener('touchforcechange', preventDefault, NOT_PASSIVE);
    }
    touchID = e.pointerId ? e.pointerId : null;
    dragCount++;
    if (renders.indexOf(render) < 0) renders.push(render);
    wake();
    startPointerY = self.pointerY = e.pageY;
    startPointerX = self.pointerX = e.pageX;
    // recordStartPositions(): the proxy starts from the x it was last rendered at
    x = renderedX;
    startElementX = round4(renderedX);
    self.isPressed = true;
    trigger.style.cursor = 'grabbing'; // "_defaultCursor === "grab" ? "grabbing" : _defaultCursor"
    vars.onPress(self);
  };
  const onDown = (e: PointerEvent): void => onPress(e);

  // "called every time the mouse/touch moves"
  const onMove = (e: PointerEvent): void => {
    if (!enabled || isMultiTouching || !self.isPressed) {
      if (isPreventingDefault && enabled) e.preventDefault();
      return;
    }
    pointerEvent = e;
    if (e.pointerId && touchID && e.pointerId !== touchID) return;
    if (allowNativeTouchScrolling && !touchDragAxis) {
      // "Android browsers force us to decide on the first "touchmove" event if we should allow the default (scrolling) behavior"
      const dx = Math.abs(e.pageX - startPointerX);
      const dy = Math.abs(e.pageY - startPointerY);
      if (dx !== dy && (dx > MINIMUM_MOVEMENT || dy > MINIMUM_MOVEMENT)) {
        const axis = dx > dy ? 'x' : 'y';
        touchDragAxis = axis;
        if (axis !== allowNativeTouchScrolling) win.addEventListener('touchforcechange', preventDefault, NOT_PASSIVE);
        if (IS_ANDROID && axis === allowNativeTouchScrolling) {
          onRelease(e);
          return;
        }
      }
    }
    if ((!allowNativeTouchScrolling || (touchDragAxis && allowNativeTouchScrolling !== touchDragAxis)) && e.cancelable !== false) {
      e.preventDefault();
      isPreventingDefault = true;
    } else if (isPreventingDefault) isPreventingDefault = false;
    setPointerPosition(e.pageX, e.pageY);
  };

  // "called when the mouse/touch is released"
  const onRelease = (e: MouseEvent | null, force?: boolean): void => {
    const id = e ? (e as PointerEvent).pointerId : 0;
    // (Draggable also lets an event through whose target is its target; that is the detached proxy, so never)
    if (!enabled || !self.isPressed || (e && touchID != null && !force && id && id !== touchID)) {
      if (isPreventingDefault && e && enabled) e.preventDefault();
      return;
    }
    self.isPressed = false;
    const wasDragging = self.isDragging;
    const isContextMenuRelease = !!e && (e.ctrlKey || e.which > 2);
    const axis = touchDragAxis;
    unlisten();
    // a move that no frame has rendered yet is dropped, as Draggable drops it
    dirty = false;
    if (wasDragging) {
      dragEndTime = Date.now();
      self.isDragging = false;
    }
    drop(renders, render);
    trigger.style.cursor = 'grab';
    dragCount--;
    if (e) {
      pointerEvent = e;
      self.pointerX = e.pageX;
      self.pointerY = e.pageY;
    }
    if (isContextMenuRelease && e) {
      e.preventDefault();
      isPreventingDefault = true;
      vars.onRelease(self);
    } else if (e && !wasDragging) {
      isPreventingDefault = false;
      vars.onRelease(self);
      // "we have to immediately call onRelease() on the first touchmove event, but that shouldn't trigger a "click""
      if ((!IS_ANDROID || e.type !== 'touchmove') && e.type.indexOf('cancel') === -1) clickTime = Date.now();
    } else {
      if (e && wasDragging && (!allowNativeTouchScrolling || (axis && allowNativeTouchScrolling === axis)) && e.cancelable !== false) {
        isPreventingDefault = true;
        e.preventDefault();
      } else isPreventingDefault = false;
      vars.onRelease(self);
    }
  };
  const onUp = (e: PointerEvent): void => onRelease(e);

  // "this was a huge pain in the neck to align all the various browsers": the click that follows a drag is
  // swallowed ("time - dragEndTime < 50"), and so is a second click within 100 ms of a tap ("time - clickTime < 100")
  const onClick = (e: MouseEvent): void => {
    const now = Date.now();
    const recentlyClicked = now - clickTime < 100;
    const recentlyDragged = now - dragEndTime < 50;
    const alreadyDispatched = recentlyClicked && clickDispatch === clickTime;
    const defaultPrevented = !!pointerEvent && pointerEvent.defaultPrevented;
    const alreadyDispatchedTrusted = recentlyClicked && trustedClickDispatch === clickTime;
    const trusted = e.isTrusted;
    if (alreadyDispatched || recentlyDragged) e.stopImmediatePropagation();
    if (recentlyClicked && !defaultPrevented && (!alreadyDispatched || (trusted && !alreadyDispatchedTrusted))) {
      if (trusted && alreadyDispatched) trustedClickDispatch = clickTime;
      clickDispatch = clickTime;
      return;
    }
    if (self.isPressed || recentlyDragged || recentlyClicked) {
      if (!trusted || !e.detail || !recentlyClicked || defaultPrevented) e.preventDefault();
    }
    if (!recentlyClicked && !recentlyDragged && !dragged) pointerEvent = e;
  };

  // "_addListener(_doc, "contextmenu", function() { ... if (_lookup[p].isPressed) { _lookup[p].endDrag(); } })"
  const onContextMenu = (): void => {
    if (self.isPressed) onRelease(pointerEvent, true);
  };

  const self: Drag = {
    pointerX: 0,
    pointerY: 0,
    deltaX: 0,
    isPressed: false,
    isDragging: false,
    startDrag(e) {
      onPress(e, true);
      if (!self.isDragging) self.isDragging = dragged = true;
    },
    kill() {
      if (!enabled) return;
      // disable(): the styles and listeners enable() set are taken off again
      trigger.style.removeProperty('cursor');
      touchAction(null);
      trigger.style.removeProperty('-webkit-touch-callout');
      trigger.removeEventListener('pointerdown', onDown);
      trigger.removeEventListener('click', onClick, true);
      doc.removeEventListener('contextmenu', onContextMenu, true);
      trigger.ondragstart = trigger.onselectstart = null;
      trigger.style.removeProperty('user-select');
      trigger.style.removeProperty('-webkit-user-select');
      unlisten();
      drop(renders, render);
      rest();
      // (Draggable leaves `_dragCount` raised when it is killed mid-press; that would blunt the two-finger check for good)
      if (self.isPressed) dragCount--;
      enabled = false;
      dirty = false;
      self.isDragging = self.isPressed = false;
    },
  };

  /** `_setTouchActionForAllDescendants(triggers, value)` */
  function touchAction(value: string | null): void {
    for (const el of [trigger, ...Array.from(trigger.querySelectorAll<HTMLElement | SVGElement>('*'))]) {
      if (value) el.style.touchAction = value;
      else el.style.removeProperty('touch-action');
    }
  }

  // enable(): type "x" gives "pan-y", the cursor is Draggable's default "grab", text selection and native dragging are off
  touchAction('pan-y');
  trigger.addEventListener('pointerdown', onDown, NOT_PASSIVE);
  trigger.addEventListener('click', onClick, true);
  doc.addEventListener('contextmenu', onContextMenu, true);
  trigger.style.cursor = 'grab';
  if ('webkitTouchCallout' in trigger.style) trigger.style.setProperty('-webkit-touch-callout', 'none');
  trigger.ondragstart = trigger.onselectstart = emptyFunc;
  trigger.style.userSelect = 'none';
  trigger.style.setProperty('-webkit-user-select', 'none');
  enabled = true;
  return self;
}
