import { Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { abodeMaterial } from "./abode-finish";
import { AbodeFrame } from "./abode-frame";
import { musicTable } from "./abode-music";
import { moonGate } from "./abode-portal";
import { MUSIC_COURT, onMusicCourt } from "./abode-site";

function finish<T>(steps: Generator<void, T>) {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

describe("Cave Abode visitor targets", () => {
  it.each([false,true])("the opening and closest stool both have a visible pick surface (low %s)", low => {
    const eye = new Vector3(191.737,275.207,-1274.24);
    const hi = { value: .74 };
    // Two direct sightlines from the Abode hold. The older tunnel
    // intercepted the centre of the opening 91 m from this eye.
    for (const [build, direction, range] of [
      [moonGate,new Vector3(.03755,-.181398,-.982693),91],
      [musicTable,new Vector3(-.013448,-.330892,-.943573),76],
    ] as const) {
      const frame = new AbodeFrame();
      finish(build(frame,low));
      const mesh = finish(frame.build("abode",{ value: 0 },low,()=>abodeMaterial(low,hi)))!;
      expect(mesh.geometry.index!.count/3).toBeLessThan(20000);
      const hit = new Raycaster(eye,direction.normalize()).intersectObject(mesh)[0];
      expect(hit?.distance).toBeGreaterThan(range-8);
      expect(hit?.distance).toBeLessThan(range);
      if (build===musicTable) {
        expect(onMusicCourt(hit.point.x,250,hit.point.z)).toBe(true);
      }
    }
  });

  it("excludes lawn only inside the fitted paving and only at its height", () => {
    const { x,z,width,turn } = MUSIC_COURT;
    for (const t of [0,1,-1]) {
      const u = x+Math.cos(turn)*t*width*.5, v = z+Math.sin(turn)*t*width*.5;
      const a = 214.082+.75939988*u-.65062418*v, b = -1346.046+.65062418*u+.75939988*v;
      expect(onMusicCourt(a,250,b)).toBe(true);
      expect(onMusicCourt(a,247,b)).toBe(false);
      expect(onMusicCourt(a,250,b+6)).toBe(false);
    }
  });
});
