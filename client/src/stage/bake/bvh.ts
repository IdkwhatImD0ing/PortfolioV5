/**
 * A tree of boxes over triangles (or over placed meshes), so a ray looks at a few dozen boxes and not at
 * millions of triangles. Binned surface-area splits; every node holds the boxes of its two children, so
 * the shader decides on both with one read.
 */
export const NODE_WORDS = 16;
/** A child is a node's number, or this bit, a count less one in three bits and the first item in 28. */
export const LEAF = 0x80000000;
export const MAX_LEAF = 4;

export interface Bvh {
  /** Two boxes and two child references per node: lmin, left, lmax, right, rmin, 0, rmax, 0. */
  nodes: Uint32Array;
  count: number;
  /** The item each leaf slot holds. */
  order: Uint32Array;
  root: number;
  /** Levels of nodes: the shader's stack must be deeper than this. */
  depth: number;
  min: [number, number, number];
  max: [number, number, number];
}

const BINS = 16;
/** Levels the tree may take to find good splits. */
const STEEP = 30;
const leafRef = (first: number, count: number) => (LEAF | ((count - 1) << 28) | first) >>> 0;

/** `boxes`: min xyz, max xyz per item. Written for speed: millions of items, so no objects and no short-lived arrays. */
export function buildBvh(boxes: Float32Array, count = boxes.length / 6, maxLeaf = MAX_LEAF): Bvh {
  const order = new Uint32Array(count);
  const mid = new Float32Array(count * 3);
  // Lists still to be split: 12 numbers (box, box of the centres) and 5 whole ones (from, to, parent, slot, level).
  const DEEP = 256;
  const jobF = new Float32Array(DEEP * 12);
  const jobI = new Int32Array(DEEP * 5);
  const empty = (f: Float32Array, o: number) => {
    for (let k = 0; k < 12; k += 6) {
      f[o + k] = f[o + k + 1] = f[o + k + 2] = Infinity;
      f[o + k + 3] = f[o + k + 4] = f[o + k + 5] = -Infinity;
    }
  };
  /** Grows a box and its box of centres by one item. */
  const grow = (f: Float32Array, o: number, t: number) => {
    const s = t * 6;
    const m = t * 3;
    for (let k = 0; k < 3; k++) {
      if (boxes[s + k] < f[o + k]) f[o + k] = boxes[s + k];
      if (boxes[s + 3 + k] > f[o + 3 + k]) f[o + 3 + k] = boxes[s + 3 + k];
      if (mid[m + k] < f[o + 6 + k]) f[o + 6 + k] = mid[m + k];
      if (mid[m + k] > f[o + 9 + k]) f[o + 9 + k] = mid[m + k];
    }
  };
  empty(jobF, 0);
  for (let i = 0; i < count; i++) {
    order[i] = i;
    for (let k = 0; k < 3; k++) mid[i * 3 + k] = (boxes[i * 6 + k] + boxes[i * 6 + 3 + k]) * 0.5;
    grow(jobF, 0, i);
  }
  const min: [number, number, number] = [jobF[0], jobF[1], jobF[2]];
  const max: [number, number, number] = [jobF[3], jobF[4], jobF[5]];
  const words = new ArrayBuffer(Math.max(1, count) * NODE_WORDS * 4);
  const u = new Uint32Array(words);
  const f = new Float32Array(words);
  let used = 0;
  let depth = 0;
  let root = leafRef(0, Math.max(1, count));

  const binBox = new Float32Array(BINS * 6);
  const binCount = new Uint32Array(BINS);
  const right = new Float64Array(BINS);
  const side = new Float32Array(24);
  const run = new Float32Array(6);
  /** Adds bin b to the running box and returns half its area. */
  const take = (b: number) => {
    const o = b * 6;
    if (binBox[o] < run[0]) run[0] = binBox[o];
    if (binBox[o + 1] < run[1]) run[1] = binBox[o + 1];
    if (binBox[o + 2] < run[2]) run[2] = binBox[o + 2];
    if (binBox[o + 3] > run[3]) run[3] = binBox[o + 3];
    if (binBox[o + 4] > run[4]) run[4] = binBox[o + 4];
    if (binBox[o + 5] > run[5]) run[5] = binBox[o + 5];
    const x = run[3] - run[0];
    const y = run[4] - run[1];
    const z = run[5] - run[2];
    return x < 0 ? 0 : x * y + y * z + z * x;
  };
  const clear = () => {
    run[0] = run[1] = run[2] = Infinity;
    run[3] = run[4] = run[5] = -Infinity;
  };

  jobI.set([0, count, -1, 0, 0]);
  let jobs = 1;
  while (jobs) {
    jobs--;
    const q = jobs * 12;
    const j = jobs * 5;
    const from = jobI[j];
    const to = jobI[j + 1];
    const parent = jobI[j + 2];
    const slot = jobI[j + 3];
    const level = jobI[j + 4];
    const n = to - from;
    if (level > depth) depth = level;
    let ref = -1;
    let bestAxis = -1;
    let bestBin = 0;
    let bestK = 0;
    let bestLo = 0;
    let best = Infinity;
    const bins = n > 64 ? BINS : n > 8 ? 8 : 4;
    // Slivers can make the best split peel off one item at a time; from here on lists are halved instead.
    const halve = level >= STEEP;
    if (halve && n > maxLeaf) {
      const w = [0, 1, 2].map((k) => jobF[q + 9 + k] - jobF[q + 6 + k]);
      const axis = w[0] >= w[1] && w[0] >= w[2] ? 0 : w[1] >= w[2] ? 1 : 2;
      order.subarray(from, to).sort((a, b) => mid[a * 3 + axis] - mid[b * 3 + axis]);
    } else if (n > 1) {
      for (let axis = 0; axis < 3; axis++) {
        const lo = jobF[q + 6 + axis];
        const span = jobF[q + 9 + axis] - lo;
        if (!(span > 1e-7)) continue;
        const k = (bins * 0.99999) / span;
        for (let b = 0; b < bins; b++) {
          const o = b * 6;
          binCount[b] = 0;
          binBox[o] = binBox[o + 1] = binBox[o + 2] = Infinity;
          binBox[o + 3] = binBox[o + 4] = binBox[o + 5] = -Infinity;
        }
        for (let i = from; i < to; i++) {
          const t = order[i];
          const b = ((mid[t * 3 + axis] - lo) * k) | 0;
          binCount[b]++;
          const o = b * 6;
          const s = t * 6;
          if (boxes[s] < binBox[o]) binBox[o] = boxes[s];
          if (boxes[s + 1] < binBox[o + 1]) binBox[o + 1] = boxes[s + 1];
          if (boxes[s + 2] < binBox[o + 2]) binBox[o + 2] = boxes[s + 2];
          if (boxes[s + 3] > binBox[o + 3]) binBox[o + 3] = boxes[s + 3];
          if (boxes[s + 4] > binBox[o + 4]) binBox[o + 4] = boxes[s + 4];
          if (boxes[s + 5] > binBox[o + 5]) binBox[o + 5] = boxes[s + 5];
        }
        clear();
        let c = 0;
        for (let b = bins - 1; b > 0; b--) {
          const a = take(b);
          c += binCount[b];
          right[b] = a * c;
        }
        clear();
        c = 0;
        for (let b = 0; b < bins - 1; b++) {
          const a = take(b);
          c += binCount[b];
          if (!c || c === n) continue;
          const cost = a * c + right[b + 1];
          if (cost < best) {
            best = cost;
            bestAxis = axis;
            bestBin = b;
            bestK = k;
            bestLo = lo;
          }
        }
      }
    }
    if (n <= maxLeaf) {
      const x = jobF[q + 3] - jobF[q];
      const y = jobF[q + 4] - jobF[q + 1];
      const z = jobF[q + 5] - jobF[q + 2];
      // One box test costs about as much as one triangle test.
      if (n <= 1 || bestAxis < 0 || best >= (x * y + y * z + z * x) * (n - 1)) ref = leafRef(from, Math.max(1, n));
    }
    if (ref < 0) {
      empty(side, 0);
      empty(side, 12);
      let cut = from;
      if (bestAxis < 0) {
        // All centres in one spot, or deep down already: halve the list.
        cut = from + (n >> 1);
        for (let i = from; i < to; i++) grow(side, i < cut ? 0 : 12, order[i]);
      } else {
        let end = to - 1;
        while (cut <= end) {
          const t = order[cut];
          if ((((mid[t * 3 + bestAxis] - bestLo) * bestK) | 0) <= bestBin) {
            grow(side, 0, t);
            cut++;
          } else {
            grow(side, 12, t);
            order[cut] = order[end];
            order[end--] = t;
          }
        }
      }
      ref = used++;
      const o = ref * NODE_WORDS;
      for (let k = 0; k < 3; k++) {
        f[o + k] = side[k];
        f[o + 4 + k] = side[3 + k];
        f[o + 8 + k] = side[12 + k];
        f[o + 12 + k] = side[15 + k];
      }
      if (jobs + 2 > DEEP) throw new Error("the tree grew too deep");
      for (let h = 1; h >= 0; h--) {
        const at = jobs * 12;
        for (let k = 0; k < 12; k++) jobF[at + k] = side[h * 12 + k];
        const w = jobs * 5;
        jobI[w] = h ? cut : from;
        jobI[w + 1] = h ? to : cut;
        jobI[w + 2] = ref;
        jobI[w + 3] = h;
        jobI[w + 4] = level + 1;
        jobs++;
      }
    }
    if (parent < 0) root = ref;
    else u[parent * NODE_WORDS + (slot ? 7 : 3)] = ref;
  }
  return { nodes: u.slice(0, used * NODE_WORDS), count: used, order, root, depth, min, max };
}

