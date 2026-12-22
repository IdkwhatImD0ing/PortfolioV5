import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FOOTGATES, retireFootgate } from "./footgate-sites";
import { joineryFixture } from "./joinery.fixture";
import { addPeakShrines } from "./peak-shrines";

describe("shared architecture charts",()=>{
  it.skipIf(statSync("public/sect/full/library.glb.gz").size<1024).each(["","low/"])(
    "installs the distant shrines and the departure gates together on %s",async tier=>{
      const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json","utf8"));
      const sites = {
        mission:[17892,118,27413,13559,20964],
        library:[21024,116,14479,15028,33320,25775,5871,14992],
      };
      for (const id of ["mission","library"] as const) {
        const nodes = [...sites[id],...FOOTGATES[id].pieces.map(p=>p[1])];
        const {root} = await joineryFixture(tier,id,(_,n)=>nodes.includes(n));
        await addPeakShrines(root,id,!!tier,rev);
        expect(root.userData.peakShrines).toBe(true);
        expect(retireFootgate(root,id)).toBe(true);
      }
    });
});
