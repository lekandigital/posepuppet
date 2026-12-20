/// <reference types="@webgpu/types" />
// The Astra compositor (07 Glass): draws the Astra material under the interface's DOM, on the
// engine's own WebGPU device.
//
// Where the scene comes from. Tidewater's post-processing can draw its finished frame into a
// texture instead of the canvas (`post.outputTexture`, made for its headless bench). While there
// is glass on screen the compositor lends it one: the engine's frame lands there, on the same
// device, and the compositor draws that frame plus the glass to the canvas in the same animation
// frame. So the glass samples the completed scene of THIS frame, before any interface; nothing is
// read back to the CPU, the world is not drawn twice, no texture crosses a context, and there is
// one renderer for every pane. With no glass on screen the engine draws straight to its canvas as
// it always did and this file does nothing at all.
//
// If something else already owns `post.outputTexture` (the engine's own bench taking stills, the
// playtest harness's mirror on the box), the compositor copies that texture on the GPU and draws
// the glass onto it, so stills and captures show the same optics as play.
//
// The passes are the source's (main.js `paint`, the live branch): for each stage, a separable
// scattering blur of the composite so far at reduced resolution, then the stage's panes sampling
// the sharp and the scattered composite; a later stage reads the earlier one already drawn.
//
// A page without the engine (the gallery, the comparison with the source) gets its own device and
// a canvas of its own over the scene canvas it is given, and the same passes.

import { COMMON, BLUR, MATERIALS, STAGE, PRESENT } from './wgsl';
import { packTables } from './tables';
import { collectRegions } from './regions';
import { EnhancedMotion } from './enhanced';
// (read, never edited: the engine's device holder and its texture wrapper)
import { GPU } from '../../../../vendor/tidewater/src/engine/gpu/GPU.js';
import { Texture as EngineTexture } from '../../../../vendor/tidewater/src/engine/gpu/Texture.js';

/** the engine's device holder, as far as it is read here */
const G = GPU as unknown as { device: GPUDevice | null; canvas: HTMLCanvasElement | null; context: GPUCanvasContext | null; format: GPUTextureFormat };

export interface EngineLike {
  engine?: { canvas?: HTMLCanvasElement };
  post?: { outputTexture: unknown };
}

/** a pane as the shader takes it: artboard units */
export interface Pane {
  kind: number;
  rect: [number, number, number, number];
  inner: [number, number, number, number];
  radii: [number, number, number, number];
  iradii: [number, number, number, number];
  presence?: number;
  state?: number;
  /** a shell's glints: 1 draws the source's scattered dew glints too (the comparison with the source) */
  aux?: number;
  more?: [number, number, number, number];
  clip?: [number, number, number, number];
  /** a lens set on a shell: that shell's bounds */
  host?: [number, number, number, number];
}
export interface Stage { blur: number; panes: Pane[] }

const MAX = 48;
const REGION_FLOATS = 32;
const UNI_BYTES = 48 + MAX * REGION_FLOATS * 4;
/** the source's `dynamic` list (main.js): how far each stage scatters the composite it samples. Frame (here a card's shell), panels, controls, accents. */
export const STAGE_BLUR = [1.48, 2.95, 1.65, 0];

interface Backend {
  device: GPUDevice;
  /** the finished scene of this frame as a texture, or null when there is none to draw from.
   *  `wanted` false: glass has just left the screen (a last plain frame may still have to be shown). */
  scene(wanted: boolean, encoder: () => GPUCommandEncoder): { tex: GPUTexture; target: GPUTextureView; format: GPUTextureFormat; w: number; h: number } | null;
  after(): void;
  release(): void;
}

// ------------------------------------------------------------------ the engine's device and frame

class EngineBackend implements Backend {
  device: GPUDevice = G.device as GPUDevice;
  private mine: { getGPU(): GPUTexture; resize(w: number, h: number): void; width: number; height: number } | null = null;
  private held = false;
  private fresh = false;
  private copy: GPUTexture | null = null;
  private wantResize: [number, number] | null = null;
  private letGo = false;

