import { readFileSync } from "node:fs";
import { Group, type Mesh } from "three";
import { describe, expect, it, vi } from "vitest";
import { cutBeds } from "@/lib/sect/causeway-beds";
import { addCausewayRocksSliced } from "./causeway-rocks";
import { SADDLE, saddleBackdrop } from "./gate-slopes-saddle";
import { saddleLight } from "./gate-slopes-saddle-light";

const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json","utf8"));

describe("the western forest between Gate and Mirror", () => {
  it.each([true,false])("appends the same sunlit wall to the existing skyline on low=%s", async low => {
    async function scene(enabled: boolean) {
      const root = new Group();
      const keys = { ...rev, "low/mirror.glb.gz": enabled ? rev["low/mirror.glb.gz"] : "stale" };
      const cliff = (await addCausewayRocksSliced([root],"global",low,null,{now:()=>0},
        {rev:keys,proxies:new Map<string,Mesh[]>()}))!;
      return { g: cliff.geometry, draws: root.children.map(node=>node.name) };
    }
    const {g,draws} = await scene(true), before = await scene(false);
    expect(draws).toEqual(before.draws);
    expect(g.index!.array).toBeInstanceOf(Uint16Array);
    expect(g.index!.array.every(k=>k<g.attributes.position.count)).toBe(true);
    expect(g.attributes.position.count).toBeLessThan(65_536);
    const count = atob(saddleLight).length;
    expect(count).toBeLessThan(1_150);
    const start = before.g.attributes.position.count;
    expect(g.attributes.position.count).toBe(start+count);
    for (const key of ["position","color"]) {
      const old = before.g.attributes[key], current = g.attributes[key];
      expect(old.array.every((v,i)=>current.array[i]===v)).toBe(true);
    }
    const beds = cutBeds(SADDLE,true);
    expect(beds.position.every((v,i)=>g.attributes.position.array[start*3+i]===v)).toBe(true);
    expect(beds.index.length/3).toBeLessThan(2_200);
    expect(g.index!.count-before.g.index!.count).toBe(beds.index.length);
    expect(beds.index.every((v,i)=>g.index!.array[before.g.index!.count+i]===start+v)).toBe(true);
  });

  it("continues the low forest through the cloud floor", () => {
    const supports = SADDLE.filter(bed=>bed[1]<5);
    expect(supports.length).toBeGreaterThan(1);
    for (const bed of supports) {
      const ys = cutBeds([bed],true).position.filter((_,i)=>i%3===1);
      expect(Math.max(...ys)).toBeGreaterThan(0);
      expect(Math.min(...ys)).toBeLessThan(-60);
    }
  });

  it("leaves unknown packs and the comparison pass alone", () => {
    expect(saddleBackdrop()).toBe(false);
    expect(saddleBackdrop(rev)).toBe(true);
    for (const key of ["backdrop","gate","mirror","low/gate","low/mirror"]) {
      expect(saddleBackdrop({...rev,[key+".glb.gz"]:"stale"})).toBe(false);
    }
    vi.stubGlobal("window",{location:{search:"?lowRock=0&gateSaddle=0"}});
    try { expect(saddleBackdrop(rev)).toBe(false); }
    finally { vi.unstubAllGlobals(); }
  });
});
