import { ImageLoader } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkerBitmapLoader } from "./bitmap-decode";
import { loadFinishImage, primeFinishes } from "./finish-image";
import type { GpuQueue } from "./gpu-queue";
import { disposeFinishMaps, finishScan } from "./finish-maps";
import {
  bladeUniforms, disposeGateRadiance, enableGateFittings, gateFittingUniforms, gatePostUniforms, releaseGateFittings,
} from "./gate-radiance";
import { imageClosed } from "./texture-image";

afterEach(() => {
  disposeFinishMaps();
  disposeGateRadiance();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("optional linear material maps", () => {
  it("recovers a lost decode with one image request and keeps the linear data URL", () => {
    vi.stubGlobal("createImageBitmap",vi.fn());
    const path = "/sect/fx/gate-posts.webp?v=one";
    const img = {} as HTMLImageElement;
    const decode = vi.spyOn(WorkerBitmapLoader.prototype,"load").mockImplementation((_url,_done,_progress,error) => {
      error?.(new Error("interrupted"));
    });
    const retry = vi.spyOn(ImageLoader.prototype,"load").mockImplementation((_url,done) => {
      done?.(img);
      return img;
    });
    const done = vi.fn(), fail = vi.fn();
    loadFinishImage(path,()=>true,done,fail);
    expect(decode).toHaveBeenCalledOnce();
    expect(retry).toHaveBeenCalledOnce();
    expect(retry.mock.calls[0][0]).toBe(path);
    expect(done).toHaveBeenCalledWith(img);
    expect(fail).not.toHaveBeenCalled();
  });

  it("stops after one retry and does not resurrect a disposed map", () => {
    vi.stubGlobal("createImageBitmap",vi.fn());
    let abort: ((err: unknown) => void) | undefined;
    vi.spyOn(WorkerBitmapLoader.prototype,"load").mockImplementation((_url,_done,_progress,error) => {
      abort=error;
    });
    const retry = vi.spyOn(ImageLoader.prototype,"load").mockImplementation((_url,_onLoad,_progress,error) => {
      error?.(new Error("offline"));
      return {} as HTMLImageElement;
    });
    const done = vi.fn(), fail = vi.fn();
    let active = true;
    loadFinishImage("first",()=>active,done,fail);
    abort?.(new Error());
    loadFinishImage("second",()=>active,done,fail);
    active=false;
    abort?.(new Error());
    expect(retry).toHaveBeenCalledOnce();
    expect(fail).toHaveBeenCalledOnce();
    expect(done).not.toHaveBeenCalled();
  });
});

class Bitmap implements ImageBitmap {
  width = 2048;
  height = 3264;
  close = vi.fn(() => { this.width = this.height = 0; });
}

function mockMaps() {
  vi.stubGlobal("window", { location: { search: "" } });
  vi.stubGlobal("ImageBitmap", Bitmap);
  vi.stubGlobal("createImageBitmap", vi.fn());
  return vi.spyOn(WorkerBitmapLoader.prototype, "load").mockImplementation(() => {});
}

describe("warming already decoded uniform maps", () => {
  function fixture() {
    const load = mockMaps();
    const files = [finishScan("courtLight"),finishScan("temper")];
    const images = files.map((_, n) => {
      const m = new Bitmap();
      load.mock.calls[n][1]?.(m);
      return m;
    });
    const view = vi.fn<GpuQueue["view"]>().mockReturnValue("resting");
    const primeTexture = vi.fn<GpuQueue["primeTexture"]>().mockResolvedValue(true);
    return { files, images, queue: { view, primeTexture } };
  }

  it("leaves loading and movement alone and primes at most one complete texture on a resting frame", () => {
    const { files, queue } = fixture();
    for (const view of ["veiled", "moving"] as const) {
      queue.view.mockReturnValue(view);
      primeFinishes(queue);
    }
    expect(queue.primeTexture).not.toHaveBeenCalled();
    queue.view.mockReturnValue("resting");
    primeFinishes(queue);
    expect(queue.primeTexture).toHaveBeenCalledTimes(1);
    const [tex, options] = queue.primeTexture.mock.calls[0];
    expect(tex).toBe(files[0].tFinishScan.value);
    expect(options.alive?.()).toBe(true);
    queue.view.mockReturnValue("moving");
    expect(options.alive?.()).toBe(false);
    queue.view.mockReturnValue("resting");
    primeFinishes(queue);
    primeFinishes(queue);
    expect(queue.primeTexture).toHaveBeenCalledTimes(2);
    disposeFinishMaps();
    expect(options.alive?.()).toBe(false);
  });

  it("drops a disposed scan and never re-uploads a bitmap consumed by a natural draw", () => {
    const { files, images, queue } = fixture();
    const first = files[0].tFinishScan.value!;
    first.onUpdate?.(first);
    files[1].tFinishScan.value!.dispose();
    primeFinishes(queue);
    expect(queue.primeTexture).not.toHaveBeenCalled();
    images.forEach(b => expect(b.close).toHaveBeenCalledTimes(1));
  });
});

describe("canvas-owned shader maps", () => {
  it("releases gate bitmaps after upload while all passes keep the same textures", () => {
    const loads = mockMaps();
    const gate = gatePostUniforms();
    const slots = [gate.tGateTransport, gate.tGateReflection, bladeUniforms().tGateReflection];
    const images = slots.map((slot, i) => {
      const bitmap = new Bitmap();
      loads.mock.calls[i][1]?.(bitmap);
      const texture = slot.value!;
      expect(imageClosed(texture)).toBe(false);
      texture.onUpdate?.(texture);
      expect(imageClosed(texture)).toBe(true);
      expect(texture.userData.size).toEqual([2048, 3264]);
      expect(texture.onUpdate).toBeNull();
      return bitmap;
    });
    const transport = gate.tGateTransport.value;
    expect(gatePostUniforms().tGateTransport.value).toBe(transport);
    expect(gate.uGateTransport.value).toBe(1);
    expect(loads).toHaveBeenCalledTimes(3);
    disposeGateRadiance();
    for (const image of images) expect(image.close).toHaveBeenCalledOnce();
    expect(gatePostUniforms().tGateTransport.value).not.toBe(transport);
    expect(gate.uGateTransport.value).toBe(0);
  });

  it("allocates fitted receivers only on High and drops pending and uploaded plates together", () => {
    const loads = mockMaps();
    const gate = gateFittingUniforms();
    const slots = [gate.tGatePosts, gate.tGateMembers, gate.tGateBoards, gate.tGateEnamel];
    expect(slots.map(s=>s.value)).toEqual([null,null,null,null]);
    const shared = gate.tGateReflection.value;
    enableGateFittings();
    enableGateFittings();
    expect(loads).toHaveBeenCalledTimes(6);
    const images = [new Bitmap(), new Bitmap(), new Bitmap(), new Bitmap()];
    const freed = vi.fn();
    for (const slot of slots) slot.value!.addEventListener("dispose",freed);
    loads.mock.calls[2][1]?.(images[0]);
    gate.tGatePosts.value!.onUpdate?.(gate.tGatePosts.value!);
    loads.mock.calls[3][1]?.(images[1]);
    loads.mock.calls[5][1]?.(images[3]);
    expect(gate.uGateEnamel.value).toBe(1);
    expect(gate.tGateMembers.value!.generateMipmaps).toBe(false);
    expect([gate.uGatePosts.value,gate.uGateMembers.value,gate.uGateBoards.value]).toEqual([1,1,0]);
    releaseGateFittings();
    expect(slots.map(s=>s.value)).toEqual([null,null,null,null]);
    expect(gate.uGateEnamel.value).toBe(0);
    expect(freed).toHaveBeenCalledTimes(4);
    expect(gate.tGateReflection.value).toBe(shared);
    enableGateFittings();
    loads.mock.calls[4][1]?.(images[2]);
    for (const image of images) expect(image.close).toHaveBeenCalledOnce();
    expect(loads).toHaveBeenCalledTimes(10);
    expect([gate.uGatePosts.value,gate.uGateMembers.value,gate.uGateBoards.value]).toEqual([0,0,0]);
    expect(gateFittingUniforms().tGateBoards).toBe(gate.tGateBoards);
  });

  it("honours diagnostic disables even if the level streams in again", () => {
    const loads = mockMaps();
    window.location.search = "?gateLight=0";
    enableGateFittings();
    expect(loads).not.toHaveBeenCalled();
    window.location.search = "?gatePanels=0&gateLacquer=0&gateReflection=0&gateEnamel=0";
    enableGateFittings();
    const gate = gateFittingUniforms();
    expect(gate.tGateBoards.value).toBeNull();
    expect(gate.tGateEnamel.value).toBeNull();
    expect(gate.tGateReflection.value).toBeNull();
    expect(gate.uGateLacquer.value).toBe(0);
    expect(gate.tGatePosts.value?.name).toBe("sect.gate-posts");
    expect(gate.tGateMembers.value?.name).toBe("sect.gate-members");
  });

  it("frees scans on upload or when the canvas retires before the first draw", () => {
    const loads = mockMaps();
    const stone = finishScan("stone"), ridge = finishScan("ridge");
    const first = new Bitmap(), second = new Bitmap();
    loads.mock.calls[0][1]?.(first);
    loads.mock.calls[1][1]?.(second);
    const texture = stone.tFinishScan.value!;
    texture.onUpdate?.(texture);
    expect(first.close).toHaveBeenCalledOnce();
    expect(second.close).not.toHaveBeenCalled();
    expect(finishScan("stone").tFinishScan.value).toBe(texture);
    expect(stone.uFinishScan.value).toBe(1);
    disposeFinishMaps();
    expect(first.close).toHaveBeenCalledOnce();
    expect(second.close).toHaveBeenCalledOnce();
    expect(ridge.tFinishScan.value).toBeNull();
  });

  it("aborts a pending scan and rejects late results without overwriting the next canvas", () => {
    const loads = mockMaps();
    const fallback = vi.spyOn(ImageLoader.prototype, "load");
    finishScan("joinery");
    const signal = (loads.mock.contexts[0] as WorkerBitmapLoader).signal!;
    disposeFinishMaps();
    expect(signal.aborted).toBe(true);
    const next = finishScan("joinery");
    loads.mock.calls[0][3]?.(new Error("aborted"));
    expect(fallback).not.toHaveBeenCalled();
    const stale = new Bitmap();
    loads.mock.calls[0][1]?.(stale);
    expect(stale.close).toHaveBeenCalledOnce();
    expect(next.uFinishScan.value).toBe(0);
    const fresh = new Bitmap();
    loads.mock.calls[1][1]?.(fresh);
    expect(next.tFinishScan.value!.image).toBe(fresh);
    expect(next.uFinishScan.value).toBe(1);
  });
});
