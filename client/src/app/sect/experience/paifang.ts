import { type BufferGeometry, Mesh, type Object3D } from "three";
import { footMaterial } from "./footgate";
import { cutJoinery, currentSpan } from "./joinery-cuts";
import { archiveGate, archiveLamp, paifangFrame, paifangTiles } from "./paifang-geometry";

// Ordered source ranges of the three-bay paifang at the head of the
// stairs. The calligraphy, carved frame and plaque are three separate
// ranges within those charts, deliberately outside every cut below.
const measured = [
  [38003,80031,0,29805,3190726412],
  [16320,44823,0,11595,3594051324],
  [15031,39357,0,39357,1551095993],
  [14836,36897,0,36897,4197606392],
  [16756,46167,0,44835,3106134529],
  [5871,14877,0,10674,1376308236],
  [14479,33624,1326,2394,456561430],
  [15269,37464,11256,36342,2564133956],
  [15796,37497,3318,27612,1548538611],
  [33320,64719,6315,30855,2001745785],
] as const;

interface Part {
  g: BufferGeometry;
  first: number;
  last: number;
  fingerprint: number;
}

function matches({g,first,last,fingerprint}: Part) {
  const p = g.attributes.position, ix = g.index!.array;
  if (!("isInterleavedBufferAttribute" in p) || p.offset || p.data.stride!==4 ||
      !p.normalized || !(p.array instanceof Int16Array)) return false;
  let h = 0x811c9dc5;
  for (let i=first; i<last; i++) {
    const v = ix[i];
    h = Math.imul(h^v,0x1000193);
    h = Math.imul(h^p.array[4*v],0x1000193);
    h = Math.imul(h^p.array[4*v+1],0x1000193);
    h = Math.imul(h^p.array[4*v+2],0x1000193);
  }
  return (h>>>0)===fingerprint;
}

/** Prepare alongside the tower, committing the changes to its approach
 * only when all the stone, timber and tiled roofs have been built. */
export function* preparePaifang(root: Object3D, low: boolean) {
  const pending = new Map<number,Part>();
  root.traverse(m=>{
    if (!(m instanceof Mesh)) return;
    const g: BufferGeometry = m.geometry;
    const row = measured.find(([n])=>n===g.attributes.position?.count);
    if (!row) return;
    const [n,total,start,end,fingerprint] = row;
    const span = currentSpan(g,total,start,end);
    if (span) pending.set(n,{g,...span,fingerprint});
  });
  if (pending.size!==measured.length) return;
  for (const part of pending.values()) {
    if (!matches(part)) return;
    yield;
  }
  const frame = yield* paifangFrame(low);
  yield;
  const tiles = yield* paifangTiles(low);
  return ()=>{
    const {x,y,z,yaw} = archiveGate;
    const mat = footMaterial(low,"library",{yaw,lamp:archiveLamp});
    for (const {g,first,last} of pending.values()) cutJoinery(g,first,last);
    for (const g of [frame,tiles]) {
      const mesh = new Mesh(g,mat);
      mesh.name = g===frame ? "library.paifang":"library.eaves";
      mesh.position.set(x,y,z);
      mesh.rotation.y = yaw;
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
    }
  };
}