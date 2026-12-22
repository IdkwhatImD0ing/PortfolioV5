import { describe, expect, it } from "vitest";
import { BoxGeometry, DoubleSide, Group, type InstancedBufferGeometry, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, RepeatWrapping, Vector2, Vector3, Vector4 } from "three";
import { SECT_FOG_ONCE_DEFINE } from "@/lib/sect/glsl";
import { shellInstances, VEG_FLAG, VEG_LOOK, vegBoughUniform, type VegData } from "@/lib/sect/veg";
import { castsLiveShadow, liveCasters } from "./live-shadow";
import { castsShafts } from "./post/shafts";
import { createShellMesh, createTrunkMesh, createVegMaterial, createVegTrunkMaterial, crownBatches, crownBatchSteps, disposeShellMeshes, farCardMeshes, TRUNK_TRIANGLES, updateCrownDetail, vegShell, type VegUniforms } from "./veg-mesh";

/** The shared uniforms as veg.tsx makes them (one set for every chunk). */
function uniforms(sun = new Vector3(0, 1, 0)): VegUniforms {
  return {
    uVegSun: { value: sun },
    uVegNear: { value: new Vector2(0, 0) },
    uVegBough: { value: new Vector4(...vegBoughUniform()) },
    uVegViewH: { value: 900 },
  };
}

function card(name: string): Mesh {
  const m = new MeshBasicMaterial();
  m.name = name;
  return new Mesh(new BoxGeometry(), m);
}

const FAMILIES = ["pine.broadleaf.v3", "pine.huangshan.v1", "shrub.green.v1"];

/** Three card plants and a near one. */
function plants(): VegData {
  return {
    count: 4,
    pos: Float32Array.of(0, 50, 0, 20, 52, -10, -15, 48, 30, 5, 50, 5),
    height: Float32Array.of(12, 9, 2, 10),
    radius: Float32Array.of(5, 3, 1.5, 4),
    yaw: Uint8Array.of(0, 64, 128, 0),
    sun: Uint8Array.of(255, 128, 0, 255),
    family: Uint8Array.of(0, 1, 2, 0),
    flags: Uint8Array.of(0, 0, 0, VEG_FLAG.mesh),
  };
}

describe("the cards a chunk's shells stand in for", () => {
  it("are the far tree cards: not the backdrop's area stand-ins, click targets, near trees or the shells", () => {
    const root = new Group();
    const far = card("trees.cards.gate");
    const backdropFar = card("trees.cards.backdrop");
    const proxyNode = new Group();
    proxyNode.userData.proxyOf = "gate";
    const proxy = card("trees.cards.backdrop");
    proxyNode.add(proxy);
    const mergedProxy = card("trees.cards.backdrop");
    mergedProxy.userData.proxyOf = "mirror";
    const listed = card("trees.cards.mirror");
    const tagged = card("trees.cards.mirror");
    tagged.userData.hotspot = "mirror-blossom";
    const others = [card("trees.needle.gate"), card("trees.mesh.gate"), card("baked.gate_A0")];
    const material = createVegMaterial(uniforms(), "sect.veg.gate", false);
    const inst = shellInstances(plants(), FAMILIES);
    const shells = createShellMesh(inst, material);
    const trunks = createTrunkMesh(inst.trunks, createVegTrunkMaterial(uniforms(), "sect.veg.gate.trunks", false));
    root.add(far, backdropFar, proxyNode, mergedProxy, listed, tagged, ...others, shells, trunks);
    expect(farCardMeshes([root], new Map([["mirror-blossom", [listed]]]))).toEqual([far, backdropFar]);
    expect(farCardMeshes([new Group()], new Map())).toEqual([]);
  });
});

