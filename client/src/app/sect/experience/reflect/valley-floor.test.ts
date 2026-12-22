import { describe, expect, it } from "vitest";
import { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, Texture } from "three";
import { woodedValley } from "@/lib/sect/valley";
import { GardenMesh } from "./garden-mesh";
import { showValleyCards, valleyFloor } from "./valley-floor";

function cards(count = 3489) {
  const geometry = new BufferGeometry();
  const pos = new BufferAttribute(new Float32Array(12*3*count),3);
  const ids = new BufferAttribute(new Uint16Array(18*count),1);
  geometry.setAttribute("position",pos);
  geometry.setIndex(ids);
  for (let i=0; i<3; ++i) {
    const x = 138+i;
    pos.setXYZ(12*i,x-5,230,-1441);
    pos.setXYZ(12*i+2,x+5,240,-1442);
    for (let j=0; j<18; ++j) ids.setX(18*i+j,12*i+j%12);
  }
  // One changed index and one ornamental tree above the forest.
  ids.setX(18+9,11);
  pos.setXYZ(24,135,318,-1510);
  pos.setXYZ(26,145,328,-1511);
  return new Mesh(geometry,new MeshBasicMaterial({ name:"trees.cards.summit" }));
}

function fill(card: Mesh, low: boolean) {
  const root = new Group();
  const atlas = new Texture();
  const foreground = new GardenMesh(atlas);
  const steps = valleyFloor(root,foreground,"summit",[card],low,{ value:0 },atlas);
  while (!steps.next().done) { /* consume the sliced build */ }
  return { root, foreground };
}

describe("the ascent through the upper forest", () => {
  it("limits the closer handoff to these two sets and keeps a common off switch", () => {
    expect(woodedValley("summit")).toBe(true);
    expect(woodedValley("abode","?quality=high&veg=1")).toBe(true);
    expect(woodedValley("backdrop")).toBe(false);
    expect(woodedValley("abode","?a=1&valley=0")).toBe(false);
    expect(woodedValley("summit","?valley=0&veg=1")).toBe(false);
  });

  it.each([false,true])("moves only eligible cards with their trunks, in both directions (low %s)", low => {
    const card = cards();
    const ix = card.geometry.index!;
    const before = ix.array.slice();
    const { root, foreground } = fill(card,low);
    expect(ix.array.slice(0,18).every(n=>n===0)).toBe(true);
    expect(ix.array.subarray(18).every((n,i)=>n===before[i+18])).toBe(true);
    expect(foreground.count).toBeGreaterThan(0);
    expect(root.children.length).toBe(2);
    for (const visible of [true,false,true,false,true]) {
      showValleyCards([root],visible);
      expect(root.children.every(m=>m.visible===visible)).toBe(true);
      expect(card.visible).toBe(true);
    }
  });

  it("falls back to the original batch if its dimensions change", () => {
    const card = cards(3490);
    const { root, foreground } = fill(card,true);
    expect(root.children).toHaveLength(0);
    expect(foreground.count).toBe(0);
    expect(card.geometry.index!.getX(1)).toBe(1);
  });
});
