// Vectors and quaternions for the flight layer (18 Flight). Plain objects, no engine, no DOM, so
// the airborne model, the Instructor and the camera can all be run and tested under Node.
//
// Frames used throughout src/arcade/flight/:
//   world   metres, y up; a heading ψ points forward = (sin ψ, 0, cos ψ)   (the arcade kernel's)
//   body    X = port (left wing), Y = up, Z = forward (the nose)            (Tidewater's craft frame)
// At ψ = 0 with wings level the two coincide. A quaternion q takes body vectors to world vectors.
// Angular velocity is kept in body axes: +wz rolls right wing down, +wx pitches the nose DOWN,
// +wy yaws the nose LEFT (right-hand rule about each axis). The readable rates are
//   p = wz (roll, right wing down +)   q = -wx (pitch, nose up +)   r = -wy (yaw, nose right +)

export interface V3 { x: number; y: number; z: number }
export interface Quat { x: number; y: number; z: number; w: number }

export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const quat = (): Quat => ({ x: 0, y: 0, z: 0, w: 1 });

export const clamp = (x: number, lo: number, hi: number): number => Math.min(Math.max(x, lo), hi);
export const sstep = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const wrapPi = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export const DEG = Math.PI / 180;

export function set(o: V3, x: number, y: number, z: number): V3 { o.x = x; o.y = y; o.z = z; return o; }
export function copy(o: V3, a: V3): V3 { o.x = a.x; o.y = a.y; o.z = a.z; return o; }
export function add(o: V3, a: V3, b: V3): V3 { o.x = a.x + b.x; o.y = a.y + b.y; o.z = a.z + b.z; return o; }
export function sub(o: V3, a: V3, b: V3): V3 { o.x = a.x - b.x; o.y = a.y - b.y; o.z = a.z - b.z; return o; }
export function addScaled(o: V3, a: V3, b: V3, k: number): V3 { o.x = a.x + b.x * k; o.y = a.y + b.y * k; o.z = a.z + b.z * k; return o; }
export function scale(o: V3, a: V3, k: number): V3 { o.x = a.x * k; o.y = a.y * k; o.z = a.z * k; return o; }
export const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = (a: V3): number => Math.hypot(a.x, a.y, a.z);
export function cross(o: V3, a: V3, b: V3): V3 {
  const x = a.y * b.z - a.z * b.y, y = a.z * b.x - a.x * b.z, z = a.x * b.y - a.y * b.x;
  o.x = x; o.y = y; o.z = z; return o;
}
/** normalise; a vector too short to have a direction becomes the fallback (default +z) */
export function norm(o: V3, a: V3, fx = 0, fy = 0, fz = 1): V3 {
  const l = Math.hypot(a.x, a.y, a.z);
  if (l < 1e-9) { o.x = fx; o.y = fy; o.z = fz; return o; }
  o.x = a.x / l; o.y = a.y / l; o.z = a.z / l; return o;
}

// ------------------------------------------------------------------ quaternions

export function qcopy(o: Quat, a: Quat): Quat { o.x = a.x; o.y = a.y; o.z = a.z; o.w = a.w; return o; }
export function qmul(o: Quat, a: Quat, b: Quat): Quat {
  const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y;
  const y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x;
  const z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w;
  const w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z;
  o.x = x; o.y = y; o.z = z; o.w = w; return o;
}
export function qnorm(o: Quat): Quat {
  const l = Math.hypot(o.x, o.y, o.z, o.w) || 1;
  o.x /= l; o.y /= l; o.z /= l; o.w /= l; return o;
}
export function qaxis(o: Quat, ax: number, ay: number, az: number, angle: number): Quat {
  const s = Math.sin(angle / 2);
  o.x = ax * s; o.y = ay * s; o.z = az * s; o.w = Math.cos(angle / 2); return o;
}
/** body vector -> world vector */
export function rot(o: V3, q: Quat, v: V3): V3 {
  const { x, y, z } = v, qx = q.x, qy = q.y, qz = q.z, qw = q.w;
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o.x = x + qw * tx + (qy * tz - qz * ty);
  o.y = y + qw * ty + (qz * tx - qx * tz);
  o.z = z + qw * tz + (qx * ty - qy * tx);
  return o;
}
/** world vector -> body vector */
export function unrot(o: V3, q: Quat, v: V3): V3 {
  const { x, y, z } = v, qx = -q.x, qy = -q.y, qz = -q.z, qw = q.w;
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o.x = x + qw * tx + (qy * tz - qz * ty);
  o.y = y + qw * ty + (qz * tx - qx * tz);
  o.z = z + qw * tz + (qx * ty - qy * tx);
  return o;
}

