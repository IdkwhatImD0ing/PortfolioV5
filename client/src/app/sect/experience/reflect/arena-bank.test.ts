import { BoxGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { arenaShrubs, prepareArenaBeds, railRadius } from "./arena-bank";
import { arenaSkirt } from "./arena-skirting";
import { GardenMesh } from "./garden-mesh";

function pair() {
  const group = new Group();
  group.userData.name = "trees.arena.shrub.green.v1.shade";
  const wood = new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial({name:"trees.mesh.arena"}),3);
  const tips = new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial({name:"trees.needle.leaf.arena"}),3);
  const matrix = new Matrix4();
  for (const part of [wood,tips]) {
    part.setMatrixAt(0,matrix.makeTranslation(3.7,118.55,-469.5));
    part.setMatrixAt(1,matrix.makeTranslation(23,151,-455));
    part.setMatrixAt(2,matrix.makeTranslation(18,137,-445));
    group.add(part);
  }
  return { group,wood,tips };
}

describe("the arena garden", () => {
  it("retires each pair together and keeps the other shrub positions in order", async () => {
    const { group,wood,tips } = pair();
    const kept = wood.instanceMatrix.array.slice(16);
    await prepareArenaBeds(group,{});
    expect(arenaShrubs(group)).toHaveLength(1);
    const plant = arenaShrubs(group)![0];
    expect(plant.x).toBeCloseTo(3.7,4);
    expect(plant.y).toBeCloseTo(118.035,4);
    for (const m of [wood,tips]) {
      expect(m.count).toBe(2);
      expect(m.instanceMatrix.array.slice(0,32)).toEqual(kept);
    }
  });

  it("leaves the pair uncut if the leaf transforms differ", async () => {
    const { group,wood,tips } = pair();
    tips.setMatrixAt(2,new Matrix4());
    await prepareArenaBeds(group,{});
    expect(wood.count).toBe(3);
    expect(tips.count).toBe(3);
    expect(arenaShrubs(group)).toHaveLength(0);
  });

  it("follows the inward jog in the parapet", () => {
    expect(railRadius(13.98)).toBeCloseTo(43.40,2);
    expect(railRadius(19.07)).toBeCloseTo(42,2);
    expect(railRadius(31.80)).toBeCloseTo(45.4,2);
    expect(railRadius(73.48)).toBeCloseTo(44.2,2);
  });

  it.each([false,true])("seats the drip course under the banners, clear of the steps (low %s)",low=>{
    const stone = new GardenMesh(), leaves = new GardenMesh();
    const work = arenaSkirt(stone,leaves,low);
    while (!work.next().done) { /* drain */ }
    const build = stone.build("arena",{value:0},low);
    let next = build.next();
    while (!next.done) next=build.next();
    const curb = next.value!;
    const top = (a:number) => {
      const t = a*Math.PI/180;
      const origin = new Vector3(-35+34.38*Math.cos(t),121,-485+34.38*Math.sin(t));
      const ray = new Raycaster(origin,new Vector3(0,-1,0));
      return ray.intersectObject(curb)[0]?.point.y;
    };
    expect(top(21.26)).toBeCloseTo(118.953,2);
    expect(top(45)).toBeUndefined();
  });
});
