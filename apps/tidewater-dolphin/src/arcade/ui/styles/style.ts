// The glass style (07 Glass): three persistent materials for one functioning interface.
//
//   original   Original Tidewater: the CSS glass of tokens.css, glass.css, play.css and cards.css as
//              it stood at 17fedb5 (an E5 shell with a six-pixel inset frost, E7 nested pills,
//              highlights, hairlines, round controls). Those files are its definition and are frozen:
//              the reference captures in ui/gallery/reference/ fail a check if they drift.
//   astra      Lekan's Astra material: the GPT-6.3 Astra Twitter-style result of Zestier Breeze
//              (see ui/astra/PROVENANCE.md), ported to the engine's own WebGPU device and drawn
//              under the same DOM. Where no WebGPU device can draw it (a gallery in a browser without
//              one), the source page's own CSS coating stands in and is marked as a fallback.
//   enhanced   Astra at rest, with extra character in narrow edges and short interactions.
//   reference  Astra Reference: the whole interface laid out as the Astra source page is (ui/reference/),
//              its own panes the only glass. Drawn by the same compositor.
//
// The style is independent of light and dark and of reduced motion. Which one shows:
//   1. an override for this visit (window.__GLASS.style(), the gallery's switch)
//   2. ?glass=<style> for this visit
//   3. the player's choice (Settings, Appearance, Glass Style): progress.section('ui').glass
//   4. original. A save from before the choice existed has no field, and none is written for it.
//
// Switching is live: one attribute on <html> (`data-ba-glass`) and the compositor on or off. No
// element is rebuilt, so the open card, the focus, the game and the progress are untouched.

import { AstraCompositor, type EngineLike } from '../astra/compositor';

import { resolveGlass, type GlassStyle } from '../logic/glassStyle';
export { GLASS_STYLES, GLASS_NAMES, isGlassStyle, resolveGlass, type GlassStyle } from '../logic/glassStyle';

export interface GlassStyleOptions {
  root: HTMLElement;
  flag: GlassStyle | null;
  choice: () => GlassStyle | null;
  /** the running engine (the game), or null (a page without one: the gallery supplies its own scene) */
  engine: () => EngineLike | null;
  /** a page without the engine: the canvas whose pixels are the scene behind the interface */
  scene?: () => HTMLCanvasElement | null;
  debug?: boolean;
}

export class GlassStyleHost {
  current: GlassStyle = 'original';
  /** how the current style is being drawn: 'css' (original), 'gpu' (the ported material), 'fallback' (no device: a CSS stand-in, marked) */
  drawn: 'css' | 'gpu' | 'fallback' = 'css';
  private over: GlassStyle | null = null;
  private subs = new Set<(s: GlassStyle) => void>();
  private comp: AstraCompositor | null = null;
  private compFailed = false;

  private flag: GlassStyle | null;

  constructor(private opts: GlassStyleOptions) {
    this.flag = opts.flag;
    this.refresh(true);
  }

  onChange(cb: (s: GlassStyle) => void): void { this.subs.add(cb); }

  /** glass regions drawn last frame (0 for the CSS styles) */
  get regionCount(): number { return this.comp ? this.comp.regionCount : 0; }
  get compositor(): AstraCompositor | null { return this.comp; }

  /** The player has just chosen a style in Settings: that is what shows from now on. A ?glass= on the
   *  address was for arriving, not for overruling what the player then picks during the visit. */
  playerChose(): void { this.flag = null; this.over = null; this.refresh(); }

  /** "Glass that bends the light" reaches the renderer at once (it is not a change of style) */
  setLiquid(on: boolean): void { this.liquid = on; this.comp?.setLiquid(on); document.documentElement.setAttribute('data-ba-liquid', on ? 'on' : 'off'); }
  private liquid = true;

  /** this visit only; null gives the choice back to the flag and the player */
  override(s: GlassStyle | null): void { this.over = s; this.refresh(); }

  /** can this style be drawn as itself here (false: it would be the marked fallback) */
  available(s: GlassStyle): boolean {
    if (s === 'original') return true;
    return !this.compFailed && !(this.comp && this.comp.failed) && AstraCompositor.supported(this.opts.engine());
  }

  refresh(force = false): void {
    const s = resolveGlass({ override: this.over, flag: this.flag, choice: this.opts.choice() });
    if (s === this.current && !force) return;
    this.current = s;
    const html = document.documentElement;
    html.setAttribute('data-ba-glass', s);
    if (s === 'original') {
      this.comp?.setActive(false);
      this.drawn = 'css';
    } else {
      if (!this.comp && !this.compFailed) {
        try {
          this.comp = AstraCompositor.create(this.opts.root, this.opts.engine(), { debug: !!this.opts.debug, scene: this.opts.scene ? this.opts.scene() : null });
          // (on a page without the engine the device arrives a moment later; until then the stand-in shows)
          const made = this.comp;
          made.onReady(() => { if (made.failed) { this.compFailed = true; this.comp = null; console.warn('[glass] no device for the Astra material:', made.failed); } this.refresh(true); });
        } catch (err) { this.compFailed = true; console.warn('[glass] the Astra material cannot be drawn here; the CSS stand-in is used and marked as a fallback', err); }
      }
      if (this.comp && this.comp.ready && !this.comp.failed) { this.comp.setActive(true); this.comp.setLiquid(this.liquid); this.comp.setEnhanced(s === 'enhanced'); this.drawn = 'gpu'; }
      else this.drawn = 'fallback';
    }
    html.setAttribute('data-ba-glass-draw', this.drawn);
    // one attribute for the two styles that share the Astra material: "gpu" or "fallback"
    if (s === 'original') html.removeAttribute('data-ba-astra'); else html.setAttribute('data-ba-astra', this.drawn);
    // (told once for each change of style or of how it is drawn: the compositor arriving a moment later is the second)
    const now = `${s}:${this.drawn}`;
    if (now === this.told) return;
    this.told = now;
    for (const cb of this.subs) cb(s);
  }
  private told = '';

  /** once a frame, after the engine has drawn the bay */
  frame(dt: number): void {
    if (!this.comp || this.drawn !== 'gpu') return;
    try { if (this.comp.failed) throw new Error(this.comp.failed); this.comp.frame(dt); }
    catch (err) {
      // a device lost or a shader refused: fall back, visibly, and keep the game running
      this.compFailed = true;
      console.warn('[glass] the Astra pass failed; falling back to the CSS stand-in', err);
      this.comp.setActive(false);
      this.comp = null;
      this.drawn = 'fallback';
      document.documentElement.setAttribute('data-ba-glass-draw', 'fallback');
    }
  }
}
