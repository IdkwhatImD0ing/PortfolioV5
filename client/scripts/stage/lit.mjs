// Gives one-of-a-kind meshes enough vertices to carry baked light: long edges are halved until none is
// longer than the light needs, short near the flight's path and longer with distance.
import fs from "node:fs";

/** Longest edge allowed at a point: `near` metres within `within` metres of the path, then growing with distance. */
export function pathLimit({ near = 0.6, within = 15, most = 8, from = 27, to = 217, camera = "public/sect/stage/camera.json" } = {}) {
  const path = JSON.parse(fs.readFileSync(camera, "utf8")).frames.filter((f) => f.f >= from && f.f <= to && (f.f - from) % 3 === 0).map((f) => f.p);
  return (x, y, z) => {
    let d = Infinity;
    for (const p of path) d = Math.min(d, (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2);
    return Math.min(most, near * Math.max(1, Math.sqrt(d) / within));
  };
}

/**
 * Halves every edge that is longer than `limit(x, y, z)` (world metres, asked at the edge's middle). Both
 * triangles of an edge decide by the same numbers, so no cracks open. Works on the arrays buildMesh takes.
 */
export function subdivide(mesh, limit, matrix) {
  const widths = { positions: 3, normals: 3, uvs: 2, masks: 4, tint: 4, materials: 1 };
  const keys = Object.keys(widths).filter((k) => mesh[k] && typeof mesh[k] !== "number");
  const out = Object.fromEntries(keys.map((k) => [k, Array.from(mesh[k])]));
  const P = out.positions;
  const m = matrix ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  const world = (x, y, z) => [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];
  let tris = Array.from(mesh.indices);
  for (let round = 0; round < 16; round++) {
    const middle = new Map();
    let count = P.length / 3;
    const split = (a, b) => {
      const key = a < b ? a * 2 ** 26 + b : b * 2 ** 26 + a;
      let v = middle.get(key);
      if (v !== undefined) return v;
      // In a fixed order, so the copies of an edge along a seam come out the same to the last bit.
      const pa = world(P[a * 3], P[a * 3 + 1], P[a * 3 + 2]);
      const pb = world(P[b * 3], P[b * 3 + 1], P[b * 3 + 2]);
      const len = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
      v = -1;
      if (len > 1e-3 && len > limit((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2)) {
        v = count++;
        for (const k of keys) {
          const w = widths[k];
          const from = out[k];
          if (k === "materials") from.push(from[a]);
          else if (k === "normals") {
            const n = [0, 1, 2].map((c) => from[a * 3 + c] + from[b * 3 + c]);
            const l = Math.hypot(...n) || 1;
            from.push(n[0] / l, n[1] / l, n[2] / l);
          } else for (let c = 0; c < w; c++) from.push((from[a * w + c] + from[b * w + c]) / 2);
        }
      }
      middle.set(key, v);
      return v;
    };
    const next = [];
    for (let t = 0; t < tris.length; t += 3) {
      const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]];
      const [ab, bc, ca] = [split(a, b), split(b, c), split(c, a)];
      const n = (ab >= 0) + (bc >= 0) + (ca >= 0);
      if (!n) next.push(a, b, c);
      else if (n === 3) next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else if (n === 1) {
        if (ab >= 0) next.push(a, ab, c, ab, b, c);
        else if (bc >= 0) next.push(b, bc, a, bc, c, a);
        else next.push(c, ca, b, ca, a, b);
      } else if (ab < 0) next.push(c, ca, bc, ca, a, bc, a, b, bc);
      else if (bc < 0) next.push(a, ab, ca, ab, b, ca, b, c, ca);
      else next.push(b, bc, ab, bc, c, ab, c, a, ab);
    }
    const done = next.length === tris.length;
    tris = next;
    if (done) break;
  }
  const types = { positions: Float32Array, normals: Float32Array, uvs: Float32Array, masks: Uint8Array, tint: Uint8Array, materials: Uint8Array };
  return { ...mesh, ...Object.fromEntries(keys.map((k) => [k, types[k].from(out[k], k === "masks" || k === "tint" ? Math.round : undefined)])), indices: Uint32Array.from(tris) };
}
