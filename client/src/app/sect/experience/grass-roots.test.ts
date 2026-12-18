import { Texture } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canReadGrassRoots, earlyGrassRoots } from "./grass-roots";
import { releaseAfterUpload } from "./texture-image";

class Bitmap implements ImageBitmap {
  width = 4096;
  height = 4096;
  close = vi.fn();
}

const opening = { veiled: true, paused: false, flight: null, gatherFrame: null };
const warming = { ready: false, uploaded: true };

function atlas() {
  const t = new Texture(new Bitmap());
  releaseAfterUpload(t);
  return t;
}

describe("grass root reads under the loading screen", () => {
  beforeEach(() => { vi.stubGlobal("ImageBitmap", Bitmap); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("requires all queue jobs and the last band of every atlas, independently of shader readiness", () => {
    const a = atlas(), b = atlas();
    const set = { ready: false, uploaded: false };
    const allowed = () => canReadGrassRoots(set, opening, [a, b], true);
    a.onUpdate!(a);
    expect(allowed()).toBe(false);
    set.uploaded = true;
    expect(allowed()).toBe(false);
    b.onUpdate!(b);
    expect(allowed()).toBe(true);
    expect(set.ready).toBe(false);
    set.uploaded = false;
    expect(allowed()).toBe(false);
  });

  it("keeps the normal draw-ready wait when opted out, outside the opening or on an unconfirmed upload", () => {
    const a = atlas();
    a.onUpdate!(a);
    expect(earlyGrassRoots("")).toBe(true);
    expect(earlyGrassRoots("?tier=high&roots=0")).toBe(false);
    expect(earlyGrassRoots("?grassroots=0")).toBe(true);
    expect(canReadGrassRoots(warming, opening, [a], false)).toBe(false);
    expect(canReadGrassRoots(warming, opening, [], true)).toBe(false);
    expect(canReadGrassRoots(warming, opening, [new Texture()], true)).toBe(false);
    const flight = { fromU: 0, toU: 1, t0: 0, duration: 1, toFrame: 217 };
    for (const change of [{ veiled: false }, { paused: true }, { flight }, { gatherFrame: 217 }]) {
      expect(canReadGrassRoots(warming, { ...opening, ...change }, [a], true)).toBe(false);
    }
    expect(canReadGrassRoots({ ready: true }, { ...opening, veiled: false }, [new Texture()], false)).toBe(true);
  });

  it("does not mistake a released bitmap for a live set after cancellation or disposal", () => {
    const a = atlas();
    a.onUpdate!(a);
    for (const retired of [{ dropped: true }, { freed: true }]) {
      expect(canReadGrassRoots({ ...warming, ...retired }, opening, [a], true)).toBe(false);
      expect(canReadGrassRoots({ ready: true, ...retired }, opening, [a], false)).toBe(false);
    }
  });
});
