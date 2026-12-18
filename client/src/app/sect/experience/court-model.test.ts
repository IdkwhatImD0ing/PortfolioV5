import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { architectureGeometry } from "./architecture-geometry";
import { courtModel } from "./court-model";
import { GATE_POSTS } from "./gate-post-geometry";

describe("gate reflection silhouette", () => {
  it("meets both sides of the actual gate and octagonal lamp feet at floor height", () => {
    const proxy = courtModel();
    const fitted = architectureGeometry("gate", false)!;
    const geometry = new BufferGeometry();
    geometry.setAttribute("position",new Float32BufferAttribute(fitted.pos,3));
    geometry.setIndex(fitted.index);
    const stone = new Mesh(geometry,new MeshBasicMaterial({side: DoubleSide}));

    // Probe the broad foot, the thin drum seats and the drum profiles
    // above. Use the addition the browser displays as ground truth.
    const error = (x:number,y:number,z:number,dx:number,dz:number) => {
      const ray = new Raycaster(new Vector3(x,y,z),new Vector3(dx,0,dz).normalize());
      const real = ray.intersectObject(stone)[0].distance;
      const reflected = ray.intersectObject(proxy.mesh)[0].distance;
      return Math.abs(real-reflected);
    };
    for (const [x] of GATE_POSTS) for (const s of [-1,1]) {
      expect(error(x+s*1.55,40.032,12,-s,0)).toBeLessThan(.005);
      expect(error(x+.42,40.032,12+3*s,0,-s)).toBeLessThan(.005);
      expect(error(x,40.032,12+3*s,0,-s)).toBeLessThan(.005);
      expect(error(x+1,40.032,12+s*2,-1,0)).toBeLessThan(.005);
      expect(error(x+.16,41.734,12+3*s,0,-s)).toBeLessThan(.03);
    }
    for (const z of [-14,-2,20]) for (const s of [-1,1]) {
      expect(error(s*8,40.032,z+2,0,-1)).toBeLessThan(.005);
      expect(error(s*8-1,40.032,z-1,1,1)).toBeLessThan(.005);
    }
    expect(proxy.scene.children).toEqual([proxy.mesh]);
    expect(proxy.mesh.geometry.index!.count/3).toBeLessThan(6000);
    geometry.dispose();
    stone.material.dispose();
    proxy.dispose();
  });
});
