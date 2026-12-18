/**
 * Extra frustum tests for the long, narrow objects in this valley. The
 * renderer already tests a sphere. Behind a gate, or under the oblique
 * water camera, that sphere can contain the eye and still have every
 * triangle off screen. Never use the main view to decide what the water,
 * a shadow map, or a reflection probe can see.
 */
import {
  Box3, type BufferGeometry, type Camera, DynamicDrawUsage, Frustum,
  InstancedBufferGeometry, InstancedInterleavedBuffer, InstancedMesh, InterleavedBufferAttribute,
  Matrix4, type Mesh, type Object3D, type Scene,
} from "three";
import { VEG_LOOK } from "@/lib/sect/veg";

const identity = new Matrix4();
const stride = 12;
const shellScale = 1 + VEG_LOOK.displace.amount;

// A second, compact instance stream. Leave the complete draw intact for
// tooling, preparation and other views. The only duplicated mesh data are
// the two small unit shells. Preserve source order and never compact the
// source in place. A one-pixel camera shift often needs no upload at all.
class CrownStream {
  readonly geometry = new InstancedBufferGeometry();
  private readonly stream: InstancedInterleavedBuffer;
  private readonly previous: Int32Array;
  private readonly radii: Float32Array;

  constructor(readonly source: InstancedBufferGeometry) {
    const count = source.instanceCount;
    this.previous = new Int32Array(count).fill(-1);
    this.radii = new Float32Array(count);
    const shape = source.attributes.iShape.array;
    for (let i = 0, j = 0; i < count; i++, j += 4) {
      // The shader clamps the displaced boughs and sprays inside this
      // same sphere. Guard float roundoff at the clipping planes.
      this.radii[i] = shellScale * Math.max(shape[j], shape[j + 1], shape[j + 2]) + .08;
    }
    const g = this.geometry;
    const b = this.stream = new InstancedInterleavedBuffer(new Float32Array(count * stride), stride);
    b.setUsage(DynamicDrawUsage);
    g.setIndex(source.index!.clone());
    g.setAttribute("position", source.attributes.position.clone());
    g.setAttribute("aCrownPart", source.attributes.aCrownPart.clone());
    g.setAttribute("iCenter", new InterleavedBufferAttribute(b, 3, 0));
    g.setAttribute("iShape", new InterleavedBufferAttribute(b, 4, 3));
    g.setAttribute("iParams", new InterleavedBufferAttribute(b, 4, 7));
    g.setAttribute("iDepth", new InterleavedBufferAttribute(b, 1, 11));
    g.boundingBox = source.boundingBox;
    g.boundingSphere = source.boundingSphere;
    source.addEventListener("dispose", () => g.dispose());
  }

  select(planes: Frustum["planes"]): InstancedBufferGeometry | null {
    const { source, geometry, stream, previous, radii } = this;
    const { iCenter, iShape, iParams, iDepth } = source.attributes;
    const p = iCenter.array, r = iShape.array, q = iParams.array, d = iDepth.array;
    const data = stream.array;
    let size = 0, first = source.instanceCount, end = 0;
    next: for (let i = 0, j = 0; i < source.instanceCount; ++i, j += 3) {
      const x = p[j], y = p[j + 1], z = p[j + 2];
      for (let k = 0; k < 6; ++k) {
        const plane = planes[k], n = plane.normal;
        if (x*n.x + y*n.y + z*n.z + plane.constant < -radii[i]) continue next;
      }
      const slot = size++;
      if (previous[slot] === i) continue;
      previous[slot] = i;
      first = Math.min(first, slot);
      end = size;
      const a = slot * stride, b = i * 4;
      data[a] = x;
      data[a + 1] = y;
      data[a + 2] = z;
      for (let k = 0; k < 4; k++) {
        data[a + k + 3] = r[b + k];
        data[a + k + 7] = q[b + k];
      }
      data[a + 11] = d[i];
    }
    if (!size) return null;
    if (end > first) {
      stream.addUpdateRange(stride * first, stride * (end - first));
      stream.needsUpdate = true;
    }
    geometry.instanceCount = size;
    geometry.setDrawRange(source.drawRange.start, source.drawRange.count);
    return geometry;
  }
}

// The packed vertices often cover [-1,1]; their node scale can be
// hundreds of metres. A two-unit guard in mesh space would admit most
// of the valley. Cache a world box shared by the two cameras, and
// invalidate it on moved props, new bounds and streamed replacements.
const bounds = new WeakMap<Mesh, { matrix: Matrix4; local: Box3; world: Box3 }>();

