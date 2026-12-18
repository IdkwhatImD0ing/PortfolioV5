import { DoubleSide, Raycaster, Texture, Vector3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { joineryFixture } from "../joinery.fixture";
import { isMeshPointer } from "../mesh-pack.fixture";
import { GardenMesh } from "./garden-mesh";
import { highlandShadow } from "./summit-shadow";
import { condorPerch } from "./summit-perch";

function finish<T>(steps: Generator<unknown, T>) {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

function survey(low: boolean) {
  return joineryFixture(low ? "low/" : "", "summit", (name, count) =>
    name === "baked.craft.summit.rock" || name === "baked.summit_A0.detail.rock" ||
    name === "baked.summit_A0.detail.ground" || count === 15136 || count === 16986 || count === 26130);
}

function closed(geo: BufferGeometry) {
  const ix = geo.index!.array, p = geo.attributes.position, edges = new Map<number, number>();
  for (let i = 0; i < ix.length; ++i) {
    const a = ix[i], b = ix[i % 3 === 2 ? i - 2 : i + 1];
    if (a >= p.count || b >= p.count || a === b) return false;
    const key = Math.min(a, b) * p.count + Math.max(a, b);
    const other = edges.get(key);
    if (other === undefined) edges.set(key, a);
    else if (other === a) return false;
    else edges.delete(key);
  }
  return edges.size === 0 && p.array.every(Number.isFinite);
}

describe.skipIf(isMeshPointer("full/summit") || isMeshPointer("full/low/summit"))("the Divine Condor's crag", () => {
  it.each([false, true])("fits the original talons and leaves the bell visible, low=%s", async low => {
    const { root, parts } = await survey(low);
    const stone = new GardenMesh(), wood = new GardenMesh(), leaves = new GardenMesh(new Texture());
    finish(condorPerch(root, stone, wood, leaves, low));
    let saved = 0;
    for (const { mesh, before } of parts) {
      const after = mesh.geometry.index!.array;
      const start = mesh.material.name.endsWith("detail.rock") ? 17950 * 3 :
        mesh.material.name.endsWith("detail.ground") ? 864 * 3 : 0;
      const end = mesh.material.name === "baked.craft.summit.rock" ? 32518 * 3 : before.length;
      expect(after.length).toBe(end - start);
      expect(after.every((v, i) => v === before[start + i])).toBe(true);
      saved += before.length - after.length;
    }
    expect(saved / 3).toBe(23542);
    const total = stone.index.length + wood.index.length + leaves.index.length;
    expect(total).toBeLessThan(saved * (low ? .6 : 1));
    expect(wood.count).toBeGreaterThan(0);
    expect(leaves.count).toBeGreaterThan(0);
    finish(condorPerch(root, stone, wood, leaves, low));
    expect(stone.index.length + wood.index.length + leaves.index.length).toBe(total);

    const crag = finish(stone.build("summit", { value: 0 }, low))!;
    expect(closed(crag.geometry)).toBe(true);
    crag.material.side = DoubleSide;
    finish(highlandShadow(crag.geometry));
    const visibility = crag.geometry.attributes.garden;
    let shade = 0, light = 0;
    for (let i = 0; i < visibility.count; ++i) {
      if (visibility.getY(i) < .4) ++shade;
      if (visibility.getY(i) > .8) ++light;
    }
    expect(shade).toBeGreaterThan(60);
    expect(light).toBeGreaterThan(60);

    const ray = new Raycaster();
    for (const x of [-6.26, -5.49]) for (const z of [-1457.01, -1456.21]) {
      ray.set(new Vector3(x, 331, z), new Vector3(0, -1, 0));
      expect(ray.intersectObject(crag)[0].point.y).toBeCloseTo(329.2, 2);
    }
    for (const eye of [
      new Vector3(6.4, 329.1, -1419.1), new Vector3(-18, 328.3, -1426.2), new Vector3(-18.87, 334.2, -1448.97),
    ]) {
      for (const target of [
        new Vector3(-5.74, 329.91, -1456.49), new Vector3(-6.31, 327.83, -1454.08),
        new Vector3(-6.97, 326.91, -1453.46),
      ]) {
        ray.set(eye, target.clone().sub(eye).normalize());
        const hit = ray.intersectObject(crag)[0];
        expect(hit?.distance ?? Infinity).toBeGreaterThan(eye.distanceTo(target));
      }
      for (const y of [284, 299, 312, 318, 322, 325, 326, 327, 328, 329]) {
        const spine = new Vector3(-6, y, -1456.4 - .065 * (329 - y));
        ray.set(eye, spine.clone().sub(eye).normalize());
        expect(ray.intersectObject(crag)[0].distance).toBeLessThan(eye.distanceTo(spine));
      }
    }
  });

  it("retains the entire packed landmark on interrupted build or mismatched ground", async () => {
    const { root, parts } = await survey(false);
    const stone = new GardenMesh(), wood = new GardenMesh(), leaves = new GardenMesh();
    const steps = condorPerch(root, stone, wood, leaves, false);
    while (!stone.count && !steps.next().done) { /* stop at the first new section */ }
    expect(stone.count).toBeGreaterThan(0);
    steps.return();
    for (const { mesh, before } of parts) expect(mesh.geometry.index!.count).toBe(before.length);
    const soil = parts.find(p => p.mesh.material.name.endsWith("detail.ground"))!.mesh;
    soil.geometry.index!.array[0] ^= 1;
    const spare = new GardenMesh();
    finish(condorPerch(root, spare, wood, leaves, true));
    expect(spare.count).toBe(0);
    for (const { mesh, before } of parts) expect(mesh.geometry.index!.count).toBe(before.length);
  });
});
