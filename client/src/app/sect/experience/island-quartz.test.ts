import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import {
  BufferAttribute, BufferGeometry, DoubleSide, InstancedMesh, Matrix4, type Mesh, MeshBasicMaterial,
  Ray, Raycaster, ShaderLib, Texture, Vector3, type WebGLRenderer,
} from "three";
import { MeshBVH } from "three-mesh-bvh";
import { beforeAll, describe, expect, it } from "vitest";
import { jointRelief } from "@/lib/sect/karst";
import { seededRandom, seedOf } from "@/lib/sect/travel";
import { pendantShape, rimPlantCount } from "./island-joints";
import { QUARTZ_HASH, QUARTZ_LIGHT } from "./island-quartz-light";
import { joineryFixture } from "./joinery.fixture";
import { makeKarst } from "./karst";
import { createDetailUniforms, getNoiseTexture } from "./materials";

// Use the quantised rock available at the start of the flight, before
// any of the detailed zones have been streamed.
async function backdrop() {
  const { parts } = await joineryFixture("", "backdrop", name => name === "baked.vc");
  const position = new Float32Array(3 * parts.reduce((n, { mesh }) =>
    n + mesh.geometry.attributes.position.count, 0));
  const index = new Uint32Array(parts.reduce((n, { mesh }) => n + mesh.geometry.index!.count, 0));
  const point = new Vector3();
  let base = 0, cursor = 0;
  for (const { mesh } of parts) {
    mesh.updateMatrix();
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i).applyMatrix4(mesh.matrix).toArray(position, (base+i)*3);
    }
    for (const i of mesh.geometry.index!.array) index[cursor++] = base+i;
    base += p.count;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(position, 3));
  g.setIndex(new BufferAttribute(index, 1));
  return new MeshBVH(g);
}

function islands(low: boolean) {
  const atlas = new Texture(), sun = new Vector3(-.944, .122, .307);
  const detail = low ? null : createDetailUniforms(atlas, { time: { value: 0 }, sunDir: sun, rockOctaves: 3 });
  const model = makeKarst(sun, detail, atlas, true);
  const layers = model.group.children.filter((m): m is InstancedMesh =>
    m instanceof InstancedMesh && m.geometry.hasAttribute("islandCorner"));
  expect(layers.length).toBe(2);
  return { layers, group: model.group, dispose() { model.dispose(); atlas.dispose(); } };
}

