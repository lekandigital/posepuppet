// The glass lens over a rail, and the slider built on it.
//
// A framework-free port of tidewater-design 087e3e8:
//   `rail`   is src/Rail.tsx: the optical layer only (span.rail). Liquid uses it for its stops and its switch.
//   `range`  is `Range` in src/Settings.tsx (lines 20-72): the slider itself, a native range input under the lens.
// The lens is Pallav Agarwal's liquid-glass-web-react engine (../vendor/liquid-glass-web-react, MIT), unmodified.
// The stylesheets are the design's own (approved/styles/rail.fit.css and friends); nothing is styled here.

import { h, setText } from '../../dom';
import { LiquidGlassEngine } from '../vendor/liquid-glass-web-react/src/core/engine';
import { attr, whenLaidOut, type Control } from './mount';
import { normalizeGlass } from './normalizeGlass';

export type { Control } from './mount';

/** Rail.tsx `RailHandle` */
export type RailHandle = {
  move(fraction: number): void;
  hold(pressed: boolean): void;
};

/** Rail.tsx `RailProps`, without `ref`: the handle's `move` and `hold` are on what `rail` returns */
export type RailProps = {
  stops?: number;
  binary?: boolean;
  fraction?: number;
};

/** Settings.tsx `Range` */
export type RangeProps = {
  label: string;
  multiplier?: boolean;
  min?: number;
  max?: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
};

function transparentRail(defs: HTMLElement, continuous: boolean): (angle: number) => void {
  const svg = normalizeGlass(defs);
  // A small mark can vanish completely at the edge of a text-sized lens.
  // Ease displacement back towards neutral at that rim so every part of
  // the dot traverses the glass. The blue cap instead needs a flat centre
  // and a limited rim so that the far edge cannot echo the fill.
  const stopProfile = Array.from({ length: 17 }, (_, i) => {
    const x = (i - 8) / 8;
    return 0.5 + 0.34 * x * (1 - 0.94 * x ** 4);
  }).join(' ');
  const transfer = document.createElementNS(svg, 'feComponentTransfer');
  transfer.setAttribute('in', 'map');
  transfer.setAttribute('result', 'map');
  for (const [axis, table] of [
    ['R', '0.36 0.405 0.456 0.5 0.5 0.5 0.544 0.595 0.64'],
    ['G', '0.16 0.26 0.38 0.46 0.5 0.54 0.62 0.74 0.84'],
  ]) {
    const fn = document.createElementNS(svg, 'feFunc' + axis);
    fn.setAttribute('type', 'table');
    fn.setAttribute('tableValues', continuous ? table : stopProfile);
    transfer.append(fn);
  }
  // Tilt the refracted rays near the moving rim. R encodes the horizontal
  // offset, so adding k*(R-0.5) to G leaves the neutral core stationary.
  const shear = document.createElementNS(svg, 'feColorMatrix');
  shear.setAttribute('in', 'map');
  shear.setAttribute('result', 'map');
  defs.querySelector('feComposite[result="map"]')!.after(transfer, shear);
  return (angle: number) => {
    const k = angle * (continuous ? 0.66 : 0.28);
    shear.setAttribute('values', `1 0 0 0 0  ${k} 1 0 0 ${-k / 2}  0 0 1 0 0  0 0 0 1 0`);
  };
}

type Optics = RailHandle & { destroy(): void };

