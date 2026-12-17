import { Group } from "three";
import { describe, expect, it } from "vitest";
import { addNeedles } from "./needles";

describe("the foreground pine tips", () => {
  function gate() {
    const root = new Group();
    const bytes = Buffer.alloc(16 * 3);
    for (let i = 0; i < 3; i++) {
      const k = i * 16;
      bytes.writeInt16LE(-23 * 256, k);
      bytes.writeInt16LE(38 * 256, k + 2);
      bytes.writeInt16LE(45 * 256, k + 4);
      bytes.writeInt16LE(4096, k + 8);
      bytes.set([26, 47, 24, 123], k + 12);
    }
    const branch = new Group();
    branch.userData.pineSprays = bytes.toString("base64");
    root.add(branch);
    return root;
  }

  it("requires placements, so older packs keep working", () => {
    expect(addNeedles(new Group(), { value: 0 }, false)).toBeUndefined();
  });

  it.each([true, false])("anchors a single indexed cutout mesh to the baked branch with low=%s", (low) => {
    const root = gate();
    const mesh = addNeedles(root, { value: 0 }, low)!;
    expect(root.children[0].userData.pineSprays).toBeUndefined();
    expect(root.children[1]).toBe(mesh);
    const g = mesh.geometry;
    expect(g.index!.count).toBe((low ? 2 : 9) * 6);
    expect(g.index!.array).toBeInstanceOf(Uint16Array);
    expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
    if (!low) {
      const p = g.attributes.position;
      const mid = (i: number) => (p.getX(i) + p.getX(i + 1)) * 0.5;
      expect(mid(14)).toBeLessThan(mid(2));
      expect(mid(26)).toBeGreaterThan(mid(2));
    }
    expect(g.attributes.position.getY(0)).toBeCloseTo(37.82);
    expect(g.attributes.position.getY(2)).toBeCloseTo(39.12);
    expect(g.attributes.color.getY(0)).toBeCloseTo(0.92 * (47 / 255) ** 2);
    expect(g.attributes.uv.getY(0)).toBe(0);
    expect(g.attributes.uv.getY(2)).toBe(1);
    const { data } = mesh.material.map!.image as { data: Uint8Array };
    let covered = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i]) covered++;
    expect(covered).toBeGreaterThan(0.2 * 128 ** 2);
    expect(covered).toBeLessThan(0.65 * 128 ** 2);
    expect(mesh.material.map!.generateMipmaps).toBe(true);
    expect(mesh.material.customProgramCacheKey()).toMatch(/^sect\|.*sprays$/);
    expect(mesh.material.transparent).toBe(false);
  });
});
