// What the three glass controls share that is not the design's: the shape every factory returns, and the
// stand-in for React's useLayoutEffect.

/** what `liquid`, `liquidSwitch`, `hubs`, `rail` and `range` return; `update` is a re-render with new props */
export type Control<P> = {
  el: HTMLElement;
  update(next: Partial<P>): void;
  destroy(): void;
};

/**
 * React runs a layout effect once the component's elements are in the document, before the browser paints.
 * A factory here returns an element that its caller appends afterwards, so the same work waits: `run` is
 * called as soon as `probe` is in the document with a size, first tried in a microtask (the caller has
 * appended by then, and nothing has been painted), then whenever layout first gives it a size.
 * Returns a function that calls the wait off.
 */
export function whenLaidOut(probe: HTMLElement, run: () => void): () => void {
  let done = false;
  let observer: ResizeObserver | null = null;
  const ready = (): boolean => probe.isConnected && probe.offsetWidth > 0;
  const go = (): void => {
    if (done) return;
    done = true;
    observer?.disconnect();
    observer = null;
    run();
  };
  if (ready()) go();
  else {
    queueMicrotask(() => {
      if (done) return;
      if (ready()) return go();
      observer = new ResizeObserver(() => {
        if (ready()) go();
      });
      observer.observe(probe);
    });
  }
  return () => {
    done = true;
    observer?.disconnect();
    observer = null;
  };
}

/** set an attribute, or take it off when the value is null (React leaves out an attribute whose value is undefined) */
export function attr(el: Element, name: string, value: string | null): void {
  if (value === null) {
    if (el.hasAttribute(name)) el.removeAttribute(name);
  } else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}
