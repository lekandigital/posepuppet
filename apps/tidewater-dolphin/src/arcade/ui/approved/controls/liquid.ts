// Jhey's drag/tap switch, with per-instance configuration and labelled stops.
//
// A framework-free port of tidewater-design 087e3e8 src/Liquid.tsx: `liquid` is `Liquid` (labelled stops, or
// the two-position switch when it has no options), `liquidSwitch` is `Switch`. Credit: Jhey, "cross-browser
// liquid toggle (drag + tap)", MIT (../vendor/cross-browser-liquid-toggle-drag-tap/LICENSE.txt).
// gsap and its Draggable are replaced by ./motion; the constants below are Liquid.tsx's own.
// The stylesheets are the design's (approved/styles/liquid.fit.css, hubs.fit.css, rail.fit.css).

import { h, setText } from '../../dom';
import { attr, whenLaidOut, type Control } from './mount';
import { clamp, createDrag, delayedCall, setVar, tween, type Killable } from './motion';
import { railLayer } from './rail';

export type { Control } from './mount';

/** Liquid.tsx `Props`. A `value` of -1 is "nothing chosen": no stop is checked, the lens rests on the first. */
export type LiquidProps = {
  name: string;
  options?: string[];
  value: number;
  onChange: (i: number) => void;
  detail?: string[];
};

/** the props of Liquid.tsx `Switch` */
export type SwitchProps = {
  name: string;
  value: boolean;
  onChange: (v: boolean) => void;
};

const lastOf = (p: LiquidProps): number => (p.options?.length ?? 2) - 1;

