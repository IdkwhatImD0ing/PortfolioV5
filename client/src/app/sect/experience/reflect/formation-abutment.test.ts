import { it,expect } from "vitest";
import { joineryFixture } from "../joinery.fixture";
import { isMeshPointer } from "../mesh-pack.fixture";
import { GardenMesh } from "./garden-mesh";
import { formationAbutment } from "./formation-abutment";

it.skipIf(isMeshPointer("full/formation") || isMeshPointer("full/low/formation")).each(["","low/"])("roots the cliff tree on the shoulder and leaves the stair clear %s",async tier=>{
  const {root,parts:[{mesh,before}]}=await joineryFixture(tier,"formation",name=>name==="baked.craft.formation");
  mesh.name="bakedcraftformation";
  const rock=new GardenMesh(), leaves=new GardenMesh();
  for (const step of formationAbutment(rock,leaves,!!tier,root)) void step;
  expect(mesh.geometry.index!.count).toBe(before.length-1525*3);
  const branch=(i:number)=>i>=9008 && i<=10074;
  expect(before.slice(12526*3,14051*3).every(branch)).toBe(true);
  expect(mesh.geometry.index!.array.some(branch)).toBe(false);
  expect(rock.count).toBeGreaterThan(tier?2400:3000);
  expect(leaves.count).toBeGreaterThan(500);
  expect(rock.count+leaves.count).toBeLessThan(26500);
  for(const out of [rock,leaves]){
    const build=out.build("formation",{value:0},!!tier);
    let g=build.next();
    while(!g.done) g=build.next();
    const geo=g.value!.geometry;
    const pos=geo.attributes.position;
    let clearance=80;
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i)-65, z=pos.getZ(i)+1195;
      const across=(150*x+190*z)/Math.hypot(150,190);
      if(pos.getY(i)>214.45) clearance=Math.min(clearance,Math.abs(across));
    }
    expect(clearance).toBeGreaterThan(2.19);
    expect(geo.index!.array.every(i=>i<pos.count)).toBe(true);
  }
});
