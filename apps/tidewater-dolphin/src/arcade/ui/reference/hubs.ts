// The Hubs lens (07 Glass, Astra Reference): one travelling glass capsule over quiet labels.
//
// Source: lekandigital/glass-projects-lab d67831c, liquid-glass-web-react/demo/src/App.tsx
// (ToggleDemo, "As a component primitive": Hubs beside Spokes, Reserves, Assets, Chains) and its
// styles.css (.toggle). The behaviour here is that component's, number for number:
//   - the lens is 46 high at source scale and as wide as the chosen label's button plus 8;
//   - it follows the buttons' measured centres on a spring of stiffness 170 and damping 20;
//   - only the glass itself can be grabbed; it follows the pointer keeping the offset it was
//     grabbed at, between the first and last centre, and on release locks onto the nearest;
//   - held, its refraction deepens from 0.020 to 0.042, easing 0.18 a frame at 60 Hz (here with
//     the elapsed time, so a slower display eases the same), and eases back on release;
//   - a drag of more than 4 px is not also a click on the label under the pointer.
// The optics (the displacement profile, rim and light of src/core/displacementMap.ts) are drawn by
// the compositor from the lens element's place and its data-k (ui/astra/wgsl.ts, `hubs()`).
//
// Its shape is the liquid toggle's (glass-projects-lab d67831c, cross-browser-liquid-toggle-drag-tap/src,
// script.js with style.css). Where the lens is, is Hubs' business alone (one spring, one controller); what
// it looks like on the way is that demo's:
//   - pressed ("active" there), its knob swells to 1.65 of itself on a 600 ms `linear()` bounce (up to 1.40 of
//     the way, back to 0.95, then home), clears (a white cover fades out, 6 px of blur go) and its edge lights;
//   - dragged, it is `1.65 + 0.025 x delta` along the way and `1.65 - 0.025 x delta` across, delta the
//     pointer's travel per frame, never more than 12: at most 18 % longer and 18 % thinner than held still;
//   - it stays active until it has arrived (and 50 ms more), then lets go.
// Adapted, not copied: a knob there has a whole empty track to swell into and a label here has neighbours,
// so the swell is a margin of at most 8 px a side (never more than the 0.325 of its thickness the demo adds),
// and the stretch is the same 18 % of that. The demo's own 120 ms tap and 150 ms snap are not used: the
// lens travels on Hubs' spring, as asked, which is about 250 ms for the same hop. Letting go is not the
// demo's plain 200 ms ease but a spring with one small overshoot (an eighth of the swell), as asked.
// Nothing moves at rest, and at rest the lens is exactly the Hubs lens: no swell, no stretch, 0.020.
//
// A group can be rebuilt at any time (a setting redraws its row): the lens's place and speed are
// kept by the group's id, so it carries on from where it was.

import { h } from '../dom';

export const HUBS = { height: 46, pad: 8, stiffness: 170, damping: 20, rest: 0.02, held: 0.042, ease: 0.18, dragSlop: 4 };
/** the liquid toggle's figures (its style.css and script.js), and what is made of them here */
export const LIQUID = {
  scale: 1.65, perDelta: 0.025, deltaCap: 12, press: 0.6, linger: 0.05,
  /** the most the lens grows on each side, and the share of its thickness the demo's 1.65 adds on each side */
  margin: 8, share: 0.325,
  /** letting go: a spring that overshoots once, by about an eighth (22 rad/s, damping ratio 0.55) */
  releaseRate: 22, releaseDamping: 0.55,
};
// style.css, `--ease: linear(...)` under [data-bounce='true']: the pressed shape's way there, point for point
const BOUNCE: [number, number][] = [[0, 0], [0.0369, 0.6091], [0.0724, 1.0259], [0.0905, 1.1733], [0.1092, 1.283], [0.1287, 1.3562], [0.1495, 1.3948], [0.1603, 1.4014], [0.1716, 1.3999], [0.1964, 1.3731], [0.2227, 1.3202], [0.2939, 1.1394], [0.3317, 1.0582], [0.3745, 0.9943], [0.3964, 0.9734], [0.4192, 0.9593], [0.4508, 0.9505], [0.487, 0.9517], [0.6302, 0.9924], [0.712, 1.0046], [0.7824, 1.0061], [1, 1]];
export function bounce(t: number): number {
  if (!(t > 0)) return 0;
  if (t >= 1) return 1;
  for (let i = 1; i < BOUNCE.length; i++) if (t <= BOUNCE[i][0]) { const [t0, v0] = BOUNCE[i - 1], [t1, v1] = BOUNCE[i]; return v0 + (v1 - v0) * (t - t0) / (t1 - t0); }
  return 1;
}

