// The opaque button faces of the approved design (07 Glass).
//
// A literal port of tidewater-design 087e3e8 `src/optics.ts` (its `inlay`, and the parts of `pass` and
// `renderer` that `inlay` uses) from three.js r180 to raw WebGL2. Astra Prompt 1, based on main.js and
// controls.glsl; the pins are in ./vendor/README.md.
//
// What is kept exactly: the fragment source (the same string operations on the same vendor files), the
// material table and its `#define T_<name>` rows, the 24 x 6 light field, the uniforms, the context
// attributes, the render size, the copy into a 2D canvas and the cache policy.
//
// What three.js did implicitly and is written out here:
//   - `RawShaderMaterial` with `glslVersion: GLSL3` prepends `#version 300 es\n` to both shaders. It also
//     prepends `#define SHADER_TYPE RawShaderMaterial` and `#define SHADER_NAME `; neither name occurs in
//     the source, so they are left out. common.glsl declares its own precisions and `out vec4 frag`.
//   - `DataTexture(Float32Array, 256, h, RGBAFormat, FloatType)` is an RGBA32F texture, nearest, clamped,
//     not flipped; `DataTexture(Uint8Array, 24, 6)` with LinearFilter is RGBA8, linear, clamped, not flipped.
//   - `PlaneGeometry(2, 2)` is four corners and two counter-clockwise triangles; the camera is unused.
//   - `Vector3.divideScalar(255)` multiplies by `1 / 255`.
//
// Where it differs on purpose: the prototype throws when the shader does not link; here nothing throws.
// Without WebGL2 (or if the program or the float table cannot be made) `inlay` leaves the canvas untouched.

import common from './vendor/astra/common.glsl?raw';
import small from './vendor/astra/small.glsl?raw';
import params from './vendor/astra/materials.json';
import Rays2 from './vendor/astra/gear-rays.json';
import light from './vendor/astra/light.json';

const packed: number[] = [];
let defines = '';
for (const [key, rows] of Object.entries({ ...params, Rays2 })) {
  const start = packed.length / 4,
    stride = rows[0].length / 4;
  defines += '#define T_' + key + ' ' + start + '\n';
  packed.push(start + 1 + stride * rows.length, stride, rows.length, 0, ...rows.flat());
}
// (256 texels of four floats to a row; `param(i)` in common.glsl fetches texel (i & 255, i >> 8))
const height = Math.ceil(packed.length / 1024);
const data = new Float32Array(1024 * height);
data.set(packed);

// An opaque low-frequency light field, sampled before the master draws any
// controls. Keep the master coordinates so the 87 and 135px versions use the
// original ray centers. Only the x radius changes for wider labels.
const lightField = new Uint8Array(light.flatMap((v, i) => (i % 3 === 2 ? [v, 255] : [v])));

const optics =
  small.slice(0, small.indexOf('vec3 avatar')) +
  small.slice(small.indexOf('vec3 frostedPill'), small.indexOf('vec3 jewel'));
const code =
  optics +
  `
uniform int uType;
uniform vec3 uPigment;
uniform sampler2D uLight;
void main(){
 bool gear=uType==2,blue=uType==0;
 vec2 p=pixel()-uSpan*.5;
 vec2 origin=gear?vec2(1435.39,63.17):blue?vec2(1027.5,215.):vec2(902.5,215.);
 float width=blue?87.:135.;
 float extra=.5*(uSpan.x-24.-width);
 vec2 q=p+origin;
 vec3 c=gear?vec3(.29,.61,.89):texture(uLight, (q-vec2(820.,182.))/vec2(264.,66.)).rgb;
 vec3 result;
 if(gear)result=inlay(q,c,origin,vec2(21.,21.),T_Gear,false);
 else if(abs(extra)<.01)result=frostedPill(q,c,blue);
 else result=inlay(q,c,vec2(0),vec2(extra,0),blue?T_Submit:T_Audience,true);
 // Split the outside shadow from its original paper. Everything beneath
 // the face is opaque, including the underlay beneath the 1px caption inset.
 vec2 halfSize=(uSpan-24.)*.5;
 float d=rr(p,vec4(-halfSize,halfSize),halfSize.y);
 // The light Post face is deepest blue near its lower third. Change only
 // that pigment, retaining the source highlight, edge and outside shadow.
 if(blue){
   float density=clamp((result.b-result.r)*255./117.,0.,1.);
   result+=uPigment*(density*cover(d+.1));
 }
 vec3 diff=result-c;
 vec3 a=max(-diff/max(c,.001),diff/max(1.-c,.001));
 float alpha=clamp(max(cover(d-1.),max(a.r,max(a.g,a.b))),0.,1.);
 frag=vec4(c+diff/max(.001,alpha),alpha);
}`;

// (all that three's RawShaderMaterial adds for GLSL3, less its two unused defines)
const version = '#version 300 es\n';
const vertexShader = version + 'in vec3 position;void main(){gl_Position=vec4(position,1.);}';
const fragmentShader =
  version +
  defines +
  common.replace('const vec2 res=vec2(1535.,1024.);', '#define res uSpan') +
  '\n' +
  code;

interface Lens {
  uSize: WebGLUniformLocation | null;
  uSpan: WebGLUniformLocation | null;
  uType: WebGLUniformLocation | null;
  uPigment: WebGLUniformLocation | null;
}
interface Stage {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  /** the program, textures and quad; made on first use and again after a restored context */
  lens: Lens | null;
}