describe("hanging sandstone", () => {
  const packed = statSync("public/sect/full/backdrop.glb.gz").size > 1024;
  let terrain: MeshBVH;
  beforeAll(async () => { if (packed) terrain = await backdrop(); });

  it.each([false, true])("encloses every sheared corner in the sector used for culling on Low=%s", low => {
    const { group, dispose } = islands(low);
    const transform = new Matrix4(), corner = new Vector3();
    for (const mesh of group.children) {
      if (!(mesh instanceof InstancedMesh)) {
        expect(mesh.userData.sectKarst).toBeUndefined();
        continue;
      }
      expect(mesh.userData.sectKarst).toBe(true);
      const p = mesh.geometry.attributes.position;
      const box = mesh.boundingBox!.clone().expandByScalar(1e-5);
      for (let j = 0; j < mesh.count; j++) {
        mesh.getMatrixAt(j, transform);
        for (let i = 0; i < p.count; i++) {
          corner.fromBufferAttribute(p,i).applyMatrix4(transform);
          if (!box.containsPoint(corner)) throw new Error("Unbounded rock corner at " + corner.toArray().join(","));
        }
      }
      // The CPU boxes need no additional margin for shader displacement.
      const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<MeshBasicMaterial["onBeforeCompile"]>[0];
      (mesh.material as MeshBasicMaterial).onBeforeCompile(shader, {} as WebGLRenderer);
      expect(shader.vertexShader).not.toMatch(/\b(?:gl_Position|transformed)(?:\.[xyz]+)?\s*[-+*]?=/);
    }
    dispose();
  });

  it.skipIf(!packed).each([false, true])("connects every block to the original stone on Low=%s", low => {
    const { layers, dispose } = islands(low);
    const m = new Matrix4(), identity = new Matrix4();
    const supported = new Set<BufferGeometry>(), loose = new Set<BufferGeometry>();
    for (const layer of layers) {
      for (let i = 0; i < layer.count; i++) {
        layer.getMatrixAt(i, m);
        const g = layer.geometry.clone().applyMatrix4(m);
        g.computeBoundingBox();
        if (terrain.intersectsGeometry(g, identity)) supported.add(g);
        else loose.add(g);
      }
    }
    // Visit newly supported neighbours too. Broad-phase contact alone
    // would allow gaps between the feet of two slanting columns.
    for (const g of supported) {
      let tree: MeshBVH | undefined;
      for (const b of loose) {
        if (!g.boundingBox!.intersectsBox(b.boundingBox!)) continue;
        tree ??= new MeshBVH(g);
        if (!tree.intersectsGeometry(b, identity)) continue;
        loose.delete(b);
        supported.add(b);
      }
    }
    expect([...loose].map(g => g.boundingBox!.getCenter(new Vector3()).toArray())).toEqual([]);
    dispose();
  });

  it.each([false, true])("matches the traced light to the correct corners on Low=%s", low => {
    const { layers, dispose } = islands(low);
    const full = pendantShape(false);
    for (const layer of layers) {
      const g = layer.geometry, side = layer.instanceMatrix.array[12] > 0 ? "east" : "west";
      const hash = createHash("sha256").update(full.attributes.position.array)
        .update(full.attributes.normal.array).update(full.index!.array)
        .update(layer.instanceMatrix.array).digest("hex");
      expect(hash, "Rebake with node scripts/island-quartz.mjs").toBe(QUARTZ_HASH[side]);
      for (const [i, slot] of g.attributes.islandCorner.array.entries()) {
        expect(new Vector3().fromBufferAttribute(g.attributes.position, i))
          .toEqual(new Vector3().fromBufferAttribute(full.attributes.position, slot));
      }
      const bytes = Buffer.alloc(layer.count * 32);
      for (let i = 0; i < bytes.length; i++) {
        const corner = i % 32;
        const words = g.getAttribute("islandLight" + (corner >> 4)).array;
        const word = words[(i >> 5) * 4 + ((corner >> 2) & 3)];
        bytes[i] = word >>> (8 * (corner & 3));
      }
      expect(bytes.toString("base64")).toBe(QUARTZ_LIGHT[side]);
      const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<MeshBasicMaterial["onBeforeCompile"]>[0];
      (layer.material as MeshBasicMaterial).onBeforeCompile(shader, {} as WebGLRenderer);
      expect(shader.vertexShader).toContain("attribute uvec4 islandLight1");
      expect(shader.vertexShader).toContain("directSun * directSun * uKarstDay");
      expect(shader.fragmentShader.includes("vQuartzOffset")).toBe(low);
      expect(shader.uniforms.uRockField.value).toBe(getNoiseTexture());
      expect(!!shader.uniforms.uCliffScan).toBe(!low);
    }
    full.dispose();
    dispose();
  });

  it.each([false, true])("roots the crossed foliage cards inside their own slab on Low=%s", low => {
    const { layers, group, dispose } = islands(low);
    const inverse = new Matrix4(), ray = new Ray(), other = new Vector3();
    const misses: number[][] = [];
    for (const layer of layers) {
      const east = layer.instanceMatrix.array[12] > 0;
      const patches = jointRelief().filter(c => c.pendant && (c.x > 0) === east);
      const grove = group.children[group.children.indexOf(layer)+1] as Mesh;
      const p = grove.geometry.attributes.position;
      const solid = new MeshBVH(layer.geometry.clone());
      let cursor = 0;
      for (const [i, c] of patches.entries()) {
        if (!c.lip) continue;
        layer.getMatrixAt(i, inverse);
        inverse.invert();
        const rand = seededRandom(seedOf("rim"+c.z));
        const count = rimPlantCount(c, low, rand());
        for (let j = 0; j < count; j++) {
          ray.origin.fromBufferAttribute(p, cursor).lerp(other.fromBufferAttribute(p, cursor+1), .5);
          ray.direction.set(0, 1, 0);
          ray.applyMatrix4(inverse);
          // An upward ray from a buried root must exit the stone first.
          // Merely finding rock above it would also pass in a recess.
          const hit = solid.raycastFirst(ray, DoubleSide);
          if (!hit?.face || hit.face.normal.dot(ray.direction) <= 0) misses.push([c.x,c.y,c.z,j]);
          cursor += j === 0 && c.pine ? 12 : 8;
        }
      }
      // The next vertices belong to the individually placed pine stems.
      expect(grove.geometry.attributes.uv.getX(cursor)).toBe(224/2048);
    }
    expect(misses).toEqual([]);
    dispose();
  });

  it.each([false, true])("breaks the sheer east face of the Mirror wall into connected beds on Low=%s", low => {
    const { layers, dispose } = islands(low);
    const cast = new Raycaster(new Vector3(), new Vector3(-1, 0, 0), 0, 54);
    // Across the main face, look through an 88 m vertical section of
    // the original shaft. Each line crosses several distinct outcrops.
    for (const z of [-219, -224, -229, -234, -239]) {
      const beds = new Set<number>(), profile: number[] = [];
      for (let y = 84; y <= 172; y += 4) {
        cast.ray.origin.set(-130, y, z);
        const front = cast.intersectObjects(layers)[0];
        expect(front, [y,z].join(",")).toBeDefined();
        beds.add(front.instanceId!);
        profile.push(front.point.x);
      }
      expect(beds.size).toBeGreaterThanOrEqual(4);
      expect(Math.max(...profile) - Math.min(...profile)).toBeGreaterThan(3);
    }
    dispose();
  });

  it.skipIf(!packed).each([false, true])("keeps every wind-bent trunk inside the stone on Low=%s", low => {
    const { group, layers, dispose } = islands(low);
    const solids = group.children.filter((m): m is InstancedMesh => m instanceof InstancedMesh).map(layer => ({
      tree: new MeshBVH(layer.geometry.clone()),
      frames: Array.from({ length: layer.count }, (_,i) => {
        const m = new Matrix4();
        layer.getMatrixAt(i, m);
        return m.invert();
      }),
    }));
    const root = new Vector3(), ray = new Ray();
    function inside(tree: MeshBVH, frame?: Matrix4) {
      ray.origin.copy(root);
      ray.direction.set(0,1,0);
      if (frame) ray.applyMatrix4(frame);
      const hit = tree.raycastFirst(ray, DoubleSide);
      return !!hit?.face && hit.face.normal.dot(ray.direction) > 0;
    }
    let count = 0;
    for (const layer of layers) {
      const grove = group.children[group.children.indexOf(layer)+1] as Mesh;
      const { position: p, uv } = grove.geometry.attributes;
      // The stems all use one opaque texel. Only the main trunk has
      // four or more rings of three vertices followed by a single tip.
      for (let i = 0; i < p.count;) {
        const start = i;
        while (i < p.count && uv.getX(i) === 224/2048 && uv.getY(i) === 672/1344) i++;
        if (i === start) { i++; continue; }
        if (i-start < 13) continue;
        count++;
        root.set(0,0,0);
        for (let j = start; j < start+3; j++) root.add(new Vector3().fromBufferAttribute(p,j));
        root.divideScalar(3);
        const covered = inside(terrain) || solids.some(({tree, frames}) => frames.some(m => inside(tree,m)));
        expect(covered, root.toArray().join(",")).toBe(true);
      }
    }
    expect(count).toBe(26);
    dispose();
  });

  it.each([false, true])("keeps exposed root tips behind stone from both sides of the gate on Low=%s", low => {
    const { layers, dispose } = islands(low);
    function covered(eye: Vector3, distance: number, tips: number[][]) {
      for (const tip of tips) {
        const dir = new Vector3(...tip).sub(eye), far = dir.length();
        const cast = new Raycaster(eye, dir.normalize(), far-distance, far);
        expect(cast.intersectObjects(layers).length, tip.join(",")).toBeGreaterThan(0);
      }
    }
    // The mirror stair looking across the valley at far.c3, far.c4 and far.c5.
    covered(new Vector3(-37.8344, 80.2874, -46.5769), 65, [
      [839.9,67.1,35.5], [866.8,58.5,30.1], [853,63.4,73.1], [857.6,32.6,50.7],
      [631,399.9,-498.2], [624.5,403.5,-481.4], [645.3,399.9,-488.8],
      [634.4,389.8,-487.5], [536.5,347.4,-552.3],
    ]);
    // Looking back through the gap between the two gate islands.
    covered(new Vector3(-7.432, 60.865, -9.946), 120, [
      [622.7,-1.9,273.2], [275.9,9.9,266.3], [566.5,18.3,238.2],
      [429.2,71.6,553.4], [412.2,83.1,561.6],
      [515.5,43.8,265.1], [518.7,43.7,267.1], [574.4,12.7,401.9],
      [250.4,90.5,484.1], [640.3,48.9,182.2],
    ]);
    // The much closer small island above the gate in section A1.
    covered(new Vector3(3.658, 50.365, 22.392), 18, [
      [199.1,150.8,13.1], [198.2,151.8,12.7], [199.4,151.4,13.4],
      [200.7,154.7,13.9], [199.7,153.2,14], [200.3,154.5,13.1],
    ]);
    // The narrow cone on gate.A1.c1 was visible even from the Arena.
    for (const eye of [[2.629,16.837,237.886],[2.609,34.076,106.914],
      [4.306,50.931,17.798],[-64.593,146.859,-486.707]]) {
      covered(new Vector3(...eye), 18, [
        [-138.7,124.65,147.99], [-138.83,125.28,148], [-138.61,125.3,148.06],
        // The exposed reverse shoulder on the first turn from the south.
        [-138.5,137.9,153.1], [-140.4,134.5,150.3],
      ]);
    }
    dispose();
  });
});