/** what a lens is doing, kept by its group's name so that a group drawn again carries on with the same piece of glass */
interface Kept {
  x: number; v: number; k: number; w: number;
  /** how far it is into its pressed shape (0 at rest, 1 pressed, past 1 on the bounce), and that figure's speed */
  a: number; av: number;
  /** the liquid toggle's delta: px travelled per sixtieth of a second, smoothed, 0 to 12 */
  d: number;
  /** it is active (pressed or in flight); how long since that began and from what; in flight; how long since it landed */
  act: boolean; pt: number; a0: number; fl: boolean; land: number;
  /** which choice it was last placed for, and where its group then began on the page (so a group drawn again
   *  somewhere else, or moved by larger type, takes the lens up where it is seen and not where it was counted from) */
  i: number; o: number;
}
const kept = new Map<string, Kept>();
const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface HubsOptions<T extends string> {
  /** kept across rebuilds under this name */
  id: string;
  label: string;
  options: { value: T; label: string; sub?: string }[];
  get(): T;
  set(v: T): void;
  /** the lens travels along x (a row of labels) or y (a list) */
  axis?: 'x' | 'y';
  /** called with the group's buttons after they are made (to add icons to a navigation's rows) */
  dress?(button: HTMLButtonElement, value: T): void;
  /** the most the lens may grow on each side when pressed, in the group's own pixels (less where there is less room) */
  swell?: number;
}

export interface HubsGroup { el: HTMLElement; lens: HTMLElement; sync(): void; dispose(): void }

