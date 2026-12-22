import { describe, expect, it } from "vitest";
import { clusteredShell, shellGeometry, shellInstances, VEG_LOOK, vegFragmentGlsl, vegVertexGlsl } from "./veg";
import { CANOPY_SIZE, canopyTileSteps } from "./veg-canopy";

function tile() {
  const steps = canopyTileSteps();
  let result = steps.next();
  let slices = 0;
  while (!result.done) {
    slices++;
    result = steps.next();
  }
  return { data: result.value, slices };
}

describe("distant forest", () => {
  it("preserves the triangle budget in both LODs and never bridges two boughs", () => {
    for (const detail of [0, 1] as const) {
      const g = clusteredShell(detail);
      expect(g.triangles).toBe(shellGeometry(detail).triangles);
      expect(g.indices.length).toBe(g.triangles * 3);
      const verticesPerLobe = g.positions.length / 12;
      for (let i = 0; i < g.indices.length; i++) {
        expect(Math.floor(g.indices[i] / verticesPerLobe)).toBe(Math.floor(4 * i / g.indices.length));
      }
    }
  });

  it("plants the trunks at their original roots and leans them inside the central leader", () => {
    const n = 64;
    const pos = Float32Array.from({ length: n * 3 }, (_, i) => i % 3 === 0 ? i * 9 : 0);
    const forest = shellInstances({
      count: n, pos,
      radius: new Float32Array(n).fill(6), height: new Float32Array(n).fill(10),
      flags: new Uint8Array(n), yaw: new Uint8Array(n), sun: new Uint8Array(n), family: new Uint8Array(n),
    }, ["pine.broadleaf.v1"]);
    expect(forest.trunks.foot).toEqual(pos);
    const leans = [];
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      const tip = forest.trunks.top;
      const lean = Math.hypot(tip[j] - pos[j], tip[j + 2] - pos[j + 2]);
      expect(lean).toBeLessThanOrEqual(forest.shape[4 * i + 2] * 0.21 + 1e-4);
      expect(tip[j + 1]).toBeGreaterThan(forest.center[j + 1]);
      leans.push(tip[j + 2] - pos[j + 2]);
    }
    expect(Math.min(...leans)).toBeLessThan(-0.4);
    expect(Math.max(...leans)).toBeGreaterThan(0.4);
  });

  it("builds the same wrapped tile over many load slices and keeps the interior opaque", () => {
    const { data, slices } = tile();
    expect(slices).toBeGreaterThan(12);
    const again = tile().data;
    expect(data.length).toBe(CANOPY_SIZE ** 2 * 4);
    expect(data.every((value, i) => value === again[i])).toBe(true);
    const sums = [0, 0, 0, 0];
    let min = 1, max = 0;
    for (let i = 0; i < data.length; i += 4) {
      for (let k = 0; k < 4; k++) sums[k] += data[i + k];
      const coverage = 0.5 + 0.68 * (data[i + 1] / 255 - 0.602) + 0.13 * (data[i] / 255 - 0.389);
      min = Math.min(min, coverage);
      max = Math.max(max, coverage);
    }
    expect(min).toBeGreaterThan(0);
    expect(max).toBeLessThan(VEG_LOOK.erosion.max);
    const means = sums.map((v) => v / (255 * CANOPY_SIZE ** 2));
    // The last mip must match the shader's neutral exposure, cover and slope.
    [0.389, 0.602, 0.5, 0.5].forEach((v, k) => expect(means[k]).toBeCloseTo(v, 2));
  });

  it("retains fan-scale contrast past the individual leaves, then settles to the average", () => {
    const { data } = tile();
    const contrast = (block: number) => {
      let variance = 0;
      for (let y = 0; y < CANOPY_SIZE; y += block) {
        for (let x = 0; x < CANOPY_SIZE; x += block) {
          let sum = 0;
          for (let j = y; j < y + block; j++) {
            for (let i = x; i < x + block; i++) sum += data[4 * (CANOPY_SIZE * j + i)];
          }
          variance += (sum / (255 * block * block) - 0.389) ** 2;
        }
      }
      return Math.sqrt(variance) * block / CANOPY_SIZE;
    };
    // At eight texels per pixel each roughly 12 cm leaf has vanished.
    expect(contrast(8)).toBeGreaterThan(0.1);
    expect(contrast(32)).toBeLessThan(contrast(8));
    expect(contrast(128)).toBeLessThan(0.03);
  });

  it("applies the additional attenuation to direct light before the grade, with one sampler", () => {
    const vs = vegVertexGlsl();
    const fs = vegFragmentGlsl();
    expect(vs).toContain("bool broadleaf = iParams.w < 0.5;");
    expect(vs).toContain("vVegDensity = broadleaf ? 1.0");
    expect(fs).toContain("float transmission = exp2( -opticalDepth );");
    expect(fs.indexOf("sun *= transmission;")).toBeGreaterThan(fs.indexOf("float transmission"));
    expect(fs.indexOf("sun *= transmission;")).toBeLessThan(fs.indexOf("vec3 col = mix( shade, lit, sun );"));
    expect(fs.match(/uniform sampler2D/g)).toHaveLength(1);
  });
});
