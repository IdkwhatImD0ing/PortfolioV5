import {
  Box3, BufferAttribute, type BufferGeometry, Matrix3, Mesh, type Object3D, Sphere, Vector3,
} from "three";
import { type Pigment, type Ring, Workshop } from "./footgate-shop";
import { paperMaterial } from "./scripture-paper";
import { bronze, gilt, jade, patina, walnut } from "./scripture-plan";
import { scrollFrame, type ScrollPlane } from "./scripture-shadow";

// Ordered index ranges of the closed scrolls and books AFTER the
// spiral has been cut. The loose pages, their inscription and their
// rollers are the only parts replaced. A different pack stays intact.
type Span = [number,number];
type Chart = [vertices:number,indices:number,key:number,...keep:Span[]];
const charts: Chart[] = [
  [25775,18588,2111465871,[0,876]],
  [19999,61260,4270415917,[0,171]],
  [20012,60438,2953712948,[0,273],[32262,33108],[59580,60438]],
  [20013,61371,3242776434],
  [20214,61443,1494048307,[10944,11814]],
  [20046,61437,2142038702,[0,2055]],
  [19919,61200,52535857,[0,177]],
  [21024,55581,357995863],
  [20168,61413,3008303743,[0,1044],[23262,25014]],
  [25161,32670,3343531867],
  [19733,60291,4022565309,[0,888]],
  [26470,32961,3438367782,[0,876],[32637,32961]],
  [20233,57243,3790330958,[0,372]],
  [19530,20670,2555117404],
  [3696,10080,2873539622,[576,864],[2016,2304],[2880,3168],[4320,4608],
    [5184,5472],[6624,6912],[7488,7776],[8928,9216],[9792,10080]],
  [232464,693894,1535487111],
];

function* verify(g: BufferGeometry, count: number, key: number) {
  const p = g.attributes.position;
  if (g.index?.count!==count || !("isInterleavedBufferAttribute" in p) || p.offset ||
      p.data.stride!==4 || !p.normalized || !(p.array instanceof Int16Array)) return false;
  const ix = g.index.array;
  let hash = 0x811c9dc5;
  for (let j=0; j<count; j+=49152) {
    const end = Math.min(count,j+49152);
    for (let i=j; i<end; ++i) {
      const v = ix[i];
      hash = Math.imul(hash^v,0x1000193);
      hash = Math.imul(hash^p.array[v*4],0x1000193);
      hash = Math.imul(hash^p.array[v*4+1],0x1000193);
      hash = Math.imul(hash^p.array[v*4+2],0x1000193);
    }
    yield;
  }
  return (hash>>>0)===key;
}

// Measured depth at 23.75 cm intervals across each of the three
// distinctive bends in the original handscrolls. Rollers at ±1.9 m.
const curves = [
  [.081,.036,-.007,-.037,-.05,-.041,-.013,.03,.08,.129,.167,.188,.189,.169,.134,.088,.037],
  [.059,.1,.097,.074,.034,-.016,-.069,-.114,-.145,-.157,-.148,-.12,-.079,-.034,.006,.031,.038],
  [.075,.06,.024,-.023,-.072,-.114,-.142,-.151,-.138,-.107,-.063,-.015,.029,.061,.074,.066,.037],
];

