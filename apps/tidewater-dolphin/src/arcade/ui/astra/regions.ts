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

import { SOURCE } from './tables';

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
  /** a pane of the source's own shape: how far its inner lip sits inside each side (left, top, right, bottom) and its corner radii, artboard units */
  shape?: PaneShape;
  /** a lens set on a shell: that shell's bounds, CSS pixels */
  host?: [number, number, number, number];
  aux?: number;
  /** a button's face: the solid colour its lens is shaded over, in place of the scene (Astra Reference) */
  solid?: [number, number, number];
  el: Element;
}

type StageN = 0 | 1 | 2 | 3;
/** `play`: it stands alone over the bay while playing. In Astra Reference these and the panes that say so with data-glass are the only glass. */
interface Rule { sel: string; stage: StageN; kind: number; bezel?: number; inside?: string; outside?: string; glare?: boolean; play?: boolean }
export interface PaneShape { insets: [number, number, number, number]; radii: [number, number, number, number]; iradii: [number, number, number, number] }
const shapeOf = (g: { rect: number[]; inner: number[]; radii: number[]; iradii: number[] }): PaneShape => ({
  insets: [g.inner[0] - g.rect[0], g.inner[1] - g.rect[1], g.rect[2] - g.inner[2], g.rect[3] - g.inner[3]],
  radii: g.radii as PaneShape['radii'], iradii: g.iradii as PaneShape['iradii'],
});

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
  { sel: '.ba-helpflash', stage: 1, kind: 2, bezel: 6.5, play: true },
  { sel: '.ba-panel', stage: 1, kind: 1, bezel: 5.2 },
  { sel: '.ba-sheet', stage: 1, kind: 2, bezel: 6.5, outside: '.ba-panel, .ba-sheet' },
  { sel: '.ba-number', stage: 1, kind: 0, bezel: 5.6, play: true },
  { sel: '.ba-pill', stage: 1, kind: 0, bezel: 3.2, outside: SURFACES, play: true },
  { sel: '.ba-mark span', stage: 1, kind: 0, bezel: 2.4, play: true },
  { sel: '.ba-round', stage: 1, kind: 20, outside: SURFACES, play: true },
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

interface Kind { stage: StageN; kind: number; bezel?: number; shape?: PaneShape; also?: { stage: StageN; kind: number }; hostIn?: string; solid?: [number, number, number] }
// Astra Reference: a button's face is opaque (Lekan, 2026-12-20: "the scene never shows through a button"). Its lens is
// shaded exactly as before, with every one of the source's layers, but over a solid base in place of what lies behind
// it. Each base is the one colour that, under that lens, gives the face the button has in the source page as it opens
// (fitted by measuring the source's face at several points and this lens over two trial bases: within about ten levels
// of 255 for the small Post button and the gear, six for the dropdown; the fit is in the run record). Panels are
// untouched: they stay glass, and go on showing and bending the bay.
export const SOLID = {
  /** under #audience: gives the source's pale face (about 220 to 237, 234 to 245, 248 to 251) */
  dropdown: [241 / 255, 255 / 255, 255 / 255] as [number, number, number],
  /** under #post before it is ready: gives the source's light blue face (about 138 to 166, 185 to 211, 248 to 250) */
  post: [167 / 255, 217 / 255, 255 / 255] as [number, number, number],
  /** under the gear, and the other round buttons that stand on clear glass: gives the source's gear over its own sky */
  header: [37 / 255, 127 / 255, 212 / 255] as [number, number, number],
  /** a pane beside the list, for the round lens set into it */
  side: [205 / 255, 228 / 255, 241 / 255] as [number, number, number],
  /** the Hubs lens: the face it has shown in this view over the bay */
  hubs: [108 / 255, 177 / 255, 220 / 255] as [number, number, number],
};
const KINDS: Record<string, Kind> = {
  // (a pane that says panelN has the source's own lip and corners for that pane)
  panel0: { stage: 1, kind: 0, bezel: 5.6, shape: shapeOf(SOURCE.panels[0]) }, panel1: { stage: 1, kind: 1, bezel: 5.2, shape: shapeOf(SOURCE.panels[1]) },
  panel2: { stage: 1, kind: 2, bezel: 6.5, shape: shapeOf(SOURCE.panels[2]) }, panel3: { stage: 1, kind: 3, bezel: 4.2, shape: shapeOf(SOURCE.panels[3]) },
  // the source's three frames, each with the lights that sit on it
  frame: { stage: 0, kind: 4, shape: shapeOf(SOURCE.frame), also: { stage: 3, kind: 50 } },
  nav: { stage: 0, kind: 5, shape: shapeOf(SOURCE.nav), also: { stage: 3, kind: 52 } },
  account: { stage: 0, kind: 6, shape: shapeOf(SOURCE.account), also: { stage: 3, kind: 53 } },
  tile: { stage: 2, kind: 10 }, square: { stage: 3, kind: 11 },
  gear: { stage: 2, kind: 20, hostIn: '[data-glass="frame"]', solid: SOLID.header }, dot: { stage: 2, kind: 21 }, lens: { stage: 2, kind: 22, solid: SOLID.side }, profile: { stage: 2, kind: 23, solid: SOLID.header }, avatar: { stage: 2, kind: 26 },
  pill: { stage: 2, kind: 24, solid: SOLID.dropdown }, primary: { stage: 2, kind: 25, solid: SOLID.post }, chosen: { stage: 2, kind: 30 }, action: { stage: 2, kind: 31 }, edge: { stage: 3, kind: 40 },
  // the Hubs lens (reference/hubs.ts): drawn last, over whatever it lies on; its strength is on the element, its scale its group's
  // the trough a Hubs lens travels in: opaque, and drawn before its lens (it is the lens's parent in the page)
  track: { stage: 3, kind: 34 },
  hubs: { stage: 3, kind: 32, solid: SOLID.hubs },
  // a text field's well (reference/shell.ts): nothing at all until it is pointed at or typed in, then a rim that bends
  well: { stage: 3, kind: 33 },
};

