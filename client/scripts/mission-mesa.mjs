/**
 * From client with Node 24+ and local LFS packs present, run
 * node scripts/mission-mesa.mjs [output.ts]
 * Default output is src/app/sect/experience/mission-mesa-light.ts.
 * One fixed geometry and light table serves both tiers and the proxy.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { MeshBVH } from "three-mesh-bvh";
import { cutBeds } from "../src/lib/sect/causeway-beds.ts";
import { MESA, mesaCut, seatLanding } from "../src/app/sect/experience/mission-mesa.ts";
import { disk, rev, vertexLight } from "./causeway-rays.mjs";

const packs = new URL("../public/sect/full/", import.meta.url);
const target = new URL("../src/app/sect/experience/mission-mesa-light.ts", import.meta.url);
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(({ json }) => {
  for (const mesh of json.meshes) for (const p of mesh.primitives) delete p.material;
  return { name: "mission-mesa" };
});

const geometry = seatLanding(cutBeds(MESA,true));
const rock = new BufferGeometry();
rock.setAttribute("position", new BufferAttribute(geometry.position,3));
rock.setIndex(new BufferAttribute(geometry.index,1));
const surface = new MeshBVH(rock, { indirect: true });

// 62 m of sky in all directions and 421 m along the west key. Include the
// actual suspended bridge in Arena and the north face in Mirror. Remove
// the faulty simplifications before measuring shadows. The breeze-driven
// trees and procedural instanced rock are outside this static solve.
const bounds = new Box3(new Vector3(-855,35,-550),new Vector3(-249,295,-210));
const points = [];
for (const i of geometry.index) {
  for (let k=0; k<3; k++) points.push(geometry.position[3*i+k]);
}
for (const area of ["backdrop","arena","mirror","mission"]) {
  const bytes = gunzipSync(readFileSync(new URL(area + ".glb.gz",packs)));
  const glb = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  const root = glb.scene;
  root.updateMatrixWorld(true);
  if (area === "mission" || area === "backdrop") {
    const cut = mesaCut(root,area === "mission" ? "mission" : "global",rev);
    if (!cut) throw Error("Remeasure the bridgehead on " + area);
    cut();
  }
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), face = new Box3();
  root.traverse(o => {
    if (!o.isMesh || o.name.startsWith("proxy") || !o.geometry.index) return;
    if (!new Box3().setFromObject(o).intersectsBox(bounds)) return;
    const ix = o.geometry.index.array, p = o.geometry.attributes.position;
    for (let i=0; i<ix.length; i+=3) {
      if (ix[i] === ix[i+1]) continue;
      a.fromBufferAttribute(p,ix[i]).applyMatrix4(o.matrixWorld);
      b.fromBufferAttribute(p,ix[i+1]).applyMatrix4(o.matrixWorld);
      c.fromBufferAttribute(p,ix[i+2]).applyMatrix4(o.matrixWorld);
      face.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
      if (face.intersectsBox(bounds)) points.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
    }
  });
}
const scene = new BufferGeometry();
scene.setAttribute("position", new BufferAttribute(new Float32Array(points),3));
const tree = new MeshBVH(scene);
console.log("Baking against", points.length/9, "triangles");
const light = vertexLight(geometry,tree,62,14,421);

// Measured planting pockets on the new ledges. Avoid placing a tree under
// the neighbouring floating peak or stealing the pavilion's skyline.
// Packed as in causeway-spires.mjs, after all the existing windswept trees.
const sites = [
  [-368.125,-453.5,7.7,true], [-373,-450,5.9,true],
  [-363.5,-456.5,4.6,false], [-374.5,-428.25,5.3,true],
  [-371.5,-428.875,3.7,false], [-355.5,-460.25,4.6,true],
  [-344.5,-454.5,3.2,false], [-358.5,-420.25,4.8,true],
];
const roots = Buffer.alloc(9 * sites.length);
for (const [i,[x,z,h,pine]] of sites.entries()) {
  const ray = new Ray(new Vector3(x,196,z),new Vector3(0,-1,0));
  const hit = surface.raycastFirst(ray,DoubleSide);
  const actual = tree.raycastFirst(ray,DoubleSide);
  if (!hit || Math.abs(hit.point.y - actual.point.y) > .001 || hit.face.normal.y < .58) {
    throw Error("Remeasure planting pocket " + i);
  }
  const y = Math.round(hit.point.y * 8);
  ray.origin.set(x,y / 8 + h * .69,z);
  let sun = 0;
  for (const dir of disk) {
    ray.direction.copy(dir);
    if (!tree.raycastFirst(ray,DoubleSide,.015,421)) sun++;
  }
  const at = 9*i;
  roots.writeInt16LE(x*8,at);
  roots.writeInt16LE(y,at+2);
  roots.writeInt16LE(z*8,at+4);
  roots[at+6] = 128;
  roots[at+7] = Math.round(h*10) + (pine ? 128 : 0);
  roots[at+8] = Math.round(255*sun/disk.length);
}
// The distant Low cliff can resolve a few broad joints, even without
// the full scan on the GPU. Fold one mip of its cavity field into the bake.
const scan = new URL("../fx/jointed-stone.webp",packs);
const grain = await sharp(fileURLToPath(scan)).resize(16,16).extractChannel(0).raw().toBuffer();
const source = [
  "// Generated by scripts/mission-mesa.mjs. Sky and sun visibility share one byte per vertex.",
  'export const mesaLight = "' + light + '";',
  'export const mesaRoots = "' + roots.toString("base64") + '";',
  'export const mesaGrain = "' + grain.toString("base64") + '";',
  "",
];
writeFileSync(process.argv[2] ?? target, source.join("\n"));
