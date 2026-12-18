import { statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rimFork, rimForkBudget } from "./island-fork";
import { joineryFixture } from "./joinery.fixture";
import { disposeObjects } from "./prepare";

describe("Bridge pine on the western rim",()=>{
  it.each([false,true])("fits new branches in the remaining bark and shoot draws on Low=%s",low=>{
    let shoots=0, faces=0, valid=true;
    const steps=rimFork(low,(path,base,tip,sides)=>{
      faces+=2*sides*(path.length-1);
      if (base<=tip || tip<=0 || path[0].distanceTo(path.at(-1)!)<.04 ||
          path.some(p=>!p.toArray().every(Number.isFinite))) valid=false;
    },(root,bearing,rise,size,sun)=>{
      if (![...root.toArray(),bearing,rise,size,sun].every(Number.isFinite)) valid=false;
      shoots++;
    });
    expect([...steps].length).toBe(7);
    expect(valid).toBe(true);
    expect(faces).toBeLessThan(760);
    expect(shoots).toBe(low ? 63 : 196);
    expect(rimForkBudget([],low)).toBe(0);
  });

  it.skipIf(statSync("public/sect/full/gate.glb.gz").size<1024).each(["","low/"])(
    "finds both ends of the real six-sided trunk in %sgate",async tier=>{
      const { root,parts }=await joineryFixture(tier,"gate",name=>name==="baked.craft.gate.rock");
      root.updateMatrixWorld(true);
      const shelf=parts.map(p=>p.mesh);
      expect(rimForkBudget(shelf,!!tier)).toBe(tier ? 63 : 196);
      root.position.x+=.012;
      root.updateMatrixWorld(true);
      expect(rimForkBudget(shelf,!!tier)).toBe(0);
      disposeObjects([root]);
    });
});