// undefined: not tried yet. null: these faces cannot be drawn here.
let stage: Stage | null | undefined;

function failed(why: string): null {
  console.error('[approved/optics] the painted button faces are unavailable: ' + why);
  return (stage = null);
}

function open(): Stage | null {
  if (stage !== undefined) return stage;
  if (typeof document === 'undefined') return (stage = null);
  const canvas = document.createElement('canvas');
  // the attributes three's WebGLRenderer asks for with { alpha: true, antialias: false,
  // premultipliedAlpha: false, preserveDrawingBuffer: true }
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha: true,
      depth: true,
      stencil: false,
      antialias: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    });
  } catch {
    gl = null;
  }
  if (!gl) return failed('no WebGL2 context');
  const made: Stage = { canvas, gl, lens: null };
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    made.lens = null;
  });
  return (stage = made);
}

function prepare(gl: WebGL2RenderingContext): Lens | null {
  const vertex = gl.createShader(gl.VERTEX_SHADER),
    fragment = gl.createShader(gl.FRAGMENT_SHADER),
    program = gl.createProgram();
  if (!vertex || !fragment || !program) return null; // a lost context
  gl.shaderSource(vertex, vertexShader);
  gl.compileShader(vertex);
  gl.shaderSource(fragment, fragmentShader);
  gl.compileShader(fragment);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, 'position');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (gl.isContextLost()) return null;
    return failed(
      [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)].join('\n'),
    );
  }
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  gl.useProgram(program);

  // PlaneGeometry(2, 2): the same four corners and the same two triangles
  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 1, 0, 1, 1, 0, -1, -1, 0, 1, -1, 0]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 2, 1, 2, 3, 1]), gl.STATIC_DRAW);

  // depthTest: false, depthWrite: false, blending: NoBlending
  gl.disable(gl.DEPTH_TEST);
  gl.depthMask(false);
  gl.disable(gl.BLEND);

  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const texture = (unit: number, filter: number): void => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  };
  while (gl.getError() !== gl.NO_ERROR) {
    if (gl.isContextLost()) return null;
  }
  // unit 0: the material table (row 0 of the data is texel row 0)
  texture(0, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 256, height, 0, gl.RGBA, gl.FLOAT, data);
  // unit 1: the light field
  texture(1, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 24, 6, 0, gl.RGBA, gl.UNSIGNED_BYTE, lightField);
  const error = gl.getError();
  if (error !== gl.NO_ERROR) {
    if (gl.isContextLost()) return null;
    return failed('the float material table could not be uploaded (GL error ' + error + ')');
  }

  const at = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name);
  gl.uniform1i(at('uParams'), 0);
  gl.uniform1i(at('uLight'), 1);
  // common.glsl also declares uSrc, uSoft (read only by scene() and soft(), which this shader never
  // calls) and uLayers (never read). They are normally compiled away; if a driver keeps the samplers,
  // point them at the 8-bit light field. They cannot affect a pixel.
  gl.uniform1i(at('uSrc'), 1);
  gl.uniform1i(at('uSoft'), 1);
  return { uSize: at('uSize'), uSpan: at('uSpan'), uType: at('uType'), uPigment: at('uPigment') };
}

function ready(): (Stage & { lens: Lens }) | null {
  const s = open();
  if (!s || s.gl.isContextLost()) return null;
  s.lens ??= prepare(s.gl);
  return s.lens ? (s as Stage & { lens: Lens }) : null;
}

/** can the painted faces be drawn here (WebGL2, the float table and the shader) */
export function facesAvailable(): boolean {
  return ready() !== null;
}

const cache = new Map<string, HTMLCanvasElement>();
// These coordinates are in the same sRGB space as Twitter's light field.
const colors = {
  complete: [116, 218, 150],
  finish: [255, 132, 134],
  replace: [255, 157, 78],
} as const;
export type Pigment = keyof typeof colors;

/**
 * Paint the face for a button of CSS width `width` into `target`: 0 the light Post blue (tinted by
 * `pigment`), 1 the pale Audience face, 2 the gear. Sets target.width/height to (width + 24) * dpr by
 * 66 * dpr; the face overhangs the button by 12px on every side (`.hit canvas` in styles/action.css).
 * Where the faces cannot be drawn, `target` is left untouched.
 */
export function inlay(target: HTMLCanvasElement, type: 0 | 1 | 2, width: number, pigment?: Pigment): void {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round((width + 24) * dpr),
    h = Math.round(66 * dpr);
  const key = [type, w, h, pigment].join(':');
  let face = cache.get(key);
  if (!face) {
    const s = ready();
    if (!s) return;
    const { gl, canvas, lens } = s;
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(lens.uSize, w, h);
    gl.uniform2f(lens.uSpan, width + 24, 66);
    gl.uniform1i(lens.uType, type);
    if (pigment) {
      const [r, g, b] = colors[pigment];
      const k = 1 / 255;
      gl.uniform3f(lens.uPigment, (r - 133) * k, (g - 181) * k, (b - 250) * k);
    } else gl.uniform3f(lens.uPigment, 0, 0, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    if (gl.isContextLost()) return;
    const copy = document.createElement('canvas');
    copy.width = w;
    copy.height = h;
    const to = copy.getContext('2d');
    if (!to) return;
    to.drawImage(canvas, 0, 0);
    face = copy;
    if (cache.size > 60) cache.clear();
    cache.set(key, face);
  }
  target.width = w;
  target.height = h;
  target.getContext('2d')?.drawImage(face, 0, 0);
}
