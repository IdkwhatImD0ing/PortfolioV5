import {
  BufferAttribute, BufferGeometry, Group, InterleavedBuffer, InterleavedBufferAttribute,
  Mesh, Scene, WebGLRenderTarget, type WebGLRenderer,
} from "three";
import { describe, expect, it } from "vitest";
import { GeometryPrimer, geometryBatches } from "./geometry-prime";

function face() {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(9), 3));
  g.setIndex([0, 1, 2]);
  return g;
}

describe("preparing geometry during streaming", () => {
  it("counts one physical buffer once, and includes independent indices", () => {
    const a = face(), b = face(), c = face();
    const shared = new InterleavedBuffer(new Float32Array(12), 4);
    for (const g of [a, b]) {
      g.setAttribute("position", new InterleavedBufferAttribute(shared, 3, 0));
      g.setAttribute("weight", new InterleavedBufferAttribute(shared, 1, 3));
    }
    const root = new Group();
    root.add(new Mesh(a), new Mesh(a), new Mesh(b), new Mesh(c));
    expect(geometryBatches([root], 60)).toEqual([[a,b],[c]]);
    expect(geometryBatches([root], 1)).toEqual([[a],[b],[c]]);
    expect(geometryBatches([], 16)).toEqual([]);
  });

  it.each([true, false])("restores the live target and ranges, failure = %s", (fail) => {
    const a = face(), b = face();
    a.setDrawRange(1, 2);
    const original = [a.drawRange,b.drawRange];
    const primer = new GeometryPrimer();
    const prior = new WebGLRenderTarget();
    let current = prior, stage: Scene | undefined;
    const gl = {
      getRenderTarget: () => prior,
      getActiveCubeFace: () => 4,
      getActiveMipmapLevel: () => 1,
      setRenderTarget: (target: WebGLRenderTarget, face?: number, level?: number) => {
        if (target === prior) expect([face, level]).toEqual([4, 1]);
        current = target;
      },
      sortObjects: true,
      render: (scene: Scene) => {
        stage = scene;
        expect(scene.children).toHaveLength(2);
        expect(current).not.toBe(prior);
        expect(gl.sortObjects).toBe(false);
        expect([a.drawRange.count, b.drawRange.count]).toEqual([0, 0]);
        if (fail) throw new Error("cancelled during warmup");
      },
    };
    const upload = () => primer.upload(gl as unknown as WebGLRenderer, [a,b]);
    if (fail) expect(upload).toThrow("cancelled during warmup");
    else upload();
    expect(current).toBe(prior);
    expect(gl.sortObjects).toBe(true);
    expect(stage?.children).toHaveLength(0);
    expect(a.drawRange).toBe(original[0]);
    expect(b.drawRange).toBe(original[1]);
    primer.dispose();
    prior.dispose();
  });
});
