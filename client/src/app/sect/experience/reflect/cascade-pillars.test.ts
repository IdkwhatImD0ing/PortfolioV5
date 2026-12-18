import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshoptDecoder } from "meshoptimizer";
import { Mesh, MeshBasicMaterial, ShaderLib, Vector3, type WebGLRenderer } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import { cragUniforms } from "../crags";
import { prepareBakedMaterial, SECT_PULL } from "../materials";
import { shadeHollows } from "./abode-face";
import { cascadePillarTier, sculptCascadePillars } from "./cascade-pillars";

// Preserve the loader's quantisation, seam duplicates and world matrices.
// Images are unnecessary for checking clearance, topology and shader setup.
async function terrain(path: string) {
  const data = gunzipSync(readFileSync(path));
  const len = data.readUInt32LE(12);
  const json = JSON.parse(data.toString("utf8",20,len+20));
  json.materials = json.materials.map(({name}: {name: string}) => ({name}));
  delete json.images;
  delete json.textures;
  data.write(JSON.stringify(json).padEnd(len),20,len);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(new Uint8Array(data).buffer,"");
  const mat = new MeshBasicMaterial({ name: "baked.abode_A0.detail.rock" });
  const tiles: Mesh[] = [];
  scene.traverse(node => {
    const m = node as Mesh;
    if (!m.isMesh || Array.isArray(m.material) || m.material.name!==mat.name) return;
    m.material = mat;
    tiles.push(m);
  });
  scene.updateMatrixWorld(true);
  return { scene, tiles, mat };
}

describe.each([false,true])("the two Cave Abode shoulders, low=%s", low => {
  const path = "public/sect/full/" + (low ? "low/" : "") + "abode.glb.gz";
  it.skipIf(statSync(path).size < 1024)("preserves face orientation and clears both the spring and the roots", async () => {
    const {scene,tiles,mat} = await terrain(path);
    const old = tiles.map(m => m.geometry.attributes.position.clone());
    const x = tiles[0].position.x;
    tiles[0].position.x += .5;
    expect(Array.from(sculptCascadePillars(scene,low))).toHaveLength(0);
    expect(cascadePillarTier(scene)).toBeUndefined();
    tiles[0].position.x = x;
    expect(Array.from(sculptCascadePillars(scene,low)).length).toBeGreaterThan(30);
    expect(cascadePillarTier(scene)).toBe(low ? "low" : "high");
    expect(Array.from(sculptCascadePillars(scene,low))).toHaveLength(0);
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), before = new Vector3();
    let nearest = Infinity, moved = 0, largest = 0, minDot = 1, minArea = 1, maxArea = 1;
    let lowest = Infinity, crown = Infinity, faces = 0;
    for (const [tile,m] of tiles.entries()) {
      const p = m.geometry.attributes.position, q = old[tile];
      const changed = new Uint8Array(p.count);
      for (let i=0; i<p.count; ++i) {
        a.fromBufferAttribute(q,i);
        b.fromBufferAttribute(p,i);
        if (a.equals(b)) continue;
        a.applyMatrix4(m.matrixWorld);
        b.applyMatrix4(m.matrixWorld);
        moved++;
        changed[i] = 1;
        largest = Math.max(largest,a.distanceTo(b));
        const across = .75939988*(b.x-214.082)+.65062418*(b.z+1346.046);
        nearest = Math.min(nearest,Math.abs(across));
        lowest = Math.min(lowest,b.y-296.005);
        crown = Math.min(crown,(across>0 ? 329 : 340)-b.y);
      }
      const ix = m.geometry.index!.array;
      for (let i=0; i<ix.length; i+=3) {
        const u = ix[i], v = ix[i+1], w = ix[i+2];
        if (!changed[u] && !changed[v] && !changed[w]) continue;
        b.fromBufferAttribute(q,v);
        before.copy(a.fromBufferAttribute(q,u).sub(b)).cross(c.fromBufferAttribute(q,w).sub(b));
        if (!before.lengthSq()) continue;
        b.fromBufferAttribute(p,v);
        a.fromBufferAttribute(p,u).sub(b).cross(c.fromBufferAttribute(p,w).sub(b));
        const area = a.length()/before.length();
        minArea = Math.min(minArea,area);
        maxArea = Math.max(maxArea,area);
        minDot = Math.min(minDot,a.normalize().dot(before.normalize()));
        faces++;
      }
    }
    expect(moved).toBeGreaterThan(15000);
    expect(faces).toBeGreaterThan(17000);
    expect(nearest).toBeGreaterThan(5.5);
    expect(lowest).toBeGreaterThan(12);
    expect(crown).toBeGreaterThan(.2);
    expect(largest).toBeLessThan(1.1);
    expect(minDot).toBeGreaterThan(.3);
    expect(minArea).toBeGreaterThan(.3);
    expect(maxArea).toBeLessThan(1.9);
    prepareBakedMaterial(mat);
    shadeHollows(scene);
    const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<typeof mat.onBeforeCompile>[0];
    mat.onBeforeCompile(shader,{} as WebGLRenderer);
    expect(shader.uniforms.uPillarDay).toBe(SECT_PULL.uSectPullAmount);
    expect(shader.fragmentShader).toContain("#define CASCADE_PILLARS");
    expect(shader.fragmentShader.includes("#define CLIFF_SCANS")).toBe(!low);
    const maps = cragUniforms("baked.craft.mirror.rock");
    expect(shader.uniforms.tSplit).toBe(low ? undefined : maps.tSplit);
    // The base rock can bind 15 textures on the live stop. Leave
    // at most one additional sampler even on the highest tier.
    expect(shader.uniforms.tLichen).toBeUndefined();
    expect(shader.fragmentShader).not.toContain("tLichen");
    expect(shader.fragmentShader).toContain("textureGrad(tWetNoise, slopeMap");
  });
});
