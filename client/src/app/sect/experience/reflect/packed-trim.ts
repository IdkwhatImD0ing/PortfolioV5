import {
  BufferAttribute, InterleavedBuffer, InterleavedBufferAttribute, type BufferGeometry, type TypedArray,
} from "three";

interface Span {
  vertex: number;
  vertices: number;
  index: number;
  indices: number;
}

/** One contiguous, disconnected group of plants in a quantized tree
 * batch. Prove both sides of the cut before committing. Keeping this
 * in the packed format avoids expanding the discarded trees at all. */
export function* planCut(g: BufferGeometry, span: Span) {
  const { index, attributes: { position: p, uv, uv1 } } = g;
  const { vertex: start, vertices, index: first, indices } = span;
  const end = start + vertices, last = first + indices;
  if (!index || !p || start < 0 || first < 0 || vertices < 1 || indices < 1 ||
      last > index.count || end > p.count || first % 3 || indices % 3 ||
      Object.keys(g.attributes).length !== 3 || g.groups.length || Object.keys(g.morphAttributes).length ||
      !("data" in p) || p.itemSize !== 3 || p.data.stride !== 4 || p.offset !== 0 ||
      uv?.count !== p.count || uv.itemSize !== 2 || "data" in uv ||
      uv1?.count !== p.count || uv1.itemSize !== 2 || "data" in uv1) return;

  const ids = index.array;
  const keep = p.count - vertices < 65535
    ? new Uint16Array(ids.length - indices) : new Uint32Array(ids.length - indices);
  for (let i = 0; i < ids.length; ++i) {
    const k = ids[i];
    if (k >= p.count || (i >= first && i < last) !== (k >= start && k < end)) return;
    if (i < first || i >= last) keep[i < first ? i : i - indices] = k < start ? k : k - vertices;
    if ((i & 8191) === 8191) yield;
  }
  const trim = (a: TypedArray, stride: number) => {
    const result = a.slice(vertices * stride);
    if (start) result.set(a.subarray(0, start * stride));
    return result;
  };
  const position = new InterleavedBufferAttribute(
    new InterleavedBuffer(trim(p.data.array, 4), 4), 3, 0, p.normalized,
  );
  const diffuse = new BufferAttribute(trim(uv.array, 2), 2, uv.normalized);
  const light = new BufferAttribute(trim(uv1.array, 2), 2, uv1.normalized);
  return () => {
    g.setIndex(new BufferAttribute(keep, 1));
    g.setAttribute("position", position);
    g.setAttribute("uv", diffuse);
    g.setAttribute("uv1", light);
    // The original bounds still contain everything left in this batch.
  };
}
