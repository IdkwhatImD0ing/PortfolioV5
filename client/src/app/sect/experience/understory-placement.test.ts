import { describe, expect, it } from "vitest";
import { DETAIL_NOISE, detailGlsl } from "@/lib/sect/detail";
import { GRASS, KIND, rootInstances, runSteps, type GrassTier } from "@/lib/sect/grass";
import { groundNoise } from "@/lib/sect/noise";
import { understoryBed, understoryEnabled, vergeDistance } from "@/lib/sect/understory-field";
import { UNDERSTORY_LEAVES } from "@/lib/sect/understory-leaves";
import { inputTransfers, placeGrass, type GrassInput } from "./grass-placement";

const noise = groundNoise(DETAIL_NOISE.ground.size, DETAIL_NOISE.ground);

// A cut through the east edge of the gate apron, including 2 m under the
// paving, the shallow drip line and 16 m of exposed lawn.
function crossing(tier: GrassTier, y=39.6): GrassInput {
  return {
    id: "gate", tier,
    ground: {
      pos: new Float32Array([18,y,-10,18,y,18,36,y,-10,36,y,-10,18,y,18,36,y,18]),
      uv: new Float32Array([0,0,0,1,1,0,1,0,0,1,1,1]),
      atlas: new Uint8Array([0,1]),
    },
    rock: { pos: new Float32Array() },
    ponds: [], sheets: new Float32Array(), cams: new Float32Array([14,48,2]),
  };
}

describe("soil and ground cover on the gate and two gardens", () => {
  it("matches both shoulders of the forecourt and the narrower departure landing", () => {
    const gate = understoryBed("gate")!;
    for (const side of [-1,1]) {
      expect(vergeDistance(gate,side*20.75,4)).toBeCloseTo(.75);
      expect(vergeDistance(gate,side*10.25,39)).toBeCloseTo(.25);
      expect(vergeDistance(gate,side*6.25,-28)).toBeCloseTo(.25);
      expect(vergeDistance(gate,side*19.6,14)).toBeLessThan(0);
      expect(vergeDistance(gate,side*11,34)).toBeCloseTo(0);
    }
    // Measured world coordinates at the two tilted garden approaches.
    expect(vergeDistance(understoryBed("mirror")!,-76,-139)).toBeLessThan(0);
    expect(vergeDistance(understoryBed("abode")!,179,-1340)).toBeLessThan(0);
    expect(understoryBed("forge")).toBeUndefined();
  });

  for (const level of ["high","mid"] as const) {
    it(`keeps the existing root and wind data across the worker and sliced fallback on ${level}`, () => {
      const tier = GRASS.tiers[level];
      const input = { ...crossing(tier), bedNoise: noise };
      const worker = structuredClone(input, { transfer:inputTransfers(input) });
      expect(input.ground.pos.byteLength).toBe(0);
      // The shared ground texture remains usable after a worker transfer.
      expect(noise.byteLength).toBe(4*DETAIL_NOISE.ground.size**2);
      const actual = runSteps(placeGrass(worker)).all;
      const fallback = runSteps(placeGrass({ ...crossing(tier), bedNoise: noise })).all;
      const control = runSteps(placeGrass(crossing(tier))).all;
      expect(actual).toEqual(fallback);
      expect(actual.pos).toEqual(control.pos);
      expect(actual.uv).toEqual(control.uv);
      expect(actual.atlas).toEqual(control.atlas);

      // Even a bright atlas texel below the paving must leave the path clean.
      const atlas = new Uint8Array(actual.count*4).fill(255);
      const rooted = rootInstances(actual,atlas);
      const forms = new Set<number>();
      let onStone = 0, flowers = 0, higherDensity = 0, slateInMargin = 0;
      for (let i=0; i<actual.count; i++) {
        if (actual.a[i*4]<control.a[i*4]) higherDensity++;
      }
      for (let i=0; i<rooted.count; i++) {
        if (rooted.pos[i*3] < 20.035) onStone++;
        if (rooted.a[i*4+3] === KIND.flower) {
          if (rooted.b[i*4+2]>0 && rooted.b[i*4+2]<=5) flowers++;
        } else {
          const form = rooted.b[i*4+2]>>6;
          if (form===3 && rooted.pos[i*3]<21.2) slateInMargin++;
          forms.add(form);
        }
      }
      expect(onStone).toBe(0);
      expect(higherDensity).toBe(0);
      expect(forms).toEqual(new Set([0,1,2,3]));
      expect(slateInMargin).toBeGreaterThan(0);
      expect(flowers).toBeGreaterThan(0);
      expect(rooted.count).toBeLessThan(control.count);
    });
  }

  it("leaves outlying slopes alone and does not introduce another texture or change the rock shader", () => {
    const base = crossing(GRASS.tiers.mid,25);
    expect(runSteps(placeGrass({ ...base, bedNoise:noise }))).toEqual(runSteps(placeGrass(base)));
    expect(understoryEnabled("?tier=high&understory=0")).toBe(false);
    expect(understoryEnabled("?tier=high")).toBe(true);
    const ground = detailGlsl("ground");
    expect(ground).toContain("understorySoil(col, p, dist)");
    expect(detailGlsl("rock")).not.toContain("understorySoil");
    const field = ground.slice(ground.indexOf("vec3 understorySoil("),ground.indexOf("vec3 sectGroundLayers("));
    expect(field.match(/textureGrad\(tSectGroundNoise/g)).toHaveLength(3);
    expect(field.slice(field.indexOf("return col;"))).not.toMatch(/dFd[xy]|fwidth|texture2D/);
    expect(UNDERSTORY_LEAVES).not.toContain("sampler");
    expect(GRASS.tuft.blades).toBe(7);
  });
});