function page(w: Workshop, variant: number) {
  const z = curves[variant], rows = w.low ? 2:4;
  const silk: Pigment = [181,131,72,5+variant];
  let last = 0;
  for (let j=0; j<=rows; j++) {
    const v = 2*j/rows-1;
    for (let i=0; i<17; i++) {
      const x = (i-8)*.2375;
      const left = Math.max(0,i-1), right = Math.min(16,i+1);
      const slope = (z[right]-z[left])/((right-left)*.2375);
      const curl = .0092*Math.cos(i*1.466+variant);
      const id = w.point(x,v*.721,z[i]+curl*v*v,-slope,-2*v*curl/.721,1,
        silk,1,x,v*.721);
      if (i && j) w.quad(last-17,last-16,id,id-1);
      last = id;
    }
  }
  for (const side of [-1,1]) {
    const x = side*1.9, r = side<0 ? .134:.073;
    const n = w.low ? 9:15;
    w.turn(x,0,0,[[r,-.762,.51],[r,-.625],[r,.625],[r,.762,.51]],n,walnut);
    for (const d of [-1,1]) {
      function cap(rings: Ring[], pigment: Pigment) {
        if (d<0) {
          rings.reverse();
          for (const ring of rings) ring[1]*=-1;
        }
        w.turn(x,0,0,rings,n,pigment);
      }
      cap([[r,.677],[r+.012,.69],[r+.012,.744],[r,.765]],bronze);
      cap([[r+.012,.707],[r+.018,.716],[r+.012,.728]],gilt);
      cap([[r,.745,.64],[r+.021,.77],[r+.019,.839],[r,.892],[r*.68,.91],[0,.905]],jade);
      cap([[r*.46,.9],[r*.38,.916],[0,.919]],patina);
    }
  }
}

/** The existing glyph mesh is already a member of the idle group.
 * Fit the whole batch in that mesh's local frame. Its motion, bounds
 * updates and exclusion from the static shadow pass remain automatic. */
function* pages(glyphs: Mesh, planes: ScrollPlane[], low: boolean) {
  const w = new Workshop(low,low ? 11300:18900,low ? 19500:34300);
  for (let k=0; k<planes.length; ++k) {
    page(w,k%3);
    yield;
  }
  const g = w.finish();
  const {position,normal} = g.attributes;
  const stride = position.count/planes.length;
  const inverse = glyphs.matrixWorld.clone().invert(), normalMatrix = new Matrix3();
  const p = new Vector3(), box = new Box3();
  for (let i=0; i<planes.length; ++i) {
    const frame = scrollFrame(planes[i]).premultiply(inverse);
    normalMatrix.getNormalMatrix(frame);
    for (let j=i*stride; j<(i+1)*stride; ++j) {
      p.fromBufferAttribute(position,j).applyMatrix4(frame);
      position.setXYZ(j,p.x,p.y,p.z);
      box.expandByPoint(p);
      p.fromBufferAttribute(normal,j).applyNormalMatrix(normalMatrix);
      normal.setXYZ(j,p.x,p.y,p.z);
    }
    yield;
  }
  g.boundingBox = box;
  g.boundingSphere = box.getBoundingSphere(new Sphere());
  return g;
}

function keepVolumes(mesh: Mesh, spans: Span[]) {
  const g = mesh.geometry, ix = g.index!.array;
  const indices = new Uint16Array(spans.reduce((n,[a,b])=>n+b-a,0));
  let at = 0;
  for (const [a,b] of spans) {
    indices.set(ix.subarray(a,b),at);
    at += b-a;
  }
  const v = new Vector3(), box = new Box3();
  for (const i of indices) box.expandByPoint(v.fromBufferAttribute(g.attributes.position,i));
  const sphere = box.getBoundingSphere(new Sphere());
  const index = new BufferAttribute(indices,1);
  return ()=>{
    g.setIndex(index);
    g.boundingBox = box;
    g.boundingSphere = sphere;
    if (!indices.length) mesh.visible = false;
  };
}

export function* prepareRolls(root: Object3D, planes: ScrollPlane[], low: boolean) {
  if (planes.length!==13) return;
  const pending = new Map<number,Mesh>();
  root.traverse(m=>{
    if (m instanceof Mesh && m.name.endsWith(".idle")) pending.set(m.geometry.attributes.position.count,m);
  });
  const keep: (()=>void)[] = [];
  for (const [vertices,count,key,...spans] of charts) {
    const m = pending.get(vertices);
    if (!m || !(yield* verify(m.geometry,count,key))) return;
    if (vertices!==232464) keep.push(keepVolumes(m,spans));
  }
  const glyphs = pending.get(232464)!;
  const geometry = yield* pages(glyphs,planes,low);
  return ()=>{
    const mat = paperMaterial(low);
    for (const install of keep) install();
    glyphs.geometry = geometry;
    glyphs.material = mat;
  };
}
