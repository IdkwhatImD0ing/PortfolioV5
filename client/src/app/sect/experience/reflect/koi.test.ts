import {
  BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene,
  ShaderLib, type WebGLRenderer, type WebGLRenderTarget,
} from "three";
import { describe, expect, it } from "vitest";
import type { LoadedSet } from "../assets";
import { patchMaterial } from "../materials";
import type { ReflectFrame } from "./index";
import { dressKoiPool } from "./koi";
import { KoiMirror, registerPool } from "./koi-mirror";

/** A triangulated pool in the same atlas slot, with empty indices for
 * the rest of that primitive. The source geometry remains the pick mesh. */
function surveyedPool() {
  const position = new BufferAttribute(new Float32Array(19445*3),3);
  const ix = new Uint16Array(78936).fill(180);
  const scale = 7.61161;
  const span = Math.sqrt(132.1) / scale;
  let k = 0;
  for (let z = 0; z <= 10; ++z) {
    for (let x = 0; x <= 14; ++x) {
      const i = z*15+x;
      position.setXYZ(i,(x/14-.5)*span,(249.82-249.594)/scale,(z/10-.5)*span);
      if (!x || !z) continue;
      ix.set([i-16,i-1,i, i-16,i,i-15],k);
      k += 6;
    }
  }
  const geometry = new BufferGeometry().setIndex(new BufferAttribute(ix,1)).setAttribute("position",position);
  const mat = new MeshBasicMaterial({ name: "baked.abode_A0" });
  const highlight = { value: .28 };
  patchMaterial(mat, { lit: true, exposure: 1, highlight });
  const fish = new Mesh(geometry, mat);
  fish.position.set(208.285,249.594,-1339.234);
  fish.scale.setScalar(scale);
  const root = new Group();
  root.add(fish);
  return { root, fish, highlight };
}

