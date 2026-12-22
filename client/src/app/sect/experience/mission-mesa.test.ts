import { readFileSync, statSync } from "node:fs";
import {
  BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Ray, Texture, Vector3,
} from "three";
import { MeshBVH } from "three-mesh-bvh";
import { describe, expect, it, vi } from "vitest";
import { cutBeds } from "@/lib/sect/causeway-beds";
import { addCausewayRocksSliced } from "./causeway-rocks";
import { joineryFixture } from "./joinery.fixture";
import { MESA, mesaCut, seatLanding } from "./mission-mesa";
import { mesaGrain, mesaLight, mesaRoots } from "./mission-mesa-light";
import { disposeObjects, prepareScene } from "./prepare";

const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json","utf8"));
const source = ["backdrop","mission","low/mission"].every(area =>
  statSync("public/sect/full/"+area+".glb.gz").size > 1024);
const stone = seatLanding(cutBeds(MESA,true));
const g = new BufferGeometry();
g.setAttribute("position",new BufferAttribute(stone.position,3));
g.setIndex(new BufferAttribute(stone.index.slice(),1));
const cliff = new MeshBVH(g);

function top(x: number,z: number) {
  return cliff.raycastFirst(new Ray(new Vector3(x,205,z),new Vector3(0,-1,0)),DoubleSide)?.point.y ?? 0;
}

async function fixture(id: "mission" | "global", low: boolean) {
  const global = id === "global";
  const { root,parts } = await joineryFixture(!global && low ? "low/" : "", global ? "backdrop" : "mission",
    (_,__,name) => name === (global ? "proxy.mission.c7" : "mission.baked.A0.detail.ground.c0"));
  const [{ mesh,before }] = parts;
  if (global) mesh.userData.proxyOf = "mission";
  if (!low) mesh.name = mesh.name.replaceAll(".","");
  const { proxies } = prepareScene(root, {
    exposure:1, shadows:false, waterfallMaterial:new MeshBasicMaterial(), envTexture:null, hotspots:new Map(),
  });
  return { root, proxies, mesh, before };
}

