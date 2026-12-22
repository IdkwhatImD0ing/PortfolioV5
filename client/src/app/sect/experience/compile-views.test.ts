import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PointLight, type Object3D } from "three";
import { describe, expect, it } from "vitest";
import { compileGroups, compileViews } from "./compile-views";
import { materialsOf } from "./program-prime";

function fixture() {
  const root = new Group();
  const shape = new BoxGeometry();
  const light = new PointLight();
  const rows = Array.from({length: 13}, () => new Mesh(shape, new MeshBasicMaterial()));
  const hidden = new Mesh(shape,rows[0].material);
  hidden.visible = false;
  rows[5].add(hidden);
  root.add(light,...rows);
  return {root,light,rows,hidden};
}

describe("visible and covered shader warm-up", () => {
  it("preserves every draw variant, shared programs, lighting and parents", () => {
    const { root, light, rows, hidden } = fixture();
    const groups = [...compileGroups(root)];
    expect(groups.map(g => materialsOf([g]).size)).toEqual([5,5,3]);
    const visited: Object3D[] = [];
    for (const g of groups) {
      const lights: Object3D[] = [];
      g.traverseVisible(o => { lights.push(o); });
      expect(lights).toEqual([light]);
      g.traverse(o => { visited.push(o); });
    }
    expect(new Set(visited)).toEqual(new Set([...rows,hidden]));
    expect(visited).toHaveLength(14);
    expect(rows.every(o => o.parent === root)).toBe(true);
    expect(hidden.parent).toBe(rows[5]);
  });
  it("stops after eviction between submissions", async () => {
    const { root } = fixture();
    let alive = true, count = 0, frames = 0;
    await compileViews([root],false,() => alive,async () => { count++; },async () => {
      if (++frames === 2) alive = false;
    });
    expect(count).toBe(1);
  });
  it("submits all roots at once while the loading screen covers the canvas", async () => {
    const roots = [fixture().root,fixture().root], submitted: Object3D[] = [];
    const warm = compileViews(roots,true,() => true,async o => { submitted.push(o); });
    expect(submitted).toEqual(roots);
    await warm;
  });
});
