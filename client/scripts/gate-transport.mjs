/**
 * Build a self-contained, metric diffuse scene for bake_gate_transport.py.
 * The master file is not required. Only triangles, reflectance, UVs and the
 * two light definitions belong in this packet. No live or lit colour atlases.
 *
 * Run with Node 24+ from the checkout. The output directory must be new or
 * a previous extraction of this same study, separate from the GLB pack.
 * Pass --fitted after the directory for the complete High gate. Its extra
 * numeric records carry the oriented samples and the 25 board charts.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync, gunzipSync } from "node:zlib";
import { Matrix3, Matrix4, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GATE_BAY_RETIRED, GATE_RIB_COUNT, gateSilkDaylight, gateSilkTransmission, getGateBayGeometry } from "../src/app/sect/experience/gate-bay-geometry.ts";
import { gateCollarMatrices, getGateCollarGeometry } from "../src/app/sect/experience/gate-collar-geometry.ts";
import { gatePostGeometry } from "../src/app/sect/experience/gate-post-geometry.ts";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const root = new URL("../public/sect/full/", import.meta.url);
const fitted = process.argv.includes("--fitted");
const out = resolve(process.argv[2] ?? fileURLToPath(new URL("../../blender/xianxia-sect/out/transport", import.meta.url)));
mkdirSync(out, { recursive: true });
const lights = JSON.parse(readFileSync(new URL("live/gate/index.json", root))).light;
const source = readFileSync(new URL("gate.glb.gz", root));
const blob = gunzipSync(source);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(({ json }) => {
  for (const mesh of json.meshes) for (const p of mesh.primitives) {
    // Suppress GLTFLoader's browser-only image decode. Preserve the owning
    // material before splitting multi-primitive hotspots into three objects.
    p.extras = { material: json.materials[p.material].name, source: mesh.name };
    delete p.material;
  }
  return { name: "gate-transport" };
});
const { scene } = await loader.parseAsync(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.length), "");
scene.updateMatrixWorld(true);

// Groups 0..2 are the receiving original atlas, other occluders with that
// same albedo, and the second atlas. 3 = vertex paint, 4 = silk, 5 = posts,
// 6 = the four-channel pigment plate without its specular mask.
const sets = [];
const mouldings = new Set();
const oriented = ["bay", "foot", "neck", "brackets", "corner", "screen", "lotus", "landscape", "posts"];
function append(g, transform, kind, role = "", chart = null) {
  const { position, color, uv, bay } = g.attributes;
  const fittedNormals = fitted && oriented.includes(role);
  const retired = !fitted && role === "craft";
  const ids = new Int32Array(position.count).fill(-1);
  const P = new Vector3(), pos = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; ++i) {
    P.fromBufferAttribute(position, i).applyMatrix4(transform);
    // Three X,Y,Z -> Blender X,-Z,Y. The shipped UV is top down.
    pos[i*3] = P.x;
    pos[i*3+1] = -P.z;
    pos[i*3+2] = P.y;
  }
  const attrib = new Float32Array(position.count * 5);
  const paint = new Uint8Array(position.count * 4);
  let vertices = 0;
  function map(i) {
    if (ids[i] >= 0) return ids[i];
    const k = vertices++;
    for (let z=0;z<3;z++) attrib[5*k+z] = pos[3*i+z];
    if (uv) {
      attrib[k*5+3] = uv.getX(i);
      attrib[k*5+4] = 1 - uv.getY(i);
    }
    if (color) {
      for (let j=0;j<3;j++) {
        const x = color.getComponent(i,j);
        // The rebuilt joinery has linear paint. Old craft pieces have only
        // a vertex bake, so use a dull wood/metal proxy for their reflectance.
        // Only the diffuse component contributes to this transport solve.
        // Use the same bare metal fraction as the two camera materials.
        const diffuse = fitted && bay?.getZ(i) === 1 ? (g.attributes.clay ? .47 : .58) : 1;
        paint[k*4+j] = Math.round(255 * (bay ? x * diffuse : Math.min(.62, .026 + .68*x)));
      }
    }
    paint[k*4+3] = 255;
    if (bay?.getZ(i) === 2) {
      // Emitted power travels separately from the three transmitted
      // components of incident sun. Each is for a single crossing.
      const u = bay.getX(i), v = bay.getY(i);
      if (fitted) {
        const transmittance = gateSilkDaylight(u,v);
        for (let j=0;j<3;j++) paint[k*4+j] = Math.round(255 * transmittance[j]);
      }
      paint[k*4+3] = Math.round(255 * gateSilkTransmission(u,v));
    } else if (bay?.getZ(i) === 4) {
      attrib[k*5+3] = bay.getX(i);
      attrib[k*5+4] = 1 - bay.getY(i);
    }
    return ids[i] = k;
  }
  const triangles = new Uint32Array(g.index.count);
  const materials = new Uint8Array(triangles.length/3);
  // gl_VertexID remains in the original order after the high-detail
  // bracket swap. Keep even the now-unused sleeve vertices in the bank.
  if (fitted && (fittedNormals || role === "stone")) {
    for (let i=0; i<position.count; i++) map(i);
  }
  let faces = 0;
  for (let i=0;i<g.index.count;i+=3) {
    if (retired && GATE_BAY_RETIRED.some(([,,a,b]) => i >= a && i < b)) continue;
    const a=g.index.getX(i), b=g.index.getX(i+1), c=g.index.getX(i+2);
    if (kind !== 0 && !bay) {
      // Keep a 90 m neighbourhood, including the approach steps and all
      // the stones the openings look out on. The distant landscape stays
      // in the original direct-sun visibility term in the browser.
      const x=(pos[a*3]+pos[b*3]+pos[c*3])/3, y=(pos[a*3+1]+pos[b*3+1]+pos[c*3+1])/3;
      const z=(pos[a*3+2]+pos[b*3+2]+pos[c*3+2])/3;
      if (Math.abs(x)>47 || Math.abs(y+12)>48 || z<23) continue;
    }
    triangles[faces*3]=map(a);
    triangles[faces*3+1]=map(b);
    triangles[faces*3+2]=map(c);
    const type = bay?.getZ(a);
    materials[faces++] = type === 2 ? 4 : type === 4 ? 6 : kind;
  }
  if (!faces) return;
  const header=Buffer.alloc(8);
  header.writeUInt32LE(vertices); header.writeUInt32LE(faces,4);
  const parts=[header,Buffer.from(attrib.buffer,0,vertices*20),Buffer.from(paint.buffer,0,vertices*4),
    Buffer.from(triangles.buffer,0,faces*12),Buffer.from(materials.buffer,0,faces)];
  if (fittedNormals) {
    const n = new Vector3(), m = new Matrix3().getNormalMatrix(transform);
    const dirs = new Int16Array(vertices*3);
    for(let i=0; i<vertices; i++) {
      n.fromBufferAttribute(g.attributes.normal,i).applyNormalMatrix(m);
      if (!(n.lengthSq()>.9999)) throw Error("Degenerate sample " + role + " " + i);
      dirs[3*i]=Math.round(32767*n.x);
      dirs[3*i+1]=Math.round(-32767*n.z);
      dirs[3*i+2]=Math.round(32767*n.y);
    }
    parts.push(Buffer.from(dirs.buffer));
  }
  if (chart) {
    if (role!=="bay" || !(chart.array instanceof Uint16Array) || chart.count!==vertices || chart.itemSize!==2 || !chart.normalized) throw Error("Invalid board atlas");
    parts.push(Buffer.from(chart.array.buffer,chart.array.byteOffset,4*vertices));
    // Millimetres above the face. Slightly raise samples along the wide
    // rails so their hidden ends don't blacken the whole exposed strip.
    const offsets = Buffer.alloc(vertices,1);
    for (const i of mouldings) offsets[i]=8;
    parts.push(offsets);
  }
  sets.push({ kind, role, vertices, faces, data:Buffer.concat(parts) });
}
const bay = getGateBayGeometry(false, fitted ? mouldings : undefined);
const extra = fitted ? await (await import("./gate-occluders.mjs")).gateOccluders(scene, bay) : [];
const panels = fitted ? await import("../src/app/sect/experience/gate-panel-chart.ts") : null;
scene.traverse(n=>{
  if (!n.isMesh || !n.visible) return;
  if (n.isInstancedMesh || !n.geometry.index) throw Error("Unexpected instancing in shipped gate");
  const { material, source } = n.geometry.userData;
  const kind = material === "baked.gate_A0" && source === "hotspot.gate" ? 0 :
    material.startsWith("baked.gate_A0") ? 1 : material.startsWith("baked.gate_A1") ? 2 : 3;
  const craft = material === "baked.craft.gate";
  if (craft && n.geometry.attributes.position.count !== 190084) throw Error("Check the replacement ranges against this revision");
  append(n.geometry,n.matrixWorld,kind,craft ? "craft" : "");
});
append(bay,new Matrix4(),3,"bay",panels?.gatePanelChart(bay));
for (const upper of [false,true]) {
  const collar = getGateCollarGeometry(upper);
  for (const transform of gateCollarMatrices(upper)) append(collar,transform,3,upper ? "neck" : "foot");
}
for (const {g,transform,role} of extra) append(g,transform,3,role);
append(gatePostGeometry(),new Matrix4(),5,"posts");
if (sets.filter(s=>s.kind===0).length !== 1) throw Error("Missing or split receiver");
for (const i of [0,1]) {
  // Blender reads the sRGB metadata on PNG. Keep the source top-to-bottom
  // orientation and unmodified texels, particularly the vermilion shafts.
  const file = fileURLToPath(new URL("live/gate/gate_A"+i+"_albedo.webp",root));
  await sharp(file).removeAlpha().png().toFile(resolve(out,"reflectance"+i+".png"));
}
const paintPlate = fileURLToPath(new URL("../fx/gate-beams.webp",root));
await sharp(paintPlate).removeAlpha().png().toFile(resolve(out,"reflectance2.png"));
const geometry = Buffer.concat(sets.map(s=>s.data));
const hash = b => createHash("sha256").update(b).digest("hex").slice(0,12);
writeFileSync(resolve(out,"scene.gz"),gzipSync(geometry));
const info = { version: 1, source:hash(source), revision:hash(geometry), ribs:GATE_RIB_COUNT,
  sets:sets.length, vertices:sets.reduce((n,s)=>n+s.vertices,0), faces:sets.reduce((n,s)=>n+s.faces,0),
  lights:{ sun:lights.sun, key:lights.key } };
if(fitted) Object.assign(info,{
  version:2, silkWeave:1, roles:sets.map(s=>s.role),
  panels:[panels.GATE_PANEL_WIDTH,panels.GATE_PANEL_HEIGHT], lifted:mouldings.size,
});
writeFileSync(resolve(out,"scene.json"), JSON.stringify(info,null,2)+"\n");
console.log(info);
