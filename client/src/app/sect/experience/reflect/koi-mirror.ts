import { Color, Matrix4, Mesh, Scene, Vector2, Vector4, type Object3D, type Texture } from "three";
import type { LoadedSet } from "../assets";
import type { ReflectFrame } from "./index";
import type { SpanTimer } from "./timer";
import { poolBackdrop } from "./koi-model";
import { PondReflector, type PondPlane } from "./pond";

const pool: PondPlane = { level: 249.82, min: [201.47,-1346.2], max: [215.1,-1332.25] };
const lotus: PondPlane = { level: 164.82, min: [94,-785.72], max: [110.77,-768.11] };
const models = new WeakMap<Object3D,readonly Mesh[]>();
const pixels = new Vector2(640,360);
const bindings = new WeakMap<Object3D, ReturnType<typeof registerPool>>();

/** Keep the pass and its texture reference local to a loaded pool. */
export function registerPool(root: Object3D, renderables?: readonly Mesh[]) {
  if (renderables) models.set(root,renderables);
  const uniforms = {
    tKoiPlane: { value: null as Texture | null },
    uKoiVP: { value: new Matrix4() },
    uKoiClamp: { value: new Vector4() },
    uKoiTexel: { value: new Vector2() },
    uKoiReflect: { value: 0 },
  };
  bindings.set(root,uniforms);
  return uniforms;
}

function viewOf(set: LoadedSet) {
  for (const root of set.scenes) {
    const binding = bindings.get(root);
    if (binding) return binding;
  }
}

/** Only these surfaces are visible in the small patch between the white
 * water and the opposite bank. Borrow their geometry, shaders, water
 * clock and wetness. Leave the receiving surface out of its own image. */
function reflectionModel(set: LoadedSet, backdrop: Mesh) {
  const scene = new Scene();
  scene.background = new Color(.028,.04,.063);
  scene.matrixWorldAutoUpdate = false;
  scene.add(backdrop);
  for (const root of set.scenes) root.traverse(node => {
    const m = node as Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const name = m.material.name;
    if (name !== "sect.waterfall.sheet" && name !== "sect.abode.filaments") return;
    m.updateWorldMatrix(true,false);
    const proxy = new Mesh(m.geometry,m.material);
    proxy.name = m.name;
    proxy.matrixAutoUpdate = false;
    proxy.matrixWorldAutoUpdate = false;
    proxy.matrixWorld.copy(m.matrixWorld);
    proxy.renderOrder = m.renderOrder;
    scene.add(proxy);
  });
  return scene;
}

/** The Lotus Pond reflects its real overhanging boughs, new pads and
 * the moving blossom sprays. Open sky is resolved in the water shader.
 * No camera can see both pools within reflection range. During a seek
 * both sets may still be marked drawn for one streaming update. */
function lotusModel(set: LoadedSet) {
  const scene = new Scene();
  scene.background = new Color(.179,.291,.378);
  scene.matrixWorldAutoUpdate = false;
  for (const root of set.scenes) for (const m of models.get(root) ?? []) {
    m.updateWorldMatrix(true,false);
    const proxy = new Mesh(m.geometry,m.material);
    proxy.matrixAutoUpdate = false;
    proxy.matrixWorldAutoUpdate = false;
    proxy.matrixWorld.copy(m.matrixWorld);
    scene.add(proxy);
  }
  return scene;
}

export class KoiMirror {
  private readonly pass = new PondReflector(1);
  private source?: LoadedSet;
  private model?: Scene;
  private backdrop?: ReturnType<typeof poolBackdrop>;
  private receiver?: ReturnType<typeof registerPool>;
  private readonly last = new Matrix4();
  private clock = -Infinity;

  constructor() {
    this.pass.target.texture.name = "sect.koi.reflection";
  }

  update(f: ReflectFrame, enabled = true, timer?: Pick<SpanTimer,"begin"|"end"> | null) {
    const eye = f.camera.position;
    let set: LoadedSet | undefined;
    for (const candidate of f.sets) {
      if (!candidate.drawn || !candidate.ready || candidate.dropped || candidate.freed) continue;
      // The pools are over 560 metres apart along z alone. Resolve
      // an overlap by position, regardless of load order or direction.
      if ((candidate.id === "abode" && Math.abs(eye.z+1339.23) < 161) ||
          (candidate.id === "library" && Math.abs(eye.z+776.87) < 161)) {
        set = candidate;
        break;
      }
    }
    if (this.source && this.source !== set) this.dispose();
    if (!set) return;
    const water = this.receiver ?? viewOf(set);
    if (!water) return;
    water.uKoiReflect.value = 0;
    if (f.lean || !enabled) return;
    const library = set.id==="library";
    const plane = library ? lotus : pool;
    const dx = eye.x-(library ? 102.33 : 208.28), dy = eye.y-plane.level, dz = eye.z+(library ? 776.87 : 1339.23);
    const distance = Math.sqrt(dx*dx + dy*dy + dz*dz);
    if (distance >= 161 || dy < .1) return;
    const image = this.pass.aim(f.camera,plane,pixels);
    if (!image) return;
    if (!this.model) {
      this.receiver = water;
      this.source = set;
      if (library) this.model = lotusModel(set);
      else {
        this.backdrop = poolBackdrop();
        this.model = reflectionModel(set,this.backdrop);
      }
    }
    const refresh = library ? Math.abs(f.time-this.clock) >= 1/24 : this.clock !== f.time;
    if (refresh || !this.last.equals(image.matrix)) {
      this.model.fog = f.scene.fog;
      timer?.begin(library ? "lotus" : "koi");
      try {
        this.pass.draw(f.gl,this.model);
      } finally {
        timer?.end();
      }
      this.clock = f.time;
      this.last.copy(image.matrix);
      water.tKoiPlane.value = this.pass.target.texture;
      water.uKoiVP.value.copy(image.matrix);
      water.uKoiTexel.value.copy(image.texel);
      water.uKoiClamp.value.copy(image.clamp);
    }
    const t = Math.max(0,Math.min(1,(161-distance)/49,(dy-.1)/2));
    water.uKoiReflect.value = t*t*(3-2*t);
  }

  dispose() {
    if (this.receiver) {
      this.receiver.tKoiPlane.value = null;
      this.receiver.uKoiReflect.value = 0;
      this.receiver = undefined;
    }
    this.clock = -Infinity;
    this.backdrop?.geometry.dispose();
    this.backdrop?.material.dispose();
    this.backdrop = undefined;
    this.model?.clear();
    this.model = undefined;
    this.source = undefined;
    this.pass.dispose();
  }
}
