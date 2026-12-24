import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { MESH } from "../geo/layout";
import { JOINS, joinUp } from "./joins";
import { meshNames } from "../pack/pack";
import { moverId, MOVERS } from "./movers";

describe("what meshes join when their pack comes up", () => {
  it("names movers that there are", () => {
    for (const j of JOINS) if (j.mover) expect(moverId(j.mover)).toBeGreaterThanOrEqual(0);
  });
  it("sets the mover of the log and marks the chains, and nothing else", () => {
    const pack = { meshes: new Uint8Array(new Uint32Array(44 * 2).buffer), instances: new Uint8Array(new Uint32Array(20 * 2).buffer) };
    new Uint32Array(pack.instances.buffer).set([7], 12);
    new Uint32Array(pack.instances.buffer).set([8], 32);
    joinUp("mission-site", ["bell.beam", "bell.log"], pack, 7);
    expect(new Float32Array(pack.instances.buffer)[19]).toBe(0);
    expect(new Float32Array(pack.instances.buffer)[39]).toBe(1 + moverId("mission-log"));
    joinUp("arena-sword", ["arena.sword", "arena.link2"], pack, 7);
    expect([13, 57].map((o) => new Uint32Array(pack.meshes.buffer)[o])).toEqual([0, MESH.chain]);
  });
  it("hangs one shape on the hook each of its places is at", () => {
    const pack = { meshes: new Uint8Array(new Uint32Array(44).buffer), instances: new Uint8Array(new Uint32Array(20 * 2).buffer) };
    const f = new Float32Array(pack.instances.buffer);
    [[2.35, 60.42, 14.75], [-10.75, 55.32, 14.2]].forEach((p, i) => p.forEach((v, k) => (f[i * 20 + 3 + k * 4] = v)));
    joinUp("gate-paifang", ["lantern.small1"], pack, 0);
    expect([f[19], f[39]]).toEqual([1 + moverId("gate-lantern-2"), 1 + moverId("gate-lantern-4")]);
  });
  // The light copies for phones once came without names, and there nothing joined anything.
  const files = JOINS.flatMap((j) => ["", "low/"].map((d) => [`${d}${j.pack}`, j] as const));
  const real = (f: string) => existsSync(`public/sect/stage/${f}.spk`) && readFileSync(`public/sect/stage/${f}.spk`)[0] === 0x1f;
  it.skipIf(!files.every(([f]) => real(f)))("finds them in the packs, the light copies too", () => {
    for (const [f, j] of files) {
      const b = gunzipSync(readFileSync(`public/sect/stage/${f}.spk`));
      expect(meshNames(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer).some((n) => j.mesh.test(n)), f).toBe(true);
    }
    expect(MOVERS.filter((m) => m.hang)).toHaveLength(12);
  });
});
