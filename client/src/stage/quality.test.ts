import { describe, expect, it } from "vitest";
import { textureBytes } from "./gpu/memory";
import { CLUSTER_BYTES } from "./geo/layout";
import { textureFormat, textureSide } from "./pack/textures";
import { HIGH, LOW, MEDIUM, shadowTurns } from "./quality";
import { roomNeeded } from "./stage";

const MB = 1048576;

describe("the levels", () => {
  it("each lighter one asks for no more than the one above it", () => {
    for (const [a, b] of [[HIGH, MEDIUM], [MEDIUM, LOW]]) {
      for (const k of ["renderScale", "shadowSize", "aniso", "bumps", "life"] as const) expect(b[k], k).toBeLessThanOrEqual(a[k]!);
      for (const k of ["lodPixels", "minPixels", "shadowError", "shadowMin"] as const) expect(b[k], k).toBeGreaterThanOrEqual(a[k]);
      for (const k of ["indices", "chunks", "visible", "hidden"] as const) expect(b.room[k], k).toBeLessThanOrEqual(a.room[k]);
      b.shadowEvery.forEach((n, c) => expect(n).toBeGreaterThanOrEqual(a.shadowEvery[c]));
    }
  });

  it("Low's working buffers stay inside what WebGPU promises: 128 MB in one binding", () => {
    expect(LOW.room.indices * 4).toBeLessThan(128 * MB);
    expect(LOW.room.hidden * 16).toBeLessThan(128 * MB);
    expect(LOW.room.visible * 2 * 8).toBeLessThan(128 * MB);
    expect(CLUSTER_BYTES).toBe(32);
  });

  it("says how large the largest buffer of a scene is", () => {
    const pack = (vertices: number) => ({ counts: { vertices } }) as Parameters<typeof roomNeeded>[0]["packs"][number];
    expect(roomNeeded({ packs: [pack(1000), pack(500)] })).toBe(1500 * 24);
  });
});

describe("shadowTurns", () => {
  const most = (every: number[]) => {
    const turns = shadowTurns(every);
    return Math.max(...Array.from({ length: 24 }, (_, f) => every.filter((n, c) => f % n === turns[c]).length));
  };
  it("spreads the maps over the frames, so none has to draw many", () => {
    expect(most([1, 1, 1, 1])).toBe(4);
    expect(most([1, 1, 2, 2])).toBe(3);
    expect(most([1, 2, 4, 4])).toBe(2);
    expect(most(LOW.shadowEvery)).toBe(2);
  });
  it("draws every map in its round", () => {
    shadowTurns([1, 2, 4, 4]).forEach((t, c) => expect(t).toBeLessThan([1, 2, 4, 4][c]));
  });
});

describe("textures", () => {
  it("lie squeezed as the card can read them, and half as wide where it can read neither kind", () => {
    const [desk, phone, bare] = [{ bc: true, astc: false }, { bc: false, astc: true }, { bc: false, astc: false }];
    expect(textureFormat(desk, "color")).toBe("bc7-rgba-unorm-srgb");
    expect(textureFormat({ bc: true, astc: true }, "normal")).toBe("bc5-rg-unorm");
    expect(textureFormat(phone, "color")).toBe("astc-4x4-unorm-srgb");
    expect(textureFormat(phone, "normal")).toBe("astc-4x4-unorm");
    expect(textureFormat(bare, "color")).toBe("rgba8unorm-srgb");
    const bytes = (has: typeof desk) => textureBytes({ format: textureFormat(has, "color"), size: [textureSide(has, 1024), textureSide(has, 1024), 40] });
    expect(bytes(phone)).toBe(bytes(desk));
    expect(bytes(bare)).toBe(bytes(desk));
  });
});

describe("textureBytes", () => {
  it("counts layers, mips, depth and blocks", () => {
    expect(textureBytes({ format: "rgba8unorm", size: [4, 4] })).toBe(64);
    expect(textureBytes({ format: "rgba8unorm", size: [4, 4, 2], mipLevelCount: 3 })).toBe(2 * (64 + 16 + 4));
    expect(textureBytes({ format: "rgba16float", size: [4, 4, 4], dimension: "3d", mipLevelCount: 2 })).toBe(8 * (64 + 8));
    expect(textureBytes({ format: "bc7-rgba-unorm-srgb", size: [8, 8, 3], mipLevelCount: 3 })).toBe(3 * 16 * (4 + 1 + 1));
  });
});