describe("a chunk's shell draw", () => {
  it("packs the eight broadleaf sprays in the near draw and skips them when switching both grove types", () => {
    const count = 48;
    const forest = shellInstances({
      count, pos: Float32Array.from({ length: count * 3 }, (_, i) => i % 3 === 0 ? i * 3 : 0),
      height: new Float32Array(count).fill(8), radius: new Float32Array(count).fill(4),
      yaw: new Uint8Array(count), sun: new Uint8Array(count),
      family: Uint8Array.from({ length: count }, (_, i) => i % 2 === 0 ? 0 : 2),
      flags: new Uint8Array(count),
    }, FAMILIES);
    const batches = crownBatches(forest);
    expect(batches).toHaveLength(2);
    const material = createVegMaterial(uniforms(), "sect.veg.mirror", true);
    const made = batches.map((b) => createShellMesh(b, material));
    const g = made[batches.findIndex((b) => b.clustered)].geometry;
    const index = g.getIndex()!;
    const parts = g.getAttribute("aCrownPart");
    expect(parts.count).toBe(g.getAttribute("position").count);
    const drawnParts = () => {
      const result = new Set<number>();
      for (let i = 0; i < g.drawRange.count; i++) result.add(parts.getX(index.getX(g.drawRange.start + i)));
      return [...result];
    };
    expect(updateCrownDetail(made, new Vector3())).toBe(24 * (96 + 80));
    expect(drawnParts()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(updateCrownDetail(made, new Vector3(0, 0, 1200))).toBe(count * 32);
    expect(g.drawRange).toEqual({ start: 96 * 3, count: 32 * 3 });
    expect(drawnParts()).toEqual([1, 2, 3, 4]);
    expect(updateCrownDetail(made, new Vector3())).toBe(24 * (96 + 80));
    expect(g.drawRange).toEqual({ start: 0, count: 96 * 3 });
    disposeShellMeshes(made);
  });

  it("switches only the index range of distant groves, with a return band and a guard for large crowns", () => {
    const material = createVegMaterial(uniforms(), "sect.veg.gate", false);
    const make = (radius: number) => createShellMesh({
      count: 2,
      center: Float32Array.of(-85, 0, 0, 85, 0, 0),
      shape: Float32Array.of(1, 1, 1, 0, radius, 2, 1, 0),
      params: new Float32Array(8), depth: new Float32Array(2),
      bounds: { center: [0, 0, 0], radius: 100, min: [-100, -15, -15], max: [100, 15, 15] },
    }, material);
    const small = make(2), tall = make(11);
    const trunks = createTrunkMesh(shellInstances(plants(), FAMILIES).trunks, createVegTrunkMaterial(uniforms(), "trunks", false));
    const meshes = [small, tall, trunks];
    const g = small.geometry;
    const index = g.getIndex()!;
    const pos = g.getAttribute("position");
    const center = g.getAttribute("iCenter");
    const trunkRange = { ...trunks.geometry.drawRange };
    const at = (distanceFromBox: number) => updateCrownDetail(meshes, new Vector3(100 + distanceFromBox, 0, 0));
    const fine = vegShell(1), coarse = vegShell(0);
    expect(at(375)).toBe(4 * fine.triangles);
    expect(at(390)).toBe(2 * (fine.triangles + coarse.triangles));
    expect(g.drawRange).toEqual({ start: fine.indices.length, count: coarse.indices.length });
    expect(tall.geometry.drawRange.start).toBe(0);
    const tail = index.array.slice(g.drawRange.start);
    expect([...tail].map((i) => i - fine.positions.length / 3)).toEqual([...coarse.indices]);
    expect([...pos.array.slice(fine.positions.length)]).toEqual([...coarse.positions]);
    expect(at(350)).toBe(2 * (fine.triangles + coarse.triangles));
    expect(at(810)).toBe(4 * coarse.triangles);
    expect(at(310)).toBe(4 * fine.triangles);
    expect(g.drawRange).toEqual({ start: 0, count: fine.indices.length });
    expect(g.getIndex()).toBe(index);
    expect(g.getAttribute("position")).toBe(pos);
    expect(g.getAttribute("iCenter")).toBe(center);
    expect(index.version).toBe(0);
    expect(trunks.geometry.drawRange).toEqual(trunkRange);
    disposeShellMeshes(meshes);
  });

  it("culls separate groves without losing crown attributes or sharing buffers past teardown", () => {
    const count = 1300;
    const forest = {
      count, center: new Float32Array(count * 3), shape: new Float32Array(count * 4),
      params: new Float32Array(count * 4), depth: new Float32Array(count), bounds: null,
    };
    // Alternate between two groves. The identifiers in the params must follow each reordered crown.
    for (let i = 0; i < count; i++) {
      forest.center.set([i % 2 ? 310 : -310, i % 10, 0], i * 3);
      forest.shape.set([i % 5 + 1, 2, 3, 0.3], i * 4);
      forest.params.set([i, 0.2, 0.4, 3], i * 4);
      forest.depth[i] = i / count;
    }
    const batches = crownBatches(forest);
    expect(batches).toHaveLength(2);
    const steps = crownBatchSteps(forest);
    // Pause before splitting the parent and each of the two spatial groups.
    for (let i = 0; i < 3; i++) expect(steps.next().done).toBe(false);
    expect(steps.next()).toEqual({ done: true, value: batches });
    const material = createVegMaterial(uniforms(), "sect.veg.gate", false);
    const meshes = batches.map((b) => createShellMesh(b, material));
    const root = new Group().add(...meshes);
    const seen = new Set<number>();
    for (const mesh of meshes) {
      const g = mesh.geometry as InstancedBufferGeometry;
      const sphere = g.boundingSphere!;
      expect(sphere.radius).toBeLessThan(20);
      for (let j = 0; j < g.instanceCount; j++) {
        const i = g.attributes.iParams.getX(j);
        seen.add(i);
        const p = new Vector3().fromBufferAttribute(g.attributes.iCenter, j);
        expect(p.toArray()).toEqual([...forest.center.slice(i * 3, i * 3 + 3)]);
        expect(g.attributes.iDepth.getX(j)).toBe(forest.depth[i]);
        expect(g.attributes.iShape.getX(j)).toBe(forest.shape[i * 4]);
        // The farthest point on the displaced crown must fit inside its batch's culling sphere.
        const reach = Math.max(3, forest.shape[i * 4]) * (1 + VEG_LOOK.displace.amount);
        expect(sphere.center.distanceTo(p) + reach).toBeLessThanOrEqual(sphere.radius);
      }
    }
    expect(seen.size).toBe(count);
    let disposed = 0;
    material.addEventListener("dispose", () => disposed++);
    disposeShellMeshes(meshes);
    expect(disposed).toBe(1);
    expect(root.children).toHaveLength(0);
  });

  it("holds its own copy of the unit shell and the instances, culled by a sphere round every crown", () => {
    const inst = shellInstances(plants(), FAMILIES);
    expect(inst.plants).toBe(3);
    const shared = uniforms(new Vector3(0.3, 0.5, -0.8).normalize());
    const sun = shared.uVegSun;
    const material = createVegMaterial(shared, "sect.veg.gate", true);
    const mesh = createShellMesh(inst, material);
    const g = mesh.geometry as InstancedBufferGeometry;
    expect(g.isInstancedBufferGeometry).toBe(true);
    expect(g.instanceCount).toBe(inst.count);
    expect([...g.getAttribute("position").array.slice(0, vegShell().positions.length)]).toEqual([...vegShell().positions]);
    expect(g.drawRange).toEqual({ start: 0, count: vegShell().indices.length });
    expect([...g.getIndex()!.array.slice(0, g.drawRange.count)]).toEqual([...vegShell().indices]);
    expect(g.getAttribute("iCenter").itemSize).toBe(3);
    expect(g.getAttribute("iShape").itemSize).toBe(4);
    expect(g.getAttribute("iParams").itemSize).toBe(4);
    expect(g.getAttribute("iParams").count).toBe(inst.count);
    // Each crown's depth among the others (vegDepth), one float.
    expect(g.getAttribute("iDepth").itemSize).toBe(1);
    expect(g.getAttribute("iDepth").count).toBe(inst.count);
    expect(material.vertexShader).toContain("attribute float iDepth;");
    expect(g.boundingSphere!.radius).toBeCloseTo(inst.bounds!.radius, 6);
    expect(g.boundingSphere!.center.toArray()).toEqual(inst.bounds!.center);
    expect(mesh.frustumCulled).toBe(true);
    expect(mesh.castShadow).toBe(false);
    expect(mesh.name).toBe("sect.veg.gate");
    // Opaque, depth written, fogged by the page's haze, the sun shared by every chunk.
    expect(material.transparent).toBe(false);
    expect(material.depthWrite).toBe(true);
    expect(material.fog).toBe(true);
    expect(material.alphaToCoverage).toBe(true);
    expect(material.uniforms.uVegSun).toBe(sun);
    expect(material.uniforms.fogColor).toBeDefined();
    expect(material.defines).toHaveProperty(SECT_FOG_ONCE_DEFINE);
    expect(material.vertexShader).toContain("attribute vec4 iParams;");
    expect(material.fragmentShader).toContain("#include <fog_fragment>");
    // Another chunk: its own buffers and material, the same program source.
    const other = createShellMesh(inst, createVegMaterial(shared, "sect.veg.mirror", true));
    expect(other.geometry.getAttribute("position")).not.toBe(g.getAttribute("position"));
    expect(other.geometry.getIndex()).not.toBe(g.getIndex());
    expect(other.material).not.toBe(material);
    expect((other.material as typeof material).fragmentShader).toBe(material.fragmentShader);
    // The boughs' strength: one uniform object for every chunk, so a change at run time reaches them all.
    const otherMat = other.material as typeof material;
    expect(material.uniforms.uVegBough).toBe(shared.uVegBough);
    expect(otherMat.uniforms.uVegBough).toBe(shared.uVegBough);
    const shoots = material.uniforms.tVegShoots.value;
    expect(otherMat.uniforms.tVegShoots.value).toBe(shoots);
    expect(shoots.generateMipmaps).toBe(true);
    expect(shoots.minFilter).toBe(LinearMipmapLinearFilter);
    expect(shoots.wrapS).toBe(RepeatWrapping);
    expect(shoots.wrapT).toBe(RepeatWrapping);
    expect(material.uniforms.uVegBough.value.toArray()).toEqual([VEG_LOOK.boughs.bump, VEG_LOOK.boughs.dark, VEG_LOOK.boughs.near, 0]);
    expect(material.fragmentShader).toContain("uniform vec4 uVegBough;");
    shared.uVegBough.value.set(0.6, 0.7, 0.5, 0);
    expect((otherMat.uniforms.uVegBough.value as Vector4).x).toBe(0.6);
    // The unit shell point for depth by the crown's own height.
    expect(material.vertexShader).toContain("vVegUnit = n0;");
    // Rays pass through (pick lists hold hotspot meshes only).
    const hits: unknown[] = [];
    mesh.raycast({} as never, hits as never);
    expect(hits).toEqual([]);
    const root = new Group();
    root.add(mesh);
    disposeShellMeshes([mesh]);
    expect(mesh.parent).toBeNull();
  });
});

describe("a chunk's trunk draw", () => {
  it("holds its own unit ribbon and the crown plants' trunks, culled by a box and sphere round every trunk", () => {
    const inst = shellInstances(plants(), FAMILIES);
    // The broadleaf and the huangshan pine: not the shrub, not the near tree.
    expect(inst.trunks.count).toBe(2);
    const shared = uniforms(new Vector3(0.3, 0.5, -0.8).normalize());
    const material = createVegTrunkMaterial(shared, "sect.veg.gate.trunks", true);
    const mesh = createTrunkMesh(inst.trunks, material);
    const g = mesh.geometry as InstancedBufferGeometry;
    expect(g.isInstancedBufferGeometry).toBe(true);
    expect(g.instanceCount).toBe(2);
    // Two triangles a tree that cover the unit ribbon: x across from -1 to 1, y from the foot (0) to the top (1).
    expect(TRUNK_TRIANGLES).toBe(2);
    const pos = g.getAttribute("position");
    const idx = g.getIndex()!;
    expect(pos.count).toBe(4);
    expect(idx.count).toBe(TRUNK_TRIANGLES * 3);
    for (let i = 0; i < pos.count; i++) {
      expect(Math.abs(pos.getX(i))).toBe(1);
      expect([0, 1]).toContain(pos.getY(i));
    }
    let area = 0;
    for (let t = 0; t < TRUNK_TRIANGLES; t++) {
      const [a, b, c] = [0, 1, 2].map((k) => [pos.getX(idx.getX(t * 3 + k)), pos.getY(idx.getX(t * 3 + k))]);
      area += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
    }
    expect(area).toBeCloseTo(2, 9);
    for (const [name, size] of [
      ["iFoot", 3],
      ["iTop", 3],
      ["iTrunk", 4],
    ] as const) {
      expect(g.getAttribute(name).itemSize).toBe(size);
      expect(g.getAttribute(name).count).toBe(inst.trunks.count);
      expect(material.vertexShader).toContain(`attribute vec${size} ${name};`);
    }
    expect([...(g.getAttribute("iFoot").array as Float32Array)]).toEqual([...inst.trunks.foot]);
    expect([...(g.getAttribute("iTop").array as Float32Array)]).toEqual([...inst.trunks.top]);
    expect([...(g.getAttribute("iTrunk").array as Float32Array)]).toEqual([...inst.trunks.params]);
    // Culled as a whole by bounds round every trunk, so frustum culling never drops a trunk that is on screen.
    expect(g.boundingSphere!.radius).toBeCloseTo(inst.trunks.bounds!.radius, 6);
    expect(g.boundingSphere!.center.toArray()).toEqual(inst.trunks.bounds!.center);
    expect(g.boundingBox!.min.toArray()).toEqual(inst.trunks.bounds!.min);
    expect(g.boundingBox!.max.toArray()).toEqual(inst.trunks.bounds!.max);
    for (let n = 0; n < inst.trunks.count; n++) {
      for (const p of [inst.trunks.foot, inst.trunks.top]) {
        const v = new Vector3(p[n * 3], p[n * 3 + 1], p[n * 3 + 2]);
        expect(g.boundingBox!.containsPoint(v)).toBe(true);
        expect(g.boundingSphere!.containsPoint(v)).toBe(true);
      }
    }
    expect(mesh.frustumCulled).toBe(true);
    expect(mesh.name).toBe("sect.veg.gate.trunks");
    expect(mesh.castShadow).toBe(false);
    expect(mesh.receiveShadow).toBe(false);
    expect(mesh.matrixAutoUpdate).toBe(false);
    expect(mesh.userData.sectVeg).toBe(true);
    // As the shells: opaque, depth written, fogged by the page's haze, alpha to coverage as asked, the uniforms
    // shared by every chunk (the sun, the switch distances, the view's height), the same layers and draw order.
    const shells = createShellMesh(inst, createVegMaterial(shared, "sect.veg.gate", true));
    expect(mesh.layers.mask).toBe(shells.layers.mask);
    expect(mesh.renderOrder).toBe(shells.renderOrder);
    expect(material.transparent).toBe(false);
    expect(material.depthWrite).toBe(true);
    expect(material.fog).toBe(true);
    expect(material.toneMapped).toBe(false);
    expect(material.alphaToCoverage).toBe(true);
    expect(createVegTrunkMaterial(shared, "sect.veg.gate.trunks", false).alphaToCoverage).toBe(false);
    // The ribbon turns to face the camera: which side shows never matters.
    expect(material.side).toBe(DoubleSide);
    expect(material.uniforms.uVegSun).toBe(shared.uVegSun);
    expect(material.uniforms.uVegNear).toBe(shared.uVegNear);
    expect(material.uniforms.uVegViewH).toBe(shared.uVegViewH);
    expect(material.uniforms.fogColor).toBeDefined();
    expect(material.uniforms.uSectLook).toBeDefined();
    expect(material.defines).toHaveProperty(SECT_FOG_ONCE_DEFINE);
    expect(material.vertexShader).toContain("uniform float uVegViewH;");
    expect(material.fragmentShader).toContain("#include <fog_fragment>");
    // Another chunk: its own buffers and material, the same program source.
    const other = createTrunkMesh(inst.trunks, createVegTrunkMaterial(shared, "sect.veg.mirror.trunks", true));
    expect(other.geometry.getAttribute("position")).not.toBe(g.getAttribute("position"));
    expect(other.geometry.getIndex()).not.toBe(g.getIndex());
    expect(other.material).not.toBe(material);
    expect((other.material as typeof material).vertexShader).toBe(material.vertexShader);
    expect((other.material as typeof material).fragmentShader).toBe(material.fragmentShader);
    // Never picked, never a pointer ray's occluder, and out of the sun's passes as the shells are: no shade into the
    // air (post/shafts.ts) and no live shadow (live-shadow.ts).
    const hits: unknown[] = [];
    mesh.raycast({} as never, hits as never);
    expect(hits).toEqual([]);
    expect(castsShafts(material)).toBe(false);
    expect(castsShafts(shells.material)).toBe(false);
    expect(castsLiveShadow(material)).toBe(false);
    const root = new Group();
    root.add(shells, mesh);
    expect(liveCasters([root])).toEqual([]);
    disposeShellMeshes([mesh]);
    expect(mesh.parent).toBeNull();
    expect(shells.parent).toBe(root);
  });

  it("has nothing to draw where a chunk's crowns are all shrubs", () => {
    const shrubs: VegData = { ...plants(), family: Uint8Array.of(2, 2, 2, 2) };
    const inst = shellInstances(shrubs, FAMILIES);
    expect(inst.count).toBe(3);
    expect(inst.trunks.count).toBe(0);
    expect(inst.trunks.bounds).toBeNull();
  });
});
