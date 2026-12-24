// The Hubs tab switcher: a glass lens that springs between content-sized tabs and can be dragged.
//
// A framework-free port of tidewater-design 087e3e8 src/Hubs.tsx, itself a "port of the pinned ToggleDemo
// (App.tsx 364-578)" by Pallav Agarwal. The `<LiquidGlass>` React wrapper it used
// (vendor/liquid-glass-web-react/src/react/LiquidGlass.tsx) is folded in here: the same four elements with the
// same inline styles, driven by the unmodified engine in ../vendor/liquid-glass-web-react (MIT).
// The stylesheet is the design's (approved/styles/hubs.fit.css).

import { h, setText } from '../../dom';
import { LiquidGlassEngine } from '../vendor/liquid-glass-web-react/src/core/engine';
import { attr, whenLaidOut, type Control } from './mount';
import { normalizeGlass } from './normalizeGlass';

export type { Control } from './mount';

/**
 * The props of Hubs.tsx. There, a missing `palette` came from the button chooser's saved pick for tabs
 * (`PicksContext`: "graphite", "deep" as "blue", otherwise "mineral"); the approved set has no pick for tabs,
 * so it was always "mineral", and that is the default here.
 */
export type HubsProps = {
  options?: string[];
  selected: number;
  onChange: (i: number) => void;
  palette?: 'graphite' | 'blue' | 'mineral' | 'matte';
};

const original = ['Hubs', 'Spokes', 'Reserves', 'Assets', 'Chains'];

// While the glass is held, the refraction deepens and the chromatic
// fringe widens; both ease back on release.
const REST_GLASS = { strength: 0.02, chromaticAberration: 0.25 };
const DRAG_GLASS = { strength: 0.042, chromaticAberration: 0.65 };

const optionsOf = (p: HubsProps): string[] => p.options ?? original;
const paletteOf = (p: HubsProps): NonNullable<HubsProps['palette']> => p.palette ?? 'mineral';
const same = (a: string[], b: string[]): boolean => a.length === b.length && a.every((s, i) => s === b[i]);