function worldBounds(mesh: Mesh, box: Box3): Box3 {
  let b = bounds.get(mesh);
  if (b) {
    if (b.matrix.equals(mesh.matrixWorld) && b.local.equals(box)) return b.world;
  } else {
    b = { matrix: new Matrix4(), local: new Box3(), world: new Box3() };
    bounds.set(mesh, b);
  }
  b.matrix.copy(mesh.matrixWorld);
  b.local.copy(box);
  return b.world.copy(box).applyMatrix4(b.matrix).expandByScalar(2);
}

type View = "flight" | "pond";
const streams = new WeakMap<BufferGeometry, Partial<Record<View, CrownStream>>>();

function crowns(g: InstancedBufferGeometry, view: View, frustum: Frustum) {
  let pair = streams.get(g);
  if (!pair) streams.set(g, pair = {});
  const stream = pair[view] ??= new CrownStream(g);
  return stream.select(frustum.planes);
}

/**
 * Scope selection to a single camera render. The scene callback runs
 * after three updates world matrices, before it builds the draw list,
 * including the real subpixel projection and the pond's oblique near
 * plane. A try/finally at each caller restores even a failed render.
 */
export class ViewCull {
  private readonly vp = new Matrix4();
  private readonly mvp = new Matrix4();
  private readonly world = new Frustum();
  private readonly local = new Frustum();
  private readonly box = new Box3();
  private readonly outside: Mesh[] = [];
  private readonly changed: Mesh[] = [];
  private readonly original: BufferGeometry[] = [];
  private previous: Scene["onBeforeRender"] | null = null;
  private target: Camera | null = null;
  private readonly enabled: boolean;
  private readonly forest: boolean;

  constructor(private readonly view: View, options = new URLSearchParams(
    typeof window === "undefined" ? "" : window.location.search,
  )) {
    this.enabled = options.get("cull") !== "0";
    this.forest = options.get("cull") !== "box";
  }

  begin(scene: Scene, camera: Camera) {
    if (!this.enabled || camera.layers.mask !== 1) return;
    this.target = camera;
    this.previous = scene.onBeforeRender;
    scene.onBeforeRender = this.prepare;
  }

  private readonly prepare: Scene["onBeforeRender"] = (...args) => {
    const [, scene, cam] = args;
    this.previous!.apply(scene, args);
    if (cam !== this.target) return;
    scene.onBeforeRender = this.previous!;
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.world.setFromProjectionMatrix(this.vp);
    scene.traverseVisible(this.visit);
  };

  private readonly visit = (o: Object3D) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !mesh.frustumCulled || !(mesh.layers.mask & 1)) return;
    // Each static karst sector has a box around all its sheared blocks.
    // The geometry's own bounds only describe one untransformed block.
    if (mesh.userData.sectKarst && mesh instanceof InstancedMesh && mesh.boundingBox) {
      if (!this.world.intersectsBox(worldBounds(mesh, mesh.boundingBox))) this.hide(mesh);
      return;
    }
    const g = mesh.geometry;
    if (!g.boundingBox || g.boundingBox.isEmpty()) return;
    const isCrown = this.forest && mesh.userData.sectVeg && g.userData.crownRadius !== undefined;
    if (!isCrown) {
      // Leave shader-placed geometry, skinned or moving props, material
      // groups and instanced meshes to their ordinary visibility rules.
      const mat = mesh.material;
      if (Array.isArray(mat) || !mat.userData.baked || mesh.morphTargetInfluences ||
          "isInstancedMesh" in mesh || "isSkinnedMesh" in mesh ||
          "isInstancedBufferGeometry" in g || (g.index?.count ?? 0) < 768) return;
      if (!this.world.intersectsBox(worldBounds(mesh, g.boundingBox))) this.hide(mesh);
      return;
    }
    const f = mesh.matrixWorld.equals(identity) ? this.world :
      this.local.setFromProjectionMatrix(this.mvp.multiplyMatrices(this.vp, mesh.matrixWorld));
    if (g.boundingSphere && !f.intersectsSphere(g.boundingSphere)) return;
    if (!f.intersectsBox(this.box.copy(g.boundingBox).expandByScalar(2))) {
      this.hide(mesh);
      return;
    }
    const selected = crowns(g as InstancedBufferGeometry, this.view, f);
    if (!selected) return this.hide(mesh);
    this.changed.push(mesh);
    this.original.push(g);
    mesh.geometry = selected;
  };

  private hide(mesh: Mesh) {
    // Disabling the world bit leaves the independent shaft camera's
    // layer and any children of this object completely untouched.
    mesh.layers.disable(0);
    this.outside.push(mesh);
  }

  end(scene: Scene) {
    if (!this.previous) return;
    scene.onBeforeRender = this.previous;
    this.previous = null;
    this.target = null;
    for (const mesh of this.outside) mesh.layers.enable(0);
    for (let i = 0; i < this.changed.length; ++i) this.changed[i].geometry = this.original[i];
    this.outside.length = this.changed.length = this.original.length = 0;
  }
}
