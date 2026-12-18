import { statSync } from "node:fs";
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { describe, expect, it, vi } from "vitest";
import { cutBeds } from "@/lib/sect/causeway-beds";
import { addCausewayRocksSliced } from "./causeway-rocks";
import { GATE_BEDS, gateSlopes } from "./gate-slopes";
import { surveyedBank } from "./gate-slopes-bank";
import { gateHeights, gateLight, gatePineCount, gateRoots } from "./gate-slopes-light";
import { slopePines, slopeSprays } from "./gate-slopes-pines";
import { joineryFixture } from "./joinery.fixture";
import { addPineBoughsSliced } from "./pine-boughs";
import { disposeObjects, prepareScene } from "./prepare";

const source = ["","low/"].every(tier => statSync("public/sect/full/"+tier+"gate.glb.gz").size>1024);
function generate() {
  const steps = surveyedBank(cutBeds(GATE_BEDS,true),gateHeights);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}
const slope = generate();
const g = new BufferGeometry();
g.setAttribute("position",new BufferAttribute(slope.position,3));
g.setIndex(new BufferAttribute(slope.index.slice(),1));
const rock = new MeshBVH(g);

async function gate(low: boolean) {
  const {root,parts} = await joineryFixture(low ? "low/" : "","gate",(_,__,name) =>
    name==="gate.baked.A1.detail.rock.c3" || name==="baked.craft.gate.rock");
  const tree = new Mesh(new BufferGeometry(),new MeshBasicMaterial({name:"trees.needle.gate"}));
  root.add(tree);
  if (low) for (const {mesh} of parts) mesh.name = mesh.name.replaceAll(".","");
  prepareScene(root,{
    exposure:1,shadows:false,waterfallMaterial:new MeshBasicMaterial(),envTexture:null,hotspots:new Map(),
  });
  return {root,parts};
}

describe("the banks of the Mountain Gate stair",() => {
  it("keeps the marble walls clear and registers sky and sun to the final surface",() => {
    const p = slope.position;
    const light = Buffer.from(gateLight,"base64");
    expect(p.length).toBe(3*light.length);
    expect(slope.index.length/3).toBeLessThan(24_000);
    expect(p.every(Number.isFinite)).toBe(true);
    expect(slope.index.every(k => k<light.length)).toBe(true);
    let west=0, east=0, offset=Infinity;
    for (let i=0; i<light.length; i++) {
      const x = p[3*i];
      offset = Math.min(offset,Math.abs(x));
      if (light[i]&15) {
        if (x<0) west++;
        else east++;
      }
    }
    expect(offset).toBeGreaterThan(10.52);
    expect(west).toBeGreaterThan(500);
    expect(west).toBeGreaterThan(4*east);
    expect(light.some(k => k>222)).toBe(true);
  });

  it("rests every surveyed root on an exposed ledge",() => {
    const roots = Buffer.from(gateRoots,"base64");
    const ray = new Ray(new Vector3(),new Vector3(0,-1,0));
    let trees = 0, gap = 0;
    for (let i=0; i<roots.length; i+=9) {
      const x = roots.readInt16LE(i)/100, z = roots.readInt16LE(i+4)/100;
      const y = roots.readInt16LE(i+2)/100;
      ray.origin.set(x,88,z);
      const hit = rock.raycastFirst(ray,DoubleSide);
      gap = Math.max(gap,Math.abs(y-(hit?.point.y ?? 1000)));
      if (roots[i+6]>127) trees++;
    }
    expect(gap).toBeLessThan(.0051);
    expect(trees).toBe(gatePineCount);
    expect(roots.length/9).toBeGreaterThan(125);
  });

  it.each([false,true])("reserves only the sprays it emits, low=%s",low => {
    let count=0, triangles=0;
    const steps = slopePines(low,(path,__,___,sides) => {
      triangles += (path.length-1)*2*sides;
    },() => {count++;});
    while (!steps.next().done) { /* grow the whole bank */ }
    expect(count).toBe(slopeSprays(low));
    expect(count).toBeLessThan(low ? 655 : 5100);
    if (low) expect(62_900+4*count).toBeLessThan(65_536);
    expect(triangles).toBeLessThan(low ? 4300 : 6600);
  });

  it.skipIf(!source).each([false,true])("shares the gate cliff material and preserves all original faces, low=%s",async low => {
    const {root,parts} = await gate(low);
    expect(gateSlopes([root])).toBe(true);
    const options = {now:() => 0};
    const shoots = await addPineBoughsSliced([root],"gate",{value:0},low,options);
    const p = shoots!.geometry.getAttribute("position");
    let min = Infinity;
    for (let i=p.count-slopeSprays(low)*4; i<p.count; i++) min = Math.min(min,Math.abs(p.getX(i)));
    expect(min).toBeGreaterThan(10.5);
    const shelf = await addCausewayRocksSliced([root],"gate",low,null,options);
    const bank = root.getObjectByName("sect.causeway.gateSlopes") as Mesh;
    expect(bank.material).toBe(shelf!.material);
    expect(bank.geometry.index!.count).toBe(slope.index.length);
    const ball = bank.geometry.boundingSphere!;
    expect(ball.radius).toBeLessThan(59);
    const v = new Vector3();
    let max = 0;
    for (let i=0; i<slope.position.length; i+=3) {
      max = Math.max(max,v.fromArray(slope.position,i).distanceTo(ball.center));
    }
    expect(max).toBeLessThan(ball.radius);
    for (const {mesh,before} of parts) expect(mesh.geometry.index!.array.every((v,i)=>v===before[i])).toBe(true);
    disposeObjects([root]);
  });

  it.skipIf(!source)("skips a changed pack, a cancelled pass and the original comparison",async () => {
    const {root,parts} = await gate(false);
    try {
      vi.stubGlobal("window",{location:{search:"?gateSlopes=0"}});
      expect(gateSlopes([root])).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
    const controller = new AbortController();
    await addCausewayRocksSliced([root],"gate",false,null,{
      signal:controller.signal,budgetMs:0,pause:async()=>controller.abort(),
    });
    expect(controller.signal.aborted).toBe(true);
    expect(root.getObjectByName("sect.causeway.gateSlopes")).toBeUndefined();
    const m = parts.find(({mesh})=>mesh.name==="gate.baked.A1.detail.rock.c3")!.mesh;
    m.geometry.attributes.position.array[0] ^= 1;
    expect(gateSlopes([root])).toBe(false);
    disposeObjects([root]);
  });
});
