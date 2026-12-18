import { describe, expect, it, vi } from "vitest";
import {
  BoxGeometry, type InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  PerspectiveCamera, Scene, ShaderMaterial, type WebGLRenderer,
} from "three";
import { SHAFT_LAYER } from "./post/shafts";
import { createShellMesh } from "./veg-mesh";
import { ViewCull } from "./view-cull";

function camera(x = 0) {
  const c = new PerspectiveCamera(60, 1, .1, 300);
  c.position.set(x, 0, 0);
  c.updateMatrixWorld();
  return c;
}

function render(scene: Scene, c: PerspectiveCamera, selection: ViewCull, inspect: () => void) {
  selection.begin(scene, c);
  try {
    scene.updateMatrixWorld();
    // Scene callbacks take a render target as their last parameter,
    // unlike the inherited mesh callback in three's declarations.
    const before = scene.onBeforeRender as unknown as (r: WebGLRenderer, s: Scene, c: PerspectiveCamera, target: null) => void;
    before.call(scene, {} as WebGLRenderer, scene, c, null);
    inspect();
  } finally {
    selection.end(scene);
  }
}

function forest() {
  const src = [0, 70, 12, 90];
  return createShellMesh({
    count: 4, clustered: true,
    center: Float32Array.from(src.flatMap(x => [x, 0, -20])),
    shape: Float32Array.from(src.flatMap((_, i) => [1, 1 + .25*i, 1, 0])),
    params: Float32Array.from(src.flatMap((_, i) => [0, .125*i, 1, 0])),
    depth: Float32Array.from(src.map((_, i) => .25*i)),
    bounds: { min: [-3, -3, -23], max: [93, 3, -17], center: [45, 0, -20], radius: 48 },
  }, new ShaderMaterial());
}

