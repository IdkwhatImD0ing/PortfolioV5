import { afterEach, describe, expect, it, vi } from "vitest";
import { camIndex, GRASS, mergeInstances, runSteps, scatterGround } from "@/lib/sect/grass";
import { fringeInstances, rimClumps } from "@/lib/sect/grass-edge";
import { GrassJobs } from "./grass-jobs";
import { outputTransfers, placeGrass, type GrassInput, type Placement } from "./grass-placement";

function lawn(): GrassInput {
  return {
    id: "gate",
    ground: {
      pos: new Float32Array([0, 10, 0, 0, 10, 8, 8, 10, 0, 8, 10, 0, 0, 10, 8, 8, 10, 8]),
      uv: new Float32Array([0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1]),
      atlas: new Uint8Array([0, 1]),
    },
    rock: { pos: new Float32Array([0, 10, 0, 8, 10, 0, 0, 0, 0, 0, 0, 0, 8, 10, 0, 8, 0, 0]) },
    ponds: [],
    sheets: new Float32Array(0),
    cams: new Float32Array([4, 13, 4]),
    tier: GRASS.tiers.high,
  };
}

class TestWorker {
  static created = 0;
  static pending: TestWorker | undefined;
  input?: GrassInput;
  onmessage?: (e: { data: Placement }) => void;
  terminate = vi.fn();
  constructor() {
    TestWorker.created++;
  }
  postMessage(input: GrassInput, transfer: Transferable[]) {
    TestWorker.pending = this;
    this.input = structuredClone(input, { transfer });
  }
  reply() {
    const result = runSteps(placeGrass(this.input!));
    const data = structuredClone(result, { transfer: outputTransfers(result) });
    expect(result.all.pos.byteLength).toBe(0);
    this.onmessage?.({ data });
  }
}

afterEach(() => {
  TestWorker.created = 0;
  TestWorker.pending = undefined;
  vi.unstubAllGlobals();
});

describe("grass placement jobs", () => {
  it("keeps the mirror bridge landing clear without clearing the bank outside the rail", () => {
    const input = lawn();
    for (const points of [input.ground.pos, input.rock.pos, input.cams]) {
      for (let i = 0; i < points.length; i += 3) {
        points[i] -= 77;
        points[i + 1] += 59.55;
        points[i + 2] -= 140.5;
      }
    }
    const before = runSteps(placeGrass(input)).all;
    const after = runSteps(placeGrass({ ...input, id: "mirror" })).all;
    expect(after.count).toBeGreaterThan(0);
    expect(after.count).toBeLessThan(before.count);
    for (let i = 0; i < after.count; i++) expect(after.pos[i * 3]).toBeGreaterThanOrEqual(-72.45);
  });

  it("transfers scratch buffers once and returns the same tuft, fringe and rim bytes as the original placement", async () => {
    vi.stubGlobal("Worker", TestWorker);
    const jobs = new GrassJobs();
    const { ground, rock, cams, tier } = lawn();
    const tufts = scatterGround(ground, camIndex(cams), { tier });
    const fringe = fringeInstances(ground, rock, cams);
    const rim = rimClumps(ground, rock, cams);
    const want = mergeInstances([tufts, fringe, rim]);
    expect(want.count).toBeGreaterThan(0);
    for (let i = 0; i < 2; i++) {
      const input = lawn();
      const placed = jobs.place(input);
      expect(input.ground.pos.byteLength + input.rock.pos.byteLength + input.cams.byteLength).toBe(0);
      await expect(jobs.place(lawn())).rejects.toThrow("already in progress");
      TestWorker.pending!.reply();
      expect(await placed).toEqual({ all: want, fringe: fringe.count, rim: rim.count });
    }
    expect(TestWorker.created).toBe(1);
    jobs.cancel();
  });

  it("cancels the dropped area, then accepts another without waiting for the abandoned task", async () => {
    vi.stubGlobal("Worker", TestWorker);
    const jobs = new GrassJobs();
    const first = jobs.place(lawn());
    jobs.cancel();
    expect(TestWorker.pending?.terminate).toHaveBeenCalledOnce();
    expect(await first).toBeNull();
    const next = jobs.place(lawn());
    TestWorker.pending!.reply();
    expect(await next).toEqual(runSteps(placeGrass(lawn())));
    expect(TestWorker.created).toBe(2);
    jobs.cancel();
  });

  it("leaves the soup available for the sliced fallback when workers are unavailable", async () => {
    vi.stubGlobal("Worker", undefined);
    const input = lawn();
    expect(await new GrassJobs().place(input)).toBeNull();
    expect(runSteps(placeGrass(input)).all.count).toBeGreaterThan(0);
  });
});
