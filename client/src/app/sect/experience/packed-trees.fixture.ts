import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshoptDecoder } from "meshoptimizer";
import type { InstancedMesh, Mesh, Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// Keep the real instancing and attribute layout. Ignore the photographs
// and light textures in this headless copy of the scene.
export async function packedTrees(filename: string) {
  const bytes = gunzipSync(readFileSync(filename));
  const length = bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString("utf8",20,20+length));
  doc.materials = doc.materials.map(({name,extras}:{name:string;extras:unknown})=>({name,extras}));
  delete doc.textures;
  delete doc.images;
  bytes.write(JSON.stringify(doc).padEnd(length),20,length);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const root = (await loader.parseAsync(new Uint8Array(bytes).buffer,"")).scene;
  root.updateMatrixWorld(true);
  return root;
}

export function count(root: Object3D) {
  let instances = 0, triangles = 0;
  root.traverse(o=>{
    const m = o as InstancedMesh;
    if (!m.isMesh) return;
    if (m.isInstancedMesh) instances += m.count;
    triangles += (m.geometry.index?.count ?? 0)/3*(m.isInstancedMesh ? m.count : 1);
  });
  return {instances,triangles};
}

// Hash the surviving triangles by all three attributes in draw order.
// This catches shifted UVs and a cut leaking across a neighbouring plant,
// even if the total vertex and triangle counts still match.
export function digest(mesh: Mesh, gaps: number[][] = []) {
  const {index,attributes:{position,uv,uv1}} = mesh.geometry;
  const ix = index!.array;
  const buffer = new Float32Array(ix.length*7);
  let at = 0, gap = 0;
  for (let i=0; i<ix.length; ++i) {
    if (gap<gaps.length && i===gaps[gap][0]) {
      i += gaps[gap++][1]-1;
      continue;
    }
    const j = ix[i];
    buffer[at++] = position.getX(j);
    buffer[at++] = position.getY(j);
    buffer[at++] = position.getZ(j);
    buffer[at++] = uv.getX(j);
    buffer[at++] = uv.getY(j);
    buffer[at++] = uv1.getX(j);
    buffer[at++] = uv1.getY(j);
  }
  return createHash("sha256").update(buffer.subarray(0,at)).digest("hex");
}
