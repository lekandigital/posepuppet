// The Astra material in WGSL (07 Glass): a port of the live path of Lekan's Astra result
// (astra/PROVENANCE.md says exactly which files and commit). The source is GLSL ES 3.0 for
// Three.js; this is the same arithmetic for Tidewater's WebGPU device. Each function below names
// the source function it carries over, and keeps its constants. What had to change is listed in
// PROVENANCE.md under "Shader changes"; in short:
//
//   · the source draws one fixed artboard (1535 x 1024) and names every pane by its coordinates.
//     Here every pane is a REGION handed in as data (bounds, inner lip, corner radii, a kind), and
//     each coordinate the source wrote as a number is written relative to the pane it belonged to
//     (an offset from the edge or corner it sat beside, or a fraction along the side for a broad
//     sheen). Optical widths (the lip, the bevel, the width of a highlight) are kept in artboard
//     units exactly as the source has them. Given the source's own bounds, every expression
//     evaluates to the source's number.
//   · gl_FragCoord is bottom-up and WebGPU's position is top-down: pixel() and uv() lose their flip.
//   · GLSL's `a ? b : c` is select(c, b, a); textures are sampled with an explicit level because the
//     sampling sits inside loops and branches.
//
// The shaders work in display RGB, as the source's do ("The shaders operate in display RGB").

/** shared by every pass: uniforms, the region list, the material table, the source's common.glsl */
export const COMMON = /* wgsl */ `
struct Region {
  rect: vec4f,    // outer bounds in artboard units: x0, y0, x1, y1
  inner: vec4f,   // a panel's inner lip: x0, y0, x1, y1. A lens: centre.xy, radius.xy
  radii: vec4f,   // corner radii of the outer bounds: top-left, top-right, bottom-left, bottom-right
  iradii: vec4f,  // corner radii of the inner lip
  misc: vec4f,    // kind, presence 0..1, state 0..1 (selected, pressed), aux (a shell's glints: 1 = the source's scattered dew glints too)
  more: vec4f,    // enhanced: spare, spare, how much harder the edge bends while it moves (0 = Astra), a thin light on the rim while it moves (0 = Astra)
  clip: vec4f,    // what may show (its scroller's bounds): x0, y0, x1, y1
  host: vec4f,    // a lens set on a shell: that shell's bounds (no area: it sits on no shell)
};
struct Uni {
  span: vec2f,    // the viewport in artboard units
  size: vec2f,    // the target in pixels
  dir: vec2f,     // blur direction, artboard units
  count: u32,
  flags: u32,     // 2: enhanced  4: outline regions  8: no bending ("Glass that bends the light" is off: the same panes, flat)
  time: f32,
  unit: f32,      // device pixels per artboard unit
  pad0: f32,
  pad1: f32,
  regions: array<Region, 48>,
};
@group(0) @binding(0) var<uniform> U: Uni;
@group(0) @binding(1) var srcTex: texture_2d<f32>;
@group(0) @binding(2) var softTex: texture_2d<f32>;
@group(0) @binding(3) var smp: sampler;
@group(0) @binding(4) var paramTex: texture_2d<f32>;

struct VOut { @builtin(position) pos: vec4f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VOut {
  var o: VOut;
  let xy = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  o.pos = vec4f(xy * 2.0 - 1.0, 0.0, 1.0);
  return o;
}

// ---- common.glsl
fn pixel(fc: vec4f) -> vec2f { return fc.xy * (U.span / U.size); }
fn uvOf(p: vec2f) -> vec2f { return p / U.span; }
fn param(i: i32) -> vec4f { return textureLoad(paramTex, vec2i(i & 255, i >> 8), 0); }
fn last(row: i32) -> i32 { return i32(param(row).x); }
// What lies behind a piece of glass: the picture so far, and the same blurred. For a button's opaque face (Astra
// Reference) both are one solid colour instead, so the face is shaded as it always was and nothing of the scene shows.
var<private> SOLID: vec4f = vec4f(0.0);
// (the approved design's glass buttons are shaded in the source's own coordinates, at the place its More-topics and
// gear lenses have on its artboard: this is how far those coordinates are from the screen's, for the pixel in hand)
var<private> LENS_OFFSET: vec2f = vec2f(0.0);
fn scene(p: vec2f) -> vec3f { if (SOLID.a > 0.5) { return SOLID.rgb; } return textureSampleLevel(srcTex, smp, uvOf(p + LENS_OFFSET), 0.0).rgb; }
fn soft(p: vec2f) -> vec3f { if (SOLID.a > 0.5) { return SOLID.rgb; } return textureSampleLevel(softTex, smp, uvOf(p + LENS_OFFSET), 0.0).rgb; }
fn sq(x: f32) -> f32 { return x * x; }
fn gauss(x: f32, spread: f32) -> f32 { return exp(-0.5 * sq(x / spread)); }
fn glow(p: vec2f, center: vec2f, radius: vec2f) -> f32 { let d = (p - center) / radius; return exp(-0.5 * dot(d, d)); }
fn band(t: f32, center: f32, width: f32) -> f32 { return gauss(t - center, width); }
fn ramp(a: f32, b: f32, t: f32) -> f32 { return smoothstep(0.0, 1.0, (t - a) / (b - a)); }
fn rr(p: vec2f, rect: vec4f, r: f32) -> f32 {
  let d = abs(p - (rect.xy + rect.zw) * 0.5) - (rect.zw - rect.xy) * 0.5 + r;
  return length(max(d, vec2f(0.0))) + min(0.0, max(d.x, d.y)) - r;
}
fn cover(dist: f32) -> f32 { return ramp(0.71, -0.71, dist); }
fn normalAt(p: vec2f, rect: vec4f, r: f32) -> vec2f {
  let d = p - clamp(p, rect.xy + r, rect.zw - r);
  return d / max(length(d), 0.0001);
}
fn shine(color: vec3f, a: f32) -> vec3f { return mix(color, vec3f(1.0), clamp(a, 0.0, 1.0)); }
fn ink(color: vec3f, a: f32) -> vec3f { return mix(color, vec3f(0.005, 0.125, 0.29), clamp(a, 0.0, 1.0)); }
fn noise2(p: vec2f) -> f32 {
  var v = fract(vec3f(p.x, p.y, p.x) * vec3f(0.1031, 0.103, 0.0973));
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z) - 0.5;
}
fn grainAt(p: vec2f) -> f32 { return noise2(p) * 1.34 + noise2(floor(p * 0.5)) * 0.82 + noise2(floor(p * 0.25)) * 0.54; }
fn fog(p: vec2f) -> f32 {
  let i = floor(p); var f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(noise2(i), noise2(i + vec2f(1.0, 0.0)), f.x), mix(noise2(i + vec2f(0.0, 1.0)), noise2(i + vec2f(1.0, 1.0)), f.x), f.y);
}
fn vapor(p: vec2f) -> f32 { return 1.48 * fog(p / 19.0) + 0.92 * fog(p / 9.4) + 0.68 * fog(p / 4.2) + 0.23 * fog(p / 2.6); }
fn reflection(p: vec2f, c: vec2f, w: vec2f, skew: f32) -> f32 { var q = p - c; q.y -= q.x * skew; q /= w; return exp(-0.5 * dot(q, q)); }
fn roundCorner(p: vec2f, b: vec4f, r: vec4f) -> f32 {
  let h = step((b.xy + b.zw) * 0.5, p);
  return mix(mix(r.x, r.y, h.x), mix(r.z, r.w, h.x), h.y);
}
// a point named relative to a pane: fx, fy are fractions along its sides (0 = left / top, 1 = right / bottom), ox, oy offsets in artboard units
fn at(b: vec4f, fx: f32, ox: f32, fy: f32, oy: f32) -> vec2f { return vec2f(mix(b.x, b.z, fx) + ox, mix(b.y, b.w, fy) + oy); }
fn centreOf(b: vec4f) -> vec2f { return (b.xy + b.zw) * 0.5; }
fn halfOf(b: vec4f) -> vec2f { return (b.zw - b.xy) * 0.5; }
`;

/** the separable scattering blur: main.js `fastKernel` */
export const BLUR = /* wgsl */ `
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let p = pixel(fc);
  let d = U.dir;
  let uv = uvOf(p);
  let o1 = 1.384615 * d / U.span; let o2 = 3.230769 * d / U.span;
  var c = 0.227027 * textureSampleLevel(srcTex, smp, uv, 0.0);
  c += 0.316216 * (textureSampleLevel(srcTex, smp, uv + o1, 0.0) + textureSampleLevel(srcTex, smp, uv - o1, 0.0));
  c += 0.070270 * (textureSampleLevel(srcTex, smp, uv + o2, 0.0) + textureSampleLevel(srcTex, smp, uv - o2, 0.0));
  return c;
}
`;

