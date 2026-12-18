import { readFileSync } from "node:fs";
import { DoubleSide, Group, Mesh, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { describe, expect, it, vi } from "vitest";
import { addCausewayRocksSliced } from "./causeway-rocks";
import { mirrorRim } from "./gate-slopes-rim";
import { rimHigh, rimLow } from "./gate-slopes-rim-light";

const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json","utf8"));

describe("the outer lip of the Mirror balustrade", () => {
  it.each([true,false])("seats the lawn above stone in the old headwall draw, low=%s", async low => {
    async function scene(enabled:boolean) {
      const root = new Group(), rock = new Mesh();
      rock.name = "bakedcraftmirrorrock";
      root.add(rock);
      const keys = {...rev,"low/mirror.glb.gz":enabled ? rev["low/mirror.glb.gz"] : "stale"};
      const cliff = (await addCausewayRocksSliced([root],"mirror",low,null,{now:()=>0},
        {rev:keys,proxies:new Map<string,Mesh[]>()}))!;
      expect(root.children).toHaveLength(2);
      expect(cliff.material).toBe(rock.material);
      return cliff.geometry;
    }
    const g = await scene(true), before = await scene(false);
    const count = atob(low ? rimLow : rimHigh).length;
    expect(count).toBeLessThan(low ? 300 : 540);
    const p = g.attributes.position, start = before.attributes.position.count;
    expect(p.count).toBe(start+count);
    for (const key of ["position","color"]) {
      const old = before.attributes[key], current = g.attributes[key];
      expect(old.array.every((v,i)=>current.array[i]===v)).toBe(true);
    }
    // The handrail runs around a 52 m radius. Maintain a planting strip
    // between the verge and the nearest chips, including the sunken toes.
    let clear = Infinity;
    for (let i=start;i<p.count;i++) clear = Math.min(clear,Math.hypot(p.getX(i)+95,p.getZ(i)+185));
    expect(clear).toBeGreaterThan(52.8);
    const tree = new MeshBVH(g);
    const ray = new Ray(new Vector3(),new Vector3(0,-1,0));
    for (const [x,z] of [[-118.4,-134.8],[-122.7,-136.6],[-125.6,-138.1]]) {
      ray.origin.set(x,72,z);
      expect(tree.raycastFirst(ray,DoubleSide)?.point.y).toBeGreaterThan(69.65);
    }
  });

  it("requires matching Mirror packs and allows a clean comparison", () => {
    expect(mirrorRim(rev)).toBe(true);
    expect(mirrorRim({...rev,"mirror.glb.gz":"stale"})).toBe(false);
    vi.stubGlobal("window",{location:{search:"?mirrorRim=0&lowRock=0"}});
    try { expect(mirrorRim(rev)).toBe(false); }
    finally { vi.unstubAllGlobals(); }
  });
});