const _a = quat(), _b = quat(), _c = quat();

/** heading ψ (forward = (sin ψ, 0, cos ψ)), pitch θ (nose up +), bank φ (right wing down +): the
 *  same composition as the arcade's setPose (rotation order YXZ with x = -θ, y = ψ, z = φ) */
export function qFromHPB(o: Quat, psi: number, theta: number, phi: number): Quat {
  qaxis(_a, 0, 1, 0, psi); qaxis(_b, 1, 0, 0, -theta); qaxis(_c, 0, 0, 1, phi);
  qmul(o, _a, _b); return qnorm(qmul(o, o, _c));
}

export interface HPB { psi: number; theta: number; phi: number }
const _f = v3(), _u = v3(), _l = v3();

/** heading, pitch and bank of an attitude (bank is undefined looking straight up or down: it keeps `keepPhi`) */
export function hpbOf(q: Quat, out: HPB, keepPhi = 0): HPB {
  rot(_f, q, set(_f, 0, 0, 1)); rot(_u, q, set(_u, 0, 1, 0)); rot(_l, q, set(_l, 1, 0, 0));
  out.theta = Math.asin(clamp(_f.y, -1, 1));
  const h = Math.hypot(_f.x, _f.z);
  if (h < 1e-4) { out.psi = Math.atan2(-_u.x * Math.sign(_f.y || 1), -_u.z * Math.sign(_f.y || 1)); out.phi = keepPhi; return out; }
  out.psi = Math.atan2(_f.x, _f.z);
  // bank: the angle of the left wing below or above the horizon about the nose. Right wing down = left wing up.
  // level-left for this heading is (cos ψ, 0, -sin ψ); level-up about the nose completes the frame
  const lx = _f.z / h, lz = -_f.x / h;            // level left
  const ux = -_f.y * _f.x / h, uy = h, uz = -_f.y * _f.z / h; // "up" perpendicular to the nose, in the vertical plane
  const cosPhi = _l.x * lx + _l.z * lz;
  const sinPhi = _l.x * ux + _l.y * uy + _l.z * uz; // left wing raised = right wing down
  out.phi = Math.atan2(sinPhi, cosPhi);
  return out;
}

/** advance an attitude by a body angular velocity for dt (exact for a constant rate) */
export function qIntegrate(q: Quat, wx: number, wy: number, wz: number, dt: number): Quat {
  const w = Math.hypot(wx, wy, wz), a = w * dt;
  if (a < 1e-12) return q;
  qaxis(_a, wx / w, wy / w, wz / w, a);
  return qnorm(qmul(q, q, _a));
}

/** from attitude a toward attitude b by the share t (0 = a, 1 = b), the short way round */
export function qslerp(o: Quat, a: Quat, b: Quat, t: number): Quat {
  let d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  const s = d < 0 ? -1 : 1; d *= s;
  if (d > 0.9995) { o.x = a.x + (s * b.x - a.x) * t; o.y = a.y + (s * b.y - a.y) * t; o.z = a.z + (s * b.z - a.z) * t; o.w = a.w + (s * b.w - a.w) * t; return qnorm(o); }
  const th = Math.acos(d), sn = Math.sin(th), ka = Math.sin((1 - t) * th) / sn, kb = (s * Math.sin(t * th)) / sn;
  o.x = a.x * ka + b.x * kb; o.y = a.y * ka + b.y * kb; o.z = a.z * ka + b.z * kb; o.w = a.w * ka + b.w * kb;
  return qnorm(o);
}
/** the opposite turn */
export function qconj(o: Quat, a: Quat): Quat { o.x = -a.x; o.y = -a.y; o.z = -a.z; o.w = a.w; return o; }

