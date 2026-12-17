/**
 * The crown shells' three.js side (lib/sect/veg.ts holds the maths and the GLSL): the material,
 * spatially batched crowns, the trunks under the crowns (one instanced draw per chunk), and the
 * baked far-tree cards a chunk's shells stand in for.
 */
import {
  Box3,
  BufferAttribute,
  DataTexture,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type IUniform,
  LinearFilter,
  LinearMipmapLinearFilter,
  type Material,
  Mesh,
  type Object3D,
  RepeatWrapping,
  ShaderMaterial,
  Sphere,
  UniformsLib,
  UniformsUtils,
  Vector2,
  Vector3,
  type Vector4,
} from "three";
import {
  clusteredShell,
  shellGeometry,
  vegFragmentGlsl,
  vegTrunkFragmentGlsl,
  vegTrunkVertexGlsl,
  vegVertexGlsl,
  VEG_LOOK,
  type ShellGeometry,
  type ShellInstances,
  type TrunkInstances,
} from "@/lib/sect/veg";
import { CANOPY_SIZE, canopyTileSteps } from "@/lib/sect/veg-canopy";
import { enableFogEncodeOnce, isTreeCardMaterial, SECT_LOOK_GPU } from "./materials";
import { proxyOf } from "./prepare";

/** Uniforms every chunk's shell material shares. */
export interface VegUniforms {
  /** Direction toward the sun (the world context's sunDir). */
  uVegSun: IUniform<Vector3>;
  /** Switch distances (CARD_LOOK.farCut from, to): nearer than its cell's, a tree is the baked card's. */
  uVegNear: IUniform<Vector2>;
  /**
   * The boughs' strength (vegBoughUniform): slope lean, brightness at the deepest crease, share of both
   * kept when a cell is large on screen, unused. One object for every chunk, so it can be tuned live.
   */
  uVegBough: IUniform<Vector4>;
  /**
   * The drawing buffer's height in pixels (veg.tsx sets it every frame): the trunks' ribbons are never thinner
   * on screen than VEG_LOOK.trunk.minPx. The shells do not read it.
   */
  uVegViewH: IUniform<number>;
}

/**
 * Tells sprite card materials where the shells take over (0, 0: the cards draw everywhere). The cards stay
 * visible: near the camera they are the tree, past their cell's switch distance their fragments are dropped.
 */
export function setCardFarCut(meshes: readonly Mesh[], from: number, to: number): void {
  for (const m of meshes) {
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const u = ((mat.userData.sectCardFar as { value: Vector2 } | undefined) ??= { value: new Vector2(0, 0) });
      mat.userData.sectCardFar = u;
      u.value.set(from, to);
    }
  }
}

let shaders: { vertex: string; fragment: string } | null = null;
const shells = new Map<number, ShellGeometry>();
const clusters = new Map<number, ShellGeometry>();

// Concurrent area loads take turns advancing the same generator. Keep the
// final texture across quality changes, as with the near trees' shoots.
const canopy = canopyTileSteps();
let texture: DataTexture | undefined;
export function prepareCanopySlice(): DataTexture | undefined {
  if (texture) return texture;
  const step = canopy.next();
  if (!step.done) return undefined;
  texture = new DataTexture(step.value, CANOPY_SIZE, CANOPY_SIZE);
  texture.name = "sect.canopy";
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 2;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Each unit crown is made once. */
export function vegShell(detail: 0 | 1 = VEG_LOOK.detail, clustered = false): ShellGeometry {
  const cache = clustered ? clusters : shells;
  let s = cache.get(detail);
  if (!s) {
    s = clustered ? clusteredShell(detail) : shellGeometry(detail);
    cache.set(detail, s);
  }
  return s;
}

/**
 * A chunk's shell material. One per chunk, so a chunk's teardown (assets.ts disposeObjects) frees
 * only its own; three compiles one program for all of them (same source). Opaque, depth written,
 * fogged by the page's haze like the baked surfaces. Alpha to coverage on a multisampled buffer
 * softens the eroded edge.
 */
export function createVegMaterial(uniforms: VegUniforms, name: string, alphaToCoverage: boolean): ShaderMaterial {
  shaders ??= { vertex: vegVertexGlsl(), fragment: vegFragmentGlsl() };
  // Already prepared by prepareForest in the flight. Also support standalone draws.
  let shoots = prepareCanopySlice();
  while (!shoots) shoots = prepareCanopySlice();
  const material = new ShaderMaterial({
    name,
    // Not through UniformsUtils.merge: that would clone the shared sun direction and bough strength.
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), ...uniforms, ...SECT_LOOK_GPU, tVegShoots: { value: shoots } },
    vertexShader: shaders.vertex,
    fragmentShader: shaders.fragment,
    fog: true,
  });
  material.alphaToCoverage = alphaToCoverage;
  enableFogEncodeOnce(material);
  material.toneMapped = false;
  return material;
}

