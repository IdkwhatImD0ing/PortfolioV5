import { createHash } from "node:crypto";
import { BufferAttribute } from "three";
import { describe, expect, it } from "vitest";
import { getGateBayGeometry } from "./gate-bay-geometry";
import { GATE_PANEL_HEIGHT as H, GATE_PANEL_WIDTH as W, gatePanelChart } from "./gate-panel-chart";

describe("gate panel light charts", () => {
  it("lays out separate guarded front, underside and rear rectangles for all five bays", () => {
    const mesh = getGateBayGeometry(false);
    const { bay, position, normal } = mesh.attributes;
    const chart = gatePanelChart(mesh);
    expect([W, H, chart.count, chart.itemSize, chart.normalized]).toEqual([1536, 768, position.count, 2, true]);
    expect(chart.array).toBeInstanceOf(Uint16Array);
    // Changing a panel requires a fresh bake. Subdividing non-panel rails
    // can lengthen the buffer without changing the original UV addresses.
    expect(createHash("sha256").update(chart.array.subarray(0, 49864 * 2)).digest("hex"))
      .toBe("78d4ff08fb2011fe7dac97b7995839f757038946582a203bd183683886e483fa");
    const x = (i: number) => chart.getX(i) * W, y = (i: number) => chart.getY(i) * H;
    const rects: number[][] = [];
    const owners = new Uint8Array(chart.count);
    let area = 0, folds = 0, worst = 0, unused = 0;
    for (let i = 0; i < chart.count; i++) {
      if (bay.getZ(i) !== 4) {
        if (x(i) || y(i)) unused++;
        continue;
      }
      const last = i + 53;
      const l = Math.floor(x(i)), t = Math.floor(y(i));
      const r = Math.ceil(x(last)), b = Math.ceil(y(last));
      expect(Math.min(l, W - r, t, H - b)).toBeGreaterThanOrEqual(4);
      for (const [x0, y0, x1, y1] of rects) {
        expect(Math.max(l - x1, x0 - r, t - y1, y0 - b)).toBeGreaterThanOrEqual(8);
      }
      const span = position.getX(last) - position.getX(i);
      const under = normal.getY(i) === -1, back = normal.getZ(i) === -1;
      const vertical = (k: number) => under ? position.getZ(k) : position.getY(k);
      const rise = vertical(i) - vertical(last);
      const density = Math.min((r - l) / span, (b - t) / rise);
      expect(density).toBeGreaterThan(back ? 47 : span > 10 ? 103 : 81);
      if (span > 10) {
        // The two ends share identical pigment coordinates. Their
        // lighting must remain distinct across the fold at vertex 4.
        expect(bay.getX(i)).toBe(bay.getX(i + 8));
        expect(x(i)).toBeLessThan(x(i + 4));
        expect(x(i + 4)).toBeLessThan(x(i + 8));
        folds++;
      }
      for (let k = i; k <= last; k++) {
        const u = (position.getX(k) - position.getX(i)) / span;
        const v = (vertical(i) - vertical(k)) / rise;
        worst = Math.max(worst, Math.abs(x(k) - (l + .5 + u * (r - l - 1))),
          Math.abs(y(k) - (t + .5 + v * (b - t - 1))));
        owners[k] = rects.length + 1;
      }
      area += (r - l) * (b - t);
      rects.push([l, t, r, b]);
      i = last;
    }
    expect(worst).toBeLessThan(.012);
    expect([rects.length, folds, unused]).toEqual([25, 5, 0]);
    expect(area / (W * H)).toBeGreaterThan(.90);
    const ix = mesh.index!.array;
    let crossed = 0, faces = 0;
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i], b = ix[i + 1], c = ix[i + 2];
      if (owners[a] !== owners[b] || owners[a] !== owners[c]) crossed++;
      if (owners[a]) {
        const twiceArea = (x(b) - x(a)) * (y(c) - y(a)) - (y(b) - y(a)) * (x(c) - x(a));
        if (Math.abs(twiceArea) < 1) crossed++;
        faces++;
      }
    }
    expect([faces, crossed]).toEqual([2000, 0]);
  });

  it("guards the source layout without rewriting artist UVs", () => {
    expect(() => gatePanelChart(getGateBayGeometry(true))).toThrow(/High/);
    const mesh = getGateBayGeometry(false);
    const { bay, position } = mesh.attributes;
    const pigment = bay.array.slice();
    gatePanelChart(mesh);
    expect(bay.array.every((c, i) => c === pigment[i])).toBe(true);
    const z = position.getZ(0);
    position.setZ(0, z + .01);
    expect(() => gatePanelChart(mesh)).toThrow(/placement/);
    position.setZ(0, z);
    bay.setZ(12, 0);
    expect(() => gatePanelChart(mesh)).toThrow(/grid/);
  });

  it("permits extra rail vertices without selecting them or aliasing a panel", () => {
    const mesh = getGateBayGeometry(false);
    const base = gatePanelChart(mesh).array.subarray(0, 49864 * 2);
    for (const key of ["position", "normal", "bay"]) {
      const a = mesh.attributes[key];
      const extended = new Float32Array(65535 * a.itemSize);
      extended.set(a.array);
      mesh.setAttribute(key, new BufferAttribute(extended, a.itemSize));
    }
    const full = gatePanelChart(mesh);
    expect(full.array.every((value, i) => value === (base[i] ?? 0))).toBe(true);
    for (const key of ["position", "normal", "bay"]) {
      const { array, itemSize } = mesh.attributes[key];
      array.copyWithin((65535 - 54) * itemSize, 0, 54 * itemSize);
    }
    expect(() => gatePanelChart(mesh)).toThrow(/placement/);
  });
});