/** the shortest rotation taking unit vector a to unit vector b */
export function qBetween(o: Quat, a: V3, b: V3): Quat {
  const d = dot(a, b);
  if (d < -0.999999) {
    // opposite: any axis perpendicular to a
    const ax = Math.abs(a.x) < 0.9 ? 1 : 0, ay = ax ? 0 : 1;
    const cx = a.y * 0 - a.z * ay, cy = a.z * ax - a.x * 0, cz = a.x * ay - a.y * ax;
    const l = Math.hypot(cx, cy, cz) || 1;
    o.x = cx / l; o.y = cy / l; o.z = cz / l; o.w = 0; return o;
  }
  o.x = a.y * b.z - a.z * b.y; o.y = a.z * b.x - a.x * b.z; o.z = a.x * b.y - a.y * b.x; o.w = 1 + d;
  return qnorm(o);
}

/** rotate a vector about a unit axis by an angle (Rodrigues) */
export function rotAbout(o: V3, v: V3, ax: V3, angle: number): V3 {
  const c = Math.cos(angle), s = Math.sin(angle), d = dot(ax, v) * (1 - c);
  const cx = ax.y * v.z - ax.z * v.y, cy = ax.z * v.x - ax.x * v.z, cz = ax.x * v.y - ax.y * v.x;
  const x = v.x * c + cx * s + ax.x * d, y = v.y * c + cy * s + ax.y * d, z = v.z * c + cz * s + ax.z * d;
  o.x = x; o.y = y; o.z = z; return o;
}

/** a rotation matrix's three columns (right-handed: x, y, z axes in world) as a quaternion */
export function qFromBasis(o: Quat, X: V3, Y: V3, Z: V3): Quat {
  const m00 = X.x, m01 = Y.x, m02 = Z.x, m10 = X.y, m11 = Y.y, m12 = Z.y, m20 = X.z, m21 = Y.z, m22 = Z.z;
  const tr = m00 + m11 + m22;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); o.w = 0.25 / s; o.x = (m21 - m12) * s; o.y = (m02 - m20) * s; o.z = (m10 - m01) * s; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); o.w = (m21 - m12) / s; o.x = 0.25 * s; o.y = (m01 + m10) / s; o.z = (m02 + m20) / s; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); o.w = (m02 - m20) / s; o.x = (m01 + m10) / s; o.y = 0.25 * s; o.z = (m12 + m21) / s; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); o.w = (m10 - m01) / s; o.x = (m02 + m20) / s; o.y = (m12 + m21) / s; o.z = 0.25 * s; }
  return qnorm(o);
}

/** the decay factor of a first-order lag after dt, given its half-life (frame-rate independent) */
export const halfLife = (dt: number, h: number): number => (h <= 0 ? 1 : 1 - Math.pow(0.5, dt / h));

/** A critically damped spring toward a target, stepped exactly (no frame-rate dependence).
 *  `h` is the half-life of the step response (omega = 1.67835 / h). Returns the new value; `vel` is carried in s. */
export interface Spring { x: number; v: number }
export function springTo(s: Spring, target: number, h: number, dt: number): number {
  if (h <= 0) { s.x = target; s.v = 0; return s.x; }
  const w = 1.67835 / h, e = Math.exp(-w * dt);
  const d = s.x - target, c = s.v + w * d;
  s.x = target + (d + c * dt) * e;
  s.v = (s.v - c * w * dt) * e;
  return s.x;
}
