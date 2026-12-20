// Which parts of the interface are glass, and where (07 Glass, Astra and Enhanced).
//
// The DOM stays exactly as Original Tidewater has it. Each frame the elements that are panes are
// measured and handed to the compositor as regions, in the stage the source would draw them in:
//
//   stage 0  a card's shell               the source's frame          clear glass with a polished lip, a little larger than the card
//   stage 1  surfaces                     the source's panels         the milky panel of a card, Today, the sheet, the one number, and
//                                                                     what stands alone over the bay (a cue, a prompt, a round button)
//   stage 2  controls set into a surface  the source's controls       tiles, wells, buttons, round buttons on a sheet
//   stage 3  one level deeper, and light  the source's accents        the chosen one of a few; the shell's glints; a tile's corner glare
//
// A later stage samples the stage before it already composited, so a control shows the pane it is
// set into, as the source's do. An element can say what it is with data-glass="…"; otherwise its
// class does.

export interface GlassRegion {
  stage: 0 | 1 | 2 | 3;
  /** the shader's kind: 0..3 panel, 4 shell, 10 tile, 11 square, 20 gear, 22 small round lens, 24 pill, 25 blue pill, 40 edge only, 50 a shell's glints, 51 a tile's glare */
  kind: number;
  /** CSS pixels */
  x: number; y: number; w: number; h: number;
  radius: number;
  /** the inner lip, artboard units inside the bounds */
  bezel: number;
  /** how far the pane reaches past its element, artboard units (a shell stands around its card) */
  outset: number;
  presence: number;
  /** selected / pressed, 0..1 */
  state: number;
  /** what may show: the element's scroller, CSS pixels */
  clip: [number, number, number, number] | null;
  /** Enhanced: [spare, spare, edge bend, rim light] while the pane moves */
  more?: [number, number, number, number];
  el: Element;
}

type StageN = 0 | 1 | 2 | 3;
interface Rule { sel: string; stage: StageN; kind: number; bezel?: number; inside?: string; outside?: string; glare?: boolean }

/** a card: its shell (the source's frame) stands this far around its milky panel, artboard units.
 *  The source's panels sit 14.8 inside its frame at the sides. */
export const SHELL_OUTSET = 10;
const SHELLS = '.ba-card, .ba-today, .ba-side';
const SURFACES = '.ba-panel, .ba-sheet, .ba-card, .ba-side, .ba-today';

// (order is drawing order within a stage)
const RULES: Rule[] = [
  // ---- surfaces
  { sel: '.ba-card', stage: 1, kind: 1, bezel: 5.2 },
  { sel: '.ba-today', stage: 1, kind: 0, bezel: 5.6 },
  { sel: '.ba-side', stage: 1, kind: 1, bezel: 5.2 },
  { sel: '.ba-helpflash', stage: 1, kind: 2, bezel: 6.5 },
  { sel: '.ba-panel', stage: 1, kind: 1, bezel: 5.2 },
  { sel: '.ba-sheet', stage: 1, kind: 2, bezel: 6.5, outside: '.ba-panel, .ba-sheet' },
  { sel: '.ba-number', stage: 1, kind: 0, bezel: 5.6 },
  { sel: '.ba-pill', stage: 1, kind: 0, bezel: 3.2, outside: SURFACES },
  { sel: '.ba-mark span', stage: 1, kind: 0, bezel: 2.4 },
  { sel: '.ba-round', stage: 1, kind: 20, outside: SURFACES },
  // ---- controls set into a surface
  { sel: '.ba-sheet', stage: 2, kind: 10, inside: '.ba-panel' },
  { sel: '.ba-tile, .ba-body, .stat, .ba-log .entry.found, .ba-help .fig, .ba-help .keys li, .ba-log .page li, .ba-credits .page li, .gx-figs .cell, .ba-chart', stage: 2, kind: 10, glare: true },
  { sel: '.ba-seg', stage: 2, kind: 10 },
  // (the one primary action is the source's own CSS button.primary, blue with white type: styles/astra.css)
  { sel: '.ba-btn:not(.primary):not(.quiet)', stage: 2, kind: 24 },
  { sel: '.ba-pill', stage: 2, kind: 24, inside: SURFACES },
  { sel: '.ba-round', stage: 2, kind: 22, inside: SURFACES },
  { sel: '.ba-switch', stage: 2, kind: 24 },
  // ---- one level deeper
  { sel: '.ba-seg button[aria-pressed="true"]', stage: 3, kind: 11 },
];

