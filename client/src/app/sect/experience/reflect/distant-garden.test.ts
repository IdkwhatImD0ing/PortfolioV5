import { BufferGeometry, Group, Mesh, MeshBasicMaterial, ShaderLib, ShaderMaterial, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { distantGarden } from "./distant-garden";

function scene() {
  const root = new Group();
  const base = new MeshBasicMaterial({ vertexColors: true });
  const list: Mesh[] = [0,1,2,3].map(i => {
    const mesh = new Mesh(new BufferGeometry(),base);
    mesh.name = "proxyabodec"+i;
    return mesh;
  });
  root.add(...list);
  const proxies = new Map([["abode",list]]);
  return { root, proxies, list, base };
}

describe("Distant grove and falling water", () => {
  it.each([true,false])("switches the trees and shared water on the same frame, low=%s", low => {
    const {root,proxies,list,base} = scene();
    const sheet = new ShaderMaterial();
    const steps = distantGarden(root,proxies,low,sheet);
    let last = steps.next(), slices = 0;
    while (!last.done) {
      expect(list).toHaveLength(4);
      expect(list[2].material).toBe(base);
      last = steps.next();
      ++slices;
    }
    expect(slices).toBeGreaterThan(8);
    expect(root.children).toHaveLength(4);
    expect(last.value).toBeTypeOf("function");
    last.value!();
    expect(root.children).toHaveLength(6);
    expect(list).toEqual(root.children);
    expect(list[0].material).toBe(base);
    expect(list[1].material).toBe(base);
    expect(list[2].material).not.toBe(base);
    expect(list[2].material).toBe(list[3].material);
    const stage = { ...ShaderLib.basic, uniforms: {} };
    const ground = list[2].material as MeshBasicMaterial;
    ground.onBeforeCompile(stage as Parameters<typeof ground.onBeforeCompile>[0],{} as WebGLRenderer);
    expect(stage.fragmentShader).toContain("textureLod(tDistantLawn");
    expect(stage.vertexShader).toContain("vDistantLawn = (modelMatrix");
    for (const mesh of list.slice(4)) {
      expect(mesh.userData.proxyOf).toBe("abode");
      const geo = mesh.geometry;
      expect(geo.index!.count).toBeLessThan(21000);
      expect(Math.max(...geo.index!.array)).toBeLessThan(geo.attributes.position.count);
    }
    const fall = list[5];
    expect(fall.material).toBe(sheet);
    const geo = fall.geometry, count = geo.attributes.position.count;
    for (const attr of ["uv","color","aPour","aFall"]) expect(geo.attributes[attr].count).toBe(count);
    // The main stream and slower side spill must both terminate
    // below the same pool, even on the sparsest geometry.
    const bed = [Infinity,Infinity];
    for (let i = 0; i < count; ++i) {
      const branch = geo.attributes.aPour.getX(i);
      bed[branch] = Math.min(bed[branch],geo.attributes.position.getY(i));
    }
    expect(Math.max(...bed)).toBeLessThan(249.82);
    geo.computeBoundingBox();
    expect(geo.boundingBox!.max.y).toBeCloseTo(296.905,3);
    expect(geo.boundingBox!.min.y).toBeLessThan(249.82);
    expect(distantGarden(root,proxies,low,sheet).next()).toEqual({ done:true,value:undefined });
  });

  it("leaves a cancelled set and a re-packed backdrop untouched", () => {
    const { root,proxies,list,base } = scene();
    const pending = distantGarden(root,proxies,false,new ShaderMaterial());
    pending.next();
    pending.next();
    pending.return(undefined);
    expect(root.children).toEqual(list);
    expect(list).toHaveLength(4);
    expect(list[2].material).toBe(base);
    list[2].name = "rear";
    expect(distantGarden(root,proxies,false).next().done).toBe(true);
  });
});