export type CrownBatch = Pick<ShellInstances, "count" | "center" | "shape" | "params" | "depth" | "bounds"> & { clustered?: boolean };

/**
 * A whole island's sphere can intersect the camera even when every crown is behind it. Divide
 * large forests along their longer horizontal axis, once at load. Three culls the resulting
 * draws independently in the flight, pond and mirror cameras. Depth was computed across the
 * whole forest before this split, so a boundary has no effect on the colour of a crown.
 *
 * On the shipped forests a target of 1,200 crowns roughly halves the triangles submitted at the
 * eleven stops on average, adding about twenty draws. Keep dense small groves together and cap
 * the depth for highly uneven exports.
 */
export function crownBatches(inst: CrownBatch): CrownBatch[] {
  const steps = crownBatchSteps(inst);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/** Pause between partitions, on the same slice budget as the depth search. */
export function* crownBatchSteps(inst: CrownBatch): Generator<void, CrownBatch[], void> {
  const target = 1200;
  if (inst.count < 24) return [inst];
  const batches: CrownBatch[] = [];
  const point = new Vector3();
  const reach = (i: number) =>
    Math.max(inst.shape[i * 4], inst.shape[i * 4 + 1], inst.shape[i * 4 + 2]) * (1 + VEG_LOOK.displace.amount);
  const gather = (ids: number[], values: Float32Array, stride: number) => {
    const out = new Float32Array(ids.length * stride);
    let at = 0;
    for (const i of ids) for (let j = 0; j < stride; j++) out[at++] = values[i * stride + j];
    return out;
  };
  function* split(ids: number[], level: number, clustered: boolean): Generator<void, void, void> {
    yield;
    const box = new Box3();
    for (const i of ids) {
      const r = reach(i);
      box.expandByPoint(point.fromArray(inst.center, i * 3).addScalar(-r));
      box.expandByPoint(point.fromArray(inst.center, i * 3).addScalar(r));
    }
    const c = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    if (ids.length > target && level < 6 && Math.max(size.x, size.z) > 120) {
      const axis = size.x > size.z ? 0 : 2;
      const mid = c.getComponent(axis);
      const left: number[] = [];
      const right: number[] = [];
      for (const i of ids) (inst.center[i * 3 + axis] < mid ? left : right).push(i);
      if (left.length && right.length) {
        yield* split(left, level + 1, clustered);
        yield* split(right, level + 1, clustered);
        return;
      }
    }
    let radius = 0;
    for (const i of ids) radius = Math.max(radius, c.distanceTo(point.fromArray(inst.center, i * 3)) + reach(i));
    batches.push({
      clustered,
      count: ids.length,
      center: gather(ids, inst.center, 3),
      shape: gather(ids, inst.shape, 4),
      params: gather(ids, inst.params, 4),
      depth: gather(ids, inst.depth, 1),
      bounds: { center: c.toArray(), radius, min: box.min.toArray(), max: box.max.toArray() },
    });
  }
  // Partition by crown topology once per area, then by position, so
  // switching to lobes does not require a second draw per spatial batch.
  const trees: number[] = [], other: number[] = [];
  for (let i = 0; i < inst.count; i++) {
    (inst.params[i * 4 + 3] === 0 ? trees : other).push(i);
  }
  if (trees.length) yield* split(trees, 0, true);
  if (other.length) yield* split(other, 0, false);
  return batches;
}

/**
 * One instanced draw of a batch of shells, culled by a sphere round every crown (instance
 * positions are world positions: the mesh goes under a set's root, which sits at the origin).
 * Every batch gets its own copy of the unit shell: disposing a geometry deletes the GL buffers of
 * every attribute it holds.
 */
export function createShellMesh(inst: CrownBatch, material: ShaderMaterial): Mesh {
  const shell = vegShell(VEG_LOOK.detail, inst.clustered);
  const far = VEG_LOOK.detail === 1 ? vegShell(0, inst.clustered) : null;
  const geo = new InstancedBufferGeometry();
  // Both shells live in the same vertex and index buffers. Switching drawRange below
  // leaves the VAO, shader, instance attributes and culling bounds untouched.
  // Two airy sprays on each broadleaf bough. They share the existing
  // instance draw, and disappear before switching to the coarse mesh.
  const sprays = inst.clustered && far ? 8 : 0;
  const coarseVertex = shell.positions.length / 3 + sprays * 4;
  const coarseIndex = shell.indices.length + sprays * 6;
  const positions = new Float32Array(3 * coarseVertex + (far?.positions.length ?? 0));
  const indices = new Uint16Array(coarseIndex + (far?.indices.length ?? 0));
  positions.set(shell.positions);
  indices.set(shell.indices);
  if (far) {
    positions.set(far.positions, coarseVertex * 3);
    for (let i = 0; i < far.indices.length; i++) indices[coarseIndex + i] = far.indices[i] + coarseVertex;
  }
  geo.setIndex(new BufferAttribute(indices, 1));
  geo.setAttribute("position", new BufferAttribute(positions, 3));
  // A per-vertex branch index costs one byte. Zero is the original
  // single shell used by shrubs, pine pads, blossoms and spires.
  const parts = new Uint8Array(positions.length / 3);
  if (inst.clustered) {
    for (let i = 0; i < 4; i++) {
      const n = shell.positions.length / 12;
      parts.fill(i + 1, i * n, (i + 1) * n);
      if (far) {
        const m = far.positions.length / 12;
        parts.fill(i + 1, coarseVertex + i * m, coarseVertex + (i + 1) * m);
      }
    }
    for (let i = 0; i < sprays; i++) {
      const v = shell.positions.length / 3 + i * 4;
      positions.set([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], v * 3);
      indices.set([v, v + 1, v + 2, v, v + 2, v + 3], shell.indices.length + i * 6);
      parts.fill(5 + i, v, v + 4);
    }
  }
  geo.setAttribute("aCrownPart", new BufferAttribute(parts, 1));
  geo.userData.crownNearIndices = coarseIndex;
  geo.setDrawRange(0, coarseIndex);
  let radius = 0;
  for (let i = 0; i < inst.shape.length; i += 4) radius = Math.max(radius, inst.shape[i], inst.shape[i + 1], inst.shape[i + 2]);
  geo.userData.crownRadius = radius;
  geo.setAttribute("iCenter", new InstancedBufferAttribute(inst.center, 3));
  geo.setAttribute("iShape", new InstancedBufferAttribute(inst.shape, 4));
  geo.setAttribute("iParams", new InstancedBufferAttribute(inst.params, 4));
  geo.setAttribute("iDepth", new InstancedBufferAttribute(inst.depth, 1));
  geo.instanceCount = inst.count;
  const b = inst.bounds ?? { center: [0, 0, 0], radius: 0, min: [0, 0, 0], max: [0, 0, 0] };
  geo.boundingSphere = new Sphere(new Vector3(...b.center), b.radius);
  geo.boundingBox = new Box3(new Vector3(...b.min), new Vector3(...b.max));
  const mesh = new Mesh(geo, material);
  mesh.name = material.name;
  mesh.frustumCulled = true;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.matrixAutoUpdate = false;
  // Picking never tests shells (the pick lists hold hotspot meshes only; this is for any other ray).
  mesh.raycast = () => {};
  mesh.userData.sectVeg = true;
  return mesh;
}

/**
 * One decision for the whole batch, from the main flight camera. The nearest point of
 * the displaced box must be beyond the card handoff. Also keep the larger groves detailed
 * until even their biggest crown's radius subtends less than a degree. On return, restore
 * the detailed shell sooner than the card handoff, with a band against scroll jitter.
 * Returns the chunk's crown triangles before frustum culling, for the debug readout.
 */
export function updateCrownDetail(meshes: readonly Mesh[], eye: Vector3): number {
  const far = vegShell(0).indices.length;
  let triangles = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry as InstancedBufferGeometry;
    const radius: number | undefined = g.userData.crownRadius;
    if (radius === undefined) continue; // trunk ribbon
    const near: number = g.userData.crownNearIndices;
    if (near !== far && g.boundingBox) {
      const coarse = g.drawRange.start !== 0;
      const threshold = coarse ? Math.max(320, radius * 60) : Math.max(380, radius * 68);
      const distant = g.boundingBox.distanceToPoint(eye) > threshold;
      if (distant !== coarse) g.setDrawRange(distant ? near : 0, distant ? far : near);
    }
    triangles += g.instanceCount * (g.drawRange.count / 3);
  }
  return triangles;
}