/** the materials: live.glsl, bevel.glsl, panels.glsl, controls.glsl, small.glsl, overlay.glsl */
export const MATERIALS = /* wgsl */ `
// Enhanced only: how much harder this pane's edge bends its rays just now (1 = Astra exactly). Set
// per pane by the stage from the pane's own motion; every pane at rest has 1.
var<private> EDGE: f32 = 1.0;

// ---- live.glsl: transmitted()
// An inward-facing meniscus changes to outward bending just inside the lip.
// Keep sharp rays through the thickest part of the edge, even on frosted glass.
fn transmitted(p: vec2f, n: vec2f, d: f32, depth: f32, haze: f32, pos: vec2f) -> vec3f {
  let lip = gauss(d + 1.8, 2.4);
  let slope = gauss(d + 4.1, 5.6);
  let tangent = pos - n * dot(n, pos);
  let bend = n * (0.77 * gauss(d + 9.5, 5.3) - 1.23 * lip - 0.35 * slope) - tangent * (0.73 * gauss(d + 5.0, 5.5) + 0.15 * lip);
  let z = p + depth * (bend * EDGE * ramp(-18.0, -12.0, d) - 0.14 * pos);
  return mix(scene(z), soft(z), haze * (1.0 - 0.67 * lip));
}

// ---- live.glsl: frameGlare(), liveFrame() (its main-frame branch). glass.glsl: frame(),
// mainFrame() and its four rim layers (the LIVE branches). The source has one window frame of clear
// glass with a polished lip, and its milky panels are set into it: here that is the shell of a card.
// Every glint is named from the corner or the edge of the frame it was fitted beside (the source's
// frame lay from 383.02, 24.94 to 1485.21, 1001.62); widths are the source's, in artboard units.
fn frameGlare(p: vec2f, spec0: f32, b: vec4f) -> f32 {
  var spec = spec0;
  spec += 0.61 * glow(p, at(b, 0.49808, 0.0, 0.0, 2.06), vec2f(101.0, 46.0));
  spec += 0.22 * glow(p, at(b, 0.39919, 0.0, 0.0, 5.06), vec2f(159.0, 32.0));
  spec += 0.22 * glow(p, at(b, 1.0, -8.21, 0.0, 27.06), vec2f(27.0, 49.0));
  return spec;
}
fn liveFrame(p: vec2f, n: vec2f, d: f32, b: vec4f) -> vec3f {
  let edge = gauss(d + 4.0, 8.0);
  let pos = (p - centreOf(b)) / halfOf(b);
  let t = transmitted(p, n, d, 6.0, 0.73, pos);
  var c = mix(t, vec3f(0.38, 0.72, 0.99), 0.085);
  c *= vec3f(0.96, 0.982, 1.0);
  var spec = frameGlare(p, 0.045 * edge, b);
  spec += 0.10 * glow(p, at(b, 0.0, 34.98, 0.0, 8.06), vec2f(77.0, 14.0));
  return shine(c, spec);
}
fn frameRim(p: vec2f, a0: vec3f, c: vec3f, n: vec2f, d: f32, e: f32, bend: f32, b: vec4f) -> vec3f {
  var a = a0;
  let top = max(0.0, -n.y); let right = max(0.0, n.x);
  a = mix(a, c, gauss(d + 2.7, 2.0) * bend * (0.56 - 0.45 * top * right));
  a = shine(a, 0.51 * band(d, -0.09, 0.54) * bend);
  a = ink(a, 0.14 * band(d, 1.68, 0.63) * right);
  a = shine(a, 0.20 * band(d, 0.12, 0.61) * right * gauss(p.y - mix(b.y, b.w, 0.73521), 123.0));
  a = shine(a, 0.17 * glow(p, at(b, 1.0, -10.21, 0.70859, 0.0), vec2f(7.0, 9.0)));
  a = shine(a, 0.12 * glow(p, at(b, 1.0, -6.21, 0.83657, 0.0), vec2f(5.0, 13.0)));
  a = shine(a, 0.78 * gauss(d + 1.98, 0.63) * glow(p, at(b, 1.0, -7.21, 1.0, -15.62), vec2f(8.6, 8.4)));
  a = shine(a, 0.26 * glow(p, at(b, 1.0, -6.21, 1.0, -17.62), vec2f(3.73, 6.1)));
  // (the source lists three more glints here, deep inside its frame, where its live branch has
  // already returned and never draws them: they are left out)
  a = shine(a, 0.13 * band(e, 0.33, 0.58) * right * gauss(p.y - (b.y + 117.06), 67.0));
  a = ink(a, 0.096 * top * band(d, -4.48, 0.48));
  a = shine(a, 0.41 * band(e, 0.1, 0.59) * glow(p, at(b, 0.0, 56.98, 0.0, 5.06), vec2f(58.0, 55.0)));
  a = shine(a, (0.36 * band(d, 0.0, 0.64) + 0.24 * band(e, -0.05, 0.54) + 0.07 * band(d, -2.0, 0.7)) * bend);
  a = shine(a, 0.15 * glow(p, at(b, 0.0, 42.98, 0.0, 5.06), vec2f(24.0, 2.8)));
  return a;
}
fn frameCrown(p: vec2f, a0: vec3f, c: vec3f, d: f32, b: vec4f) -> vec3f {
  var a = a0;
  let x = p.x;
  if (p.y < b.y + 73.06) {
    a = ink(a, 0.23 * band(d, -4.39, 0.51) * ramp(mix(b.x, b.z, 0.77480), mix(b.x, b.z, 0.67046), x) * ramp(b.x + 28.98, b.x + 111.98, x));
    a = mix(a, c, 0.41 * gauss(x - (b.x + 29.98), 23.0) * gauss(d + 2.5, 1.6));
    a = shine(a, 0.62 * band(d, 0.0, 0.58) * gauss(x - (b.x + 33.98), 23.0));
    a = ink(a, 0.115 * band(d, -2.57, 0.76) * gauss(x - (b.x + 131.98), 28.0));
    a = shine(a, 0.24 * glow(p, at(b, 1.0, -112.21, 0.0, 3.06), vec2f(13.0, 1.18)));
    a = shine(a, 0.21 * gauss(x - mix(b.x, b.z, 0.38739), 146.0) * band(d, -0.1, 0.57));
    a = ink(a, 0.09 * band(d, -2.88, 0.67) * gauss(x - mix(b.x, b.z, 0.18325), 88.0));
    a = shine(a, 0.39 * glow(p, at(b, 0.26037, 0.0, 0.0, 0.06), vec2f(32.0, 0.89)));
    a = shine(a, 0.22 * glow(p, at(b, 0.56431, 0.0, 0.0, 0.46), vec2f(33.0, 0.9)));
    a = ink(a, 0.19 * glow(p, at(b, 0.82198, 0.0, 0.0, 5.76), vec2f(86.0, 0.65)));
    a += vec3f(-0.105, -0.034, 0.002) * glow(p, at(b, 1.0, -24.21, 0.0, 36.06), vec2f(8.0, 18.0));
    a = shine(a, 0.18 * glow(p, at(b, 1.0, -10.21, 0.0, 33.06), vec2f(7.0, 21.0)));
    a += vec3f(0.018, -0.013, -0.02) * glow(p, at(b, 0.56613, 0.0, 0.0, 16.06), vec2f(76.0, 14.0));
  }
  return a;
}
fn frameFacet(p: vec2f, a0: vec3f, b: vec4f) -> vec3f {
  var a = a0;
  if (p.y > b.y + 3.06 && p.y < b.y + 18.06) {
    // Small triangular reflection off the far face of the bevel.
    let cut = (b.z - 97.93) - 0.72 * (p.y - (b.y + 6.06));
    let wedge = ramp(b.y + 3.06, b.y + 6.06, p.y) * ramp(b.y + 18.06, b.y + 11.06, p.y);
    a += wedge * glow(p, at(b, 1.0, -104.21, 0.0, 5.36), vec2f(9.8, 5.2)) * mix(vec3f(-0.076, -0.055, -0.026), vec3f(0.079, 0.04, 0.02), ramp(cut + 1.5, cut - 1.0, p.x));
  }
  return a;
}
fn frameLip(p: vec2f, a0: vec3f, e: f32, b: vec4f) -> vec3f {
  var a = shine(a0, 0.19 * band(e, 0.01, 0.55) * gauss(p.x - mix(b.x, b.z, 0.41642), 384.0));
  a = shine(a, 0.34 * glow(p, at(b, 0.50262, 0.0, 0.0, 0.26), vec2f(183.0, 0.67)));
  return a;
}
fn shell(p: vec2f, c: vec3f, R: Region) -> vec3f {
  let b = R.rect;
  let rad = roundCorner(p, b, R.radii);
  let d = rr(p, b, rad);
  if (d > 7.0) { return c; }
  let n = normalAt(p, b, rad);
  let bend = abs(n.x * n.y) * 2.0;
  var a = liveFrame(p, n, d, b);
  if (d < -54.0) { return a; }
  let e = rr(p, R.inner, roundCorner(p, b, R.iradii));
  a = bevel(0, c, a, n, d, e, p);
  a = frameRim(p, a, c, n, d, e, bend, b);
  a = frameCrown(p, a, c, d, b);
  a = frameFacet(p, a, b);
  a = frameLip(p, a, e, b);
  return mix(c, a, ramp(2.34, 0.5, d));
}

// ---- glass.glsl: leftFrame() with navWall(), navCorners(), navRim(), navLip(), accountCorners(),
// accountLip(); live.glsl: liveFrame() (its nav and account branches). The source's navigation
// frame (27.89, 27.13 to 361.76, 832.36) and the small account frame under it (31.29, 886.43 to
// 361.66, 988.54): clear glass, a little more scattering than the main frame. Astra Reference uses
// both where the source does.
fn navFrame(p: vec2f, c: vec3f, R: Region) -> vec3f {
  let b = R.rect;
  let rad = roundCorner(p, b, R.radii);
  let d = rr(p, b, rad);
  if (d > 7.0) { return c; }
  let n = normalAt(p, b, rad);
  let bend = abs(n.x * n.y) * 2.0;
  let x = p.x; let y = p.y;
  let top = max(0.0, -n.y); let bot = max(0.0, n.y); let right = max(0.0, n.x); let l = max(0.0, -n.x);
  // liveFrame(nav)
  let edge = gauss(d + 4.0, 8.0);
  let t = transmitted(p, n, d, 8.5, 0.88, (p - centreOf(b)) / halfOf(b));
  var body = mix(t, vec3f(0.38, 0.72, 0.99), 0.19) * vec3f(0.96, 0.982, 1.0);
  var spec = 0.045 * edge;
  spec += 0.48 * glow(p, at(b, 0.4196, 0.0, 0.0, 8.87), vec2f(183.0, 42.0));
  spec += 0.28 * glow(p, at(b, 1.0, -52.76, 0.0, 11.87), vec2f(54.0, 21.0));
  spec += 0.28 * glow(p, at(b, 1.0, -9.76, 0.0, 42.87), vec2f(8.0, 42.0));
  spec += 0.14 * glow(p, at(b, 0.0, 18.11, 0.0, 75.87), vec2f(23.0, 68.0));
  spec += 0.09 * glow(p, at(b, 1.0, -24.76, 0.8356, 0.0), vec2f(22.0, 209.0));
  var a = shine(body, spec);
  if (d < -54.0) { return a; }
  let e = rr(p, R.inner, roundCorner(p, R.inner, R.iradii));
  let core = a;
  a = bevel(1, c, a, n, d, e, p);
  let sideWall = cover(d + 0.79) * cover(0.8 - e);
  // navWall
  a = mix(a, c, sideWall * (0.26 * bend + 0.19 * top * ramp(b.z - 99.76, b.z - 10.76, x)));
  a = mix(a, c, 0.39 * gauss(d + 0.28, 2.0) * glow(p, at(b, 0.0, 8.11, 0.0, 34.87), vec2f(9.0, 36.0)));
  a = ink(a, band(d, 1.46, 0.58) * (0.18 * right + 0.14 * l + 0.059 * bot));
  a = ink(a, band(e, 0.92, 0.55) * 0.114 * right);
  a = shine(a, (0.51 * band(e, 0.27, 0.53) + 0.092 * band(e, 0.8, 0.95)) * l * gauss(y - mix(b.y, b.w, 0.5252), 189.0));
  a = shine(a, 0.147 * right * band(e, -0.22, 0.59) * gauss(y - mix(b.y, b.w, 0.7823), 158.0));
  a = ink(a, 0.17 * bot * gauss(x - mix(b.x, b.z, 0.5365), 68.0) * band(d, -3.65, 2.36));
  a = shine(a, 0.12 * bot * band(e, -0.14, 0.6) * gauss(x - (b.x + 50.11), 41.0));
  a = shine(a, 0.38 * top * band(d, -0.4, 0.55) * gauss(x - (b.x + 85.11), 39.0));
  a = mix(a, core, 0.25 * sideWall * top * gauss(x - (b.z - 71.76), 48.0));
  // navCorners
  let lens = glow(p, at(b, 0.0, 16.11, 0.0, 15.87), vec2f(24.0, 14.0));
  a = shine(a, 0.89 * band(d, -1.72, 0.49) * lens);
  a = ink(a, 0.17 * band(d, -4.68, 0.78) * lens);
  a = shine(a, 0.48 * band(e, 0.07, 0.64) * lens);
  a = shine(a, 0.37 * band(d, -1.7, 0.5) * glow(p, at(b, 1.0, -29.76, 0.0, 3.87), vec2f(22.0, 6.0)));
  a = ink(a, 0.26 * band(d, -3.22, 0.72) * glow(p, at(b, 1.0, -14.76, 0.0, 13.87), vec2f(12.0, 14.0)));
  a = shine(a, 0.91 * glow(p, at(b, 1.0, -8.26, 0.0, 16.87), vec2f(1.62, 2.53)));
  a = shine(a, 0.33 * glow(p, at(b, 1.0, -4.76, 0.0, 17.87), vec2f(6.0, 7.0)));
  a = ink(a, 0.16 * band(e, 0.62, 0.71) * glow(p, at(b, 1.0, -13.76, 0.0, 20.87), vec2f(10.0, 10.0)));
  a = shine(a, 0.51 * glow(p, at(b, 1.0, -3.76, 0.0, 48.87), vec2f(1.4, 26.0)));
  a = shine(a, 0.092 * glow(p, at(b, 1.0, -17.76, 1.0, -20.36), vec2f(9.0, 6.0)));
  a = ink(a, 0.103 * band(d, -1.14, 0.61) * bot);
  a = ink(a, 0.139 * band(d, -3.9, 0.57) * bot * gauss(x - (b.z - 33.76), 35.0));
  a = shine(a, 0.15 * band(d, -1.83, 0.45) * bot * gauss(x - (b.z - 36.76), 31.0));
  a = shine(a, 0.153 * band(e, 0.0, 0.73) * gauss(x - mix(b.x, b.z, 0.6024), 65.0) * top);
  // navRim
  a = shine(a, bend * (0.08 * band(d, -1.5, 0.54) + 0.11 * band(d, -3.4, 0.53) + 0.23 * band(e, 0.0, 0.65)));
  a = shine(a, 0.28 * glow(p, at(b, 1.0, -8.76, 0.0, 38.87), vec2f(4.3, 15.0)));
  a = shine(a, 0.27 * glow(p, at(b, 0.0, 70.11, 0.0, -0.13), vec2f(58.0, 1.29)));
  a = shine(a, 0.29 * glow(p, at(b, 1.0, -41.76, 0.0, -0.13), vec2f(28.0, 1.04)));
  a = shine(a, 0.29 * glow(p, at(b, 0.0, 81.11, 1.0, -3.36), vec2f(39.0, 1.87)));
  a = shine(a, 0.28 * gauss(y - mix(b.y, b.w, 0.5090), 117.0) * band(e, -0.1, 0.74));
  a = shine(a, 0.23 * band(d, 0.0, 0.67) * right * gauss(y - mix(b.y, b.w, 0.4395), 283.0));
  a = shine(a, 0.30 * glow(p, at(b, 1.0, -9.76, 0.0, 15.87), vec2f(4.6, 5.6)));
  let hot = glow(p, at(b, 1.0, -11.76, 0.0, 17.87), vec2f(13.0, 11.0));
  a = ink(a, 0.53 * hot * band(d, -2.24, 0.6));
  a = shine(a, 0.61 * hot * band(d, -4.14, 0.66));
  a = ink(a, 0.37 * hot * band(e, -1.0, 0.59));
  a = shine(a, 0.53 * band(e, -0.43, 0.57) * glow(p, at(b, 0.0, 25.11, 0.0, 11.87), vec2f(12.0, 9.0)));
  a = ink(a, 0.32 * band(d, -0.85, 0.45) * glow(p, at(b, 0.0, 13.11, 0.0, 11.87), vec2f(12.0, 12.0)));
  a = shine(a, 0.63 * band(d, -2.35, 0.39) * glow(p, at(b, 0.0, 14.11, 0.0, 11.87), vec2f(14.0, 12.0)));
  a = shine(a, 0.21 * reflection(p, at(b, 1.0, -13.76, 0.0, 15.87), vec2f(8.0, 1.06), 0.89));
  a = shine(a, 0.26 * band(d, -3.04, 0.5) * bot * gauss(x - (b.z - 52.76), 53.0));
  a = ink(a, 0.12 * band(e, 0.1, 0.75) * l * gauss(y - mix(b.y, b.w, 0.8878), 95.0));
  // navLip
  a = shine(a, 0.43 * glow(p, at(b, 0.4137, 0.0, 0.0, 0.47), vec2f(110.0, 0.65)));
  a = shine(a, 0.41 * glow(p, at(b, 0.4646, 0.0, 0.0, 6.27), vec2f(99.0, 0.59)));
  return mix(c, a, ramp(2.34, 0.5, d));
}
fn accountFrame(p: vec2f, c: vec3f, R: Region) -> vec3f {
  let b = R.rect;
  let rad = roundCorner(p, b, R.radii);
  let d = rr(p, b, rad);
  if (d > 7.0) { return c; }
  let n = normalAt(p, b, rad);
  let bend = abs(n.x * n.y) * 2.0;
  let x = p.x; let y = p.y;
  let top = max(0.0, -n.y); let bot = max(0.0, n.y); let right = max(0.0, n.x); let l = max(0.0, -n.x);
  let edge = gauss(d + 4.0, 8.0);
  let t = transmitted(p, n, d, 6.0, 0.92, (p - centreOf(b)) / halfOf(b));
  let body = mix(t, vec3f(0.38, 0.72, 0.99), 0.15) * vec3f(0.96, 0.982, 1.0);
  var spec = 0.045 * edge;
  spec += 0.31 * glow(p, at(b, 0.0, 46.71, 0.0, 9.57), vec2f(67.0, 31.0));
  spec += 0.16 * glow(p, at(b, 1.0, -11.66, 0.0, 22.57), vec2f(23.0, 40.0));
  var a = shine(body, spec);
  if (d < -54.0) { return a; }
  let e = rr(p, R.inner, roundCorner(p, R.inner, R.iradii));
  a = bevel(2, c, a, n, d, e, p);
  let sideWall = cover(d + 0.79) * cover(0.8 - e);
  // accountCorners
  a = mix(a, c, sideWall * (0.49 * bend + 0.22 * top + 0.14 * bot));
  a = ink(a, band(e, 0.98, 0.52) * (0.16 * right + 0.14 * l + 0.081 * bot));
  a = mix(a, c, 0.46 * glow(p, at(b, 0.0, 2.71, 0.0, 6.57), vec2f(12.0, 19.0)));
  a = shine(a, 0.31 * band(d, -1.9, 0.91) * glow(p, at(b, 0.0, 8.71, 0.0, 14.57), vec2f(18.0, 18.0)));
  a = shine(a, 0.39 * glow(p, at(b, 1.0, -7.66, 0.0, 12.57), vec2f(6.5, 6.1)));
  a = shine(a, 0.32 * glow(p, at(b, 1.0, -59.66, 1.0, -7.54), vec2f(6.0, 5.5)));
  a = ink(a, 0.11 * band(d, -3.0, 0.69) * gauss(y - (b.w - 6.54), 14.0));
  a = ink(a, 0.19 * gauss(d + 2.25, 1.26) * top * gauss(x - mix(b.x, b.z, 0.6772), 88.0));
  a = shine(a, 0.15 * bot * band(d, -0.1, 0.53) * gauss(x - mix(b.x, b.z, 0.4986), 42.0));
  a = shine(a, 0.73 * glow(p, at(b, 1.0, -17.66, 1.0, -5.54), vec2f(4.0, 2.0)));
  a = shine(a, 0.41 * glow(p, at(b, 0.0, 12.71, 1.0, -7.54), vec2f(3.2, 2.8)));
  a = shine(a, 0.42 * glow(p, at(b, 1.0, -8.66, 0.0, 11.57), vec2f(4.8, 3.9)));
  // accountLip
  a = shine(a, bend * (0.08 * band(d, -1.5, 0.54) + 0.11 * band(d, -3.4, 0.53) + 0.23 * band(e, 0.0, 0.65)));
  a = shine(a, 0.30 * glow(p, at(b, 1.0, -12.66, 0.0, 10.57), vec2f(10.0, 9.0)));
  a = ink(a, 0.21 * glow(p, at(b, 1.0, -17.66, 0.0, 14.57), vec2f(9.0, 8.0)));
  a = shine(a, 0.44 * glow(p, at(b, 1.0, -7.66, 0.0, 12.57), vec2f(2.4, 3.5)));
  a = shine(a, 0.28 * glow(p, at(b, 0.0, 84.71, 0.0, 0.57), vec2f(72.0, 1.68)));
  // Two fine glancing rays separated by the dark face of the bevel.
  a = shine(a, 0.25 * bot * band(e, 0.03, 0.41) * gauss(x - (b.z - 100.66), 68.0));
  a = shine(a, 0.20 * bot * band(d, -3.40, 1.18) * gauss(x - mix(b.x, b.z, 0.4955), 56.0));
  a = shine(a, 0.38 * bot * band(d, -3.19, 0.57) * gauss(x - (b.x + 42.71), 22.0));
  a = shine(a, 0.28 * bot * band(d, -3.03, 0.76) * gauss(x - (b.z - 25.66), 14.0));
  a = ink(a, 0.14 * bot * band(d, -0.11, 0.6) * gauss(x - (b.x + 51.71), 35.0));
  a = ink(a, 0.16 * bot * band(d, -0.15, 0.57) * gauss(x - (b.z - 40.66), 33.0));
  a = shine(a, 0.21 * bot * band(d, -0.01, 0.48) * gauss(x - (b.x + 119.71), 57.0));
  a = ink(a, 0.28 * bot * band(d, -1.16, 0.47) * gauss(x - (b.x + 20.71), 32.0));
  a = shine(a, 0.45 * band(d, -0.24, 0.52) * glow(p, at(b, 1.0, -12.66, 1.0, -9.54), vec2f(9.0, 6.0)));
  a = shine(a, 0.25 * band(d, -2.83, 0.5) * glow(p, at(b, 1.0, -10.66, 1.0, -11.54), vec2f(7.0, 6.0)));
  a = shine(a, 0.34 * band(d, -0.15, 0.51) * glow(p, at(b, 0.0, 16.71, 1.0, -4.54), vec2f(9.0, 4.0)));
  a = ink(a, 0.25 * band(d, -1.44, 0.53) * glow(p, at(b, 1.0, -24.66, 1.0, -2.54), vec2f(13.0, 4.0)));
  return mix(c, a, ramp(2.34, 0.5, d));
}

// ---- live.glsl: livePanel(). kind 0: the milkiest (the source's composer), 1: its feed,
// 2: its side panel, 3: its lower panel (the clearest)
var<private> PANEL_DARK: f32 = 0.0;
var<private> PANEL_MILK: f32 = 0.0;
var<private> PANEL_ANCHOR: f32 = 0.0;
fn livePanel(p: vec2f, n: vec2f, d: f32, kind: i32, b: vec4f) -> vec3f {
  let frost = kind < 2;
  var haze = 0.63; var milk = 0.12;
  if (kind == 0) { haze = 0.97; milk = 0.76; } else if (kind == 1) { haze = 0.97; milk = 0.695; } else if (kind == 2) { haze = 0.88; milk = 0.43; }
  var light = select(vec3f(0.82, 0.92, 1.0), vec3f(0.948, 0.971, 1.0), frost);
  if (kind == 3) { light = vec3f(0.82, 0.95, 0.99); }
  let pos = (p - centreOf(b)) / halfOf(b);
  let t = transmitted(p, n, d, 6.5, haze, pos);
  // (the approved design, tidewater-design src/glass.ts: at night its panels are smoked, and a preset may add milk)
  if (PANEL_DARK > 0.5) { light = vec3f(0.036, 0.107, 0.20); milk = 0.82; }
  milk += PANEL_MILK;
  // The polished edge transmits a stronger, less scattered ray.
  let c = mix(t, light, milk * (1.0 - 0.54 * gauss(d + 3.0, 2.25)));
  var spec = (0.13 * max(-n.y, 0.0) * gauss(d + 7.0, 11.0) + 0.04 * max(0.0, -n.x)) * ramp(-18.0, -9.0, d);
  spec += 0.085 * gauss(d + 4.0, 9.0);
  if (kind == 2) { spec += 0.13 * glow(p, at(b, 0.0, 15.45, 0.0, 16.57), vec2f(75.0, 113.0)); }
  if (kind == 0) { spec += 0.21 * glow(p, at(b, 0.7875, 0.0, 0.0, 3.01), vec2f(90.0, 54.0)); }
  return shine(c, spec);
}

// ---- bevel.glsl (the LIVE branch)
fn rimLight(c: vec3f, v: f32) -> vec3f { return c + max(v, 0.0) * (1.0 - c) - max(-v, 0.0) * c; }
fn bevel(id: i32, back: vec3f, body: vec3f, n: vec2f, d: f32, e: f32, p: vec2f) -> vec3f {
  if (e < -4.0) { return body; }
  let corner = 2.0 * abs(n.x * n.y);
  var axis = max(vec4f(-n.x, -n.y, n.x, n.y), vec4f(0.0));
  axis *= axis;
  let base = T_Bevel + 1 + 18 * id;
  let o = dot(param(base + 0), axis);
  let w = dot(param(base + 1), axis);
  let I = dot(param(base + 2), axis);
  let m = dot(param(base + 3), axis);
  let s = dot(param(base + 4), axis);
  let J = dot(param(base + 5), axis);
  let pos = dot(param(base + 6), axis);
  let width = dot(param(base + 7), axis);
  let K = dot(param(base + 8), axis);
  let oc = dot(param(base + 9), axis);
  let shadow = dot(param(base + 10), axis);
  let trans = dot(param(base + 11), axis);
  let cr = dot(param(base + 12), axis);
  let cg = dot(param(base + 13), axis);
  let cb = dot(param(base + 14), axis);
  let tilt = dot(param(base + 15), axis);
  let secondary = dot(param(base + 16), axis);
  let inside = dot(param(base + 17), axis);
  let u = -d - o; let t = -e - m;
  let face = gauss(u - 2.6, 2.3);
  let backRay = mix(back, scene(p + n * (3.5 - 7.0 * face)), face * 0.6);
  var wall = mix(backRay, body, max(0.26, trans)) + 0.28 * vec3f(cr, cg, cb);
  wall = rimLight(wall, tilt * (clamp(u / max(u - t, 1.0), 0.0, 1.0) - 0.5));
  let exterior = back * (1.0 - oc * gauss(u + 1.38, 0.63) - shadow * gauss(min(u, 0.0), 3.58));
  var color = mix(mix(exterior, wall, ramp(-0.725, 0.725, u)), body, ramp(-0.725, 0.725, t));
  color = rimLight(color, inside * gauss(t + 1.17, 0.52));
  color = rimLight(color, secondary * gauss(u - 1.12, 0.55));
  color = rimLight(color, K * gauss(u - pos, width));
  color = shine(color, I * gauss(u, w));
  color = shine(color, J * gauss(t, s));
  color = shine(color, 0.19 * gauss(t, 0.55) + 0.12 * corner * gauss(u - 1.8, 0.77));
  color = ink(color, 0.15 * gauss(t + 0.96, 0.62) + 0.12 * gauss(u - 1.15, 0.63));
  return color;
}

// ---- panels.glsl: plateRim(), plateLight() (the LIVE branches), plate()
// Each glint sat beside a corner or an edge of the pane it was fitted on: it is named from there.
fn plateRim(p: vec2f, c: vec3f, a0: vec3f, n: vec2f, d: f32, e: f32, bend: f32, kind: i32, b: vec4f) -> vec3f {
  var a = a0;
  if (kind == 0) {
    a = shine(a, 0.35 * glow(p, at(b, 1.0, -8.93, 0.0, 6.01), vec2f(6.0, 3.0)));
    a = shine(a, 0.31 * glow(p, at(b, 0.0, 20.13, 0.0, 1.01), vec2f(15.0, 2.0)));
  }
  if (kind == 1) {
    a = shine(a, 0.184 * band(d, 0.25, 0.64) * gauss(p.x - (b.x + 24.17), 85.0));
    a = shine(a, 0.24 * band(e, -0.11, 0.64) * gauss(p.x - (b.z - 29.91), 61.0));
  }
  if (kind == 2) {
    a = mix(a, c, 0.18 * band(d, -4.0, 2.2) * ramp(0.0, 1.0, n.x));
    a = shine(a, 0.48 * glow(p, at(b, 0.0, 13.45, 0.0, 7.57), vec2f(15.0, 4.5)));
    a = shine(a, 0.29 * glow(p, at(b, 1.0, -9.67, 1.0, -12.14), vec2f(8.5, 7.0)));
    a = shine(a, 0.19 * glow(p, at(b, 1.0, -8.67, 1.0, -47.14), vec2f(5.0, 35.0)));
    a = shine(a, 0.48 * band(d, -2.0, 0.54) * bend * gauss(p.y - (b.w - 12.14), 18.0));
    a = shine(a, 0.18 * band(d, -3.2, 0.68) * bend);
    a = shine(a, 0.26 * band(e, -0.42, 0.5) * gauss(p.x - (b.x + 14.45), 19.0));
    a = shine(a, 0.51 * glow(p, at(b, 1.0, -18.67, 0.0, 4.57), vec2f(5.0, 2.6)));
  }
  if (kind == 3) {
    a = mix(a, c, 0.36 * bend * gauss(d + 2.0, 1.13));
    a = shine(a, 0.24 * band(d, -0.08, 0.45) * bend);
    a = ink(a, 0.13 * band(d, -2.48, 0.55) * bend);
    a = shine(a, 0.49 * band(e, -0.47, 0.56) * glow(p, at(b, 1.0, -15.42, 1.0, -7.58), vec2f(6.0, 3.0)));
    a = shine(a, 0.43 * glow(p, at(b, 1.0, -14.42, 0.0, 3.57), vec2f(3.0, 1.0)));
    a = shine(a, 0.42 * glow(p, at(b, 1.0, -15.42, 1.0, -4.58), vec2f(4.0, 2.0)));
  }
  return a;
}
fn plateLight(p: vec2f, a0: vec3f, e: f32, kind: i32, b: vec4f) -> vec3f {
  var a = a0;
  if (kind == 1) {
    a = shine(a, 0.44 * glow(p, at(b, 1.0, -10.91, 0.0, 3.24), vec2f(11.0, 5.0)));
    a = shine(a, 0.17 * glow(p, at(b, 0.0, 3.17, 0.0, 26.24), vec2f(5.0, 13.0)));
  }
  if (kind == 2) {
    a = shine(a, 0.68 * glow(p, at(b, 1.0, -4.67, 0.7097, 0.0), vec2f(3.7, 2.2)));
    a = shine(a, 0.44 * glow(p, at(b, 1.0, -17.67, 0.0, 5.57), vec2f(9.0, 3.2)));
    a = shine(a, 0.25 * band(e, -1.0, 1.14) * glow(p, at(b, 0.0, 11.45, 0.0, 14.57), vec2f(19.0, 20.0)));
    a = shine(a, 0.32 * glow(p, at(b, 1.0, -7.67, 0.0, 13.57), vec2f(2.65, 6.9)));
  }
  if (kind == 3) {
    a = shine(a, 0.19 * glow(p, at(b, 0.0, 18.53, 0.0, 4.57), vec2f(41.0, 13.0)));
    a = shine(a, 0.08 * glow(p, at(b, 0.0, 9.53, 1.0, -12.58), vec2f(32.0, 20.0)));
    a = shine(a, 0.42 * glow(p, at(b, 1.0, -14.42, 0.0, 4.57), vec2f(3.0, 1.28)));
    a = shine(a, 0.41 * glow(p, at(b, 0.0, 12.53, 1.0, -7.58), vec2f(3.2, 1.66)));
  }
  return a;
}
fn plate(p: vec2f, c: vec3f, R: Region, kind: i32) -> vec3f {
  let b = R.rect; let ib = R.inner;
  let r = roundCorner(p, b, R.radii); let ir = roundCorner(p, ib, R.iradii);
  let d = rr(p, b, r);
  if (d > 7.0) { return c; }
  let n = normalAt(p, b, r);
  let bend = abs(n.x * n.y) * 2.0;
  let e = rr(p, ib, ir);
  var a = livePanel(p, n, d, kind, b);
  if (d < -45.0) { return a; }
  a = bevel(3 + kind, c, a, n, d, e, p);
  a = shine(a, (0.16 * band(d, -1.0, 1.1) + 0.27 * band(e, -0.59, 0.73) + 0.16 * band(d, -3.3, 0.65)) * bend);
  a = ink(a, 0.045 * band(d, 0.98, 0.57));
  // (a free-standing panel of the approved design keeps the source feed panel's rim lights where they are on that
  // panel, in proportion: glass.ts maps the point into the source panel's own rectangle for these two)
  var q = p; var qb = b;
  if (PANEL_ANCHOR > 0.5) { qb = vec4f(397.83, 271.76, 1093.91, 1001.49); q = qb.xy + (p - b.xy) * ((qb.zw - qb.xy) / (b.zw - b.xy)); }
  a = plateRim(q, c, a, n, d, e, bend, kind, qb);
  a = plateLight(q, a, e, kind, qb);
  return mix(c, a, ramp(3.64, 0.4, d));
}
// The approved design's free-standing panel (tidewater-design 087e3e8 src/glass.ts, main): the source's feed panel
// (kind 1) at whatever size the page gives it, with the shadow it casts on the water below it.
fn floating(p: vec2f, c0: vec3f, R: Region) -> vec3f {
  let d = rr(p, R.rect, 22.0);
  var c = c0;
  if (d > 0.0) { let shade = rr(p - vec2f(0.0, 6.0), R.rect, 22.0); c = ink(c, 0.29 * gauss(max(0.0, shade), 11.0) * ramp(33.0, 24.0, shade)); }
  if (d > 8.0) { return c; }
  PANEL_ANCHOR = 1.0;
  let o = plate(p, c, R, 1);
  PANEL_ANCHOR = 0.0;
  return o;
}

// ---- controls.glsl: inset() (the LIVE branch), with live.glsl: liveTile()
fn liveTile(p: vec2f, d: f32, b: vec4f, r: f32) -> vec3f {
  let n = normalAt(p, b, r);
  let t = transmitted(p, n, d, 6.0, 0.78, (p - centreOf(b)) / halfOf(b));
  let c = mix(t, vec3f(0.16, 0.68, 0.98), 0.17);
  return shine(c, 0.09 + 0.22 * ramp(b.w - 15.84, b.y + 1.32, p.y));
}
fn insetTile(p: vec2f, c0: vec3f, R: Region) -> vec3f {
  let b = R.rect; let r = R.radii.x;
  var c = c0;
  let d = rr(p, b, r);
  if (d > 23.0) { return c; }
  let ds = rr(p - vec2f(-0.4, 3.6), b, r);
  c = mix(c, vec3f(0.08, 0.47, 0.8), gauss(max(0.0, ds), 4.23) * 0.152 + band(d, 1.15, 0.76) * 0.134);
  if (d > 1.25) { return c; }
  var a = liveTile(p, d, b, r);
  let y = ramp(mix(b.y, b.w, 0.5971), b.y + 4.32, p.y);
  a = shine(a, band(d, -1.35, 3.37) * (0.078 + 0.19 * y) + band(d, -0.1, 0.61) * (0.60 + 0.18 * y));
  a = shine(a, 0.42 * glow(p, at(b, 0.0, 7.92, 0.0, 6.32), vec2f(10.0, 9.0)) + 0.54 * glow(p, at(b, 1.0, -11.53, 1.0, -6.84), vec2f(17.0, 13.0)));
  a = shine(a, 0.12 * glow(p, at(b, 1.0, -24.53, 1.0, -15.84), vec2f(34.0, 15.0)));
  a += 0.0072 * vapor(p);
  return mix(c, a, cover(d - 0.23));
}

// ---- live.glsl: liveSquare(). The inset square is one level deeper than its card: it samples
// the card in the next pass, including its highlights and its refracted view of the side.
fn liveSquare(p: vec2f, c0: vec3f, R: Region) -> vec3f {
  let b = R.rect; let r = R.radii.x;
  var c = c0;
  let d = rr(p, b, r);
  if (d > 13.0) { return c; }
  let off = rr(p - vec2f(0.45, 2.4), b, r);
  c = ink(c, 0.064 * gauss(max(0.0, off), 2.81) + 0.067 * band(d, 0.79, 0.58));
  let n = normalAt(p, b, r);
  let z = p + n * EDGE * ramp(-13.0, -10.0, d) * (2.6 * gauss(d + 6.0, 3.0) - 4.4 * gauss(d + 1.0, 2.0));
  var a = 0.4 * scene(z) + 0.15 * (scene(z + vec2f(2.0, 0.0)) + scene(z - vec2f(2.0, 0.0)) + scene(z + vec2f(0.0, 2.0)) + scene(z - vec2f(0.0, 2.0)));
  a = mix(a, vec3f(0.78, 0.87, 0.97), 0.20);
  a = shine(a, 0.81 * band(d, 0.0, 0.57) + 0.094 * band(d, -1.0, 2.0) + 0.07 * max(0.0, -n.y) * ramp(-13.0, -7.0, d));
  return mix(c, a, cover(d - 0.32));
}

// ---- live.glsl: lensPoint(), lensRay(), liveInlay(), headerRay() and its helpers
var<private> CAP_ON: f32 = 0.0;
var<private> CAP_SHIFT: f32 = 0.0;
var<private> CAP_HALF: f32 = 0.0;
fn lensPoint(p: vec2f, delta0: vec2f, halfLength0: f32, radius: f32, inside: f32) -> vec2f {
  // (the approved design's text buttons: the full distance along the capsule is fed to the source's own lens point)
  var delta = delta0; var halfLength = halfLength0;
  if (CAP_ON > 0.5) { delta = delta0 + vec2f(CAP_SHIFT, 0.0); halfLength = CAP_HALF; }
  let q = delta - vec2f(clamp(delta.x, -halfLength, halfLength), 0.0);
  let n = q / max(length(q), 0.001);
  var z = p - q * 0.11 - n * EDGE * (5.3 * gauss(inside - 2.1, 2.65) - 1.9 * gauss(inside - 8.0, 3.5));
  z.x -= delta.x / (halfLength + radius) * 3.8 * gauss(inside - 4.0, 5.0);
  // (there the whole ray scales with the refraction setting, and is none with it off)
  if (CAP_ON > 0.5) { return mix(p, z, clamp(EDGE, 0.0, 1.0)); }
  return z;
}
fn lensRay(p: vec2f, delta: vec2f, halfLength: f32, radius: f32, inside: f32) -> vec3f {
  let z = lensPoint(p, delta, halfLength, radius, inside);
  return mix(scene(z), soft(z), 0.55 + 0.2 * clamp(inside / radius, 0.0, 1.0));
}
fn liveInlay(p: vec2f, center: vec2f, radius: vec2f, d: f32, base: vec3f, row: i32, pill: bool) -> vec3f {
  let q = p - center;
  let ray = lensRay(p, q, select(0.0, radius.x - radius.y, pill), radius.y, -d);
  if (row == T_Profile || row == T_Down) {
    let a = mix(ray, vec3f(0.79, 0.89, 0.98), select(0.42, 0.23, row == T_Profile));
    return 255.0 * shine(a, 0.11 + 0.24 * gauss(q.y + 0.84 * radius.y, 0.46 * radius.y));
  }
  if (row == T_AvatarA || row == T_AvatarB || row == T_AvatarC) {
    return 255.0 * mix(ray, vec3f(0.57, 0.80, 0.97), 0.19);
  }
  var trans = 0.36;
  if (row == T_Dot) { trans = 0.30; } else if (pill) { trans = 0.52; }
  return mix(base, 255.0 * ray, trans);
}
// Each lens obscures the reflection on the frame directly beneath it: that layer of white light
// is removed before the lens's own glare is added. A lens over open water sits on no shell, and
// there is nothing to remove.
fn headerRay(p: vec2f, z: vec2f, light: f32, host: vec4f) -> vec3f {
  let t = mix(scene(z), soft(z), 0.42);
  let low = min(t.r, min(t.g, t.b)); let high = max(t.r, max(t.g, t.b));
  var veil = 0.0;
  if (host.z > host.x) { veil = min(0.95 * low, frameGlare(p, 0.032, host)); }
  let v = (t - veil) / (1.0 - veil);
  let chroma = smoothstep(0.09, 0.54, high - low);
  return v + chroma * v * (1.0 - v) * (light - 0.28 * (v - 0.5));
}
fn headerBrightness(v: vec3f) -> f32 { return dot(v, vec3f(0.2126, 0.7152, 0.0722)); }
fn headerEnergy(light: vec3f) -> f32 { return dot(light, vec3f(0.003, 0.00135, 0.00050)); }
fn headerLight(v: vec3f, f: f32) -> vec3f { return shine(v * (1.0 + clamp(f, -1.0, 0.0)), f); }

// ---- small.glsl: angular(), gearLights(), gearGlass(), inlay()
fn angular(mode: i32, z: vec2f, d: f32, a: f32, rim: f32, lip: f32, contact: f32, h: vec4f) -> f32 {
  let u = clamp(z.x, -1.0, 1.0); let v = clamp(z.y, -1.0, 1.0);
  let t = max(0.0, -v); let b = max(0.0, v);
  switch mode {
    case 0 { return 1.0; }
    case 1 { return z.x; }
    case 2 { return z.y; }
    case 3 { return sq(z.y); }
    case 4 { return sq(z.x); }
    case 5 { return rim; }
    case 6 { return rim * t; }
    case 7 { return rim * b; }
    case 8 { return rim * u; }
    case 9 { return rim * u * v; }
    case 10 { return contact; }
    case 11 { return contact * t; }
    case 12 { return contact * b; }
    case 13 { return lip; }
    case 14 { return lip * t; }
    case 15 { return lip * b; }
    case 16 { return z.x * z.y; }
    case 17 { return band(z.y, h.x, h.y); }
    case 18 { return z.y * sq(z.y); }
    case 19 { return sq(sq(z.y)); }
    case 20 { return sq(sq(z.x)); }
    case 21 { return lip * u; }
    case 22 { return lip * u * v; }
    case 23 { return lip * u * u * t; }
    case 24 { return lip * u * u * b; }
    case 25 { return rim * u * u * t; }
    case 26 { return gauss(max(0.0, d), h.x) * (1.0 - a); }
    case 27 { return gauss(max(0.0, d), h.x) * (1.0 - a) * v; }
    case 28 { return rim * t * t * t * t; }
    case 29 { return lip * t * t * t * t; }
    case 30 { return lip * b * gauss(abs(z.x) + h.x, h.y); }
    case 31 { return rim * b * gauss(abs(z.x) + h.x, h.y); }
    case 32 { return glow(z, h.xy, h.zw); }
    case 33 { return lip * sq(u); }
    case 34 { return rim * sq(u); }
    case 35 { return band(d, h.x, h.y) * t * t; }
    case 36 { return band(d, h.x, h.y); }
    case 37 { return band(d, h.x, h.y) * u; }
    case 38 { return band(d, h.x, h.y) * v; }
    case 39 { return lip * b * b * b * b; }
    case 40 { return lip * glow(z, h.xy, h.zw); }
    case 41 { return rim * glow(z, h.xy, h.zw); }
    case 42 { return contact * glow(z, h.xy, h.zw); }
    case 43 { return rim * sq(u * v); }
    case 44 { return contact * sq(u * v); }
    case 45 { return lip * sq(u * v); }
    case 46 { return rim * sq(v) * u; }
    case 47 { return rim * sq(u) * v; }
    case 48 { return contact * u; }
    case 49 { return rim * sq(sq(b)); }
    case 50 { return rim * sq(sq(t)); }
    case 51 { return lip * sq(u) * v; }
    case 52 { return band(d, h.x, h.y) * sq(u); }
    case 53 { return gauss(max(0.0, d), h.x) * (1.0 - a) * u; }
    default { return 0.0; }
  }
}
// Keep the gear's directional reflections and two fine rings; omit the constant body colour.
fn gearLights(z: vec2f, d: f32, a: f32, bands: vec3f) -> vec2f {
  var face = 0.145; var edge = 0.0;
  var outside = false;
  let end = last(T_Gear);
  for (var i = T_Gear + 5; i < end; i += 2) {
    let k = param(i);
    if (k.w < 0.0) { outside = true; }
    if (k.w <= 0.0) { continue; }
    let f = angular(i32(k.w), z, d, a, bands.x, bands.y, bands.z, param(i + 1));
    var energy = headerEnergy(k.rgb) * f * select(1.0, 1.20, outside);
    if (outside && k.w == 32.0) { energy *= ramp(1.2, -0.4, d) * select(1.0, 0.48, energy < 0.0); }
    if (outside) { edge += energy; } else { face += energy; }
  }
  return vec2f(face, edge);
}
fn gearGlass(p: vec2f, bg: vec3f, center: vec2f, radius: vec2f, d: f32, a: f32, bands: vec3f, host: vec4f) -> vec3f {
  let q = p - center; let z = q / radius;
  let light = gearLights(z, d, a, bands);
  let ray = headerRay(p, lensPoint(p, q, 0.0, radius.y, -d), -0.10, host);
  let bright = smoothstep(0.48, 0.91, headerBrightness(ray));
  let shadow = (0.052 + 0.18 * bright) * glow(q, vec2f(0.0, 0.7), vec2f(8.2));
  let body = headerLight(ray, light.x) * (1.0 - shadow);
  let c = mix(bg, body, a);
  var glint = 0.30 * bands.y * glow(z, vec2f(0.41, -0.81), vec2f(0.15, 0.16));
  glint += 0.12 * bands.x * max(0.0, -z.y) + 0.055 * bands.y * max(0.0, -z.x);
  glint += 0.085 * glow(z, vec2f(0.02, -0.84), vec2f(0.56, 0.13));
  let groove = (0.065 + 0.093 * bright) * band(d, -1.22, 0.53) * max(0.0, -z.y);
  let contact = (0.037 + 0.065 * bright) * band(d, 1.28, 0.84);
  let lit = headerLight(c * (1.0 - groove - contact), light.y + glint);
  return mix(bg, lit, ramp(3.10, 1.04, d));
}
// A lens fitted on the source's artboard: a round one (the gear, the dot, the arrow, the profile)
// takes its centre and radius from its region and adds the table's small corrections, as the
// source does; a pill (the two in the source's composer) takes them from its region alone.
fn inlay(p: vec2f, c: vec3f, R: Region, row: i32, pill: bool) -> vec3f {
  let shape = param(row + 1); let curve = param(row + 2); let edges = param(row + 3);
  var center = R.inner.xy; var radius = R.inner.zw;
  // (the source's avatars carry their own place on its artboard in their table: here an avatar is wherever its row puts it)
  if (row == T_AvatarA) { center.y += shape.y; } else if (!pill) { center += shape.xy; radius += shape.zw; }
  let z = (p - center) / radius;
  let u = clamp(z.x, -1.0, 1.0); let v = clamp(z.y, -1.0, 1.0);
  var d = (length(z) - 1.0) * radius.y;
  if (pill) { d = rr(p, vec4f(center - radius, center + radius), radius.y); }
  d += u * v * (curve.x + u * v * curve.y);
  if (d > curve.z) { return c; }
  let a = cover(d - curve.w);
  let rim = gauss(d, edges.x); let lip = band(d, edges.y, edges.z); let contact = band(d, edges.w, param(row + 4).x);
  if (row == T_Gear) { return gearGlass(p, c, center, radius, d, a, vec3f(rim, lip, contact), R.host); }
  var color = vec3f(0.0);
  let end = last(row);
  for (var i = row + 5; i < end; i += 2) {
    let k = param(i); let h = param(i + 1);
    if (k.w < 0.0) { color = mix(c * 255.0, liveInlay(p, center, radius, d, color, row, pill), a); }
    else { color += k.rgb * angular(i32(k.w), z, d, a, rim, lip, contact, h); }
  }
  return clamp(color / 255.0, vec3f(0.0), vec3f(1.0));
}

// A glass button of the approved design (tidewater-design 087e3e8 src/button-lenses.glsl, main). On a panel it is the
// source's More-topics lens (the down caret's, 38 x 37 in a 46 x 45 target); over open water it is the source's gear
// lens. Either is shaded in the source's own coordinates, at its native size in the middle of the button, reading the
// screen behind the button. A text button moves the two curved ends apart and extends only the straight middle.
fn glassButton(p: vec2f, c: vec3f, R: Region, stacked: bool) -> vec3f {
  let size = R.rect.zw - R.rect.xy;
  var row = T_Gear; var face = vec2f(46.0, 45.0); var origin = vec2f(1412.0, 41.0); var base = vec2f(1435.39, 63.17); var radius = vec2f(22.72, 21.64);
  if (stacked) { row = T_Down; face = vec2f(38.0, 37.0); origin = vec2f(1402.0, 775.0); base = vec2f(1421.12, 793.35); radius = vec2f(18.13, 17.63); }
  let shape = param(row + 1);
  let center = base + shape.xy;
  let halfLength = select(max(0.0, (size.x - face.x) * 0.5), 0.0, size.x <= size.y + 1.0);
  var at = origin + p - R.rect.xy - (size - face) * 0.5;
  let shift = clamp(at.x - center.x, -halfLength, halfLength);
  at.x -= shift;
  // (Down casts its blue contact shadow farther out than the gear)
  let reach = radius + vec2f(select(4.0, 12.0, stacked));
  if (abs(at.x - center.x) > reach.x || abs(at.y - center.y) > reach.y) { return c; }
  LENS_OFFSET = p - at; CAP_ON = 1.0; CAP_SHIFT = shift; CAP_HALF = halfLength;
  var Q = R;
  Q.inner = vec4f(base, radius);
  // (the source's header and its corner light, where they stand on its artboard)
  let frame = vec4f(383.02, 24.94, 1485.21, 1001.62);
  Q.host = select(frame, vec4f(0.0), stacked);
  var o = inlay(at, scene(at), Q, row, false);
  if (!stacked) {
    let radii = radius + shape.zw;
    let edge = (length((at - center) / radii) - 1.0) * radii.y;
    // The header light shines across the upper right rim: its reflection reaches the glass without painting a star in the bay.
    o = mix(o, cornerStar(at, o, vec3f(1.0, 0.997, 1.0), frame), ramp(3.1, 1.04, edge));
  }
  LENS_OFFSET = vec2f(0.0); CAP_ON = 0.0; CAP_SHIFT = 0.0; CAP_HALF = 0.0;
  return o;
}

// ---- overlay.glsl: sheetEdge(). The rim of a surface whose body is drawn by the page: the rays
// bend at its rounded edge and the edge carries its own reflections.
fn sheetEdge(p: vec2f, c0: vec3f, R: Region) -> vec3f {
  let b = R.rect; let radius = R.radii.x;
  var c = c0;
  let edge = rr(p, b, radius);
  if (edge > 1.5 || edge < -12.0) { return c; }
  let n = normalAt(p, b, radius);
  let shift = 9.6 * band(edge, -2.0, 3.25) - 3.2 * band(edge, -6.0, 2.0);
  let light = scene(p - n * shift);
  let glint = band(edge, -1.7, 0.63) * (0.5 - 0.37 * n.y);
  c = mix(c, light, cover(edge) * 0.79 * ramp(-12.0, -6.0, edge));
  c = ink(c, 0.16 * band(edge, -3.6, 1.08) + 0.13 * band(edge, 0.73, 0.5));
  return shine(c, glint + 0.36 * band(edge, -4.4, 0.65));
}
// ---- pills.glsl: the two blue lenses. ppHome(): the chosen destination in the navigation.
// ppPost(): the one action. Fitted on the source's artboard at one size each (282.9 x 48.5 and
// 273.2 x 61.1); here a lens of another width keeps its round ends and stretches only its straight
// middle, and one of another height is the same lens scaled.
fn ppG(t: f32) -> f32 { return exp(-0.5 * t * t); }
fn ppGlare(p: vec2f, spot: vec4f, tilt: f32, intensity: vec3f) -> vec3f { var z = p - spot.xy; z.y -= z.x * tilt; z /= spot.zw; return intensity * exp(-0.5 * dot(z, z)); }
fn glares(c0: vec3f, p: vec2f, upper: f32, lower: f32, row: i32) -> vec3f {
  var c = c0; let end = last(row);
  for (var i = row + 1; i < end; i += 3) {
    let k = param(i + 1); let side = param(i + 2).x;
    var w = lower; if (side == 0.0) { w = 1.0; } else if (side == 1.0) { w = upper; }
    c += w * ppGlare(p, param(i), k.x, k.yzw);
  }
  return c;
}
fn polish(c0: vec3f, upper: f32, lower: f32, u: f32, l: f32, width: f32, gain: f32, x: f32, row: i32) -> vec3f {
  var c = c0; let end = last(row);
  for (var i = row + 1; i < end; i += 3) {
    let a = param(i);
    var side = 1.0 - upper - lower; if (a.z == 1.0) { side = upper; } else if (a.z == 2.0) { side = lower; }
    let d = select(l, u, a.z == 1.0);
    c += side * gain * ppG((d - a.x) / max(0.2, a.y * width)) * (param(i + 1).xyz + x * param(i + 2).xyz);
  }
  return c;
}
struct PillFit { p: vec2f, delta: vec2f, dt: vec2f, ex: f32, ht: f32, s: f32 };
// where a point of this lens falls on the source's lens (p, delta: the source's coordinates; dt, ht: this lens's own, in the source's scale)
fn pillFit(world: vec2f, R: Region, srcC: vec2f, srcRad: f32, srcH: f32) -> PillFit {
  let s = R.inner.w / srcRad;
  let dt = (world - R.inner.xy) / s;
  let ht = max(0.0, R.inner.z / s - srcRad);
  let ex = max(0.0, abs(dt.x) - ht);
  var dx = sign(dt.x) * (srcH + ex);
  if (abs(dt.x) <= ht) { dx = dt.x * (srcH / max(ht, 0.001)); }
  let delta = vec2f(dx, dt.y);
  return PillFit(srcC + delta, delta, dt, ex, ht, s);
}
fn ppHome(world: vec2f, bg: vec3f, R: Region) -> vec3f {
  let rad = 24.2406555; let h = 117.2305135;
  let F = pillFit(world, R, vec2f(196.703836, 146.1435105), rad, h);
  let p = F.p; let delta = F.delta; let ex = F.ex;
  let X = delta.x / 140.0; let Y = delta.y / rad;
  let nx = min(1.0, ex / rad); let ny = clamp(Y, -1.0, 1.0);
  let L = delta.x < 0.0;
  let diag = 4.0 * nx * nx * ny * ny;
  let upper = smoothstep(0.0, 0.78, -ny); let lower = smoothstep(0.0, 0.78, ny);
  var d = rad - length(vec2f(ex, delta.y)) + select(0.192253, 0.464558, L) * nx + select(0.256560, 0.041813, L) * nx * ny + select(0.048662, 0.239130, L) * diag;
  d += diag * (select(-0.494132, 0.288556, L) * ny + select(0.471382, 0.087102, L) * ny * ny + select(0.190461, -0.174365, L) * ny * ny * ny);
  if (d < -20.0) { return bg; }
  // Soft contact and narrow dark seam underneath the lens.
  let ds = max(0.0, length(vec2f(ex, delta.y - 1.088812)) - rad);
  let shade = (0.046803 + 0.295168 * X + 0.248617 * ny + 0.105596 * X * X) * ppG(ds / 0.7) + 0.329099 * ppG((d + 1.088002) / 0.497386);
  var under = mix(bg * 255.0, vec3f(0.0, 103.960639, 202.599219), shade * (1.0 - smoothstep(14.0, 20.0, -d)));
  under += upper * ppG((d + 1.547789) / 0.415660) * (vec3f(-5.418571, 7.014103, 4.608507) + X * vec3f(-3.851936, -4.146293, 0.229069) + X * X * vec3f(0.12, 0.11, 0.12) * 64.0);
  under *= 1.0 - 0.105 * lower * ppG((d + 3.0) / 4.0);
  if (d < -5.0) { return under / 255.0; }
  // Base tint and curved studio lighting.
  var c = vec3f(-24.062569, 87.024669, 230.611818) + X * vec3f(-21.481350, -11.472955, -0.099042) + Y * vec3f(-42.165060, -44.962325, -11.190647)
        + X * Y * vec3f(15.642829, 9.480516, 1.768653) + Y * Y * vec3f(86.153148, 68.136979, 17.557283)
        + Y * Y * Y * vec3f(-9.576018, 8.882503, 8.969774) + X * X * vec3f(-2.741477, -2.964652, -0.604126);
  c = mix(max(c, vec3f(0.0)), 255.0 * lensRay(world, F.dt * F.s, F.ht * F.s, rad * F.s, d * F.s), 0.29);
  c = glares(c, p, upper, lower, T_Glare2);
  let cutoff = 140.564224 - 12.545256 * X - 12.391348 * X * X + 0.874261 * X * X * X - 2.460318 * X * X * X * X;
  let fade = 1.394105 * max(0.32, 1.0 - 0.265221 * X);
  c += smoothstep(-fade, fade, cutoff - p.y) * (vec3f(11.085523, 4.277528, -1.489098) + X * vec3f(7.352855, 5.227935, 1.087302));
  c = clamp(c, vec3f(0.943845), vec3f(255.0));
  c += (0.309934 * upper + 0.108140 * nx + 0.348218 * lower + 0.005511 * X + 0.012624 * ny) * ppG((d - 2.016708) / 1.45) * (vec3f(6.0, 151.0, 247.0) - c);
  c = mix(under, c, smoothstep(-0.014346 - 0.765707, -0.014346 + 0.765707, d));
  // Project specular bands along the normal of the polished bevel.
  var shift = select(0.422995, 0.026399, L) * diag;
  var width = 1.0 + select(0.013391, -0.123163, L) * diag;
  var gain = 1.0 + diag * (select(-0.104112, 0.693049, L) * upper + select(0.412456, -0.553680, L) * lower);
  shift += select(-0.316654, -0.410326, L) * nx * ny;
  width *= 1.0 + select(-0.028717, 0.111992, L) * nx * ny;
  gain += nx * (select(0.013789, 0.760000, L) * ny + select(0.251178, -0.597512, L) * ny * ny);
  let q = d - shift;
  let upperD = q - 0.031050 * X + 0.308583 * X * X;
  let lowerD = q - 0.075717 * X + 0.041802 * X * X;
  c = polish(c, upper, lower, upperD, lowerD, width, gain, X, T_Polish);
  c = glares(c, vec2f(p.x, d), upper, lower, T_Glare3);
  return clamp(c / 255.0, vec3f(0.0), vec3f(1.0));
}
fn ppPost(world: vec2f, bg: vec3f, R: Region) -> vec3f {
  let rad = 30.5466945; let h = 106.0679155;
  let F = pillFit(world, R, vec2f(191.966327, 770.3745305), rad, h);
  let p = F.p; let delta = F.delta; let ex = F.ex;
  let X = delta.x / 140.0; let Y = delta.y / rad;
  let nx = min(1.0, ex / rad); let ny = clamp(Y, -1.0, 1.0);
  let L = delta.x < 0.0;
  let diag = 4.0 * nx * nx * ny * ny;
  let upper = smoothstep(0.0, 0.78, -ny); let lower = smoothstep(0.0, 0.78, ny);
  var d = rad - length(vec2f(ex, delta.y)) + select(0.879428, 0.919937, L) * nx + select(0.048032, 0.045728, L) * nx * ny + select(0.021005, 0.144021, L) * diag;
  d += diag * (select(-0.488822, -0.354585, L) * ny + select(0.227354, 0.286657, L) * ny * ny + select(0.527577, 0.620252, L) * ny * ny * ny);
  if (d < -20.0) { return bg; }
  // Soft contact and narrow dark seam underneath the lens.
  let ds = max(0.0, length(vec2f(ex, delta.y - 9.7)) - rad);
  let shade = (0.111224 - 0.010422 * X - 0.080871 * ny - 0.164586 * X * X) * ppG(ds / 7.296852) + 0.158887 * ppG((d + 0.563322) / 1.55);
  var under = mix(bg * 255.0, vec3f(16.311576, 98.0, 160.0), shade * (1.0 - smoothstep(14.0, 20.0, -d)));
  under += upper * ppG((d + 0.6) / 1.857627) * (vec3f(17.0, 19.0, 14.536375) + X * vec3f(10.622898, 5.113755, 11.017748) + X * X * vec3f(0.12, 0.11, 0.12) * 64.0);
  under *= 1.0 - 0.105 * lower * ppG((d + 3.0) / 4.0);
  if (d < -5.0) { return under / 255.0; }
  // Base tint and curved studio lighting.
  var c = vec3f(-21.740145, 127.713222, 221.408727) + X * vec3f(-9.402283, 7.341381, 3.387083) + Y * vec3f(-46.340439, -62.919331, -20.993727)
        + X * Y * vec3f(-21.042183, -5.324777, -5.888082) + Y * Y * vec3f(52.591131, 50.198315, 15.975879)
        + Y * Y * Y * vec3f(-12.401044, 43.204979, 8.846053) + X * X * vec3f(-3.122230, 3.001105, -2.663795);
  c = mix(max(c, vec3f(0.0)), 255.0 * lensRay(world, F.dt * F.s, F.ht * F.s, rad * F.s, d * F.s), 0.29);
  c = glares(c, p, upper, lower, T_Glare5);
  c = clamp(c, vec3f(1.228319), vec3f(255.0));
  c += (0.228653 * upper + 0.139656 * nx + 0.315061 * lower - 0.08 * X - 0.058896 * ny) * ppG((d - 1.051127) / 0.813029) * (vec3f(6.0, 151.0, 247.0) - c);
  c = mix(under, c, smoothstep(-0.036118 - 0.92, -0.036118 + 0.92, d));
  // Project specular bands along the normal of the polished bevel.
  var shift = select(-0.097300, -0.348209, L) * diag;
  var width = 1.0 + select(-0.031425, -0.234110, L) * diag;
  var gain = 1.0 + diag * (select(-0.413967, 0.077971, L) * upper + select(-0.306118, 0.371355, L) * lower);
  shift += select(-0.010587, 0.433313, L) * nx * ny;
  width *= 1.0 + select(-0.053688, 0.038540, L) * nx * ny;
  gain += nx * (select(-0.338959, 0.760000, L) * ny + select(-0.413054, -0.600000, L) * ny * ny);
  let q = d - shift;
  let upperD = q - 0.099564 * X - 0.056274 * X * X;
  let lowerD = q + 0.006584 * X + 0.045885 * X * X;
  c = polish(c, upper, lower, upperD, lowerD, width, gain, X, T_Polish2);
  c = glares(c, vec2f(p.x, d), upper, lower, T_Glare6);
  return clamp(c / 255.0, vec3f(0.0), vec3f(1.0));
}

// ---- the Hubs lens: lekandigital/glass-projects-lab d67831c, liquid-glass-web-react
// src/core/displacementMap.ts (computeDisplacementMap) and src/core/engine.ts, as one function.
// A capsule whose rim bends what is under it toward its centre and whose interior is clear: a dome
// profile (curvature 0.85) weighted by an error-function falloff over the outer 8 units (depth),
// a soft glow toward two opposite corners (0.15) and a light on the rim (0.35, 3 units wide), a
// hairline of white at 14 % and a soft shadow under it. The source builds a displacement image and
// hands it to an SVG filter; here the same field is evaluated for each pixel. Its strength is the
// source's: a fraction of the control group's own size (host), 0.020 at rest and 0.042 while held
// (more.x, set by the lens that is being moved). The source's colour fringe is left out.
fn erfApprox(x: f32) -> f32 { let a = abs(x); let t = 1.0 + 0.278393 * a + 0.230389 * a * a + 0.000972 * a * a * a + 0.078108 * a * a * a * a; return sign(x) * (1.0 - 1.0 / (t * t * t * t)); }
fn capsuleSdf(a: vec2f, hw: f32, hh: f32, r: f32) -> f32 { let q = vec2f(a.x - hw + r, a.y - hh + r); return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r; }
fn domeSlope(x: f32, R: f32, half: f32) -> f32 { let s = min(x, 0.999 * R); return (s / sqrt(R * R - s * s)) * (0.5 * half / (R - sqrt(max(R * R - half * half, 0.0)))); }
fn hubs(p: vec2f, c: vec3f, R: Region, bendOn: f32) -> vec3f {
  let hw = R.inner.z; let hh = R.inner.w;
  let d = p - R.inner.xy; let a = abs(d);
  let r = min(hw, hh);
  let sdf = capsuleSdf(a, hw, hh, r);
  // How far it is into its pressed shape (the liquid toggle's "active": reference/hubs.ts). Pressed, or on its way, it
  // is lifted (its shadow falls further and wider), clearer, and its edge catches the light. At rest this is 0 and
  // every figure below is the Hubs lens's own.
  let A = clamp(R.more.y, 0.0, 1.5);
  if (sdf >= 0.0) {
    // (the source's shadow is black at 45 % on a dark page; over the bay's pale glass it is the bay's own navy, lighter)
    let under = capsuleSdf(abs(d - vec2f(0.0, 4.0 + 3.0 * A)), hw, hh, r);
    var o = mix(c, vec3f(0.02, 0.10, 0.22), (0.20 + 0.07 * A) * exp(-0.5 * sq(max(under, 0.0) / (7.0 + 3.0 * A))) * step(sdf, 24.0));
    o = mix(o, vec3f(1.0), (0.14 + 0.12 * A) * (1.0 - smoothstep(0.0, 1.2, sdf)));
    return o;
  }
  let depth = 8.0;
  let iw = max(0.0, hw - depth); let ih = max(0.0, hh - depth);
  let fall = 0.5 * (1.0 + erfApprox(capsuleSdf(a, iw, ih, max(0.0, min(r, min(iw, ih)))) / (depth * 1.41421356)));
  let dome = max(0.01, min(0.85 * r, r - 1.0));
  let hx = 0.5 * domeSlope(a.x, (hw * hw + dome * dome) / (2.0 * dome), hw) * fall;
  let hy = 0.5 * domeSlope(a.y, (hh * hh + dome * dome) / (2.0 * dome), hh) * fall;
  let G = R.host;
  // (the source's strength is a fraction of its control group's size, and its group of five labels measures about 370
  // this way. A group of two or three would bend far less than the lens it is modelled on, so that figure is the least.)
  let S = R.more.x * bendOn * max(370.0, sqrt((sq(G.z - G.x) + sq(G.w - G.y)) * 0.5));
  // Its interior is clear, as the source's is: through it the bay itself shows (the frame as the engine drew it, which
  // the last stage is handed as its second picture), half and half with the pane the lens lies on, both bent alike.
  // So a line of the scenery curves at the rim and shifts when the lens is held, which milk alone would hide.
  let z = p - sign(d) * S * vec2f(hx, hy);
  var o = mix(scene(z), soft(z), min(0.9, 0.5 + 0.3 * A));
  let px = min(a.x / hw, 1.0) * 0.70710678; let py = min(a.y / hh, 1.0) * 0.70710678;
  let proj = select(abs(px - py), px + py, (d.x < 0.0) == (d.y < 0.0));
  let light = min(1.0, 0.15 * pow(clamp(proj / 1.41421356, 0.0, 1.0), 1.5) * fall + (0.35 + 0.30 * A) * max(0.0, 1.0 + sdf / 3.0) * pow(proj, 1.5));
  o += vec3f(light * 0.498);
  // (active, the liquid toggle's knob is lit all the way round its inner edge: a thin line, gone at rest)
  o += vec3f(0.20 * A * (1.0 - smoothstep(0.0, 2.5, -sdf)));
  // (an opaque face cannot clear as the liquid toggle's knob does: pressed, it is a little lighter all over instead)
  if (SOLID.a > 0.5) { o = mix(o, vec3f(1.0), 0.10 * min(A, 1.0)); }
  return mix(c, o, 1.0 - smoothstep(-1.0, 0.0, sdf));
}

// A text field's well (Astra Reference; after the fields of the Web Glass Effect demo, whose glass grows deeper when it
// is pointed at and deeper again when it is typed in). At rest it draws nothing at all: the pane under it is untouched.
// R.more.z is how deep: 0 none, about 0.45 pointed at, 1 with the caret in it. Its rim then bends what is under it
// toward its middle over a 10 px bezel (convex, steepest at the rim), and a thin light runs along the two edges that
// face the light (from the upper left, at 60 degrees, as that demo places it).
fn well(p: vec2f, c: vec3f, R: Region, bendOn: f32) -> vec3f {
  let depth = R.more.z;
  if (depth <= 0.002) { return c; }
  let d = rr(p, R.rect, R.radii.x);
  if (d >= 0.0) { return c; }
  let e = 0.75;
  let n = normalize(vec2f(rr(p + vec2f(e, 0.0), R.rect, R.radii.x) - rr(p - vec2f(e, 0.0), R.rect, R.radii.x), rr(p + vec2f(0.0, e), R.rect, R.radii.x) - rr(p - vec2f(0.0, e), R.rect, R.radii.x)) + vec2f(0.00001));
  let t = clamp(-d / 10.0, 0.0, 1.0);
  var o = scene(p - n * 7.0 * depth * bendOn * pow(1.0 - t, 3.0));
  o += vec3f(0.5 * depth * abs(dot(n, vec2f(-0.5, -0.8660254))) * (1.0 - smoothstep(0.0, 2.0, -d)));
  return mix(c, o, 1.0 - smoothstep(-1.0, 0.0, d));
}

// The Hubs control's track (Astra Reference): the trough its lens travels in. Opaque, as the demo's own is (there a
// 120 degree gradient from #17171d to #101015 with a 1 px border; here the same structure in the pane's pale blues).
// Drawn here and not by the page, because the lens is drawn here and must lie on top of it.
fn track(p: vec2f, c: vec3f, R: Region) -> vec3f {
  let d = rr(p, R.rect, R.radii.x);
  if (d >= 1.0) { return c; }
  let mid = 0.5 * (R.rect.xy + R.rect.zw); let size = R.rect.zw - R.rect.xy;
  let dir = vec2f(0.8660254, 0.5);
  let t = clamp(dot(p - mid, dir) / (abs(size.x * dir.x) + abs(size.y * dir.y)) + 0.5, 0.0, 1.0);
  var o = mix(vec3f(0.8431, 0.9098, 0.9647), vec3f(0.7843, 0.8667, 0.9373), t);
  o = mix(o, vec3f(0.9451, 0.9725, 0.9961), 1.0 - smoothstep(0.0, 1.0, -d - 0.5));
  return mix(c, o, 1.0 - smoothstep(-0.5, 0.5, d));
}

// ---- accents.glsl (the LIVE branches): the glints that belong to the glass. acTop(): the lights
// along the shell's upper lip, its crown star and its corner star. lowerGlints(): the sparks on its
// lower lip. rightGlints(): the glare in the corner of the inset tile. Left where they are: the
// glints of the source's navigation frame, its suspended drops and the pin lights on its wallpaper.
fn acG(d: vec2f, widths: vec2f) -> f32 { let u = d / widths; return exp(-0.5 * dot(u, u)); }
fn acRotate(d: vec2f, axis: vec2f) -> vec2f { let u = normalize(axis); return vec2f(dot(d, u), dot(d, vec2f(-u.y, u.x))); }
fn acRay(d: vec2f, axis: vec2f, reach: f32, width: f32, spread: f32) -> f32 {
  let uv = acRotate(d, axis);
  let w = width + spread * abs(uv.x);
  return acG(uv, vec2f(reach, w)) * smoothstep(-width * 2.0, 0.0, uv.x);
}
fn starRays(d: vec2f, row: i32) -> f32 {
  let end = last(row);
  var sum = 0.0;
  for (var i = row + 1; i < end; i += 2) { let a = param(i); let b = param(i + 1); sum += a.x * acRay(d, a.yz, a.w, b.x, b.y); }
  return sum;
}
fn acGlint(d: vec2f, size: f32, axis: vec2f) -> f32 {
  let u = acRotate(d / size, axis);
  return 0.31 * acG(u, vec2f(1.58)) + 0.38 * acG(u, vec2f(4.1)) + 0.22 * acG(u, vec2f(7.8)) + 0.096 * acG(u, vec2f(9.0, 0.74)) + 0.079 * acG(u, vec2f(0.83, 8.0));
}
fn acShoulder(x: f32) -> f32 { if (x < 0.74) { return x; } return 1.0 - 0.26 * exp(-3.846 * (x - 0.74)); }
// Long diffraction rays share their origin with a softer two-lobe halo.
// The top of the frame masks the crown light above its polished edge.
fn crownStar(p: vec2f, bg0: vec3f, white: vec3f, b: vec4f) -> vec3f {
  var bg = bg0;
  let d = p - at(b, 0.50136, 0.0, 0.0, 3.96);
  let above = 1.0 - smoothstep(b.y - 1.94, b.y + 2.06, p.y);
  bg += vec3f(0.0, 0.10893, 0.09741) * acG(d, vec2f(58.62, 12.38)) * above;
  let bloom = 0.96774 * acG(d, vec2f(4.033, 6.590)) + 0.68039 * acG(d, vec2f(13.198, 6.863)) + 0.24553 * acG(d, vec2f(21.122, 6.370));
  let beams = starRays(d, T_Rays);
  return mix(bg, white, acShoulder((bloom + beams) * (1.0 - 0.58632 * above)));
}
fn cornerStar(p: vec2f, bg0: vec3f, white: vec3f, b: vec4f) -> vec3f {
  let d = p - at(b, 1.0, -13.979, 0.0, 5.577);
  let aura = 0.37585 * acG(d, vec2f(13.620, 9.908)) + 0.22914 * acG(d, vec2f(18.399, 12.949));
  let bg = mix(bg0, vec3f(0.91066, 0.71842, 1.0), aura);
  let rays = starRays(d, T_Rays2);
  let core = 0.42519 * acG(acRotate(d, vec2f(0.54061, 0.84128)), vec2f(6.862, 4.844)) + 0.50484 * acG(d, vec2f(7.581, 5.526));
  return mix(bg, white, acShoulder(core + rays));
}
fn shellGlints(p: vec2f, c0: vec3f, R: Region) -> vec3f {
  let b = R.rect; var bg = c0;
  let white = vec3f(1.0, 0.997, 1.0);
  let star = mix(b.x, b.z, 0.50136);          // the crown star
  let near = mix(b.x, b.z, 0.26536);          // the light to its left
  let far = mix(b.x, b.z, 0.63540);           // the last light to its right
  let corner = b.z - 13.979;                  // the corner star
  // (the source cuts the upper lip into three stretches, 120.62 left of the crown star and 111.23
  // left of the corner star; a narrow shell cuts midway between the lights instead)
  let cutCorner = corner - min(111.231, 0.5 * (corner - far));
  let cutLeft = star - min(120.619, 0.5 * (star - near));
  if (p.y < b.y + 108.06) {
    if (p.x > cutCorner) {
      bg = cornerStar(p, bg, white, b);
    } else if (p.x < cutLeft) {
      var d = p - at(b, 0.0, 66.48, 0.0, 1.21);
      bg += vec3f(0.0, 0.12, 0.156) * acG(d, vec2f(19.6, 6.9));
      bg = mix(bg, vec3f(1.035, 0.96, 1.0), min(1.0, 0.60 * acG(d, vec2f(6.84, 2.61)) + 0.55 * acG(d, vec2f(3.55, 1.91))));
      d = p - at(b, 0.26536, 0.0, 0.0, 0.62);
      bg += vec3f(0.0, 0.054, 0.207) * acG(d, vec2f(20.6, 7.34));
      bg = mix(bg, vec3f(1.04, 1.02, 1.0), 0.31 * acG(d, vec2f(17.3, 1.33)) + 0.40 * acG(d, vec2f(5.7, 0.44)));
    } else {
      bg = crownStar(p, bg, white, b);
      var d = p - at(b, 0.56658, 0.0, 0.0, -0.84);
      bg += vec3f(0.0, 0.105, 0.179) * acG(d, vec2f(27.0, 8.5));
      bg = mix(bg, vec3f(1.04, 0.96, 1.0), 0.29 * acG(d, vec2f(6.42, 1.29)) + 0.08 * acG(d, vec2f(3.5, 0.84)));
      d = p - at(b, 0.63540, 0.0, 0.0, -0.06);
      bg += vec3f(0.0, 0.128, 0.207) * acG(d, vec2f(15.0, 8.96));
      bg = mix(bg, vec3f(1.04, 0.95, 1.0), min(1.0, 0.54 * acG(d, vec2f(3.1, 1.7)) + 0.42 * acG(d, vec2f(4.75, 2.34))));
    }
  }
  if (p.y > b.w - 201.62 && p.x >= b.x + 6.98 && p.x < b.z - 125.21) {
    let ivory = vec3f(1.0, 0.991, 0.94);
    let q2 = at(b, 0.41611, 0.0, 1.0, -16.86); let q3 = at(b, 0.40963, 0.0, 1.0, -1.36);
    var g = 0.843 * acGlint(p - q2, 1.58, vec2f(1.0, 0.285)) + 0.457 * acGlint(p - q3, 1.47, vec2f(0.08, 1.0));
    g += 0.062 * acG(acRotate(p - q2, vec2f(1.0, 0.27)), vec2f(14.0, 2.1));
    g += 0.051 * acG(acRotate(p - q3, vec2f(-0.4, 1.0)), vec2f(8.7, 1.6));
    if (R.misc.w > 0.5) {
      // the source's scattered dew glints, fitted over its meadow: drawn for the comparison with
      // the source, left out of a card, where they would lie under the words
      g += 0.62 * acGlint(p - at(b, 0.0, 58.03, 1.0, -48.28), 0.86, vec2f(1.0, -0.16))
         + 0.80 * acGlint(p - at(b, 0.51626, 0.0, 1.0, -59.74), 0.61, vec2f(0.31, 1.0))
         + 1.12 * acGlint(p - at(b, 0.52269, 0.0, 1.0, -143.40), 0.74, vec2f(1.0, 0.37))
         + 0.75 * acGlint(p - at(b, 1.0, -292.79, 1.0, -153.72), 0.61, vec2f(0.092, 1.0))
         + 0.23 * acGlint(p - at(b, 0.37052, 0.0, 1.0, -92.12), 0.68, vec2f(0.6, 1.0))
         + 0.31 * acGlint(p - at(b, 0.38785, 0.0, 1.0, -81.22), 0.81, vec2f(1.0, 0.16));
    }
    let tone = mix(ivory, vec3f(1.0, 0.991, 0.965), acG(p - at(b, 0.41552, 0.0, 1.0, -12.62), vec2f(34.0)));
    bg = mix(bg, tone, min(0.994, g));
  }
  return bg;
}
// accents.glsl: acTop() (its part over the navigation frame) and leftGlints(): the lights that sit
// on the navigation frame and on the account frame.
fn navGlints(p: vec2f, c0: vec3f, R: Region) -> vec3f {
  let b = R.rect; var bg = c0;
  let white = vec3f(1.0, 0.997, 1.0); let ivory = vec3f(1.0, 0.991, 0.94);
  if (p.y < b.y + 105.87) {
    var d = p - at(b, 1.0, -6.86, 0.0, 13.37);
    bg += vec3f(0.01, 0.13, 0.20) * acG(d, vec2f(7.0));
    bg = mix(bg, white, 0.90 * acG(acRotate(d, vec2f(0.6, 0.8)), vec2f(4.0, 2.1)));
    bg = mix(bg, white, 0.70 * acG(acRotate(p - at(b, 1.0, -3.76, 0.0, 21.87), vec2f(0.4, 1.0)), vec2f(3.9, 1.16)));
    bg += vec3f(0.076, 0.051, 0.024) * acG(p - at(b, 0.0, 26.11, 0.0, 39.87), vec2f(15.0, 16.0));
    d = p - at(b, 0.0, 34.11, 0.0, 27.87);
    bg = mix(bg, white, 0.40 * acG(acRotate(d, vec2f(1.0, 1.0)), vec2f(9.0, 2.1)));
  }
  let mid = mix(b.y, b.w, 0.5748);
  if (abs(p.y - mid) < 65.0) {
    let d = p - vec2f(b.z - 35.51, mid);
    let u = acRotate(d, vec2f(1.0, -0.38));
    let g = 0.98 * acG(u, vec2f(1.31)) + 0.19 * acG(u, vec2f(4.2)) + 0.072 * acG(u, vec2f(20.0, 0.49)) + 0.097 * acG(u, vec2f(0.61, 8.5)) + 0.094 * acG(acRotate(d, vec2f(0.97, 0.46)), vec2f(9.0, 0.5));
    bg = mix(bg, vec3f(1.0, 0.99, 1.0), min(0.995, g));
  }
  if (p.y > b.w - 152.36 && p.y < b.w - 92.36) {
    let r = length(p - at(b, 1.0, -62.76, 1.0, -127.36));
    bg = mix(bg, ivory, 0.068 * (1.0 - smoothstep(21.0, 24.0, r)) + 0.021 * gauss(r - 22.0, 0.88));
    bg = mix(bg, ivory, 0.84 * acGlint(p - at(b, 0.0, 185.44, 1.0, -96.82), 1.14, vec2f(1.0, 0.49)));
  }
  if (p.y > b.w - 33.36) {
    bg = mix(bg, ivory, min(0.985, 1.08 * acGlint(p - at(b, 0.0, 110.81, 1.0, -18.46), 1.10, vec2f(0.89, 0.74))));
    bg = mix(bg, ivory, 0.44 * acGlint(p - at(b, 0.0, 53.36, 1.0, -7.36), 1.41, vec2f(0.30, 1.0)));
  }
  return bg;
}
fn accountGlints(p: vec2f, c0: vec3f, R: Region) -> vec3f {
  let b = R.rect; var bg = c0;
  let ivory = vec3f(1.0, 0.991, 0.94);
  bg = mix(bg, ivory, 0.82 * acGlint(p - at(b, 0.0, 20.67, 0.0, -4.91), 1.23, vec2f(0.048, 1.0)));
  bg = mix(bg, ivory, min(0.945, 1.04 * acGlint(p - at(b, 1.0, -62.21, 1.0, -4.96), 1.36, vec2f(-0.16, -1.0))));
  return bg;
}
// The glare in the upper right corner of the inset tile (the source's tile lay from 1131.08, 177.68
// to 1442.53, 308.84).
fn tileGlare(p: vec2f, c: vec3f, R: Region) -> vec3f {
  let b = R.rect;
  if (p.x <= b.z - 82.53 || p.y >= b.y + 72.32) { return c; }
  let d = acRotate(p - at(b, 1.0, -36.53, 0.0, 13.32), vec2f(1.0, 0.86));
  let e = acRotate(p - at(b, 1.0, -14.73, 0.0, 35.62), vec2f(0.94, 1.0));
  let g = 0.60 * acG(d, vec2f(5.3, 3.3)) + 0.54 * acG(d, vec2f(15.0, 9.6)) + 0.15 * acG(e, vec2f(16.0, 2.3)) + 0.44 * acG(e, vec2f(9.0, 5.0)) + 0.58 * acG(e, vec2f(3.1, 1.7));
  return mix(c, vec3f(1.0), min(0.992, g));
}
`;

