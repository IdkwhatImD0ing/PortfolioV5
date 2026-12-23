import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SceneIndex } from "@/stage/scene/types";
import { forShape, indexFor, needs, openingPacks, openingTexture, PIECES, StageFiles, stageMegabytes } from "./stage-files";

const counts = { vertices: 0, tris: 0, clusters: 0, lights: 0, meshes: 0, instances: 0 };
const index = {
  version: 1,
  packs: [
    { id: "gate", file: "gate.spk", bytes: 400_000, counts, range: [0, 400], first: true, rev: "aa" },
    { id: "ferns", file: "ferns.spk", bytes: 90_000, counts, range: [0, 400], first: false },
    { id: "forge", file: "forge.spk", bytes: 300_000, counts, range: [250, 700], first: true },
  ],
  textures: [{ name: "wall", set: "tile", layer: 0, color: "wall.c.avif", normal: "wall.n.avif", bytes: 80_000, color1k: "wall.c1.avif", normal1k: "wall.n1.avif", bytes1k: 20_000 }],
  sizes: { tile: 2048, scan: 64, leaf: 2048 },
  materials: [],
  lamps: [],
} as unknown as SceneIndex;

/** A server whose downloads are answered by hand, a part at a time. */
function server() {
  const asked: { url: string; push(bytes: number): void; end(): void; fail(): void }[] = [];
  vi.stubGlobal("fetch", (url: string, o: { signal?: AbortSignal }) => {
    let ctl!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (c) => void (ctl = c) });
    o.signal?.addEventListener("abort", () => ctl.error(o.signal!.reason));
    asked.push({ url, push: (n) => ctl.enqueue(new Uint8Array(n)), end: () => ctl.close(), fail: () => ctl.error(new Error("line dropped")) });
    return Promise.resolve(new Response(body));
  });
  return asked;
}
const tick = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
};

describe("what the first picture needs", () => {
  it("waits for a pack only along the stretch that needs it", () => {
    const p = { range: [190, 65535] as [number, number], first: [640, 860] as [number, number] };
    expect(needs(p, 772)).toBe(true);
    expect(needs(p, 619)).toBe(false);
    expect(needs({ range: [0, 400] }, 27)).toBe(true);
    expect(needs({ range: [0, 400], first: false }, 27)).toBe(false);
  });

  it("is the packs seen from there that are marked for it, and the half-size textures", () => {
    expect(openingPacks(index, 27).map((p) => p.id)).toEqual(["gate"]);
    expect(openingPacks(index, 352).map((p) => p.id)).toEqual(["gate", "forge"]);
    expect(openingTexture(index.textures[0])).toMatchObject({ color: "wall.c1.avif", normal: "wall.n1.avif", bytes: 20_000 });
    const plain = { ...index.textures[0], color1k: undefined };
    expect(openingTexture(plain)).toBe(plain);
  });

  it("holds the small textures at their own size on Low, for good", () => {
    const low = indexFor(index, true);
    expect(low.small).toBe(true);
    expect(low.index.sizes).toEqual({ tile: 1024, scan: 64, leaf: 1024 });
    expect(low.index.textures[0]).toMatchObject({ color: "wall.c1.avif", bytes: 20_000 });
    expect(low.index.textures[0].color1k).toBeUndefined();
    expect(indexFor(index, false)).toEqual({ index, small: false });
    // One size only: every tier has the same files.
    const one = { ...index, textures: [{ ...index.textures[0], color1k: undefined }] } as SceneIndex;
    expect(indexFor(one, true)).toEqual({ index: one, small: null });
  });

  it("takes the light copies of the packs on Low, and a pack without one whole", () => {
    const light = { file: "low/gate.spk", bytes: 200_000, counts: { ...counts, vertices: 7 }, rev: "bb" };
    const both = { ...index, packs: [{ ...index.packs[0], low: light }, ...index.packs.slice(1)] } as SceneIndex;
    const low = indexFor(both, true).index.packs;
    expect(low[0]).toEqual({ id: "gate", range: [0, 400], first: true, ...light });
    expect(low[2]).toEqual(index.packs[2]);
    expect(indexFor(both, false).index.packs).toBe(both.packs);
    // The copies alone make Low's files different ones.
    expect(indexFor({ ...both, textures: [] }, true).small).toBe(true);
  });
});

describe("the window's shape", () => {
  it("leaves the first island out on an upright phone and nowhere else", () => {
    const both = { ...index, packs: [...index.packs, { ...index.packs[0], id: "isle-dawn", file: "isle-dawn.spk" }] } as SceneIndex;
    expect(forShape(both, 390, 844).packs.map((p) => p.id)).toEqual(index.packs.map((p) => p.id));
    for (const [w, h] of [[844, 390], [1024, 768], [1366, 650]]) expect(forShape(both, w, h)).toBe(both);
  });
});

