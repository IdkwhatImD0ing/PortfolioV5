import { Vector3 } from "three";

// Recover the two banks of each molten stream. A downhill boundary
// edge belongs to one side, an uphill edge to the other. On the level
// surface inside the vent the banks vanish and the rock stays hot.
export function banksOf(mesh) {
  const { position } = mesh.geometry.attributes;
  const index = mesh.geometry.index.array;
  const nodes = [], attached = [], lookup = new Map();
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    const key = point.toArray().join();
    if (!lookup.has(key)) {
      lookup.set(key, nodes.length);
      nodes.push({ p: point.clone(), links: new Map(), weight: 0, drive: 0, u: 0 });
    }
    attached.push(lookup.get(key));
  }

  // Each interior edge occurs twice, with opposite winding. Work on
  // welded positions so the atlas seams don't create false banks.
  const edges = new Map();
  for (let j = 0; j < index.length; j += 3) {
    for (let k = 0; k < 3; k++) {
      const a = attached[index[j+k]], b = attached[index[j+(k+1)%3]];
      const key = Math.min(a,b) * nodes.length + Math.max(a,b);
      if (edges.has(key)) edges.delete(key);
      else edges.set(key, [a,b]);
      const w = 1 / Math.max(.25, nodes[a].p.distanceTo(nodes[b].p));
      nodes[a].links.set(b, w);
      nodes[b].links.set(a, w);
    }
  }
  for (const [a,b] of edges.values()) {
    const A = nodes[a], B = nodes[b];
    const slope = (B.p.y - A.p.y) / Math.max(A.p.distanceTo(B.p), .01);
    for (const q of [A,B]) {
      q.drive += slope;
      q.weight += Math.max(.16, Math.abs(slope));
    }
  }

  // A weighted harmonic extension keeps the centre line continuous
  // at a bend and allows two hot cores where a current forks.
  for (const q of nodes) q.u = q.weight > 0 ? q.drive / q.weight : 0;
  for (let j = 0; j < 24; j++) for (const q of nodes) {
    let sum = q.drive * 12, weight = q.weight * 12;
    for (const [i,d] of q.links) {
      sum += nodes[i].u * d;
      weight += d;
    }
    q.u = weight > 0 ? sum / weight : 0;
  }
  return Buffer.from(attached.map(i => Math.round((1 + nodes[i].u) * 127.5)));
}
