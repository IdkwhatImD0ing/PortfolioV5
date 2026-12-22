import { BufferAttribute, Vector3, type Object3D } from "three";
import type { CausewayBackdrop } from "./causeway-rims";
import { mirrorColumns, mirrorFace, mirrorLedge, mirrorRows } from "./gate-slopes-mirror-light";

/** The gate looks past the bridge to the foundation of Mirror Lake. Its
 * old proxy has the topmost outcrops but omits the entire cliff below.
 * Append the distant face to that same proxy before scene preparation.
 * Visibility, reflections and unloading follow the existing crest. */
export function* mirrorSkirt(root: Object3D, { rev,proxies }: CausewayBackdrop) {
  if (rev?.["backdrop.glb.gz"]!=="b9cf5644c6db8fb6" || rev["mirror.glb.gz"]!=="0824c1bcdb5dea2e" ||
      rev["low/mirror.glb.gz"]!=="ec48abc02476a314" ||
      (typeof window!=="undefined" && /[?&]mirrorSkirt=0\b/.test(window.location?.search ?? ""))) return;
  const crest = proxies.get("mirror")?.find(m => m.name==="sect.causeway.crest");
  if (!crest || crest.parent!==root || crest.userData.proxyOf!=="mirror") return;
  const g = crest.geometry;
  const p = g.attributes.position, c = g.attributes.color, ix = g.index;
  if (!g.boundingSphere || p?.count!==2892 || p.itemSize!==3 || c?.count!==p.count || c.itemSize!==4 ||
      ix?.count!==14976 || !(p.array instanceof Float32Array) || !(c.array instanceof Float32Array) ||
      !(ix.array instanceof Uint16Array)) return;
  yield;

  const raw = atob(mirrorFace), block = atob(mirrorLedge);
  const rows = mirrorRows, grid = mirrorColumns*rows, count = raw.length/7;
  const ledges = (count-grid)/55;
  const n = p.count+count, length = ix.count+(mirrorColumns-1)*(rows-1)*6+ledges*block.length;
  // fracture() reserves for the maximum number of splits, then returns
  // prefix views. Use only its unwritten tail. No prefix is modified or
  // new view published while a frame or cancellation can intervene.
  if (p.array.byteOffset || c.array.byteOffset || ix.array.byteOffset ||
      p.array.buffer.byteLength<n*12 || c.array.buffer.byteLength<n*16 || ix.array.buffer.byteLength<length*2) return;
  const position = new Float32Array(p.array.buffer,0,n*3);
  const color = new Float32Array(c.array.buffer,0,n*4);
  const index = new Uint16Array(ix.array.buffer,0,length);
  const bounds = g.boundingSphere.clone(), point = new Vector3();
  let k = ix.count;
  for (let j=0; j<count; j++) {
    const a = p.count+j, b = 7*j;
    const v = raw.charCodeAt(b) | raw.charCodeAt(b+1)<<8 | raw.charCodeAt(b+2)<<16 | raw.charCodeAt(b+3)<<24;
    point.set((v&2047)/16-180, ((v>>>11)&1023)/16+12, (v>>>21)/16-192);
    point.toArray(position,a*3);
    bounds.expandByPoint(point);
    for (let i=0; i<3; i++) color[4*a+i] = raw.charCodeAt(b+i+4)/255;
    color[4*a+3] = 1;
    if (j<rows || j>=grid || j%rows===0) continue;
    index[k++] = a-rows-1;
    index[k++] = a-1;
    index[k++] = a;
    index[k++] = a-rows-1;
    index[k++] = a;
    index[k++] = a-rows;
  }
  for (let j=0; j<ledges; j++) {
    const start = p.count+grid+j*55;
    for (let i=0; i<block.length; i++) index[k++] = start+block.charCodeAt(i);
  }
  return () => {
    g.setAttribute("position",new BufferAttribute(position,3));
    g.setAttribute("color",new BufferAttribute(color,4));
    g.setIndex(new BufferAttribute(index,1));
    g.boundingSphere = bounds;
    g.boundingBox = null;
  };
}
