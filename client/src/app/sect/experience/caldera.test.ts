import { BufferGeometry, Float32BufferAttribute, Group, Mesh } from "three";
import { describe, expect, it } from "vitest";
import { addCaldera } from "./caldera";

function library(dy: number) {
  const scene = new Group();
  const rock = new Mesh();
  rock.name = "bakedcraftlibraryrock";
  const lava = new Mesh(new BufferGeometry());
  lava.name = "librarybakedA0glowmolten";
  lava.geometry.setAttribute("position", new Float32BufferAttribute([0, 0, 0], 3));
  lava.position.set(311, 294.6 + dy, -988.3);
  scene.add(rock, lava);
  return { rock, scene, ledge: addCaldera(scene)! };
}

describe("Ice-Fire Island", () => {
  it("reuses the library rock material for a single indexed batch around the basalt half", () => {
    const { scene, rock, ledge } = library(0);
    expect(scene.children).toHaveLength(3);
    expect(ledge.material).toBe(rock.material);
    const g = ledge.geometry;
    const p = g.getAttribute("position");
    expect(p.array.every(Number.isFinite)).toBe(true);
    expect(g.index!.array.every(i => i < p.count)).toBe(true);
    expect(g.index!.count / 3).toBeLessThan(9000);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeGreaterThan(210);
    expect(g.boundingBox!.max.y).toBeLessThan(303);
    expect(g.boundingBox!.max.x).toBeLessThan(330);
    expect(addCaldera(new Group())).toBeUndefined();
  });

  it("moves orange spill with transformed molten vertices and keeps the same outcrops", () => {
    const a = library(0).ledge.geometry;
    const b = library(150).ledge.geometry;
    expect(a.getAttribute("position").array).toEqual(b.getAttribute("position").array);
    const hot = a.getAttribute("color"), cold = b.getAttribute("color");
    expect(hot.array.every(Number.isFinite)).toBe(true);
    expect(hot.count).toBe(a.getAttribute("position").count);
    expect(hot.getX(0) - cold.getX(0)).toBeGreaterThan(.2);
    expect(hot.getX(0) - cold.getX(0)).toBeGreaterThan(hot.getY(0) - cold.getY(0));
    expect(hot.getX(hot.count - 1)).toBe(cold.getX(cold.count - 1));
  });
});
