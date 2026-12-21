// How deep a control's glass is while it is pointed at or has the caret (07 Glass, Astra Reference).
//
// After the Web Glass Effect demo (lekandigital/glass-projects-lab d67831c,
// web-glass-effect/apps/next-demo/app/components/liquid-glass-demo.tsx, GLASS_EFFECTS): its glass has a
// refractive index of 1.4, of 2 under the pointer and of 3 with its search field in use, each change on a
// spring of stiffness 300 and damping 30. A rim bends roughly as (n - 1) / n, so those three are as
// 1 : 1.75 : 2.33: here a piece's own rim bends that much more, +0.75 pointed at and +1.33 in use.
// A piece with no glass of its own at rest (a text field's well) takes 0.45 and 1 instead.
//
// The figure is written on the element (data-bend) and read by the compositor each frame (astra/regions.ts);
// at rest the attribute is gone and the piece is drawn exactly as it always is.

export const DEPTH = { stiffness: 300, damping: 30, hover: 0.75, focus: 1.33 };
export const WELL = { hover: 0.45, focus: 1 };

const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Depth { sync(): void; value(): number }

/**
 * `host` is what is pointed at or focused; `glass` is the element whose glass deepens.
 * `inUse` may say the control is in use for another reason (its menu is open).
 */
export function depth(host: HTMLElement, glass: HTMLElement, levels: { hover: number; focus: number } = DEPTH, inUse?: () => boolean): Depth {
  let over = false, focus = false, v = 0, vel = 0, raf = 0, last = 0;
  const target = (): number => (focus || inUse?.() ? levels.focus : over ? levels.hover : 0);
  const write = (): void => { if (v > 0.002) glass.dataset.bend = v.toFixed(3); else delete glass.dataset.bend; };
  const tick = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
    const t = target();
    if (reduced()) { v = t; vel = 0; }
    else { vel += (DEPTH.stiffness * (t - v) - DEPTH.damping * vel) * dt; v += vel * dt; }
    // (close enough that no pixel would change: it is then exactly at its target, so a piece left alone is exactly at rest within about a third of a second)
    const done = Math.abs(t - v) < 0.02 && Math.abs(vel) < 0.2;
    if (done) { v = t; vel = 0; }
    write();
    raf = done || !glass.isConnected ? 0 : requestAnimationFrame(tick);
  };
  const sync = (): void => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  host.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') { over = true; sync(); } });
  host.addEventListener('pointerleave', () => { over = false; sync(); });
  host.addEventListener('focusin', () => { focus = true; sync(); });
  host.addEventListener('focusout', () => { focus = false; sync(); });
  return { sync, value: () => v };
}