/** a choice of a few: quiet labels, one glass lens over the chosen one */
export function hubsGroup<T extends string>(o: HubsOptions<T>): HubsGroup {
  const y = o.axis === 'y';
  const el = h('div', `rf-seg${y ? ' col' : ''}`, { role: 'group', 'aria-label': o.label, 'data-ctl': o.id, 'data-glass': 'track' });
  const lens = h('span', 'rf-lens', { 'data-glass': 'hubs', 'aria-hidden': 'true', 'data-k': String(HUBS.rest), 'data-a': '0' });
  el.appendChild(lens);
  const buttons = o.options.map((op) => {
    // (a label is one size of type, as Hubs' labels are: what `sub` adds is said to a screen reader, not drawn smaller beside it)
    const b = h('button', '', { type: 'button', 'data-v': op.value, 'aria-pressed': String(op.value === o.get()), ...(op.sub ? { 'aria-label': `${op.label}, ${op.sub}` } : {}), html: `<span>${op.label.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'))}</span>` });
    b.addEventListener('click', (e) => { e.stopPropagation(); choose(op.value); });
    o.dress?.(b, op.value);
    el.appendChild(b);
    return b;
  });
  const st: Kept = kept.get(o.id) ?? { x: NaN, v: 0, k: HUBS.rest, w: 0, a: 0, av: 0, d: 0, act: false, pt: 0, a0: 0, fl: false, land: 0, i: -1, o: NaN };
  kept.set(o.id, st);
  let raf = 0, last = 0, target = 0, held = false, down = false, from = -1, moved = 0, offset = 0, alive = true, committed = false, at = 0, moveT = 0, moveWall = 0;

  /** each label's centre along the way and its size, in the group's own unscaled pixels */
  const centres = (): { c: number; size: number; cross: number }[] => {
    const g = el.getBoundingClientRect();
    const s = g.width / (el.offsetWidth || 1) || 1;
    // (measured from inside the group's own border, which is where the lens is placed from)
    return buttons.map((b) => { const r = b.getBoundingClientRect(); return y ? { c: (r.top + r.height / 2 - g.top) / s - el.clientTop, size: r.height / s, cross: r.width / s } : { c: (r.left + r.width / 2 - g.left) / s - el.clientLeft, size: r.width / s, cross: r.height / s }; });
  };
  const index = (): number => o.options.findIndex((op) => op.value === o.get());
  /** the group's own beginning along the way, on the page, in its own pixels; the lens keeps its place on the page when that moves */
  const rebase = (): void => {
    const g = el.getBoundingClientRect(), sc = g.width / (el.offsetWidth || 1) || 1;
    const at0 = (y ? g.top : g.left) / sc;
    if (!Number.isNaN(st.o) && !Number.isNaN(st.x) && Math.abs(at0 - st.o) > 0.01) st.x += st.o - at0;
    st.o = at0;
  };
  const pad = y ? 0 : HUBS.pad;
  const place = (): void => {
    const cs = centres(), i = index(), c = cs[i];
    lens.hidden = !c;
    if (!c) return;
    // at rest the lens is the chosen label's size plus 8 along the way (as Hubs measures it), 46 across a row.
    // Pressed it swells by a margin all round; moving, it is longer along its way and thinner across by the same share.
    const base = st.w || c.size + pad, thick = y ? c.cross : HUBS.height;
    const still = reduced();
    const m = still ? 0 : Math.min(o.swell ?? LIQUID.margin, LIQUID.share * Math.min(base, thick)) * st.a;
    const q = still ? 0 : Math.min(1, Math.max(0, st.a)) * LIQUID.perDelta * st.d / LIQUID.scale;
    const len = Math.max(4, (base + 2 * m) * (1 + q));
    const across = Math.max(4, (thick + 2 * m) * (1 - q));
    const groupAcross = y ? el.clientWidth : el.clientHeight;
    if (y) Object.assign(lens.style, { top: `${st.x - len / 2}px`, height: `${len}px`, left: `${(groupAcross - across) / 2}px`, width: `${across}px` });
    else Object.assign(lens.style, { left: `${st.x - len / 2}px`, width: `${len}px`, top: `${(groupAcross - across) / 2}px`, height: `${across}px` });
    lens.dataset.k = (st.k + (still ? 0 : 0.008 * Math.min(1, Math.max(0, st.a)) * st.d / LIQUID.deltaCap)).toFixed(4);
    lens.dataset.a = Math.min(1.5, Math.max(0, st.a)).toFixed(3);
  };
  // (a group that has left the page, because its row was drawn again, stops: the group drawn in its place carries on with the same lens)
  let seen = false;
  const tick = (now: number): void => {
    if (el.isConnected) seen = true; else if (seen) { alive = false; ro?.disconnect(); }
    if (!alive) { raf = 0; return; }
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
    rebase();
    const cs = centres(), c = cs[index()];
    // (nothing chosen yet: there is no lens to move, so nothing runs until a choice is made)
    if (!c) { st.a = 0; st.av = 0; st.d = 0; st.v = 0; st.fl = false; st.act = false; lens.hidden = true; raf = down ? requestAnimationFrame(tick) : 0; return; }
    target = c.c; st.w += ((c.size + pad) - st.w) * (1 - Math.pow(1 - 0.3, dt * 60));
    const still = reduced();
    if (held) { if (now - moveWall > 50) st.v *= Math.exp(-dt / 0.07); } // (a hand that has stopped: the speed last measured dies away)
    else if (still) { st.x = target; st.v = 0; }
    else { st.v += (HUBS.stiffness * (target - st.x) - HUBS.damping * st.v) * dt; st.x += st.v * dt; }
    // in flight until it has arrived, and 50 ms more (the liquid toggle lets go that long after its slide ends)
    if (st.fl) { if (Math.abs(target - st.x) < 1 && Math.abs(st.v) < 40) { st.land += dt; if (st.land >= LIQUID.linger) st.fl = false; } else st.land = 0; }
    // ---- its shape: pressed or in flight it goes to its pressed shape on the demo's bounce, from whatever shape it has;
    // let go, it comes home on a spring that overshoots once. One figure, so a reversal or a second press carries on from it.
    const active = down || st.fl;
    if (active && !st.act) { st.act = true; st.pt = 0; st.a0 = st.a; }
    if (!active) st.act = false;
    if (still) { st.a += ((active ? 1 : 0) - st.a) * (1 - Math.pow(1 - HUBS.ease, dt * 60)); st.av = 0; st.d = 0; }
    else {
      if (st.act) { st.pt += dt; const was = st.a; st.a = st.a0 + (1 - st.a0) * bounce(st.pt / LIQUID.press); st.av = (st.a - was) / dt; }
      else { const w = LIQUID.releaseRate; st.av += (-w * w * st.a - 2 * LIQUID.releaseDamping * w * st.av) * dt; st.a += st.av * dt; }
      // (the demo sets its delta outright and lets its bounce curve carry the shape there, which takes about 40 ms)
      st.d += (Math.min(LIQUID.deltaCap, Math.abs(st.v) / 60) - st.d) * (1 - Math.exp(-dt / 0.025));
    }
    // 0.18 of the way each sixtieth of a second, whatever the display's rate
    const want = held ? HUBS.held : HUBS.rest;
    st.k += (want - st.k) * (1 - Math.pow(1 - HUBS.ease, dt * 60));
    const settled = !down && !st.fl && Math.abs(target - st.x) < 0.05 && Math.abs(st.v) < 0.5 && Math.abs(want - st.k) < 0.0005 && c && Math.abs(st.w - (c.size + pad)) < 0.3
      && Math.abs(st.a) < 0.004 && Math.abs(st.av) < 0.05 && st.d < 0.05;
    // (at rest it is exactly the Hubs lens again: nothing left over from the way there)
    if (settled && c) { st.x = target; st.v = 0; st.k = want; st.w = c.size + pad; st.a = 0; st.av = 0; st.d = 0; }
    place();
    raf = settled ? 0 : requestAnimationFrame(tick);
  };
  const run = (): void => { if (!raf && alive) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const sync = (): void => {
    if (!alive || (seen && !el.isConnected)) return;
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.v === o.get()));
    const i = index(), c = centres()[i];
    if (!c || !(c.size > 0)) { lens.hidden = true; if (c === undefined) st.i = -1; return; }
    const fresh = Number.isNaN(st.x) || lens.hidden || st.i < 0, changed = !fresh && st.i !== i;
    rebase();
    st.i = i;
    target = c.c;
    if (fresh) { st.x = c.c; st.v = 0; st.w = c.size + pad; } // first layout, or the first choice made: in place, no spring
    // another choice: it is in flight, which is what swells and stretches it on the way
    else if (changed) { if (!reduced() && Math.abs(target - st.x) > 1) { st.fl = true; st.land = 0; } }
    // only the layout moved (larger type, a narrower window, the row drawn again): a lens at rest is simply where its label now is
    else if (!st.fl && !down && Math.abs(st.a) < 0.01 && Math.abs(st.v) < 1) { st.x = c.c; st.v = 0; st.w = c.size + pad; }
    place();
    run();
  };
  const choose = (v: T): void => { if (v !== o.get()) o.set(v); sync(); };

  // ---- drag the glass; on release it locks onto the nearest label
  const along = (e: PointerEvent): number => { const g = el.getBoundingClientRect(); const s = g.width / (el.offsetWidth || 1) || 1; return y ? (e.clientY - g.top) / s - el.clientTop : (e.clientX - g.left) / s - el.clientLeft; };
  const labelAt = (p: number): number => centres().findIndex((c) => Math.abs(p - c.c) <= c.size / 2);
  // A press anywhere in the group is answered at contact (the lens gathers) and is the group's until it ends.
  // On the glass it is a grab; on a label it is a press of that label, which is chosen when it is let go there.
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!(e.target instanceof Element) || !(e.target === el || el.contains(e.target))) return;
    const p = along(e), c = centres()[index()];
    down = true; moved = 0; committed = false; at = p; moveT = e.timeStamp; moveWall = performance.now(); from = labelAt(p);
    held = !!c && !lens.hidden && Math.abs(p - st.x) <= (st.w || c.size + pad) / 2; // only the glass itself can be grabbed
    if (held) { offset = p - st.x; st.v = 0; st.fl = false; }
    try { el.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
    run();
  });
  el.addEventListener('pointermove', (e) => {
    if (!down) return;
    at = along(e);
    if (!held) return;
    const cs = centres();
    const nx = Math.min(cs[cs.length - 1].c, Math.max(cs[0].c, at - offset));
    moved += Math.abs(nx - st.x);
    // (its speed, from the pointer's own clock, so the lens stretches with a fast hand and hardly at all with a slow one)
    const dtm = Math.min(0.1, Math.max(1 / 240, (e.timeStamp - moveT) / 1000)); moveT = e.timeStamp; moveWall = performance.now();
    st.v += ((nx - st.x) / dtm - st.v) * 0.7;
    st.x = nx;
    run();
  });
  const end = (cancelled: boolean): void => {
    if (!down) return;
    const grabbed = held;
    down = false; held = false;
    const cs = centres();
    let near = 0;
    for (let i = 1; i < cs.length; i++) if (Math.abs(cs[i].c - st.x) < Math.abs(cs[near].c - st.x)) near = i;
    // a cancelled press goes back where it was; a release commits once.
    // A grab that travelled chooses the nearest label. A press that did not travel is a tap and means the label
    // under it: on the glass (which may be passing over another label) or on a label, let go where it went down.
    if (!cancelled && !committed) {
      const tap = !grabbed || moved <= HUBS.dragSlop;
      const under = labelAt(at);
      const i = !tap ? near : grabbed || under === from ? under : -1;
      if (i >= 0 && o.options[i].value !== o.get()) { committed = true; o.set(o.options[i].value); }
    }
    st.v = 0;
    // (a glass that was carried stays in its pressed shape until it has landed, as the demo's does through its snap)
    if (grabbed && moved > HUBS.dragSlop && !reduced()) { st.fl = true; st.land = 0; }
    sync();
    run();
  };
  el.addEventListener('pointerup', () => end(false));
  el.addEventListener('pointercancel', () => end(true));
  el.addEventListener('lostpointercapture', () => end(true));
  // a real drag is not also a click on whatever label is under the pointer when it is let go
  el.addEventListener('click', (e) => { if (moved > HUBS.dragSlop) { e.preventDefault(); e.stopPropagation(); } moved = 0; }, true);

  // measured once it is in the page, and again whenever its size changes (larger type, a narrower window)
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { const c = centres()[index()]; if (c && c.size > 0) { if (Number.isNaN(st.x) || !raf) { st.x = Number.isNaN(st.x) ? c.c : st.x; } sync(); } }) : null;
  ro?.observe(el);
  // (placed as soon as it is in the page: a group drawn again under a lens in flight never shows a frame without it)
  queueMicrotask(() => { if (el.isConnected) sync(); });
  requestAnimationFrame(() => sync());
  return { el, lens, sync, dispose: () => { alive = false; cancelAnimationFrame(raf); ro?.disconnect(); } };
}

