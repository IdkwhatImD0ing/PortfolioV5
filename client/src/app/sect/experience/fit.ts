import { BufferAttribute, type Mesh, type Object3D } from "three";

export type Fit = { name: string; count: number; hash: number; ranges: number[] };

/**
 * Build every replacement index before touching any source surfaces.
 * The hashes are taken before any browser edits, at meshopt decode.
 * Refuse a repeated name, stale pack, partial load or a bad boundary.
 */
export function prepareFit(root: Object3D, cuts: Fit[], accepts: (name: string) => boolean) {
  const names = new Set<string>();
  const edits: (()=>void)[]=[];
  for (const {name,count,hash,ranges} of cuts) {
    const mesh=root.getObjectByName(name) as Mesh | undefined;
    if (!mesh?.isMesh || !accepts(name) || names.has(name) || !Array.isArray(ranges) || !ranges.length || ranges.length%2) return false;
    names.add(name);
    const original=mesh.geometry.index;
    if (!original || original.count!==count) return false;
    const src=original.array;
    let check=2166136261;
    for (let i=0;i<src.length;i++) check=Math.imul(check^src[i],16777619);
    if (check!==hash) return false;
    let keep=0, edge=0;
    for (let j=0;j<ranges.length;j+=2) {
      const a=ranges[j], b=ranges[j+1];
      if (!Number.isInteger(a) || !Number.isInteger(b) || a%3 || b%3 || a<edge || b<=a || b>count) return false;
      keep+=a-edge;
      edge=b;
    }
    keep+=count-edge;
    if (!keep) {
      edits.push(()=>{ mesh.visible=false; mesh.geometry.setDrawRange(0,0); });
      continue;
    }
    const index=src instanceof Uint32Array ? new Uint32Array(keep) : new Uint16Array(keep);
    let i=0;
    edge=0;
    for (let j=0;j<ranges.length;j+=2) {
      index.set(src.subarray(edge,ranges[j]),i);
      i+=ranges[j]-edge;
      edge=ranges[j+1];
    }
    index.set(src.subarray(edge),i);
    edits.push(()=>mesh.geometry.setIndex(new BufferAttribute(index,1)));
  }
  return () => { for (const edit of edits) edit(); };
}