/** the body of Rail's first layout effect; `container` is in the document and styled */
function optics(container: HTMLElement, stops: number): Optics {
  const filtered = container.querySelector<HTMLElement>('.rail-source')!;
  const shadow = container.querySelector<HTMLElement>('.rail-lens')!;
  const defsHost = container.querySelector<HTMLElement>('.rail-defs')!;
  const dots = Array.from(container.querySelectorAll('i'));
  const width = shadow.offsetWidth,
    height = shadow.offsetHeight;
  const inset = stops ? parseFloat(getComputedStyle(container).getPropertyValue('--stop')) : width / 2;
  const engine = new LiquidGlassEngine(
    { container, filtered, defsHost, shadow },
    {
      width,
      height,
      curvature: 0.85,
      depth: 8,
      glow: 0.15,
      edgeHighlight: 0.35,
      strength: 0.02,
      chromaticAberration: 0.25,
      quality: 256,
      blur: 0.24,
    },
  );
  const tilt = transparentRail(defsHost, !stops);
  tilt(0);
  let position = 0,
    held = false,
    intensity = 0,
    raf = 0;
  let impulse = 0,
    angle = 0,
    lastMove = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function move(f: number): void {
    const delta = f - position;
    position = f;
    const w = filtered.getBoundingClientRect().width;
    if (!w) return;
    const travel = w - 2 * inset;
    const cx = inset + travel * f;
    if (held && delta && !reduced.matches) {
      impulse = Math.tanh((delta * travel) / 6);
      lastMove = performance.now();
      if (!raf) raf = requestAnimationFrame(tick);
    }
    // A mark enlarges progressively as the lens crosses it. The same
    // displacement filter as Hubs bends its edges in either direction.
    dots.forEach((dot, i) => {
      const distance = Math.abs(f - i / (stops - 1)) * travel;
      const covered = Math.max(0, 1 - (2 * distance) / width);
      const focus = covered * covered * (3 - 2 * covered);
      dot.style.scale = String(1 + 0.85 * focus);
      dot.style.setProperty('--focus', focus * 100 + '%');
    });
    engine.setPosition(cx / w, 0.5);
  }
  // Same optical ramp as ToggleDemo. A reversal continues from the
  // previous frame. Neither the value nor the thumb lags behind the hand.
  function tick(): void {
    raf = 0;
    const target = Number(held && !reduced.matches);
    if (!target || performance.now() - lastMove > 46) impulse = 0;
    angle += (impulse - angle) * 0.27;
    if (reduced.matches || Math.abs(angle) < 0.003) angle = 0;
    tilt(angle);
    shadow.style.setProperty('--glint', (angle * 23).toFixed(2) + '%');
    intensity += (target - intensity) * 0.18;
    if (Math.abs(target - intensity) < 0.0125) intensity = target;
    engine.setOptions({
      strength: 0.02 + 0.022 * intensity,
      chromaticAberration: 0.25 + 0.4 * intensity,
      specular: 1 + 0.35 * intensity,
    });
    if (intensity !== target || angle || impulse) raf = requestAnimationFrame(tick);
  }
  function hold(pressed: boolean): void {
    if (held === pressed) return;
    held = pressed;
    cancelAnimationFrame(raf);
    if (reduced.matches) {
      held = false;
      intensity = 0;
      tick();
    } else raf = requestAnimationFrame(tick);
  }
  const observe = new ResizeObserver(() => move(position));
  observe.observe(filtered);
  return {
    move,
    hold,
    destroy() {
      observe.disconnect();
      cancelAnimationFrame(raf);
      engine.destroy();
    },
  };
}

/** a rail whose effects its owner runs: Liquid's own effects must follow the rail's, as a parent's follow its child's */
export type RailLayer = Control<RailProps> &
  RailHandle & {
    /** the lens element (span.rail-lens); it has a size once the rail is in the document and styled */
    probe: HTMLElement;
    /** run Rail's layout effects; the element must be in the document */
    mount(): void;
  };

// Only the optical layer is shared with Hubs. Liquid owns stop selection,
// GSAP and cancellation. A native range owns continuous input and keyboard.
export function railLayer(initial: RailProps = {}): RailLayer {
  let props: RailProps = { ...initial };
  /** `ref.current` */
  let lens: Optics | null = null;
  let mounted = false;

  const groove = h('span', 'rail-groove');
  const probe = h('span', 'rail-lens');
  const el = h('span', 'rail', { 'aria-hidden': 'true' }, h('span', 'rail-source', {}, groove), h('span', 'rail-defs'), probe);

  /** what Rail renders inside the groove: nothing (the switch), the detents (stops), or the fill (a slider) */
  function draw(): void {
    const { stops = 0, binary, fraction } = props;
    const first = groove.firstElementChild as HTMLElement | null;
    if (binary) groove.replaceChildren();
    else if (stops) {
      const detents = first?.className === 'detents' ? first : h('span', 'detents');
      while (detents.children.length > stops) detents.lastElementChild!.remove();
      while (detents.children.length < stops) detents.append(document.createElement('i'));
      if (detents !== first) groove.replaceChildren(detents);
    } else {
      const fill = first?.className === 'rail-fill' ? first : h('span', 'rail-fill');
      fill.style.width = (fraction ?? 0) * 100 + '%';
      if (fill !== first) groove.replaceChildren(fill);
    }
  }

  draw();
  return {
    el,
    probe,
    mount() {
      if (mounted) return;
      mounted = true;
      lens = optics(el, props.stops ?? 0);
      if (props.fraction != null) lens.move(props.fraction);
    },
    move(fraction) {
      lens?.move(fraction);
    },
    hold(pressed) {
      lens?.hold(pressed);
    },
    update(next) {
      const prev = props;
      props = { ...props, ...next };
      // Rail's first effect depends on [ref, stops]. (React would keep the old lens when only `binary` changes,
      // with the detents it found at first; no control changes kind in place, and a fresh lens is the sane reading.)
      const again = (props.stops ?? 0) !== (prev.stops ?? 0) || !!props.binary !== !!prev.binary;
      if (again) {
        lens?.destroy();
        lens = null;
      }
      draw();
      if (!mounted) return;
      if (!lens) lens = optics(el, props.stops ?? 0);
      // Rail's second effect: [fraction, ref]
      if (props.fraction !== prev.fraction && props.fraction != null) lens.move(props.fraction);
    },
    destroy() {
      lens?.destroy();
      lens = null;
      mounted = false;
    },
  };
}

