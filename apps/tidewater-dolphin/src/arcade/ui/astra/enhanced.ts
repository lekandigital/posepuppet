// Enhanced on the page (07 Glass): takes the panes Astra would draw and moves them (astra/motion.ts).
// At rest it returns them exactly as it was given them.

import type { GlassRegion } from './regions';
import { Press, TravellingLens, arriving } from './motion';

const PRESSABLE = new Set([20, 22, 24, 25]);

export class EnhancedMotion {
  private lenses = new WeakMap<Element, TravellingLens>();
  private presses = new WeakMap<Element, Press>();

  /** `unit`: CSS pixels per artboard unit */
  apply(regions: GlassRegion[], dt: number, reduced: boolean, unit: number): GlassRegion[] {
    const out: GlassRegion[] = [];
    const segs = new Map<Element, GlassRegion[]>();
    const byEl = new Map<Element, GlassRegion>();
    for (const r of regions) if (!byEl.has(r.el)) byEl.set(r.el, r);
    for (const r of regions) {
      // the chosen one of a few: one lens for the whole row, wherever the choice is now
      const seg = r.kind === 11 ? r.el.parentElement : null;
      if (seg && seg.classList.contains('ba-seg')) { const list = segs.get(seg) ?? []; list.push(r); segs.set(seg, list); continue; }
      if (PRESSABLE.has(r.kind)) {
        let p = this.presses.get(r.el);
        if (!p) { p = new Press(); this.presses.set(r.el, p); }
        const down = r.el.matches(':active') || !!r.el.querySelector('.ba-hold.is-on');
        const m = p.step(down, dt, reduced);
        if (m.give !== 0 || m.bend !== 0 || m.glint !== 0) {
          const g = 1.7 * unit * m.give;
          out.push({ ...r, x: r.x + g, y: r.y + g, w: Math.max(4, r.w - 2 * g), h: Math.max(4, r.h - 2 * g), radius: Math.max(0, r.radius - g), more: [0, 0, m.bend, m.glint] });
          continue;
        }
      } else if (r.kind <= 4 && r.presence < 0.999) {
        const bend = arriving(r.presence, reduced);
        if (bend > 0) { out.push({ ...r, more: [0, 0, bend, 0] }); continue; }
      }
      out.push(r);
    }
    for (const [seg, list] of segs) {
      const chosen = list.find((r) => r.state === 1) ?? list[list.length - 1];
      let lens = this.lenses.get(seg);
      if (!lens) { lens = new TravellingLens(); this.lenses.set(seg, lens); }
      const row = byEl.get(seg);
      const track = row ? { x0: row.x, y0: row.y, x1: row.x + row.w, y1: row.y + row.h } : null;
      const m = lens.step({ x0: chosen.x, y0: chosen.y, x1: chosen.x + chosen.w, y1: chosen.y + chosen.h }, dt, reduced, 1400 * unit, track);
      // (the lens is there for as long as its row is: it travels, it does not fade out and in)
      const presence = row ? row.presence : Math.max(...list.map((r) => r.presence));
      out.push({ ...chosen, x: m.x0, y: m.y0, w: m.x1 - m.x0, h: m.y1 - m.y0, presence, more: [0, 0, m.bend, m.glint] });
    }
    return out;
  }
}
