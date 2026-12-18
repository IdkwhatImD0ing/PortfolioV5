import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { ClampToEdgeWrapping, LinearFilter, RepeatWrapping, RGFormat } from "three";
import { describe, expect, it, vi } from "vitest";
import { SEA_BYTES, SEA_SIZE, SEA_URL, SeaLight } from "./stratus";

const [file, version] = SEA_URL.split("?v=");
const packed = readFileSync("public"+file);
const data = new Uint8Array(gunzipSync(packed));

describe("the wind-blown lower cloud deck", () => {
  it("ships the named packet of extinction, three illumination fields and an integral over the sun and western sky", () => {
    expect(createHash("sha256").update(packed).digest("hex").slice(0,12)).toBe(version);
    expect(data.length).toBe(SEA_BYTES);
    let occupied = 0, backlit = 0, rim = 0, invalid = 0, touched = 0;
    for (let p=0;p<4*SEA_SIZE;p+=4) {
      const density=data[p], sun=data[p+1], sky=data[p+2], indirect=data[p+3];
      if (density > 5) occupied++;
      if (sun > 12) backlit++;
      if (sun < 5 && indirect > 64) rim++;
      if (sun > indirect || sky > density || indirect > density) invalid++;
    }
    let packedDisc=0, shaded=0, horizon=0;
    for (let p=4*SEA_SIZE;p<data.length;p+=2) {
      if (data[p]===0) shaded++;
      else packedDisc++;
      if (data[p]>0 && data[p]<255) touched++;
      if (data[p]===0 && data[p+1]>64) horizon++;
    }
    expect(shaded).toBeGreaterThan(200000);
    expect(packedDisc).toBeGreaterThan(20000);
    // The underside of the bank can see the sky when the mountain
    // shadows it. A single occlusion term loses this illumination.
    expect(horizon).toBeGreaterThan(20000);
    expect(invalid).toBe(0);
    expect(occupied).toBeGreaterThan(.25*SEA_SIZE);
    expect(occupied).toBeLessThan(.85*SEA_SIZE);
    expect(backlit).toBeGreaterThan(3000);
    expect(rim).toBeGreaterThan(3000);
    expect(touched).toBeGreaterThan(500);
  });

  it("keeps both textures together and a truncated response leaves the existing view alone", () => {
    const deck = new SeaLight();
    deck.advance(200);
    expect(deck.uSea.value).toBe(0);
    expect(deck.install(data.subarray(1), 200)).toBe(false);
    expect(deck.tValley.value).toBeNull();
    expect(deck.install(data, 250)).toBe(true);
    const field = deck.tStratus.value!, shadow = deck.tValley.value!;
    expect([field.image.width,field.image.height,field.image.depth]).toEqual([160,160,24]);
    expect([field.wrapS,field.wrapT,field.wrapR]).toEqual([RepeatWrapping,RepeatWrapping,ClampToEdgeWrapping]);
    expect([shadow.image.width,shadow.image.height,shadow.image.depth]).toEqual([512,128,12]);
    expect(shadow.format).toBe(RGFormat);
    expect(shadow.wrapT).toBe(ClampToEdgeWrapping);
    const dispose = vi.fn();
    for (const tex of [field,shadow]) {
      expect(tex.image.data?.buffer).toBe(data.buffer);
      expect(tex.minFilter).toBe(LinearFilter);
      expect(tex.generateMipmaps).toBe(false);
      tex.addEventListener("dispose",dispose);
    }
    deck.advance(615);
    expect(deck.uSea.value).toBeCloseTo(.5);
    expect(deck.install(data.subarray(4), 730)).toBe(false);
    expect(deck.tValley.value).toBe(shadow);
    expect(dispose).not.toHaveBeenCalled();
    deck.advance(1234);
    expect(deck.uSea.value).toBe(1);
    deck.dispose();
    deck.dispose();
    expect(dispose).toHaveBeenCalledTimes(2);
    expect(deck.tStratus.value).toBeNull();
    expect(deck.tValley.value).toBeNull();
    expect(deck.uSea.value).toBe(0);
  });
});