  constructor(private app: EngineLike) {}

  scene(wanted: boolean, encoder: () => GPUCommandEncoder): ReturnType<Backend['scene']> {
    const post = this.app.post;
    const canvas = G.canvas;
    if (!post || !canvas) return null;
    const w = canvas.width, h = canvas.height;
    const cur = post.outputTexture as { getGPU(): GPUTexture; width: number; height: number; format: GPUTextureFormat } | null;
    if (cur && cur !== (this.mine as unknown)) {
      // another owner's target: copy it on the card, and draw the glass onto it
      this.held = false; this.fresh = false;
      if (!wanted) return null;
      const src = cur.getGPU();
      if (!this.copy || this.copy.width !== src.width || this.copy.height !== src.height || this.copy.format !== src.format) {
        this.copy?.destroy();
        this.copy = this.device.createTexture({ label: 'astra scene (copy)', size: [src.width, src.height], format: src.format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
      }
      encoder().copyTextureToTexture({ texture: src }, { texture: this.copy }, [src.width, src.height]);
      return { tex: this.copy, target: src.createView(), format: src.format, w: src.width, h: src.height };
    }
    if (!wanted) {
      if (!this.held) return null;
      // the frame in hand was drawn into our texture: it still has to reach the screen, plain
      this.letGo = true;
      if (!this.fresh || !this.mine) { post.outputTexture = null; this.held = false; this.letGo = false; return null; }
      return { tex: this.mine.getGPU(), target: G.context!.getCurrentTexture().createView(), format: G.format, w, h };
    }
    if (!this.held) {
      if (!this.mine) this.mine = new (EngineTexture as unknown as new (o: unknown) => NonNullable<EngineBackend['mine']>)({ width: w, height: h, format: G.format, usage: ['render', 'sample', 'copySrc'], label: 'astra scene' });
      else if (this.mine.width !== w || this.mine.height !== h) this.mine.resize(w, h);
      post.outputTexture = this.mine; // from the next frame on, the engine's frame lands here
      this.held = true; this.fresh = false;
      return null;
    }
    this.fresh = true;
    if (this.mine!.width !== w || this.mine!.height !== h) this.wantResize = [w, h];
    return { tex: this.mine!.getGPU(), target: G.context!.getCurrentTexture().createView(), format: G.format, w, h };
  }

  after(): void {
    if (this.letGo) { this.letGo = false; this.held = false; this.fresh = false; if (this.app.post && this.app.post.outputTexture === (this.mine as unknown)) this.app.post.outputTexture = null; }
    if (this.wantResize && this.mine) { this.mine.resize(this.wantResize[0], this.wantResize[1]); this.wantResize = null; this.fresh = false; }
  }

  release(): void {
    if (this.app.post && this.app.post.outputTexture === (this.mine as unknown)) this.app.post.outputTexture = null;
    this.held = false; this.fresh = false; this.letGo = false;
  }
}

// ------------------------------------------------------------------ a page without the engine

class CanvasBackend implements Backend {
  private tex: GPUTexture | null = null;
  private ctx: GPUCanvasContext;
  private format: GPUTextureFormat;
  readonly canvas: HTMLCanvasElement;

  constructor(public device: GPUDevice, private source: HTMLCanvasElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'ba-glass-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none;visibility:hidden';
    source.after(this.canvas);
    this.ctx = this.canvas.getContext('webgpu') as GPUCanvasContext;
    this.format = navigator.gpu.getPreferredCanvasFormat();
    this.ctx.configure({ device, format: this.format, alphaMode: 'opaque' });
  }

  scene(wanted: boolean): ReturnType<Backend['scene']> {
    const w = this.source.width, h = this.source.height;
    if (!wanted || w < 2 || h < 2) { this.canvas.style.visibility = 'hidden'; return null; }
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    if (!this.tex || this.tex.width !== w || this.tex.height !== h) {
      this.tex?.destroy();
      this.tex = this.device.createTexture({ label: 'astra scene (page)', size: [w, h], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    }
    // the page's scene canvas, copied on the card; its pixels are display RGB and stay so
    this.device.queue.copyExternalImageToTexture({ source: this.source }, { texture: this.tex }, [w, h]);
    this.canvas.style.visibility = 'visible';
    return { tex: this.tex, target: this.ctx.getCurrentTexture().createView(), format: this.format, w, h };
  }

  after(): void {}
  release(): void { this.canvas.style.visibility = 'hidden'; }
}

// ------------------------------------------------------------------ the compositor

export class AstraCompositor {
  regionCount = 0;
  /** the device is there and the pipelines are built */
  ready = false;
  /** why it could not start, when it could not */
  failed: string | null = null;
  /** milliseconds of script time the last frame's glass took (collecting panes and recording passes) */
  lastMs = 0;
  passes = 0;
  private active = false;
  private enhanced = false;
  private motion = new EnhancedMotion();
  /** is any piece's glass deeper than at rest just now (for the page that wants to know), and by how much at most */
  moving = false;
  deepest = 0;
  private backend: Backend | null = null;
  private device!: GPUDevice;
  private sampler!: GPUSampler;
  private layout!: GPUBindGroupLayout;
  private paramTex!: GPUTexture;
  private blurPipe!: GPURenderPipeline;
  private stagePipe!: GPURenderPipeline;
  private presentPipes = new Map<GPUTextureFormat, GPURenderPipeline>();
  private presentModule!: GPUShaderModule;
  private comps: GPUTexture[] = [];
  private softs: GPUTexture[] = [];
  private ubufs: GPUBuffer[] = [];
  private udata = new ArrayBuffer(UNI_BYTES);
  private fixed: { stages: Stage[]; span: [number, number]; flags: number } | null = null;
  private t = 0;
  private onReadyCbs: (() => void)[] = [];

  static supported(engine: EngineLike | null): boolean {
    if (typeof navigator === 'undefined' || !('gpu' in navigator)) return false;
    return engine ? !!G.device : true;
  }

  /** In the game: ready at once (the engine's device). On a page without the engine: `scene` is the
   *  canvas whose pixels are the scene, and the device arrives a moment later (onReady). */
  static create(root: HTMLElement, engine: EngineLike | null, opts: { debug: boolean; scene?: HTMLCanvasElement | null }): AstraCompositor {
    const c = new AstraCompositor(root, opts.debug);
    if (engine && G.device) { c.start(new EngineBackend(engine)); return c; }
    if (!opts.scene) throw new Error('no engine and no scene canvas: nothing for the glass to sample');
    if (!('gpu' in navigator)) throw new Error('this browser has no WebGPU');
    const scene = opts.scene;
    void (async () => {
      try {
        const adapter = await navigator.gpu.requestAdapter();
        if (!adapter) throw new Error('no WebGPU adapter');
        const device = await adapter.requestDevice();
        c.start(new CanvasBackend(device, scene));
      } catch (err) { c.failed = String(err); for (const cb of c.onReadyCbs) cb(); }
    })();
    return c;
  }

  private constructor(private root: HTMLElement, private debug: boolean) {}

  onReady(cb: () => void): void { if (this.ready || this.failed) cb(); else this.onReadyCbs.push(cb); }

  private start(backend: Backend): void {
    this.backend = backend;
    const d = this.device = backend.device;
    this.sampler = d.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
    const tables = packTables();
    this.paramTex = d.createTexture({ label: 'astra tables', size: [tables.width, tables.height], format: 'rgba32float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    d.queue.writeTexture({ texture: this.paramTex }, tables.data.buffer as ArrayBuffer, { bytesPerRow: tables.width * 16, rowsPerImage: tables.height }, [tables.width, tables.height]);
    this.layout = d.createBindGroupLayout({ entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT | GPUShaderStage.VERTEX, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
    ] });
    const pl = d.createPipelineLayout({ bindGroupLayouts: [this.layout] });
    const mod = (label: string, code: string): GPUShaderModule => {
      const m = d.createShaderModule({ label, code });
      void m.getCompilationInfo().then((info) => { for (const msg of info.messages) if (msg.type === 'error') { this.failed = `${label}: ${msg.message} (line ${msg.lineNum})`; console.error(`[glass] ${this.failed}`); } });
      return m;
    };
    const pipe = (label: string, module: GPUShaderModule, format: GPUTextureFormat): GPURenderPipeline => d.createRenderPipeline({
      label, layout: pl, vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: [{ format }] }, primitive: { topology: 'triangle-list' },
    });
    this.blurPipe = pipe('astra blur', mod('astra blur', COMMON + BLUR), 'rgba16float');
    this.stagePipe = pipe('astra stage', mod('astra stage', tables.defines + COMMON + MATERIALS + STAGE), 'rgba16float');
    this.presentModule = mod('astra present', COMMON + PRESENT);
    for (let i = 0; i < 16; i++) this.ubufs.push(d.createBuffer({ label: `astra uniforms ${i}`, size: UNI_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
    this.ready = true;
    for (const cb of this.onReadyCbs) cb();
    this.onReadyCbs = [];
  }

  setActive(on: boolean): void {
    if (this.active === on) return;
    this.active = on;
    if (!on) { this.backend?.release(); this.regionCount = 0; this.passes = 0; this.lastMs = 0; }
  }
  setEnhanced(on: boolean): void { this.enhanced = on; }
  /** "Glass that bends the light": off draws the same panes without bending anything */
  setLiquid(on: boolean): void { this.flat = !on; }
  /** is the glass bending just now ("Glass that bends the light"): what the renderer itself is using, for a check to read */
  get bending(): boolean { return !this.flat; }
  private flat = false;

  /** draw exactly these panes instead of reading the page (the comparison with the source) */
  get fixedPanes(): boolean { return !!this.fixed; }
  setFixed(f: { stages: Stage[]; span: [number, number]; flags?: number } | null): void { this.fixed = f ? { stages: f.stages, span: f.span, flags: f.flags ?? 0 } : null; }

  /** CSS pixels per artboard unit: the source's `scale`. One unit is one CSS pixel at 1280 x 720. */
  unit(): number {
    const own = this.unitOverride ? this.unitOverride() : null;
    if (own && own > 0) return own;
    const fs = parseFloat(getComputedStyle(this.root).fontSize) || 15.84;
    return fs / 2.2 / 7.2;
  }
  /** Astra Reference lays its artboard out at a scale of its own: while it is open the glass is drawn at that scale (null: the interface's usual unit) */
  unitOverride: (() => number | null) | null = null;

  private ensure(list: GPUTexture[], n: number, w: number, h: number, label: string): void {
    for (let i = 0; i < n; i++) {
      const t = list[i];
      if (t && t.width === w && t.height === h) continue;
      t?.destroy();
      list[i] = this.device.createTexture({ label: `${label} ${i}`, size: [w, h], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
    }
  }

  private writeUniforms(i: number, o: { span: [number, number]; size: [number, number]; dir?: [number, number]; flags: number; unit: number; panes?: Pane[] }): GPUBuffer {
    const f = new Float32Array(this.udata), u = new Uint32Array(this.udata);
    f.fill(0);
    f[0] = o.span[0]; f[1] = o.span[1]; f[2] = o.size[0]; f[3] = o.size[1];
    f[4] = o.dir ? o.dir[0] : 0; f[5] = o.dir ? o.dir[1] : 0;
    const panes = o.panes ?? [];
    u[6] = Math.min(MAX, panes.length); u[7] = o.flags;
    f[8] = this.t; f[9] = o.unit;
    for (let k = 0; k < Math.min(MAX, panes.length); k++) {
      const p = panes[k], b = 12 + k * REGION_FLOATS;
      f.set(p.rect, b); f.set(p.inner, b + 4); f.set(p.radii, b + 8); f.set(p.iradii, b + 12);
      f[b + 16] = p.kind; f[b + 17] = p.presence ?? 1; f[b + 18] = p.state ?? 0; f[b + 19] = p.aux ?? 0;
      if (p.more) f.set(p.more, b + 20);
      f.set(p.clip ?? [-1e6, -1e6, 1e6, 1e6], b + 24);
      if (p.host) f.set(p.host, b + 28);
    }
    const buf = this.ubufs[i];
    this.device.queue.writeBuffer(buf, 0, this.udata);
    return buf;
  }

  private bind(buf: GPUBuffer, src: GPUTexture, soft: GPUTexture): GPUBindGroup {
    return this.device.createBindGroup({ layout: this.layout, entries: [
      { binding: 0, resource: { buffer: buf } }, { binding: 1, resource: src.createView() }, { binding: 2, resource: soft.createView() },
      { binding: 3, resource: this.sampler }, { binding: 4, resource: this.paramTex.createView() },
    ] });
  }

  /** the page's panes, as stages in artboard units */
  private fromPage(dt: number, unit: number): Stage[] {
    let regions = collectRegions(this.root, dt);
    this.regionCount = regions.length;
    if (this.enhanced) {
      const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      regions = this.motion.apply(regions, dt, reduced, unit);
    }
    // (Enhanced's springs, and in Astra Reference a control whose glass is deeper just now or a piece of the play display giving as it moves)
    this.moving = regions.some((r) => !!r.more && (r.more[2] > 0 || r.more[3] > 0));
    this.deepest = regions.reduce((m, r) => Math.max(m, r.more ? r.more[2] : 0), 0);
    const stages: Stage[] = STAGE_BLUR.map((blur) => ({ blur, panes: [] }));
    for (const r of regions) {
      const o = r.outset;
      const x0 = r.x / unit - o, y0 = r.y / unit - o, x1 = (r.x + r.w) / unit + o, y1 = (r.y + r.h) / unit + o;
      const rad = r.radius / unit + o, bz = r.bezel;
      const lens = r.kind >= 20 && r.kind < 33;
      const shell = (r.kind === 4 || r.kind === 50) && !r.shape;
      const ir = Math.max(0, rad - 0.7 * bz);
      const sh = r.shape;
      const pane: Pane = {
        kind: r.kind, rect: [x0, y0, x1, y1],
        // (a shell's lip is the source frame's: a little wider at the top and the bottom than at the sides, its lower corners tighter)
        inner: lens ? [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2] : sh ? [x0 + sh.insets[0], y0 + sh.insets[1], x1 - sh.insets[2], y1 - sh.insets[3]] : shell ? [x0 + 5.18, y0 + 5.48, x1 - 4.54, y1 - 5.52] : [x0 + bz, y0 + bz, x1 - bz, y1 - bz],
        radii: sh ? sh.radii : [rad, rad, rad, rad],
        // (a lens has no inner lip: where it is a button's opaque face, these four carry its solid base, marked by a negative last figure)
        iradii: lens && r.solid ? [r.solid[0], r.solid[1], r.solid[2], -1] : sh ? sh.iradii : shell ? [Math.max(0, rad - 4.48), Math.max(0, rad - 4.61), Math.max(0, rad - 5.5), Math.max(0, rad - 8.26)] : [ir, ir, ir, ir],
        presence: r.presence, state: r.state, more: r.more, aux: r.aux,
        host: r.host ? [r.host[0] / unit, r.host[1] / unit, r.host[2] / unit, r.host[3] / unit] : undefined,
        clip: r.clip ? [r.clip[0] / unit, r.clip[1] / unit, r.clip[2] / unit, r.clip[3] / unit] : undefined,
      };
      stages[r.stage].panes.push(pane);
    }
    return stages;
  }

  /** once a frame, after the engine has drawn */
  frame(dt: number): void {
    if (!this.active || !this.ready || !this.backend || this.failed) { this.passes = 0; this.lastMs = 0; return; }
    const t0 = performance.now();
    this.t += dt;
    const unitCss = this.unit();
    const stages = (this.fixed ? this.fixed.stages : this.fromPage(dt, unitCss)).filter((s) => s.panes.length);
    if (this.fixed) this.regionCount = stages.reduce((n, s) => n + s.panes.length, 0);
    let encoder: GPUCommandEncoder | null = null;
    const enc = (): GPUCommandEncoder => (encoder ??= this.device.createCommandEncoder({ label: 'astra' }));
    const scene = this.backend.scene(stages.length > 0, enc);
    if (!scene) { this.passes = 0; this.lastMs = performance.now() - t0; return; }
    const { w, h } = scene;
    const span: [number, number] = this.fixed ? this.fixed.span : [window.innerWidth / unitCss, window.innerHeight / unitCss];
    const pxPerUnit = w / span[0];
    const flags = (this.fixed ? this.fixed.flags : 0) | (this.enhanced ? 2 : 0) | (this.debug ? 4 : 0) | (this.flat ? 8 : 0);
    if (stages.length * 3 + 1 > this.ubufs.length) stages.length = Math.floor((this.ubufs.length - 1) / 3);
    let n = 0, ub = 0;
    const run = (pipe: GPURenderPipeline, target: GPUTextureView, src: GPUTexture, soft: GPUTexture, buf: GPUBuffer): void => {
      const pass = enc().beginRenderPass({ colorAttachments: [{ view: target, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] });
      pass.setPipeline(pipe);
      pass.setBindGroup(0, this.bind(buf, src, soft));
      pass.draw(3);
      pass.end();
      n++;
    };
    let cur = scene.tex;
    if (stages.length) {
      // Downsample only the scattering layer; refraction, geometry and highlights stay at full resolution.
      const scatter = Math.min(0.5, 1 / pxPerUnit);
      const bw = Math.max(1, Math.ceil(w * scatter)), bh = Math.max(1, Math.ceil(h * scatter));
      this.ensure(this.comps, 2, w, h, 'astra composite');
      this.ensure(this.softs, 2, bw, bh, 'astra scatter');
      let flip = 0;
      for (const st of stages) {
        let soft = this.softs[1];
        if (st.blur > 0) {
          run(this.blurPipe, this.softs[0].createView(), cur, cur, this.writeUniforms(ub++, { span, size: [bw, bh], dir: [st.blur, 0], flags, unit: pxPerUnit }));
          run(this.blurPipe, this.softs[1].createView(), this.softs[0], this.softs[0], this.writeUniforms(ub++, { span, size: [bw, bh], dir: [0, st.blur], flags, unit: pxPerUnit }));
        } else soft = scene.tex; // (a stage that scatters nothing is handed the engine's own frame instead: the Hubs lens looks through to it)
        const dst = this.comps[flip];
        run(this.stagePipe, dst.createView(), cur, soft, this.writeUniforms(ub++, { span, size: [w, h], flags, unit: pxPerUnit, panes: st.panes }));
        cur = dst; flip = 1 - flip;
      }
    }
    let present = this.presentPipes.get(scene.format);
    if (!present) {
      const pl = this.device.createPipelineLayout({ bindGroupLayouts: [this.layout] });
      present = this.device.createRenderPipeline({ label: 'astra present', layout: pl, vertex: { module: this.presentModule, entryPoint: 'vs' }, fragment: { module: this.presentModule, entryPoint: 'fs', targets: [{ format: scene.format }] }, primitive: { topology: 'triangle-list' } });
      this.presentPipes.set(scene.format, present);
    }
    run(present, scene.target, cur, cur, this.writeUniforms(ub++, { span, size: [w, h], flags, unit: pxPerUnit }));
    this.device.queue.submit([enc().finish()]);
    this.backend.after();
    this.passes = n;
    this.lastMs = performance.now() - t0;
  }
}