let trunkShaders: { vertex: string; fragment: string } | null = null;

/**
 * A chunk's trunk material, made as the shell material is (createVegMaterial): one per chunk, one program
 * for all, opaque and depth written, fogged by the page's haze, alpha to coverage on a multisampled buffer
 * (the share of a trunk's true width when it is drawn at the least width, and its soft edge). Both sides:
 * the ribbon turns to face the camera, so which side shows never matters.
 */
export function createVegTrunkMaterial(uniforms: VegUniforms, name: string, alphaToCoverage: boolean): ShaderMaterial {
  trunkShaders ??= { vertex: vegTrunkVertexGlsl(), fragment: vegTrunkFragmentGlsl() };
  const material = new ShaderMaterial({
    name,
    // Not through UniformsUtils.merge: that would clone the shared sun direction, switch distances and view height.
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), ...uniforms, ...SECT_LOOK_GPU },
    vertexShader: trunkShaders.vertex,
    fragmentShader: trunkShaders.fragment,
    fog: true,
    side: DoubleSide,
  });
  material.alphaToCoverage = alphaToCoverage;
  enableFogEncodeOnce(material);
  material.toneMapped = false;
  return material;
}

/** The unit ribbon: x across (-1..1), y from the foot (0) to the top (1); two triangles. */
const TRUNK_QUAD = {
  positions: Float32Array.of(-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0),
  indices: Uint16Array.of(0, 1, 2, 0, 2, 3),
};