const KINDS: Record<string, { stage: StageN; kind: number; bezel?: number }> = {
  panel0: { stage: 1, kind: 0, bezel: 5.6 }, panel1: { stage: 1, kind: 1, bezel: 5.2 }, panel2: { stage: 1, kind: 2, bezel: 6.5 }, panel3: { stage: 1, kind: 3, bezel: 4.2 },
  tile: { stage: 2, kind: 10 }, square: { stage: 3, kind: 11 }, gear: { stage: 1, kind: 20 }, lens: { stage: 2, kind: 22 }, pill: { stage: 2, kind: 24 }, primary: { stage: 2, kind: 25 }, edge: { stage: 3, kind: 40 },
};

const presence = new WeakMap<Element, number>();

/** every pane on screen now (bounds in CSS pixels; bezels and outsets in artboard units) */
export function collectRegions(root: HTMLElement, dt: number, max = 48): GlassRegion[] {
  const out: GlassRegion[] = [];
  const seen = new Set<Element>();
  const W = window.innerWidth, H = window.innerHeight;
  const glares = new Set<Element>();
  const add = (el: Element, stage: StageN, kind: number, bezel: number): GlassRegion | null => {
    if (seen.has(el)) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6 || r.right < 0 || r.bottom < 0 || r.left > W || r.top > H) { presence.delete(el); return null; }
    const cs = getComputedStyle(el);
    // (an element can be `visibility: visible` inside a parent faded to nothing: ask the browser, ancestors included)
    const vis = (el as Element & { checkVisibility?: (o: unknown) => boolean }).checkVisibility;
    const shown = cs.visibility !== 'hidden' && cs.display !== 'none' && (vis ? vis.call(el, { checkOpacity: true, checkVisibilityCSS: true }) : true);
    // a pane arrives and leaves over the time its words do (the stylesheets' --ba-med, 260 ms)
    const had = presence.get(el) ?? 0;
    const p = Math.min(1, Math.max(0, had + (shown ? 1 : -1) * dt / 0.22));
    if (p <= 0.001) { presence.delete(el); return null; }
    presence.set(el, p);
    seen.add(el);
    const rad = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
    // what its scroller lets show
    let clip: GlassRegion['clip'] = null;
    const sc = el.closest('.scroll, .body, .ba-side > div, .ba-today-in, .gx-figs .gx-in');
    if (sc && sc !== el) { const c = sc.getBoundingClientRect(); clip = [c.left, c.top, c.right, c.bottom]; if (r.bottom < c.top || r.top > c.bottom) return null; }
    const g: GlassRegion = { stage, kind, x: r.left, y: r.top, w: r.width, h: r.height, radius: rad, bezel, outset: 0, presence: p, state: el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-checked') === 'true' ? 1 : 0, clip, el };
    out.push(g);
    return g;
  };
  /** a card is the source's frame with a panel set into it: the shell around it, and the shell's glints last */
  const surface = (el: Element, g: GlassRegion | null): void => {
    if (!g || g.stage !== 1 || !el.matches(SHELLS) || (el as HTMLElement).dataset.glassShell === 'none') return;
    out.push({ ...g, stage: 0, kind: 4, outset: SHELL_OUTSET, clip: null }, { ...g, stage: 3, kind: 50, outset: SHELL_OUTSET, clip: null });
  };
  for (const el of Array.from(root.querySelectorAll('[data-glass]'))) {
    const k = KINDS[(el as HTMLElement).dataset.glass ?? ''];
    if (k) { surface(el, add(el, k.stage, k.kind, k.bezel ?? 0)); if (k.kind === 10) glares.add(el); }
  }
  for (const rule of RULES) {
    for (const el of Array.from(root.querySelectorAll(rule.sel))) {
      if ((el as HTMLElement).dataset.glass !== undefined) continue;
      if (rule.inside && !(el.parentElement && el.parentElement.closest(rule.inside))) continue;
      if (rule.outside && el.parentElement && el.parentElement.closest(rule.outside)) continue;
      surface(el, add(el, rule.stage, rule.kind, rule.bezel ?? 0));
      if (rule.glare) glares.add(el);
      if (out.length >= max * 3) return out;
    }
  }
  // the source's one inset tile carries a glare in its corner: here the first tile of each surface does
  const lit = new Set<Element>();
  for (const g of out.slice()) {
    if (g.kind !== 10 || g.stage !== 2 || !glares.has(g.el)) continue;
    const host = g.el.parentElement?.closest(SURFACES) ?? root;
    if (lit.has(host)) continue;
    lit.add(host);
    out.push({ ...g, stage: 3, kind: 51 });
  }
  return out;
}