/** a single secondary action in the capsule's silhouette and optics: it deepens while it is held */
export function hubsButton(label: string, run: () => void, attrs: Record<string, string> = {}): HTMLButtonElement {
  const b = h('button', 'rf-cap', { type: 'button', 'data-glass': 'hubs', 'data-k': String(HUBS.rest), 'data-a': '0', ...attrs, html: `<span>${label.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'))}</span>` });
  let k = HUBS.rest, a = 0, raf = 0, last = 0, down = false;
  const tick = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
    const want = down ? HUBS.held : HUBS.rest, wantA = down ? 1 : 0;
    const e = 1 - Math.pow(1 - HUBS.ease, dt * 60);
    k += (want - k) * e; a += (wantA - a) * e;
    const done = Math.abs(want - k) < 0.0005 && Math.abs(wantA - a) < 0.01;
    if (done) { k = want; a = wantA; }
    b.dataset.k = k.toFixed(4); b.dataset.a = a.toFixed(3);
    raf = done || !b.isConnected ? 0 : requestAnimationFrame(tick);
  };
  const go = (d: boolean): void => { down = d; if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  b.addEventListener('pointerdown', () => go(true));
  for (const t of ['pointerup', 'pointercancel', 'pointerleave', 'blur'] as const) b.addEventListener(t, () => go(false));
  b.addEventListener('click', (e) => { e.stopPropagation(); run(); });
  return b;
}