export function hubs(initial: HubsProps): Control<HubsProps> {
  let props: HubsProps = { ...initial };
  /** read at every render, as Hubs.tsx reads it */
  let reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** `useState(104)` */
  let lensWidth = 104;
  const anim = { x: 0, v: 0, target: 0, raf: 0, settled: false };
  let drag = { active: false, movedPx: 0, offset: 0 };
  const fx = { raf: 0, ...REST_GLASS };
  let engine: LiquidGlassEngine | null = null;
  let mounted = false;

  // <LiquidGlass>: the container, the refracted content, the filter's home, and the rim over the lens
  const group = h('div', 'toggle');
  const filtered = h('div', '', { style: 'will-change: filter;' }, group);
  const defs = h('div', '', { 'aria-hidden': 'true', style: 'position: absolute; inset: 0; pointer-events: none;' });
  const shadow = h('div', '', {
    'aria-hidden': 'true',
    style: 'position: absolute; top: 0; left: 0; pointer-events: none; will-change: transform; box-shadow: var(--hub-rim, 0 0 0 1px rgba(255,255,255,0.14), 0 4px 14px rgba(0,0,0,0.45));',
  });
  const container = h('div', '', { 'data-liquid-glass': '', style: 'position: relative; touch-action: none;' }, filtered, defs, shadow);
  const el = h('div', '', {}, container);

  const setPosition = (x: number, y: number): void => engine?.setPosition(x, y);
  /** the options <LiquidGlass> was given; a new lens width goes to the engine with all of them, as its effect sent them */
  const glass = () => ({
    width: lensWidth,
    height: 46,
    strength: REST_GLASS.strength,
    chromaticAberration: REST_GLASS.chromaticAberration,
    curvature: 0.85,
    depth: 8,
    glow: 0.15,
    edgeHighlight: 0.35,
  });
  const setLensWidth = (width: number): void => {
    if (width === lensWidth) return;
    lensWidth = width;
    engine?.setOptions(glass());
  };

  function draw(): void {
    const palette = paletteOf(props);
    el.className = 'toggleWrap ' + (palette === 'mineral' ? 'mineral fitted' : palette === 'matte' ? 'mineral' : palette);
    const options = optionsOf(props);
    options.forEach((label, i) => {
      let b = group.children[i] as HTMLButtonElement | undefined;
      if (!b) {
        b = h('button');
        b.addEventListener('click', () => props.onChange(i));
        group.append(b);
      }
      attr(b, 'aria-pressed', String(i === props.selected));
      setText(b, label);
    });
    while (group.children.length > options.length) group.lastElementChild!.remove();
  }

  // The lens extends beyond the matte. Keep the original horizontal
  // text refraction and temper the vertical bend at the two exposed lips.
  function temper(): void {
    if (paletteOf(props) !== 'mineral') return;
    const svg = normalizeGlass(container);
    const field = document.createElementNS(svg, 'feColorMatrix');
    field.setAttribute('in', 'map');
    field.setAttribute('result', 'map');
    field.setAttribute('values', '1 0 0 0 0  0 0.26 0 0 0.37  0 0 1 0 0  0 0 0 1 0');
    container.querySelector('feComposite[result="map"]')!.after(field);
  }

  // Buttons are content-sized, so the lens follows their measured centers
  // rather than assuming equal widths.
  const measureCenters = (): { x: number; width: number }[] | null => {
    if (!mounted) return null;
    const crect = container.getBoundingClientRect();
    if (crect.width <= 0) return null;
    return Array.from(group.querySelectorAll('button')).map((button) => {
      const r = button.getBoundingClientRect();
      return {
        x: (r.left + r.width / 2 - crect.left) / crect.width,
        width: Math.round(r.width) + 8,
      };
    });
  };

  const startSpring = (target: number): void => {
    const a = anim;
    a.target = target;
    cancelAnimationFrame(a.raf);
    if (reduce) {
      a.x = target;
      a.v = 0;
      setPosition(target, 0.5);
      return;
    }
    let last = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // critically damped-ish spring
      const k = 170;
      const damping = 20;
      a.v += (k * (a.target - a.x) - damping * a.v) * dt;
      a.x += a.v * dt;
      setPosition(a.x, 0.5);
      if (Math.abs(a.target - a.x) > 0.0005 || Math.abs(a.v) > 0.001) {
        a.raf = requestAnimationFrame(tick);
      } else {
        setPosition(a.target, 0.5);
      }
    };
    a.raf = requestAnimationFrame(tick);
  };

  /** the layout effect on [selected] */
  function place(): void {
    const a = anim;
    const centers = measureCenters();
    const target = centers?.[props.selected];
    if (!target) return;
    if (!a.settled) {
      // First layout: snap into place, no spring.
      a.settled = true;
      a.x = target.x;
      a.target = target.x;
      setPosition(target.x, 0.5);
    } else startSpring(target.x);
    // (the width is state: it reached the engine after this effect, from the re-render it caused)
    setLensWidth(target.width);
  }

  // Keep the lens on its option across resizes.
  const onResize = (): void => {
    const target = measureCenters()?.[props.selected];
    if (!target) return;
    const a = anim;
    a.target = target.x;
    a.x = target.x;
    a.v = 0;
    setPosition(target.x, 0.5);
    setLensWidth(target.width);
  };

  const animateGlass = (target: typeof REST_GLASS): void => {
    if (reduce) return;
    cancelAnimationFrame(fx.raf);
    const tick = (): void => {
      fx.strength += (target.strength - fx.strength) * 0.18;
      fx.chromaticAberration += (target.chromaticAberration - fx.chromaticAberration) * 0.18;
      const settled = Math.abs(target.strength - fx.strength) < 0.0005 && Math.abs(target.chromaticAberration - fx.chromaticAberration) < 0.005;
      if (settled) {
        fx.strength = target.strength;
        fx.chromaticAberration = target.chromaticAberration;
      }
      engine?.setOptions({
        strength: fx.strength,
        chromaticAberration: fx.chromaticAberration,
      });
      if (!settled) fx.raf = requestAnimationFrame(tick);
    };
    fx.raf = requestAnimationFrame(tick);
  };

  // Drag the lens; on release it locks onto the nearest option.
  const handlePointerDown = (e: PointerEvent): void => {
    if (!mounted) return;
    // (not in Hubs.tsx, where the click after every drag cleared this: when a page is drawn again inside the
    // release, the browser sends no click for the element it saw moved, and the next tap would be swallowed)
    drag.movedPx = 0;
    const crect = container.getBoundingClientRect();
    const x = (e.clientX - crect.left) / crect.width;
    const a = anim;
    const halfLens = lensWidth / 2 / crect.width;
    if (Math.abs(x - a.x) > halfLens) return; // only grab the glass itself
    cancelAnimationFrame(a.raf);
    a.v = 0;
    drag = { active: true, movedPx: 0, offset: x - a.x };
    container.setPointerCapture(e.pointerId);
    animateGlass(DRAG_GLASS);
  };

  const handlePointerMove = (e: PointerEvent): void => {
    if (!drag.active) return;
    const centers = measureCenters();
    if (!centers) return;
    const crect = container.getBoundingClientRect();
    const x = (e.clientX - crect.left) / crect.width;
    const min = centers[0].x;
    const max = centers[centers.length - 1].x;
    const nx = Math.min(max, Math.max(min, x - drag.offset));
    drag.movedPx += Math.abs(nx - anim.x) * crect.width;
    anim.x = nx;
    setPosition(nx, 0.5);
  };

  const handlePointerEnd = (): void => {
    if (!drag.active) return;
    drag.active = false;
    animateGlass(REST_GLASS);
    const centers = measureCenters();
    if (!centers) return;
    const a = anim;
    let nearest = 0;
    for (let i = 1; i < centers.length; i++) {
      if (Math.abs(centers[i].x - a.x) < Math.abs(centers[nearest].x - a.x)) nearest = i;
    }
    if (nearest !== props.selected)
      props.onChange(nearest); // the new `selected` springs it home
    else startSpring(centers[nearest].x);
  };

  // A real drag shouldn't also count as a click on whatever button is under
  // the pointer when it's released.
  const handleClickCapture = (e: MouseEvent): void => {
    if (drag.movedPx > 4) {
      e.preventDefault();
      e.stopPropagation();
    }
    drag.movedPx = 0;
  };

  container.addEventListener('pointerdown', handlePointerDown);
  container.addEventListener('pointermove', handlePointerMove);
  container.addEventListener('pointerup', handlePointerEnd);
  container.addEventListener('pointercancel', handlePointerEnd);
  // (not in Hubs.tsx: React never moved the lens in the document. A page here is drawn again around its kept
  // controls, and moving this element releases the pointer; the drag then ends where it was, as on a cancel.)
  container.addEventListener('lostpointercapture', handlePointerEnd);
  container.addEventListener('click', handleClickCapture, true);

  draw();
  // layout effects, child first: <LiquidGlass> makes its engine, then Hubs tempers it and places the lens
  const wait = whenLaidOut(container, () => {
    mounted = true;
    engine = new LiquidGlassEngine({ container, filtered, defsHost: defs, shadow }, glass());
    engine.setPosition(0.5, 0.5);
    temper();
    place();
    window.addEventListener('resize', onResize);
  });

  return {
    el,
    update(next) {
      const prev = props;
      props = { ...props, ...next };
      reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const relabelled = !same(optionsOf(prev), optionsOf(props));
      draw();
      if (!mounted) return;
      if (paletteOf(props) !== paletteOf(prev)) temper();
      if (props.selected !== prev.selected) place();
      // (Hubs.tsx measures again only when `selected` changes or the window resizes; new labels count as a resize here)
      else if (relabelled) onResize();
    },
    destroy() {
      wait();
      cancelAnimationFrame(anim.raf);
      cancelAnimationFrame(fx.raf);
      window.removeEventListener('resize', onResize);
      container.removeEventListener('pointerdown', handlePointerDown);
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerup', handlePointerEnd);
      container.removeEventListener('pointercancel', handlePointerEnd);
      container.removeEventListener('lostpointercapture', handlePointerEnd);
      container.removeEventListener('click', handleClickCapture, true);
      engine?.destroy();
      engine = null;
      mounted = false;
    },
  };
}
