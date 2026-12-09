// The two marks Mouse Aim cannot be flown without (18 Flight): a ring where the player has asked
// the aircraft to go, and a small cross where her nose points now. The gap between them is the
// Instructor at work. Nothing else is drawn here: no instruments, no read-outs (Lekan, 2026-12-09:
// "Only implement the minimal on-screen indicators necessary for Mouse Aim").
//
// The contract gives every DOM element to 07 Glass. These two are drawn here because they are part
// of the control itself and have to exist before Glass does; they sit behind a renderer seam, so
// Glass replaces them with `reticle.attach(its own)` and this file's DOM goes away. The shapes are
// this game's own (a plain ring and a plain cross), not War Thunder's artwork.
//
// Light and dark: both marks are white with a dark edge, so they read on a bright sky, on the sea
// and at dusk alike, in either colour scheme.

export interface Mark { x: number; y: number; front: boolean }
export interface ReticleData {
  /** nothing is shown when false */
  show: boolean;
  /** the aim, or null (direct controls have no aim) */
  aim: Mark | null;
  /** her nose */
  nose: Mark | null;
  /** the mouse is the game's (the ring is solid) or not yet (it is faint) */
  live: boolean;
  /** a few numbers, only with ?flyDebug */
  debug: string | null;
}
export interface ReticleRenderer { draw(d: ReticleData, rect: { left: number; top: number; width: number; height: number }): void; dispose(): void }

const CSS = `
.fly-reticle{position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:6}
.fly-reticle>i{position:absolute;left:0;top:0;display:block;will-change:transform;opacity:0;transition:opacity .18s}
.fly-reticle .ring{width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;border:2px solid #fff;box-sizing:border-box;box-shadow:0 0 0 1px rgba(0,0,0,.6),inset 0 0 0 1px rgba(0,0,0,.6)}
.fly-reticle .ring.edge{width:14px;height:14px;margin:-7px 0 0 -7px}
.fly-reticle .nose{width:18px;height:18px;margin:-9px 0 0 -9px;background:
  linear-gradient(#fff,#fff) 50% 50%/18px 2px no-repeat,linear-gradient(#fff,#fff) 50% 50%/2px 18px no-repeat;
  filter:drop-shadow(0 0 1px rgba(0,0,0,.9)) drop-shadow(0 0 1px rgba(0,0,0,.9))}
.fly-reticle .nose::after{content:"";position:absolute;left:6px;top:6px;width:6px;height:6px;border-radius:50%;background:rgba(0,0,0,.001)}
.fly-reticle pre{position:fixed;left:50%;top:64px;transform:translateX(-50%);margin:0;padding:6px 10px;border-radius:8px;background:rgba(0,0,0,.45);font:11px/1.4 ui-monospace,Menlo,monospace;color:#fff;white-space:pre;z-index:60}
`;

export class DefaultReticle implements ReticleRenderer {
  private root: HTMLDivElement;
  private ring: HTMLElement;
  private nose: HTMLElement;
  private pre: HTMLPreElement | null = null;
  private style: HTMLStyleElement;

  constructor(doc: Document = document) {
    this.style = doc.createElement('style');
    this.style.textContent = CSS;
    doc.head.appendChild(this.style);
    this.root = doc.createElement('div');
    this.root.className = 'fly-reticle';
    this.root.setAttribute('aria-hidden', 'true');
    this.ring = doc.createElement('i'); this.ring.className = 'ring';
    this.nose = doc.createElement('i'); this.nose.className = 'nose';
    this.root.append(this.ring, this.nose);
    doc.body.appendChild(this.root);
  }

  private place(el: HTMLElement, m: Mark | null, show: boolean, rect: { left: number; top: number; width: number; height: number }, alpha: number): void {
    if (!show || !m) { el.style.opacity = '0'; return; }
    // a mark that is off the picture, or behind, waits at the edge it is nearest
    const out = !m.front || Math.abs(m.x) > 0.97 || Math.abs(m.y) > 0.95;
    let x = m.x, y = m.y;
    if (out) { const k = Math.max(Math.abs(x) / 0.97, Math.abs(y) / 0.95, 1e-6); x /= k; y /= k; }
    const px = rect.left + (x * 0.5 + 0.5) * rect.width, py = rect.top + (1 - (y * 0.5 + 0.5)) * rect.height;
    el.style.transform = `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0)`;
    el.style.opacity = String(out ? alpha * 0.55 : alpha);
    el.classList.toggle('edge', out);
  }

  draw(d: ReticleData, rect: { left: number; top: number; width: number; height: number }): void {
    this.place(this.ring, d.aim, d.show, rect, d.live ? 0.95 : 0.45);
    this.place(this.nose, d.nose, d.show, rect, 0.9);
    if (d.debug !== null) {
      if (!this.pre) { this.pre = document.createElement('pre'); this.root.appendChild(this.pre); }
      this.pre.textContent = d.debug;
    } else if (this.pre) { this.pre.remove(); this.pre = null; }
  }

  dispose(): void { this.root.remove(); this.style.remove(); }
}

/** the seam: the default renderer until another is attached (07 Glass) */
export class Reticle {
  private renderer: ReticleRenderer | null = null;
  readonly data: ReticleData = { show: false, aim: null, nose: null, live: false, debug: null };
  attach(r: ReticleRenderer): void { this.renderer?.dispose(); this.renderer = r; }
  draw(rect: { left: number; top: number; width: number; height: number }): void {
    if (!this.renderer) { if (!this.data.show || typeof document === 'undefined') return; this.renderer = new DefaultReticle(); }
    this.renderer.draw(this.data, rect);
  }
}