const presence = new WeakMap<Element, number>();
const PANEL1 = shapeOf(SOURCE.panels[1]);
/** the approved design's presets (tidewater-design src/glass.ts: `uMilk` is [-0.1, 0.035, 0, 0] for Original, Astra, Enhanced, Astra Reference) */
export const APPROVED = { astraMilk: 0.035 };
// Astra Reference, at play: a piece of the display that is moving over the bay (a marker following its buoy, a pill
// sliding in) gives a little as it goes: its rim bends more the faster it moves and eases back when it stops, after
// liquidGL's fluid interaction, where the glass yields as it is carried. Only its own rim; nothing of the bay, the
// camera or the animals is touched, and a piece that is still is drawn exactly as it always is.
export const FLEX = { fullAt: 300, most: 0.8, attack: 0.06, release: 0.28 };
const flex = new WeakMap<Element, { x: number; y: number; g: number }>();
const stillAsked = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** every pane on screen now (bounds in CSS pixels; bezels and outsets in artboard units) */
export function collectRegions(root: HTMLElement, dt: number, max = 48): GlassRegion[] {
  const out: GlassRegion[] = [];
  const seen = new Set<Element>();
  const W = window.innerWidth, H = window.innerHeight;
  const glares = new Set<Element>();
  const add = (el: Element, stage: StageN, kind: number, bezel: number, whole = false): GlassRegion | null => {
    if (seen.has(el)) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6 || r.right < 0 || r.bottom < 0 || r.left > W || r.top > H) { presence.delete(el); return null; }
    const cs = getComputedStyle(el);
    // (an element can be `visibility: visible` inside a parent faded to nothing: ask the browser, ancestors included)
    const vis = (el as Element & { checkVisibility?: (o: unknown) => boolean }).checkVisibility;
    const shown = cs.visibility !== 'hidden' && cs.display !== 'none' && (vis ? vis.call(el, { checkOpacity: true, checkVisibilityCSS: true }) : true);
    // a pane arrives and leaves over the time its words do (the stylesheets' --ba-med, 260 ms)
    const had = presence.get(el) ?? 0;
    // (a button's face is there or it is not: it never fades as a whole, so the scene never shows through it on the way)
    const p = whole ? (shown ? 1 : 0) : Math.min(1, Math.max(0, had + (shown ? 1 : -1) * dt / 0.22));
    if (p <= 0.001) { presence.delete(el); return null; }
    presence.set(el, p);
    seen.add(el);
    const rad = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
    // what its scroller lets show
    let clip: GlassRegion['clip'] = null;
    const sc = el.closest('.scroll, .body, .ba-side > div, .ba-today-in, .gx-figs .gx-in, .rf-feed, .rf-side');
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
  const style = document.documentElement.getAttribute('data-ba-glass');
  const reference = style === 'reference';
  // ---- The approved design (ui/approved; tidewater-design 087e3e8 src/glass.ts `syncSurfaces`): every element that
  // says it is a surface is a free-standing panel of the source's feed material, and every glass button is a lens
  // over whatever it lies on. The same in each style the compositor draws: Astra adds the little milk that design
  // gives its Astra preset, and at night the panels are smoked.
  const approved = root.querySelector('.apv');
  if (approved) {
    const dark = approved.getAttribute('data-theme') === 'dark';
    for (const el of Array.from(approved.querySelectorAll('[data-surface]'))) {
      const g = add(el, 1, 7, 5.2, true);
      if (!g) continue;
      g.shape = PANEL1;
      g.more = [dark ? 1 : 0, style === 'astra' ? APPROVED.astraMilk : 0, 0, 0];
    }
    for (const el of Array.from(approved.querySelectorAll('[data-tone="glass"]'))) {
      // (a native dialog is in the browser's top layer, above the canvas: the page draws its close button itself)
      if (el.closest('dialog')) continue;
      add(el, 2, el.closest('[data-surface]') ? 27 : 28, 0, true);
    }
  }
  for (const el of Array.from(root.querySelectorAll('[data-glass]'))) {
    const k = KINDS[(el as HTMLElement).dataset.glass ?? ''];
    if (!k) continue;
    const g = add(el, k.stage, k.kind, k.bezel ?? 0, !!k.solid || k.kind === 34);
    if (g && k.shape) g.shape = k.shape;
    if (g && k.solid) g.solid = k.solid;
    if (g && k.kind === 32) { const hr = (el.closest('.rf-seg') ?? el).getBoundingClientRect(); g.host = [hr.left, hr.top, hr.right, hr.bottom]; g.more = [parseFloat((el as HTMLElement).dataset.k ?? '') || 0.02, parseFloat((el as HTMLElement).dataset.a ?? '') || 0, 0, 0]; }
    // (Astra Reference: a control may say how deep its glass is just now, on hover, focus or press: reference/depth.ts)
    else if (g && reference) { const bend = parseFloat((el as HTMLElement).dataset.bend ?? ''); if (bend > 0) g.more = [0, 0, bend, 0]; }
    if (g && k.hostIn) { const hostEl = (el.closest('.rf-art, .ba-layer') ?? root).querySelector(k.hostIn); if (hostEl) { const hr = hostEl.getBoundingClientRect(); g.host = [hr.left, hr.top, hr.right, hr.bottom]; } }
    if (g && k.also) out.push({ ...g, stage: k.also.stage, kind: k.also.kind, clip: null });
    if (!k.shape) surface(el, g);
    if (k.kind === 10) glares.add(el);
  }
  for (const rule of RULES) {
    // Astra Reference says for itself which of its elements are panes (data-glass), stacked as its source stacks them;
    // nothing is made glass because of its class. Besides those, only what stands alone over the bay while playing.
    if (reference && !rule.play) continue;
    for (const el of Array.from(root.querySelectorAll(rule.sel))) {
      if ((el as HTMLElement).dataset.glass !== undefined) continue;
      // (nothing of the approved design is drawn a second time by a rule written for the earlier interface)
      if (approved && approved.contains(el)) continue;
      if (rule.inside && !(el.parentElement && el.parentElement.closest(rule.inside))) continue;
      if (rule.outside && el.parentElement && el.parentElement.closest(rule.outside)) continue;
      // (Astra Reference at play: the round buttons in the corner are buttons, and as opaque as the gear they are)
      const face = reference && rule.kind === 20;
      const g = add(el, rule.stage, rule.kind, rule.bezel ?? 0, face);
      if (g && face) g.solid = SOLID.header;
      if (g && reference && rule.play) {
        const cx = g.x + g.w / 2, cy = g.y + g.h / 2, f = flex.get(el);
        if (!f) flex.set(el, { x: cx, y: cy, g: 0 });
        else {
          if (dt > 0 && !stillAsked()) {
            const want = FLEX.most * Math.min(1, Math.hypot(cx - f.x, cy - f.y) / dt / FLEX.fullAt);
            f.g += (want - f.g) * (1 - Math.exp(-dt / (want > f.g ? FLEX.attack : FLEX.release)));
            if (f.g < 0.01 && want === 0) f.g = 0;
          } else if (stillAsked()) f.g = 0;
          f.x = cx; f.y = cy;
          if (f.g > 0) g.more = [0, 0, f.g, 0];
        }
      }
      surface(el, g);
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
