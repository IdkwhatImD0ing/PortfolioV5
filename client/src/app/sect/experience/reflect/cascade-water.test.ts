import { describe, expect, it } from "vitest";
import { PLUNGE_GLSL } from "@/lib/sect/cascade-pool";
import { skirtMaterial } from "../waterfall-fx";
import { looseWater } from "./loose-water";

describe("Cave Abode white water", () => {
  it.each([true, false])("shares one surface and independent phases across the three sources, low=%s", low => {
    const time = { value: 0 };
    const spray = looseWater(time, low);
    const foam = skirtMaterial(time, 1, [0,1,0]);
    for (const mat of [foam,spray.material]) {
      expect(mat.uniforms.uTime).toBe(time);
      expect(mat.vertexShader).toContain(PLUNGE_GLSL);
    }
    const g = spray.geometry;
    expect(g.index!.count / 3 * g.instanceCount).toBeLessThan(low ? 3000 : 16900);
    const seed = g.attributes.packet;
    const phases: number[][] = [[],[],[]];
    const fans: number[] = [], elbows: number[] = [];
    for (let i=0; i<seed.count; ++i) {
      if (seed.getX(i)===9) fans.push(seed.getY(i));
      if (seed.getX(i)===10) elbows.push(seed.getY(i));
      const group = Math.floor(seed.getX(i))-12;
      if (group<0) continue;
      expect(group).toBeLessThan(3);
      phases[group].push(seed.getW(i));
    }
    expect(fans).toEqual([0,.5,1,1.5]);
    expect(elbows).toEqual(fans);
    for (const phase of phases) {
      expect(phase.length).toBeGreaterThanOrEqual(low ? 18 : 50);
      phase.sort((a,b) => a-b);
      const gaps = phase.map((p,i) => (phase[i+1] ?? phase[0]+1)-p);
      expect(Math.min(...gaps)).toBeGreaterThan(0);
      expect(Math.max(...gaps)).toBeLessThan(low ? .13 : .06);
    }
    g.dispose();
    spray.material.dispose();
    foam.dispose();
  });
});
