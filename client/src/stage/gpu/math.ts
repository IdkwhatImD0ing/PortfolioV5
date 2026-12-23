/** The little linear algebra the stage needs. Column-major 4x4 matrices, right-handed, y up. */
export type Vec3 = [number, number, number];
export type Mat4 = Float32Array;

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a: Vec3): Vec3 => scale(a, 1 / (length(a) || 1));

export function multiply(a: Mat4, b: Mat4): Mat4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3];
  return o;
}

export function invert(m: Mat4): Mat4 {
  const [a, b, c, d, e, f, g, h, i, j, k, l, n, o, p, q] = m;
  const A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g;
  const G = i * o - j * n, H = i * p - k * n, I = i * q - l * n, J = j * p - k * o, K = j * q - l * o, L = k * q - l * p;
  const det = 1 / (A * L - B * K + C * J + D * I - E * H + F * G);
  return new Float32Array([
    (f * L - g * K + h * J) * det, (c * K - b * L - d * J) * det, (o * F - p * E + q * D) * det, (k * E - j * F - l * D) * det,
    (g * I - e * L - h * H) * det, (a * L - c * I + d * H) * det, (p * C - n * F - q * B) * det, (i * F - k * C + l * B) * det,
    (e * K - f * I + h * G) * det, (b * I - a * K - d * G) * det, (n * E - o * C + q * A) * det, (j * C - i * E - l * A) * det,
    (f * H - e * J - g * G) * det, (a * J - b * H + c * G) * det, (o * B - n * D - p * A) * det, (i * D - j * B + k * A) * det,
  ]);
}

export function transform(m: Mat4, v: Vec3): [number, number, number, number] {
  return [
    m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
    m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
    m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
    m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15],
  ];
}

export function rotate(q: ArrayLike<number>, v: Vec3): Vec3 {
  const [x, y, z, w] = [q[0], q[1], q[2], q[3]];
  const t: Vec3 = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])];
  return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]];
}

/** World to camera, from a position and an orientation (camera looks down its own -z). */
export function viewMatrix(eye: Vec3, q: ArrayLike<number>): Mat4 {
  const r = rotate(q, [1, 0, 0]);
  const u = rotate(q, [0, 1, 0]);
  const b = rotate(q, [0, 0, 1]);
  return new Float32Array([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -dot(r, eye), -dot(u, eye), -dot(b, eye), 1]);
}

/** Perspective with the far plane at infinity and reversed depth: 1 at the lens, 0 at infinity. */
export function perspective(fovY: number, aspect: number, near: number): Mat4 {
  const f = 1 / Math.tan(fovY / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, 0, -1, 0, 0, near, 0]);
}

/** Orthographic with reversed depth: 1 at `near`, 0 at `far`. */
export function orthographic(l: number, r: number, b: number, t: number, near: number, far: number): Mat4 {
  const d = 1 / (far - near);
  return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, d, 0, -(r + l) / (r - l), -(t + b) / (t - b), far * d, 1]);
}

/** A view looking along `dir` with `up` as the hint for up. */
export function lookAlong(eye: Vec3, dir: Vec3, up: Vec3 = [0, 1, 0]): Mat4 {
  const b = normalize(scale(dir, -1));
  const r = normalize(cross(up, b));
  const u = cross(b, r);
  return new Float32Array([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -dot(r, eye), -dot(u, eye), -dot(b, eye), 1]);
}

/** Left, right, bottom, top, near, far planes (pointing inwards) of a view-projection matrix. */
export function planes(m: Mat4): number[][] {
  const row = (i: number) => [m[i], m[i + 4], m[i + 8], m[i + 12]];
  const [x, y, z, w] = [row(0), row(1), row(2), row(3)];
  const mix = (a: number[], b: number[], s: number) => a.map((v, i) => v + s * b[i]);
  // Reversed depth: near is w - z, far is z (nothing to cut when far is at infinity).
  return [mix(w, x, 1), mix(w, x, -1), mix(w, y, 1), mix(w, y, -1), mix(w, z, -1), z].map((p) => {
    const l = Math.hypot(p[0], p[1], p[2]);
    return l > 1e-12 ? p.map((v) => v / l) : [0, 0, 0, 1];
  });
}
