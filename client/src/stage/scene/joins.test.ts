import { describe, expect, it } from "vitest";
import { MESH } from "../geo/layout";
import { JOINS, joinUp } from "./joins";
import { moverId } from "./movers";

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
});