describe("StageFiles", () => {
  let asked: ReturnType<typeof server>;
  let stop: AbortController;
  let files: StageFiles;
  beforeEach(() => {
    asked = server();
    stop = new AbortController();
    files = new StageFiles("/sect/stage", index, { file: "collision.bin", bytes: 10_000, rev: "cc" }, stop.signal, false);
  });
  afterEach(() => void vi.unstubAllGlobals());
  const of = (name: string) => asked.find((a) => a.url.includes(name))!;

  it("asks for the opening files at once, under their fingerprints, and for nothing else", async () => {
    files.open(27);
    await tick();
    expect(asked.map((a) => a.url)).toEqual(["/sect/stage/gate.spk?v=aa", "/sect/stage/wall.c1.avif", "/sect/stage/wall.n1.avif"]);
    files.open(27);
    await tick();
    expect(asked).toHaveLength(3);
  });

  it("counts every byte, and reaches 1 only when all of it is here", async () => {
    const seen: number[] = [];
    files.onProgress((d) => seen.push(d));
    expect(files.progress()).toBe(0);
    files.open(27);
    await tick();
    const all = 400_000 + 20_000 + PIECES.code + PIECES.stage;
    of("gate").push(100_000);
    await tick();
    expect(files.progress()).toBeCloseTo(100_000 / all, 9);
    files.arrived("code");
    expect(files.progress()).toBeCloseTo((100_000 + PIECES.code) / all, 9);
    for (const a of asked) a.end();
    await tick();
    expect(files.progress()).toBeLessThan(1);
    files.arrived("stage");
    expect(files.progress()).toBe(1);
    expect(seen.every((d, i) => i === 0 || d >= seen[i - 1])).toBe(true);
    // Handed over to the renderer: still counted.
    files.release("gate.spk");
    expect(files.progress()).toBe(1);
  });

  it("gives the bytes, once, to whoever asks", async () => {
    const a = files.get("ferns.spk");
    const b = files.get("ferns.spk");
    await tick();
    expect(asked).toHaveLength(1);
    asked[0].push(3);
    asked[0].push(4);
    asked[0].end();
    expect((await a).size).toBe(7);
    expect(await b).toBe(await a);
    await expect(files.get("nothing.spk")).rejects.toThrow(/list/);
  });

  it("keeps to a few downloads side by side, fewer once the visitor is in", async () => {
    const many = { ...index, packs: Array.from({ length: 20 }, (_, i) => ({ ...index.packs[0], id: `p${i}`, file: `p${i}.spk` })) } as SceneIndex;
    files = new StageFiles("/s", many, null, stop.signal);
    files.open(27);
    await tick();
    expect(asked).toHaveLength(8);
    files.share(2);
    for (const a of asked.slice(0, 7)) a.end();
    await tick();
    expect(asked).toHaveLength(9);
    expect(files.busy).toBe(22 - 7);
  });

  it("tries a dropped file again, and stops at once when the page lets go", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.useFakeTimers();
    try {
      const got = files.get("ferns.spk");
      await vi.advanceTimersByTimeAsync(1);
      asked[0].push(50);
      asked[0].fail();
      await vi.advanceTimersByTimeAsync(1001);
      expect(asked).toHaveLength(2);
      asked[1].end();
      await vi.advanceTimersByTimeAsync(1);
      await expect(got).resolves.toBeInstanceOf(Blob);
      const gone = files.get("forge.spk");
      const caught = expect(gone).rejects.toBeDefined();
      await vi.advanceTimersByTimeAsync(1);
      stop.abort();
      await vi.advanceTimersByTimeAsync(5000);
      await caught;
      expect(asked).toHaveLength(3);
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });
});

// The browser keeps ?v=<rev> for a year: a file whose bytes changed under the same rev would stay old for it.
describe("the scene's list", () => {
  const dir = path.resolve(__dirname, "../../../public/sect/stage");
  const scene = JSON.parse(readFileSync(path.join(dir, "scene.json"), "utf8")) as SceneIndex;
  type Listed = { rev?: string };
  const entries = [
    ...scene.packs.map((p) => ({ rev: (p as Listed).rev, files: [p.file] })),
    ...scene.textures.map((t) => ({ rev: (t as Listed).rev, files: [t.color, t.normal, t.color1k, t.normal1k].filter((f): f is string => !!f) })),
  ].filter((e) => e.rev && e.files.every((f) => existsSync(path.join(dir, f))));

  it.skipIf(entries.length === 0)("has a fingerprint that matches each file's bytes", () => {
    for (const e of entries) {
      const h = createHash("sha1");
      const bytes = e.files.map((f) => readFileSync(path.join(dir, f)));
      // A checkout without the large files has only pointers to them.
      if (bytes.some((b) => b.toString("latin1", 0, 20).startsWith("version https://git"))) continue;
      for (const b of bytes) h.update(b);
      expect(h.digest("hex").slice(0, 10), e.files[0]).toBe(e.rev);
    }
  });
});

describe("stageMegabytes", () => {
  const raw = {
    sizes: { tile: 2048, scan: 2048, leaf: 1024 },
    packs: [
      { id: "rock-first", file: "a", bytes: 8e6, range: [0, 104], first: [0, 104], low: { file: "low/a", bytes: 3e6 } },
      { id: "rock-forge", file: "b", bytes: 50e6, range: [206, 65535], first: [206, 470] },
    ],
    textures: [{ name: "t", color: "c", normal: "n", bytes: 20e6, color1k: "c1", normal1k: "n1", bytes1k: 5e6 }],
  };

  it("counts what the first picture waits for: small pictures, and on Low the light packs", () => {
    expect(stageMegabytes(raw, false)).toBe(14); // 8 + 5, and 0.9 for the code and what the stage fetches itself
    expect(stageMegabytes(raw, true)).toBe(9);
  });

  it("is null when the list does not say", () => {
    expect(stageMegabytes(null, false)).toBeNull();
    expect(stageMegabytes({ packs: [] }, true)).toBeNull();
    expect(stageMegabytes({ packs: [], textures: [] }, true)).toBeNull();
  });
});
