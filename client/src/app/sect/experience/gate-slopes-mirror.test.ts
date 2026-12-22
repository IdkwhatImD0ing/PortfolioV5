import { readFileSync } from "node:fs";
import { BufferAttribute, BufferGeometry, Group, Matrix4, type Mesh, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { describe, expect, it, vi } from "vitest";
import paths from "@/lib/sect/bridge-paths.json";
import { addCauseway } from "./causeway";
import { addCausewayRocksSliced } from "./causeway-rocks";
import { mirrorSkirt } from "./gate-slopes-mirror";
import { mirrorColumns, mirrorLedge, mirrorRows } from "./gate-slopes-mirror-light";

const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json","utf8"));
function setup() {
  const root = new Group(), proxies = new Map<string,Mesh[]>([["mirror",[]]]);
  addCauseway(root,"global",rev,null,proxies);
  const [,crest] = proxies.get("mirror")!;
  const g = crest.geometry;
  return {root,proxies,crest,g,p:g.attributes.position,c:g.attributes.color,ix:g.index!};
}

describe("Mirror Lake as seen through the Mountain Gate",() => {
  it.each([false,true])("shares the temporary crest, preserves all existing buffers and keeps a bounded tail, low=%s",async low => {
    const {root,proxies,crest,g,p,c,ix} = setup();
    const before = [p,c,ix].map(a=>a.array.slice());
    const group = proxies.get("mirror")!.slice(), surface = crest.material;
    await addCausewayRocksSliced([root],"global",low,null,{now:()=>0},{proxies,rev});
    expect(proxies.get("mirror")).toEqual(group);
    expect(crest.material).toBe(surface);
    expect(crest.geometry).toBe(g);
    expect(crest.userData.proxyOf).toBe("mirror");
    expect(g.index!.array).toBeInstanceOf(Uint16Array);
    const extra = g.index!.count-ix.count;
    expect(extra/3).toBeGreaterThan(1_000);
    expect(extra/3).toBeLessThan(1_620);
    expect(28*(g.attributes.position.count-p.count)+2*extra).toBeLessThan(31*1024);
    expect(g.index!.array.every(k=>k<g.attributes.position.count)).toBe(true);
    expect(g.attributes.color.count).toBe(g.attributes.position.count);
    expect(g.attributes.color.array.every(k=>k>=0 && k<=1)).toBe(true);
    const v = new Vector3();
    let overflow = -Infinity;
    for (let i=0; i<g.attributes.position.count; i++) {
      v.fromBufferAttribute(g.attributes.position,i);
      overflow = Math.max(overflow,g.boundingSphere!.distanceToPoint(v));
    }
    expect(overflow).toBeLessThan(.00001);
    for (const [k,attr] of [g.attributes.position,g.attributes.color,g.index!].entries()) {
      expect(attr.array.buffer).toBe([p,c,ix][k].array.buffer);
      expect(before[k].every((v,i)=>attr.array[i]===v)).toBe(true);
    }
    expect(mirrorSkirt(root,{proxies,rev}).next().value).toBeUndefined();
  });

  it("roots every outer block in the measured face and keeps the stair open",() => {
    const {root,proxies,g,ix} = setup();
    const job = mirrorSkirt(root,{proxies,rev});
    const first = job.next();
    expect(first.done).toBe(false);
    const install = job.next().value;
    expect(g.index).toBe(ix);
    install!();
    const tail = g.index!.array.slice(ix.count);
    const grid = 6*(mirrorRows-1)*(mirrorColumns-1), block = atob(mirrorLedge).length;
    function part(start:number,end:number) {
      const cliff = new BufferGeometry();
      cliff.setAttribute("position",g.attributes.position);
      cliff.setIndex(new BufferAttribute(tail.slice(start,end),1));
      return cliff;
    }
    const face = new MeshBVH(part(0,grid));
    for (let i=grid; i<tail.length; i+=block) {
      expect(face.intersectsGeometry(part(i,i+block),new Matrix4())).toBe(true);
    }
    const cliff = new MeshBVH(part(0,tail.length));
    for (const [x,y,z] of paths.gate.paths[0]) {
      const point = new Vector3(x/100,y/100,z/100);
      expect(cliff.closestPointToPoint(point)!.distance).toBeGreaterThan(4);
    }
  });

  it("skips abandoned, missing, stale and disabled proxy work",() => {
    const {root,proxies,g,p,ix} = setup();
    const job = mirrorSkirt(root,{proxies,rev});
    job.next();
    job.return(undefined);
    expect(g.index).toBe(ix);
    expect(mirrorSkirt(root,{proxies:new Map(),rev}).next().done).toBe(true);
    expect(mirrorSkirt(root,{proxies,rev:{...rev,"low/mirror.glb.gz":"stale"}}).next().done).toBe(true);
    try {
      vi.stubGlobal("window",{location:{search:"?mirrorSkirt=0"}});
      expect(mirrorSkirt(root,{proxies,rev}).next().done).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
    g.setAttribute("position",new BufferAttribute(p.array.slice(),3));
    const tight = mirrorSkirt(root,{proxies,rev});
    tight.next();
    expect(tight.next().value).toBeUndefined();
    expect(g.index).toBe(ix);
  });
});