/** one stage: every region of this stage over the composite so far (main.js `stage()`) */
export const STAGE = /* wgsl */ `
fn regionDist(p: vec2f, R: Region, kind: i32) -> f32 {
  if (kind >= 20 && kind < 33) {
    let c = R.inner.xy; let r = R.inner.zw;
    if (kind == 24 || kind == 25 || kind == 30 || kind == 31 || kind == 32) { return rr(p, vec4f(c - r, c + r), r.y); }
    return (length((p - c) / r) - 1.0) * r.y;
  }
  return rr(p, R.rect, roundCorner(p, R.rect, R.radii));
}
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let p = pixel(fc);
  let s = textureSampleLevel(srcTex, smp, uvOf(p), 0.0);
  var c = s.rgb; var cov = s.a;
  for (var i = 0u; i < U.count; i++) {
    let R = U.regions[i];
    let kind = i32(R.misc.x);
    // (a shell's star rays reach well past its lip)
    // (a free-standing panel's shadow falls 40 below it)
    let reach = select(select(24.0, 44.0, kind == 7), 96.0, kind >= 50 && kind < 60);
    if (p.x < R.rect.x - reach || p.y < R.rect.y - reach || p.x > R.rect.z + reach || p.y > R.rect.w + reach) { continue; }
    if (p.x < R.clip.x || p.y < R.clip.y || p.x > R.clip.z || p.y > R.clip.w) { continue; }
    var o = c;
    // ("Glass that bends the light" off: every pane keeps its milk, rim and light and bends nothing)
    let bendOn = select(1.0, 0.0, (U.flags & 8u) != 0u);
    EDGE = bendOn + R.more.z;
    // (a lens whose inner-lip figures end in a negative one is a button's face: they are its solid base)
    SOLID = vec4f(0.0);
    if (kind >= 20 && kind < 33 && R.iradii.w < -0.5) { SOLID = vec4f(R.iradii.xyz, 1.0); }
    switch kind {
      case 0, 1, 2, 3 { o = plate(p, c, R, kind); }
      case 4 { o = shell(p, c, R); }
      case 5 { o = navFrame(p, c, R); }
      case 6 { o = accountFrame(p, c, R); }
      case 7 { PANEL_DARK = R.more.x; PANEL_MILK = R.more.y; o = floating(p, c, R); PANEL_DARK = 0.0; PANEL_MILK = 0.0; }
      case 10 { o = insetTile(p, c, R); }
      case 11 { o = liveSquare(p, c, R); }
      case 20 { o = inlay(p, c, R, T_Gear, false); }
      case 21 { o = inlay(p, c, R, T_Dot, false); }
      case 22 { o = inlay(p, c, R, T_Down, false); }
      case 23 { o = inlay(p, c, R, T_Profile, false); }
      case 24 { o = inlay(p, c, R, T_Audience, true); }
      case 25 { o = inlay(p, c, R, T_Submit, true); }
      case 26 { o = inlay(p, c, R, T_AvatarA, false); }
      case 27 { o = glassButton(p, c, R, true); }
      case 28 { o = glassButton(p, c, R, false); }
      case 30 { o = ppHome(p, c, R); }
      case 31 { o = ppPost(p, c, R); }
      case 32 { o = hubs(p, c, R, bendOn); }
      case 33 { o = well(p, c, R, bendOn); }
      case 34 { o = track(p, c, R); }
      case 40 { o = sheetEdge(p, c, R); }
      case 50 { o = shellGlints(p, c, R); }
      case 51 { o = tileGlare(p, c, R); }
      case 52 { o = navGlints(p, c, R); }
      case 53 { o = accountGlints(p, c, R); }
      default { }
    }
    if (R.more.w > 0.0) { o = shine(o, R.more.w * band(regionDist(p, R, kind), -0.9, 0.85)); }
    o = clamp(o, vec3f(0.0), vec3f(1.0));
    let presence = R.misc.y;
    c = mix(c, o, presence);
    if (kind < 50 || kind >= 60) { cov = max(cov, presence * cover(regionDist(p, R, kind))); }
    if ((U.flags & 4u) != 0u) { let dd = abs(regionDist(p, R, kind)); c = mix(c, vec3f(1.0, 0.2, 0.6), 0.8 * (1.0 - smoothstep(0.0, 1.2, dd))); }
  }
  return vec4f(c, cov);
}
`;

/** the last step: the composite to the screen, with the source's grain where there is glass
 *  (main.js adds `(1.03*grainAt(p)+.89*vapor(p))/255` over its whole artboard in the live accents
 *  stage; here the bay beside the glass is left exactly as the engine drew it) */
export const PRESENT = /* wgsl */ `
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let p = pixel(fc);
  let s = textureSampleLevel(srcTex, smp, uvOf(p), 0.0);
  let grain = (1.03 * grainAt(p) + 0.89 * vapor(p)) / 255.0;
  return vec4f(clamp(s.rgb + vec3f(grain) * s.a, vec3f(0.0), vec3f(1.0)), 1.0);
}
`;