/** Moves a tree's references: nodes by `node`, leaf slots by `item`. For joining several trees in one buffer. */
export function shiftRef(ref: number, node: number, item: number): number {
  return ref >= LEAF ? (((ref & 0xf0000000) >>> 0) + (ref & 0x0fffffff) + item) >>> 0 : ref + node;
}

/** The nearest hit of a ray on plain triangles, on the CPU: the same walk the shader does. For tests. */
export function traceHost(bvh: Bvh, corners: Float32Array, o: ArrayLike<number>, d: ArrayLike<number>, tMax = Infinity): { t: number; tri: number; back: boolean } | null {
  const f = new Float32Array(bvh.nodes.buffer, bvh.nodes.byteOffset, bvh.nodes.length);
  const inv = [1 / (d[0] || 1e-12), 1 / (d[1] || 1e-12), 1 / (d[2] || 1e-12)];
  let best = tMax;
  let hit: { t: number; tri: number; back: boolean } | null = null;
  const box = (at: number) => {
    let a = 1e-4;
    let b = best;
    for (let k = 0; k < 3; k++) {
      const x = (f[at + k] - o[k]) * inv[k];
      const y = (f[at + 4 + k] - o[k]) * inv[k];
      a = Math.max(a, Math.min(x, y));
      b = Math.min(b, Math.max(x, y));
    }
    return a <= b;
  };
  const stack = [bvh.root];
  while (stack.length) {
    const ref = stack.pop()!;
    if (ref >= LEAF) {
      const first = ref & 0x0fffffff;
      const n = ((ref >>> 28) & 7) + 1;
      for (let i = first; i < first + n; i++) {
        const tri = bvh.order[i];
        const h = hitTriangle(corners, tri * 9, o, d);
        if (h && h.t < best) {
          best = h.t;
          hit = { t: h.t, tri, back: h.back };
        }
      }
      continue;
    }
    const at = ref * NODE_WORDS;
    if (box(at)) stack.push(bvh.nodes[at + 3]);
    if (box(at + 8)) stack.push(bvh.nodes[at + 7]);
  }
  return hit;
}

export function hitTriangle(c: Float32Array, i: number, o: ArrayLike<number>, d: ArrayLike<number>): { t: number; back: boolean } | null {
  const e1 = [c[i + 3] - c[i], c[i + 4] - c[i + 1], c[i + 5] - c[i + 2]];
  const e2 = [c[i + 6] - c[i], c[i + 7] - c[i + 1], c[i + 8] - c[i + 2]];
  const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
  const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
  if (Math.abs(det) < 1e-14) return null;
  const s = [o[0] - c[i], o[1] - c[i + 1], o[2] - c[i + 2]];
  const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
  if (u < 0 || u > 1) return null;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
  const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
  if (v < 0 || u + v > 1) return null;
  const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
  return t > 1e-4 ? { t, back: det < 0 } : null;
}