/**
 * One instanced draw of a chunk's trunks (lib/sect/veg.ts TrunkInstances), as createShellMesh does the
 * crowns: its own copy of the unit ribbon, culled as a whole by a sphere round every trunk, never picked, no
 * shadow of its own, under the set's root beside the shells. Two triangles a trunk.
 */
export function createTrunkMesh(trunks: TrunkInstances, material: ShaderMaterial): Mesh {
  const geo = new InstancedBufferGeometry();
  geo.setIndex(new BufferAttribute(TRUNK_QUAD.indices.slice(), 1));
  geo.setAttribute("position", new BufferAttribute(TRUNK_QUAD.positions.slice(), 3));
  geo.setAttribute("iFoot", new InstancedBufferAttribute(trunks.foot, 3));
  geo.setAttribute("iTop", new InstancedBufferAttribute(trunks.top, 3));
  geo.setAttribute("iTrunk", new InstancedBufferAttribute(trunks.params, 4));
  geo.instanceCount = trunks.count;
  const b = trunks.bounds ?? { center: [0, 0, 0], radius: 0, min: [0, 0, 0], max: [0, 0, 0] };
  geo.boundingSphere = new Sphere(new Vector3(...b.center), b.radius);
  geo.boundingBox = new Box3(new Vector3(...b.min), new Vector3(...b.max));
  const mesh = new Mesh(geo, material);
  mesh.name = material.name;
  mesh.frustumCulled = true;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.matrixAutoUpdate = false;
  // Never picked and never in a pointer ray's way (scene.tsx's occlusion test casts rays at its occluders).
  mesh.raycast = () => {};
  // Not a card (farCardMeshes), like the shells.
  mesh.userData.sectVeg = true;
  return mesh;
}

/** The trunks' triangles per tree. */
export const TRUNK_TRIANGLES = TRUNK_QUAD.indices.length / 3;

/** Frees every batch's buffers and the chunk's shared shell material and trunk material once. */
export function disposeShellMeshes(meshes: readonly Mesh[]): void {
  const materials = new Set<Material>();
  for (const mesh of meshes) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
    materials.add(mesh.material as Material);
  }
  for (const material of materials) material.dispose();
}

/**
 * The baked far-tree card meshes (material trees.cards.*) the shells replace in these roots. Left
 * out: the backdrop's per-area stand-ins (extras.proxyOf: scene.tsx World shows and hides them by
 * the area's own chunk, and no shells stand in for them), click targets' vegetation (in the set's
 * hotspot lists, or tagged with a hotspot: their cards keep the highlight and the pick), and the
 * shells and trunks themselves.
 */
export function farCardMeshes(roots: readonly Object3D[], hotspotMeshes: ReadonlyMap<string, readonly Mesh[]>): Mesh[] {
  const hot = new Set<Object3D>();
  for (const list of hotspotMeshes.values()) for (const m of list) hot.add(m);
  const out: Mesh[] = [];
  for (const r of roots) {
    r.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || m.userData?.sectVeg) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (mats.length === 0 || !mats.every((mat) => mat && isTreeCardMaterial(mat))) return;
      if (proxyOf(m) !== null || hot.has(m) || typeof m.userData?.hotspot === "string") return;
      out.push(m);
    });
  }
  return out;
}