describe("per-camera culling", () => {
  it("leaves the source and the pond's independent instance order untouched between views", () => {
    const mesh = forest();
    const source = mesh.geometry as InstancedBufferGeometry;
    const scene = new Scene().add(mesh);
    const main = new ViewCull("flight"), water = new ViewCull("pond");
    const inspect = () => mesh.geometry as InstancedBufferGeometry;
    const dispose = vi.fn();
    const flight = () => {
      const g = inspect();
      expect(g).not.toBe(source);
      // A crown on the right plane survives even with its centre outside.
      expect(g.instanceCount).toBe(2);
      expect(g.attributes.iCenter.getX(0)).toBe(0);
      expect(g.attributes.iCenter.getX(1)).toBe(12);
      expect(g.attributes.iShape.getY(1)).toBe(1.5);
      expect(g.attributes.iParams.getY(1)).toBe(.25);
      expect(g.attributes.iDepth.getX(1)).toBe(.5);
      expect(g.drawRange).toEqual(source.drawRange);
      g.addEventListener("dispose", dispose);
    };
    render(scene, camera(), main, flight);
    expect(inspect()).toBe(source);
    render(scene, camera(70), water, () => {
      expect(inspect().instanceCount).toBe(1);
      expect(inspect().attributes.iCenter.getX(0)).toBe(70);
      inspect().addEventListener("dispose", dispose);
    });
    source.setDrawRange(96, 24);
    render(scene, camera(), main, flight);
    expect(source.instanceCount).toBe(4);
    expect(source.attributes.iCenter.getX(1)).toBe(70);
    source.dispose();
    expect(dispose).toHaveBeenCalledTimes(2);
  });

  it("restores a hidden box after a failed draw and keeps the sun and children independent", () => {
    const wall = new Mesh(new BoxGeometry(1, 100, 1, 1, 100, 1), new MeshBasicMaterial());
    wall.geometry.computeBoundingBox();
    wall.geometry.computeBoundingSphere();
    wall.material.userData.baked = true;
    wall.position.set(32, 0, -20);
    wall.layers.enable(SHAFT_LAYER);
    const child = new Mesh();
    wall.add(child);
    const scene = new Scene().add(wall);
    const prior = scene.onBeforeRender = vi.fn();
    const main = new ViewCull("flight");
    expect(() => render(scene, camera(), main, () => {
      expect(wall.layers.isEnabled(0)).toBe(false);
      expect(wall.layers.isEnabled(SHAFT_LAYER)).toBe(true);
      expect(wall.visible && child.visible && child.layers.isEnabled(0)).toBe(true);
      throw new Error("lost context");
    })).toThrow("lost context");
    expect(scene.onBeforeRender).toBe(prior);
    expect(prior).toHaveBeenCalledOnce();
    expect(wall.layers.isEnabled(0)).toBe(true);
    wall.frustumCulled = false;
    render(scene, camera(), main, () => expect(wall.layers.isEnabled(0)).toBe(true));
    wall.frustumCulled = true;
    render(scene, camera(31), main, () => expect(wall.layers.isEnabled(0)).toBe(true));
  });

  it("keeps the guard in metres across packed node scales and rechecks shared bounds", () => {
    const g = new BoxGeometry(.01, 2, .01, 1, 100, 1);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    const mat = new MeshBasicMaterial();
    mat.userData.baked = true;
    const wall = new Mesh(g, mat);
    wall.scale.setScalar(170);
    wall.position.set(32, 0, -20);
    const near = wall.clone();
    near.position.x = 3;
    const scene = new Scene().add(wall, near);
    const view = new ViewCull("flight");
    const visible = () => expect(wall.layers.isEnabled(0)).toBe(true);
    const hidden = () => expect(wall.layers.isEnabled(0)).toBe(false);
    render(scene, camera(), view, () => {
      hidden();
      expect(near.layers.isEnabled(0)).toBe(true);
    });
    wall.position.x = 14;
    render(scene, camera(), view, visible);
    wall.position.x = 32;
    render(scene, camera(), new ViewCull("pond"), hidden);
    g.boundingBox!.min.x = -.2;
    render(scene, camera(), view, visible);
    expect(g.boundingBox!.max.y).toBe(1);
  });

  it("uses the whole karst sector and preserves the two metre guard for each camera", () => {
    const wall = new InstancedMesh(new BoxGeometry(1,100,1), new MeshBasicMaterial(), 2);
    wall.setMatrixAt(0, new Matrix4().makeTranslation(4,0,0));
    wall.setMatrixAt(1, new Matrix4().makeTranslation(-20,0,0));
    wall.computeBoundingBox();
    wall.position.set(52,0,-20);
    wall.layers.enable(SHAFT_LAYER);
    const scene = new Scene().add(wall);
    const flight = new ViewCull("flight");
    const visible = () => expect(wall.layers.isEnabled(0)).toBe(true);
    const hidden = () => expect(wall.layers.isEnabled(0)).toBe(false);
    // Unmarked instances can have shader-driven motion.
    render(scene,camera(),flight,visible);
    wall.userData.sectKarst = true;
    render(scene,camera(),flight,() => {
      hidden();
      expect(wall.layers.isEnabled(SHAFT_LAYER)).toBe(true);
    });
    visible();
    // The near edge is 31.5 m to the right at a depth of 20.5 m.
    // It just misses this view without the world-space margin.
    render(scene,camera(18),flight,visible);
    render(scene,camera(32),new ViewCull("pond"),visible);
    render(scene,camera(),new ViewCull("flight",new URLSearchParams("cull=0")),visible);
    wall.dispose();
    wall.geometry.dispose();
    wall.material.dispose();
  });

  it("does not select against an unrelated capture, a warmup or a disabled filter", () => {
    const scene = new Scene(), mesh = forest();
    scene.add(mesh);
    const g = mesh.geometry;
    const check = () => expect(mesh.geometry).toBe(g);
    const c = camera();
    c.layers.set(SHAFT_LAYER);
    const main = new ViewCull("flight");
    render(scene, c, main, check);
    render(scene, camera(), new ViewCull("flight", new URLSearchParams("cull=0")), check);
    mesh.frustumCulled = false;
    render(scene, camera(23), main, check);
    mesh.frustumCulled = true;
    render(scene, camera(40), main, () => expect(mesh.layers.isEnabled(0)).toBe(false));
    expect(mesh.layers.isEnabled(0)).toBe(true);
  });
});