describe("suspension bridge west pavilion", () => {
  it("closes all the joints, seats all four corners and keeps the first plank clear", () => {
    const edges = new Map<number,number>();
    const n = g.attributes.position.count;
    for (let i=0; i<stone.index.length; i+=3) {
      for (let k=0; k<3; k++) {
        const a = stone.index[i+k], b = stone.index[i+(k+1)%3];
        const key = Math.min(a,b)*n + Math.max(a,b);
        edges.set(key,(edges.get(key) ?? 0) + (a < b ? 1 : -1));
      }
    }
    expect(edges.size * 2).toBe(stone.index.length);
    expect(new Set(edges.values())).toEqual(new Set([0]));
    expect(stone.index.length / 3).toBeLessThan(8_000);
    expect(stone.index.every(i => i < n)).toBe(true);
    expect(stone.position.every(Number.isFinite)).toBe(true);
    for (const [x,z] of [[-352.08,-442.24],[-355.18,-432.2],[-344.08,-428.56],[-340.86,-438.86]]) {
      // The marble deck rests over the stone between 178.362 and 178.702.
      expect(top(x,z)).toBeGreaterThan(178.6);
      expect(top(x,z)).toBeLessThan(178.69);
    }
    // The plank is 1.9 m wide and spans 178.44–178.64 m at the landing.
    for (const d of [5.88,6.2,6.5]) for (const u of [-.95,0,.95]) {
      const support = top(-348.097 + .95437658*d - .29860567*u,-435.49 + .29860567*d + .95437658*u);
      expect(support).toBeGreaterThan(178.44);
      expect(support).toBeLessThan(178.59);
    }
    // The two original lamp bases and the roof's peak are well clear.
    for (const [x,z] of [[-346.19,-432.98],[-344.97,-437.05],[-349.02,-435.86]]) {
      expect(top(x,z)).toBeLessThan(179);
    }
  });

  it("registers sky and solar visibility to the shared rock and all eight rooted trees", () => {
    const light = Buffer.from(mesaLight,"base64"), roots = Buffer.from(mesaRoots,"base64");
    expect(light.length).toBe(stone.color.length/3);
    expect(light.filter(v => (v&15)>0).length).toBeGreaterThan(200);
    expect(light.filter(v => v<64).length).toBeGreaterThan(200);
    expect(roots.length).toBe(8*9);
    for (let i=0; i<roots.length; i+=9) {
      const x=roots.readInt16LE(i)/8, y=roots.readInt16LE(i+2)/8, z=roots.readInt16LE(i+4)/8;
      expect(Math.abs(top(x,z)-y)).toBeLessThan(.063);
      expect(roots[i+6]).toBe(128);
    }
  });

  it("keeps the same contact surfaces while projecting broad joints on Low", () => {
    const raw = cutBeds(MESA,true), low = seatLanding(raw,mesaGrain);
    expect(atob(mesaGrain)).toHaveLength(16*16);
    expect(low.position.every((v,i) => v===stone.position[i])).toBe(true);
    expect(low.index.every((v,i) => v===stone.index[i])).toBe(true);
    expect(low.color.subarray(raw.color.length)).toEqual(stone.color.subarray(raw.color.length));
    expect(low.color.some((v,i) => v < stone.color[i]*.8)).toBe(true);
    expect(low.color.some((v,i) => v > stone.color[i]*1.2)).toBe(true);
  });

  it.skipIf(!source).each([false,true])("retires only the isolated pitch and keeps the shared cliff live, low=%s",async low => {
    for (const id of ["mission","global"] as const) {
      const { root, proxies, mesh, before } = await fixture(id,low);
      const leaves = new Group();
      leaves.add(new Mesh(undefined,new MeshBasicMaterial({ name:"trees.cards.backdrop",map:new Texture() })));
      const built = await addCausewayRocksSliced([root,leaves],id,low,null,{ now:()=>0 },{ rev, proxies });
      const mesa = root.getObjectByName("sect.causeway.mesa") as Mesh;
      const span = root.getObjectByName("sect.causeway.mesaBridge");
      if (id === "global") {
        expect(mesa.material).toBe(built!.material);
        expect(proxies.get("mission")).not.toContain(mesa);
        expect(span).toBeInstanceOf(Mesh);
        expect(span!.parent).toBe(root);
        expect(mesa.geometry.index!.count).toBe(stone.index.length);
        expect(mesa.geometry.boundingSphere!.radius).toBeLessThan(65);
        const grove = root.getObjectByName("sect.causeway.grove") as Mesh;
        expect(grove.geometry.attributes.position.count).toBeLessThan(29_000);
        before.fill(0,15498,15510);
      } else {
        expect(built!.name).toBe("sect.causeway.apron");
        expect(mesa).toBeUndefined();
        expect(span).toBeUndefined();
        before.fill(0,1542,1560);
      }
      const ix = mesh.geometry.index!.array;
      expect(ix.length === before.length && ix.every((v,i) => v === before[i])).toBe(true);
      expect(mesaCut(root,id,rev)).toBeUndefined();
      disposeObjects([root,leaves]);
    }
  });

  it.skipIf(!source)("keeps both original surfaces on a changed pack or interrupted build", async () => {
    for (const id of ["mission","global"] as const) {
      const {root,mesh,before,proxies} = await fixture(id,false);
      const ix = mesh.geometry.index!.array;
      const at = id === "mission" ? 1542 : 15498;
      expect(mesaCut(root,id,{...rev,"low/mission.glb.gz":"other"})).toBeUndefined();
      expect(mesaCut(root,id,{...rev,"arena.glb.gz":"other"})).toBeUndefined();
      try {
        vi.stubGlobal("window",{location:{search:"?mesa=0"}});
        expect(mesaCut(root,id,rev)).toBeUndefined();
      } finally {
        vi.unstubAllGlobals();
      }
      ix[at] ^= 1;
      expect(mesaCut(root,id,rev)).toBeUndefined();
      ix[at] ^= 1;
      const controller = new AbortController();
      expect(await addCausewayRocksSliced([root],id,false,null,{
        now:()=>0, budgetMs:0, pause:async()=>controller.abort(),signal:controller.signal,
      },{rev,proxies})).toBeUndefined();
      expect(controller.signal.aborted).toBe(true);
      expect(ix.every((v,i)=>v===before[i])).toBe(true);
      expect(root.getObjectByName("sect.causeway.mesa")).toBeUndefined();
      disposeObjects([root]);
    }
  });
});
