import { type BufferGeometry, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { currentSpan, cutJoinery } from "./joinery-cuts";
import { studyMaterial } from "./scripture-glaze";
import { centre, yaw } from "./scripture-plan";
import { studyGeometry } from "./scripture-study";

// The first three base-colour primitives share their streams with
// the idle spiral. Their ranges are measured AFTER that cut. The
// rest are in export order. Keep both stone aprons, the stairs, all
// sixteen carved feet, their bronze shoes and the approach plaque.
const spans = [
  [21024,2949,6,351,4168277378],
  [21024,2949,438,2010,559151929],
  [25161,30798,27,5079,3475357815],
  [25161,30798,5349,16785,2237060403],
  [25161,30798,17169,30138,3516087528],
  [26470,33912,21,6093,1346619173],
  [26470,33912,6363,21114,298084580],
  [26470,33912,21411,33252,1167615091],
  [16969,54768,0,39777,1059746663],
  [16436,62988,0,62988,1282217245],
  [14479,33624,29538,33516,642587409],
  [14992,37611,3144,32532,2725726943],
  [15028,37428,3276,31872,4066079588],
] as const;

function matches(g: BufferGeometry, first: number, last: number, fingerprint: number) {
  const p = g.attributes.position, ix = g.index!.array;
  if (!("isInterleavedBufferAttribute" in p) || p.offset || p.data.stride!==4 ||
      !p.normalized || !(p.array instanceof Int16Array)) return false;
  let h = 0x811c9dc5;
  for (let j=first; j<last; ++j) {
    const i = ix[j];
    h = Math.imul(h^i,0x1000193);
    h = Math.imul(h^p.array[4*i],0x1000193);
    h = Math.imul(h^p.array[4*i+1],0x1000193);
    h = Math.imul(h^p.array[4*i+2],0x1000193);
  }
  return (h>>>0)===fingerprint;
}

/** Stage both structures before touching the packed stream. A missing
 * chart or changed export keeps both original pavilions. */
export function* prepareCourtyard(root: Object3D, low: boolean) {
  const nodes = new Map<number,Mesh>();
  root.traverse(m=>{
    if (!(m instanceof Mesh) || m.name.endsWith(".idle")) return;
    const n = m.geometry.attributes.position?.count;
    if (spans.some(([v])=>v===n)) nodes.set(n,m);
  });
  const cuts: {mesh:Mesh;first:number;last:number}[] = [];
  for (const [n,count,a,b,hash] of spans) {
    const mesh = nodes.get(n);
    if (!mesh) return;
    const g = mesh.geometry;
    const span = n===21024 || n===25161 || n===26470
      ? (g.index?.count===count ? {first:a,last:b}:undefined)
      : currentSpan(g,count,a,b);
    if (!span || !matches(g,span.first,span.last,hash)) return;
    cuts.push({mesh,...span});
    yield;
  }
  const geometry = yield* studyGeometry(low);
  return ()=>{
    const mat = studyMaterial(low);
    // Descending slices, including the metal range shared with the
    // paifang. Its lower offsets remain valid when installed later.
    for (const {mesh,first,last} of cuts.reverse()) {
      cutJoinery(mesh.geometry,first,last);
      if (!mesh.geometry.index!.count) {
        mesh.visible = false;
        // liveCasters checks the material even when the node is hidden.
        // The original tile material is shared by the other charts.
        mesh.material = new MeshBasicMaterial({visible:false});
      }
    }
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // Share the prototype while keeping independent frustum bounds.
    // Horizontal scales follow the measured column circles, 2.8 / 3 m.
    for (const [x,z,direction,scale,rise] of [[-24.5,-2.5,1,1,1],[22.5,18,-1,3/2.8,1.044]]) {
      const m = new Mesh(geometry,mat);
      m.name = direction>0 ? "library.study.west":"library.study.east";
      m.position.set(centre.x+c*x+s*z,centre.y+.855*(rise-1),centre.z-s*x+c*z);
      m.rotation.y = yaw+direction*Math.PI*.5;
      m.scale.set(scale,rise,scale);
      m.updateMatrix();
      m.matrixAutoUpdate = false;
      root.add(m);
    }
  };
}
