import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshoptDecoder } from "meshoptimizer";
import { describe, expect, it } from "vitest";
import { backdropTile } from "./island-atlas";

const path = "public/sect/full/backdrop_trees.glb.gz";

describe("backdrop tree atlas", () => {
  it("wraps a pair or a crown into the preceding image row", () => {
    // Shrub 149 crosses the row between side views. Pine 106 crosses
    // between its second side and the overhead spray used on the ridge.
    const shrub = (149-146+.5)/26, pine = (106-88+.5)/24;
    expect([0,1].map(k => backdropTile("shrub",shrub,k,true))).toEqual([255,192]);
    expect([0,1].map(k => backdropTile("pine",pine,k,true))).toEqual([382,383]);
    expect(backdropTile("crown",(106-84+.5)/27,0,true)).toBe(320);
    expect([0,1].map(k => backdropTile("pine",pine,k,false))).toEqual([375,376]);
  });

  it.skipIf(statSync(path).size < 1024)("matches every selected pair and overhead spray to real tree cards", async () => {
    // Decode UVs alone. Each real plant in the pack has three successive
    // quads. The first two face sideways and the third faces up.
    await MeshoptDecoder.ready;
    const raw = gunzipSync(readFileSync(path));
    const end = 20 + raw.readUInt32LE(12);
    const glb = JSON.parse(raw.toString("utf8",20,end));
    const pairs = new Set<number>(), crowns = new Set<number>();
    for (const mesh of glb.meshes) {
      const uv = glb.accessors[mesh.primitives[0].attributes.TEXCOORD_0];
      const c = glb.bufferViews[uv.bufferView].extensions.KHR_meshopt_compression;
      const src = raw.subarray(end+8+c.byteOffset,end+8+c.byteOffset+c.byteLength);
      const bytes = new Uint8Array(c.count*c.byteStride);
      MeshoptDecoder.decodeGltfBuffer(bytes,c.count,c.byteStride,src,c.mode);
      const values = new Uint16Array(bytes.buffer,uv.byteOffset,2*uv.count);
      // The first corner lies on the lower-left cell boundary.
      const cell = (i:number) => Math.round(values[i]*32/65535) +
        (Math.round(values[i+1]*21/65535)-1)*32;
      for (let i=0; i<values.length; i+=24) {
        pairs.add(cell(i)*1024+cell(i+8));
        crowns.add(cell(i+16));
      }
    }
    expect(pairs.size).toBe(224);
    expect(crowns.size).toBe(224);
    for (const kind of ["pine","tree","shrub","flower"] as const) {
      const chosen = new Set<number>();
      for (let k=0; k<64; k++) {
        const a = backdropTile(kind,k/64,0,true), b = backdropTile(kind,k/64,1,true);
        chosen.add(a*1024+b);
      }
      expect(chosen.size).toBe(kind==="pine" ? 24 : kind==="flower" ? 4 : 26);
      expect([...chosen].every(key => pairs.has(key))).toBe(true);
    }
    const sprays = Array.from({length:27},(_,i) => backdropTile("crown",(i+.5)/27,0,true));
    expect(new Set(sprays).size).toBe(27);
    expect(sprays.every(cell => crowns.has(cell))).toBe(true);
  });
});
