import {
  BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, Raycaster, ShaderLib, Texture, Vector3,
  type WebGLRenderer,
} from "three";
import { describe, expect, it } from "vitest";
import { finishBank } from "./bank";
import { libraryPond } from "./library-pond";
import { LOTUS, lotusRim, LotusShade } from "./library-water";

const original = () => [38394,750,28398].map(n=>{
  const g = new BufferGeometry().setIndex(new BufferAttribute(new Uint16Array(n),1));
  return new Mesh(g,new MeshBasicMaterial());
});

describe("Library lotus pond", () => {
  it("leaves the pickable export intact if only the ground arrived", () => {
    const root = new Group(), parts = original().slice(0,2);
    root.add(...parts);
    finishBank(libraryPond(root,{ value:0 },true,new Texture(),parts,{ value:0 }));
    expect(root.children).toEqual(parts);
    expect(parts.every(m=>m.visible)).toBe(true);
  });

  it.each([true,false])("keeps the surface and blossoms pickable in the same place (low=%s)",low=>{
    const root = new Group(), old = original();
    root.add(...old);
    const targets: Mesh[] = old.slice(), highlight = { value:.7 }, clock = { value:0 };
    finishBank(libraryPond(root,clock,low,new Texture(),targets,highlight));
    expect(old.every(m=>!m.visible && targets.includes(m))).toBe(true);
    expect(targets).toHaveLength(6);
    const [,pads,water] = targets.slice(3);
    const { x,z,level } = LOTUS;
    const ray = new Raycaster();
    for (let i=0; i<96; ++i) {
      const a = i*Math.PI/48;
      const r = lotusRim(a)+.31;
      ray.set(new Vector3(x+r*Math.cos(a),level+5,z+r*Math.sin(a)),new Vector3(0,-1,0));
      expect(ray.intersectObject(water)[0]?.point.y).toBeCloseTo(level,4);
    }
    expect(pads.geometry.index!.count/3).toBeGreaterThan(low ? 2400 : 4900);
    for (const m of [water,pads]) {
      const mat = m.material as MeshBasicMaterial;
      const shader = { uniforms:{},vertexShader:ShaderLib.basic.vertexShader,fragmentShader:ShaderLib.basic.fragmentShader };
      mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0],{} as WebGLRenderer);
      expect(shader.uniforms).toHaveProperty("uSectHighlight",highlight);
      if (m===water) {
        expect(shader.uniforms).toHaveProperty("uLotusTime",clock);
        expect(shader.fragmentShader).toContain("sectGrade( lotusWater(sectTexel.r)");
        expect(shader.fragmentShader.includes("#define LOTUS_PLANE")).toBe(!low);
      }
    }
  });

  it("occludes just the water beneath a leaf and its trailing shadow", () => {
    const shade = new LotusShade();
    shade.touch(LOTUS.x,LOTUS.z,.7,.9);
    const image = shade.texture().image;
    const n = image.width;
    expect(image.height).toBe(n);
    expect(shade.light[n*(n+1)/2]).toBeLessThan(30);
    expect(shade.light[n*(n+1)/2+2]).toBeGreaterThan(30);
    expect(shade.light[n*(n+1)/2+9]).toBe(255);
    expect(shade.light[0]).toBe(255);
  });
});