/** `<Rail stops binary fraction />`: the lens layer on its own. It must sit where --thumb-width, --thumb-height and (with stops) --stop are defined. */
export function rail(initial: RailProps = {}): Control<RailProps> & RailHandle {
  const layer = railLayer(initial);
  const cancel = whenLaidOut(layer.probe, () => layer.mount());
  return {
    el: layer.el,
    update: (next) => layer.update(next),
    move: (fraction) => layer.move(fraction),
    hold: (pressed) => layer.hold(pressed),
    destroy() {
      cancel();
      layer.destroy();
    },
  };
}

/** React's useId */
let ids = 0;

/** `<Range label multiplier min max step value onChange />`: the slider (sensitivity, volume, music) */
export function range(initial: RangeProps): Control<RangeProps> {
  let props: RangeProps = { ...initial };
  const id = `apv-range-${++ids}`;
  const fractionOf = (p: RangeProps): number => {
    const { min = 0, max = 100 } = p;
    return (p.value - min) / (max - min);
  };

  const lens = railLayer({ fraction: fractionOf(props) });
  const cancel = whenLaidOut(lens.probe, () => lens.mount());
  const strong = h('strong');
  const output = h('output', '', { for: id, 'aria-hidden': 'true' });
  const input = h('input', '', { id, type: 'range' });
  const el = h('div', 'range', {}, h('label', '', { for: id }, strong), output, h('div', 'range-track', {}, lens.el, input));
  /** the value React's change tracking last saw: `onChange` fires once for each new value */
  let tracked = '';

  function draw(): void {
    const { label, multiplier = false, min = 0, max = 100, step = 1, value } = props;
    const text = multiplier ? value.toFixed(2) + '×' : value + '%';
    setText(strong, label);
    setText(output, text);
    attr(input, 'min', String(min));
    attr(input, 'max', String(max));
    attr(input, 'step', String(step));
    // a controlled input: its value is the prop, set after the limits it is checked against
    if (input.value !== String(value)) input.value = String(value);
    if (input.defaultValue !== String(value)) input.defaultValue = String(value);
    attr(input, 'aria-valuetext', multiplier ? value + ' times' : text);
    tracked = input.value;
    lens.update({ fraction: fractionOf(props) });
  }

  const release = (): void => lens.hold(false);
  const press = (e: PointerEvent): void => {
    if (e.isPrimary && e.button === 0) lens.hold(true);
  };
  const change = (): void => {
    if (input.value === tracked) return;
    // In React the parent re-rendered with the new value from inside `onChange`. A page here must not draw
    // itself again on every step (moving the input in the document ends the thumb's drag), so the slider
    // takes the value itself first; an `update({ value })` made from `onChange` still has the last word.
    const value = input.valueAsNumber;
    props = { ...props, value };
    draw();
    props.onChange(value);
  };
  input.addEventListener('pointerdown', press);
  input.addEventListener('pointerup', release);
  input.addEventListener('lostpointercapture', release);
  input.addEventListener('pointercancel', release);
  input.addEventListener('blur', release);
  input.addEventListener('input', change);
  input.addEventListener('change', change);

  draw();
  return {
    el,
    update(next) {
      props = { ...props, ...next };
      draw();
    },
    destroy() {
      cancel();
      input.removeEventListener('pointerdown', press);
      input.removeEventListener('pointerup', release);
      input.removeEventListener('lostpointercapture', release);
      input.removeEventListener('pointercancel', release);
      input.removeEventListener('blur', release);
      input.removeEventListener('input', change);
      input.removeEventListener('change', change);
      lens.destroy();
    },
  };
}
