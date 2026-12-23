import { describe, expect, it, vi } from "vitest";
import { adapterFits, askedScene, DEFAULT_SCENE, firstScene, giveUpNewScene, newSceneAdapter, onlyLow, stageTier, type AdapterLike } from "./scene-choice";

const limits = { maxStorageBuffersPerShaderStage: 10, maxStorageBufferBindingSize: 2 ** 31 - 4, maxBufferSize: 2 ** 31, maxTextureArrayLayers: 2048, maxColorAttachmentBytesPerSample: 128 };
/** What WebGPU promises on every device, and many phones offer no more. */
const least = { maxStorageBuffersPerShaderStage: 8, maxStorageBufferBindingSize: 128 * 1048576, maxBufferSize: 256 * 1048576, maxTextureArrayLayers: 256, maxColorAttachmentBytesPerSample: 32 };
const card: AdapterLike = { info: { vendor: "nvidia", architecture: "ampere" }, limits };
const desk = { coarsePointer: false, deviceMemory: 8, hardwareConcurrency: 16 };

describe("a card that fails at the new scene", () => {
  const shelf = () => {
    const kept = new Map<string, string>();
    return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  };
  it("gets the old one for the rest of the tab, unless the address asks", () => {
    const s = shelf();
    expect(firstScene("", s)).toBe("new");
    expect(giveUpNewScene("", s)).toBe(true);
    expect(firstScene("", s)).toBe("old");
    expect(firstScene("?frame=93", s)).toBe("old");
    expect(firstScene("?scene=new", s)).toBe("new");
  });
  it("does not go round in circles where nothing can be kept", () => {
    const full = { getItem: () => null, setItem: () => { throw new Error("full"); } };
    expect(giveUpNewScene("", full)).toBe(false);
    expect(giveUpNewScene("", null)).toBe(false);
    expect(giveUpNewScene("?scene=new", shelf())).toBe(false);
  });
});

describe("askedScene", () => {
  it("follows ?scene=, else the default; anything else is the default too", () => {
    expect(askedScene("?scene=new")).toBe("new");
    expect(askedScene("?debug=1&scene=OLD")).toBe("old");
    expect(askedScene("")).toBe(DEFAULT_SCENE);
    expect(askedScene("?scene=best", "new")).toBe("new");
    expect(askedScene("?scene=old", "new")).toBe("old");
  });
});

describe("the adapter", () => {
  it("fits when it is a real card with room", () => {
    expect(adapterFits(card)).toBe(true);
    expect(adapterFits(null)).toBe(false);
    expect(adapterFits({ ...card, isFallbackAdapter: true })).toBe(false);
    expect(adapterFits({ ...card, info: { ...card.info, isFallbackAdapter: true } })).toBe(false);
    expect(adapterFits({ ...card, limits: { ...limits, maxStorageBuffersPerShaderStage: 4 } })).toBe(false);
    expect(adapterFits({ info: {} })).toBe(false);
  });

  it("fits with no more than WebGPU promises, but then only for Low", () => {
    const phone: AdapterLike = { info: { vendor: "qualcomm" }, limits: least };
    expect(adapterFits(phone)).toBe(true);
    expect(onlyLow(phone)).toBe(true);
    expect(onlyLow(card)).toBe(false);
    expect(onlyLow(null)).toBe(false);
    // A strong card in a browser that keeps its limits small.
    expect(stageTier({ ...card, limits: least }, desk)).toBe("low");
  });

  it("is null without WebGPU, when asking fails, and when the answer takes too long", async () => {
    expect(await newSceneAdapter(undefined)).toBeNull();
    expect(await newSceneAdapter({ requestAdapter: async () => null })).toBeNull();
    expect(await newSceneAdapter({ requestAdapter: () => Promise.reject(new Error("blocked")) })).toBeNull();
    expect(await newSceneAdapter({ requestAdapter: async () => card })).toBe(card);
    vi.useFakeTimers();
    try {
      const got = newSceneAdapter({ requestAdapter: () => new Promise(() => {}) }, 500);
      await vi.advanceTimersByTimeAsync(501);
      expect(await got).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("stageTier", () => {
  it("sorts phones, shared chips and cards", () => {
    expect(stageTier(card, desk)).toBe("high");
    expect(stageTier({ info: { vendor: "amd", architecture: "rdna-3" } }, desk)).toBe("high");
    expect(stageTier({ info: { vendor: "apple", architecture: "metal-3" } }, desk)).toBe("high");
    expect(stageTier({ info: { vendor: "intel", architecture: "xe-lpg" } }, desk)).toBe("mid");
    expect(stageTier({ info: { vendor: "intel", architecture: "xe-hpg" } }, desk)).toBe("high");
    expect(stageTier({ info: { vendor: "qualcomm", architecture: "adreno-7xx" } }, { ...desk, coarsePointer: true })).toBe("low");
    expect(stageTier({ info: { vendor: "apple" } }, { ...desk, coarsePointer: true })).toBe("low");
    expect(stageTier(card, { ...desk, deviceMemory: 4 })).toBe("mid");
    expect(stageTier({ info: { vendor: "intel" } }, { ...desk, hardwareConcurrency: 4 })).toBe("low");
  });
});