export function liquid(initial: LiquidProps): Control<LiquidProps> {
  let props: LiquidProps = { ...initial };
  /** `current`: the stop the lens is on, or on its way to */
  let current = props.value;
  /**
   * The value the labels show as chosen (aria-checked, the bold name, aria-pressed). In React that is the
   * `value` prop, which the parent re-rendered with from inside `onChange`. A page here may record a choice
   * without drawing itself again, so a choice the player makes is shown at once; any `update({ value })`
   * then has the last word, exactly as a re-render had.
   */
  let shown = props.value;
  /** `commit.current` */
  let commit: (i: number, drag?: boolean) => void = () => {};
  /** the number last written to --complete (what `gsap.getProperty(el, "--complete")` read back) */
  let complete = 0;
  /** the cleanup of the first layout effect, while it is in force */
  let teardown: (() => void) | null = null;
  let mounted = false;

  const lens = railLayer({ stops: lastOf(props) + 1, binary: !props.options });
  const track = h('button', 'liquid-toggle', { type: 'button' }, lens.el);
  const instance = h('div', 'liquid-instance', {}, track);
  const root = h('div', '', {}, instance);
  let labels: HTMLDivElement | null = null;

  function select(i: number): void {
    commit(i);
    (labels?.children[i] as HTMLElement | undefined)?.focus({ preventScroll: true });
  }

  /** one stop's label: a radio button */
  function stop(i: number): HTMLButtonElement {
    const b = h('button', '', { type: 'button', role: 'radio' });
    b.append(document.createTextNode(''));
    b.addEventListener('keydown', (e) => {
      const last = lastOf(props);
      const idx = (
        {
          ArrowLeft: (i + last) % (last + 1),
          ArrowRight: (i + 1) % (last + 1),
          ArrowUp: (i + last) % (last + 1),
          ArrowDown: (i + 1) % (last + 1),
          Home: 0,
          End: last,
        } as Record<string, number | undefined>
      )[e.key];
      if (idx != null) {
        e.preventDefault();
        select(idx);
      }
    });
    b.addEventListener('click', () => select(i));
    return b;
  }

  /** what Liquid renders, patched in place: the lens and its track are never rebuilt */
  function draw(): void {
    const { name, options, detail } = props;
    const value = shown;
    const last = lastOf(props);
    root.className = 'switch-root ' + (options ? 'choices' : 'binary');
    attr(root, 'data-choice', name);
    attr(root, 'data-stops', String(last + 1));
    if (options) {
      if (!labels) {
        labels = h('div', 'stop-labels', { role: 'radiogroup' });
        instance.prepend(labels);
      }
      const group = labels;
      attr(group, 'aria-label', name);
      options.forEach((label, i) => {
        let b = group.children[i] as HTMLButtonElement | undefined;
        if (!b) {
          b = stop(i);
          group.append(b);
        }
        attr(b, 'aria-checked', String(value === i));
        attr(b, 'aria-label', name === 'Glass style' && i === 3 ? 'Astra Reference' : null);
        attr(b, 'tabindex', i === Math.max(0, value) ? '0' : '-1');
        b.style.left = (i * 100) / last + '%';
        const text = b.firstChild as Text;
        if (text.data !== label) text.data = label;
        let small = b.querySelector('small');
        if (detail) {
          if (!small) {
            small = h('small');
            b.append(small);
          }
          setText(small, detail[i] ?? '');
        } else small?.remove();
      });
      while (group.children.length > options.length) group.lastElementChild!.remove();
    } else if (labels) {
      labels.remove();
      labels = null;
    }
    attr(track, 'aria-hidden', options ? 'true' : null);
    attr(track, 'tabindex', options ? '-1' : '0');
    attr(track, 'aria-label', options ? null : name);
    attr(track, 'aria-pressed', options ? null : String(!!value));
    lens.update({ stops: last + 1, binary: !options });
  }

  // (the track itself only answers the keyboard: a pointer's click has `detail` 1 and the drag has dealt with it)
  track.addEventListener('click', (e) => {
    if (!props.options && !e.detail) commit(1 - current);
  });

  /** the first layout effect, which depends on [last, !!options]; returns its cleanup */
  function setup(): () => void {
    const el = track;
    const options = props.options;
    const last = lastOf(props);
    const gs = (progress: number, delta = 0): void => {
      complete = setVar(el, '--complete', progress);
      setVar(el, '--delta', delta);
      lens.move(progress / 100);
    };
    const pct = (): number => (100 * Math.max(0, current)) / last;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let run: Killable | undefined;
    let start = 0,
      origin = 0,
      progress = 0,
      dragged = false,
      cancelled = false,
      pressed = false;
    function active(on: boolean): void {
      el.dataset.active = String(on && !motion.matches);
      lens.hold(on && !motion.matches);
      if (!on) setVar(el, '--delta', 0);
    }
    function settle(i: number, drag = false): void {
      run?.kill();
      const different = i !== current;
      current = i;
      const target = pct();
      if (motion.matches) {
        gs(target);
        active(false);
      } else {
        active(true);
        run = tween({
          duration: drag ? 0.15 : 0.12,
          delay: drag ? 0 : 0.18,
          get: () => complete,
          to: target,
          set: (value) => {
            complete = value;
            el.style.setProperty('--complete', String(value));
          },
          onUpdate: () => lens.move(complete / 100),
          onComplete: () => {
            run = delayedCall(0.05, () => active(false));
          },
        });
      }
      if (different) {
        shown = i;
        draw();
        props.onChange(i);
      }
    }
    commit = settle;
    gs(pct());
    function cancel(): void {
      if (!pressed) return;
      cancelled = true;
      pressed = false;
      run?.kill();
      active(false);
      gs(pct());
    }
    // Use the same span as the stop labels for taps and drags, even on resize.
    function index(x: number): number {
      const b = labels!.getBoundingClientRect();
      return Math.round(clamp(0, 1, (x - b.left) / b.width) * last);
    }
    const control = createDrag(el, {
      onPress(drag) {
        cancelled = dragged = false;
        pressed = true;
        start = drag.pointerX;
        run?.kill();
        origin = progress = complete;
        active(true);
      },
      onDrag(drag) {
        if (cancelled) return;
        dragged = true;
        const b = el.getBoundingClientRect();
        const dx = drag.pointerX - start;
        if (!options) {
          const end = current ? b.left : b.right;
          progress = clamp(0, 100, origin + (dx / (end - start || 1)) * ((current ? 0 : 100) - origin));
        } else progress = clamp(0, 100, origin + (dx * 100) / labels!.getBoundingClientRect().width);
        gs(progress, Math.min(Math.abs(drag.deltaX), 12));
      },
      onRelease() {
        pressed = false;
        if (cancelled) return;
        setVar(el, '--delta', 0);
        settle(dragged ? Math.round((progress * last) / 100) : options ? index(start) : 1 - current, dragged);
      },
    });
    // Draggable deduplicates native mouse/pointer pairs within 30ms. A second
    // primary pointer press really is another gesture when the first has ended.
    function rapid(e: PointerEvent): void {
      if (e.isPrimary && e.button === 0 && !control.isPressed) control.startDrag(e);
    }
    el.addEventListener('pointerdown', rapid);
    window.addEventListener('blur', cancel);
    window.addEventListener('pointercancel', cancel, true);
    window.addEventListener('touchcancel', cancel, true);
    return () => {
      el.removeEventListener('pointerdown', rapid);
      control.kill();
      run?.kill();
      window.removeEventListener('blur', cancel);
      window.removeEventListener('pointercancel', cancel, true);
      window.removeEventListener('touchcancel', cancel, true);
    };
  }

  draw();
  // layout effects, child first: the rail's lens, then Liquid's own
  const wait = whenLaidOut(lens.probe, () => {
    mounted = true;
    lens.mount();
    teardown = setup();
  });

  return {
    el: root,
    update(next) {
      const prev = props;
      props = { ...props, ...next };
      if ('value' in next) shown = props.value;
      if (!mounted) {
        // still the first render: `current` starts as the value
        current = props.value;
        draw();
        return;
      }
      const again = lastOf(props) !== lastOf(prev) || !!props.options !== !!prev.options;
      if (again) {
        teardown?.();
        teardown = null;
      }
      draw();
      if (again) teardown = setup();
      // the second layout effect: [value]
      if (props.value !== prev.value && props.value !== current) {
        current = props.value;
        commit(Math.max(0, props.value));
      }
    },
    destroy() {
      wait();
      teardown?.();
      teardown = null;
      lens.destroy();
      mounted = false;
    },
  };
}

export function liquidSwitch(initial: SwitchProps): Control<SwitchProps> {
  let props: SwitchProps = { ...initial };
  const inner = liquid({ name: props.name, value: Number(props.value), onChange: (i) => props.onChange(!!i) });
  return {
    el: inner.el,
    update(next) {
      props = { ...props, ...next };
      const passed: Partial<LiquidProps> = {};
      if ('name' in next) passed.name = props.name;
      if ('value' in next) passed.value = Number(props.value);
      inner.update(passed);
    },
    destroy() {
      inner.destroy();
    },
  };
}