describe("the two sides of the Koi Pool", () => {
  it.each([false,true])("keeps the fish under the film and the whole mesh clickable (low=%s)", low => {
    const { root, fish, highlight } = surveyedPool();
    const clock = { value: 0 };
    const pool = [fish];
    dressKoiPool(root,new Map([["fact:6",pool]]),clock,low);
    expect(pool).toHaveLength(1);
    expect(fish.geometry.index!.count).toBe(78936);
    const film = root.getObjectByName("sect.koi.water") as Mesh<BufferGeometry, MeshBasicMaterial>;
    expect(film.geometry.index!.count).toBe(840);
    expect(film.geometry.attributes.position).toBe(fish.geometry.attributes.position);
    expect(film.material.transparent).toBe(true);
    for (const m of [fish,film]) {
      const mat = m.material;
      const shader = { uniforms: {}, vertexShader: ShaderLib.basic.vertexShader, fragmentShader: ShaderLib.basic.fragmentShader };
      mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0], {} as WebGLRenderer);
      expect(shader.uniforms).toHaveProperty("uKoiTime",clock);
      expect(shader.uniforms).toHaveProperty("uSectHighlight",highlight);
      expect(shader.vertexShader.includes("koiPosition(vPool)")).toBe(m===fish);
      expect(shader.fragmentShader.includes("#define KOI_PLANE")).toBe(m===film && !low);
      expect(shader.fragmentShader.includes("if (onPool) discard")).toBe(m===fish);
    }
  });

  it("isolates the mirror view, caches a frozen pose and releases a dropped pool", () => {
    const root = new Group();
    const water = registerPool(root);
    const wall = new Mesh(new BufferGeometry(),new MeshBasicMaterial({ name: "sect.waterfall.sheet" }));
    const surface = new Mesh(new BufferGeometry(),new MeshBasicMaterial({ name: "sect.koi.water" }));
    root.add(wall,surface);
    const area: LoadedSet = {
      id: "abode", ready: true, drawn: true, scenes: [root], need: [1300,1450], far: false,
      hotspotMeshes: new Map(), cardMaterials: [], proxies: new Map(), pond: null, litMaterials: 0,
      waterfallMeshes: 1, bytes: 0, tris: 0, textures: [],
    };
    const camera = new PerspectiveCamera(45,16/9,.1,400);
    camera.position.set(189,273,-1293);
    camera.lookAt(208.3,249.82,-1339.23);
    let draws = 0, target: WebGLRenderTarget | null = null;
    const gl = {
      autoClear: false,
      getRenderTarget: () => target,
      setRenderTarget: (t: WebGLRenderTarget | null) => { target = t; },
      render: (scene: Scene) => {
        expect(scene.children).toHaveLength(2);
        expect(scene.children.some(c => (c as Mesh).geometry === wall.geometry)).toBe(true);
        expect(scene.children.some(c => (c as Mesh).geometry === surface.geometry)).toBe(false);
        expect(target?.texture.name).toBe("sect.koi.reflection");
        ++draws;
      },
    };
    const f: ReflectFrame = {
      sets: [area], time: 0, dt: 16, now: 100, quality: "high", lean: false, camera,
      scene: new Scene(), gl: gl as unknown as WebGLRenderer,
    };
    const pass = new KoiMirror();
    pass.update(f);
    expect(draws).toBe(1);
    expect(target).toBeNull();
    expect(gl.autoClear).toBe(false);
    expect(water.uKoiReflect.value).toBe(1);
    expect(water.tKoiPlane.value).not.toBeNull();
    pass.update(f);
    expect(draws).toBe(1);
    f.time = .03;
    pass.update(f);
    expect(draws).toBe(2);
    f.lean = true;
    pass.update(f);
    expect(water.uKoiReflect.value).toBe(0);
    area.dropped = true;
    pass.update(f);
    expect(water.tKoiPlane.value).toBeNull();
    expect(draws).toBe(2);
    pass.dispose();
  });

  it("hands the same clipped target to the visible shore on a seek in either direction", () => {
    const home = new Group(), garden = new Group(), branch = new Mesh();
    garden.add(branch);
    const a = registerPool(home), b = registerPool(garden,[branch]);
    const areas: LoadedSet[] = [home,garden].map((root,i) => ({
      id: i===0 ? "abode" : "library", ready:true,drawn:true,scenes:[root],need:[780,1450],far:false,
      hotspotMeshes:new Map(),cardMaterials:[],proxies:new Map(),pond:null,litMaterials:0,
      waterfallMeshes:i===0 ? 1 : 0,bytes:0,tris:0,textures:[],
    }));
    const camera = new PerspectiveCamera(45,16/9,.1,400), draws: string[] = [];
    const gl = {
      getRenderTarget: () => null, setRenderTarget() {},
      render: (s: Scene) => {
        const leaf = s.children.some(c => (c as Mesh).geometry === branch.geometry);
        draws.push(leaf ? "library" : "abode");
      },
    };
    const f: ReflectFrame = {
      sets: areas,time:0,dt:16,now:100,quality:"high",lean:false,camera,
      scene: new Scene(),gl:gl as unknown as WebGLRenderer,
    };
    const pass = new KoiMirror();
    const spans: string[] = [];
    const timer = {begin:(key: string) => spans.push(key),end:() => spans.push("-")};
    function look(library: boolean) {
      if (library) {
        camera.position.set(103,182,-757);
        camera.lookAt(102.33,164.82,-776.87);
      } else {
        camera.position.set(189,273,-1293);
        camera.lookAt(208.3,249.82,-1339.23);
      }
      camera.updateMatrixWorld();
      pass.update(f,true,timer);
    }
    look(true);
    const target = b.tKoiPlane.value;
    expect(target).not.toBeNull();
    f.time = .015;
    look(true);
    expect(draws).toEqual(["library"]);
    expect(b.uKoiReflect.value).toBe(1);
    pass.update(f,false);
    expect(b.uKoiReflect.value).toBe(0);
    areas.reverse();
    look(false);
    expect(a.tKoiPlane.value).toBe(target);
    expect(b.tKoiPlane.value).toBeNull();
    expect(a.uKoiReflect.value).toBe(1);
    areas.reverse();
    look(true);
    expect(b.tKoiPlane.value).toBe(target);
    expect(a.tKoiPlane.value).toBeNull();
    expect(draws).toEqual(["library","abode","library"]);
    expect(spans).toEqual(["lotus","-","koi","-","lotus","-"]);
    pass.dispose();
    expect(b.tKoiPlane.value).toBeNull();
  });
});
