import { readFileSync, statSync } from "node:fs";
import { DoubleSide, Raycaster, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import { joineryFixture } from "./joinery.fixture";
import { settleArenaBank, settleMirrorBanks } from "./mirror-banks";

const path = "public/sect/full/";
const { rev } = JSON.parse(readFileSync(path + "manifest.json", "utf8"));
const packed = ["backdrop", "mirror", "low/mirror"].every(area =>
  statSync(path + area + ".glb.gz").size > 1024);
const arenaPacked = ["backdrop", "arena", "low/arena"].every(area =>
  statSync(path + area + ".glb.gz").size > 1024);

async function source(tier: string) {
  const proxy = tier === "proxy";
  const set = await joineryFixture(tier === "low" ? "low/" : "", proxy ? "backdrop" : "mirror",
    (_, __, name) => proxy ? /^proxy\.mirror\.c[23]$/.test(name) : name === "mirror.baked.A0.detail.ground.c1");
  for (const { mesh } of set.parts) {
    mesh.updateMatrix();
    if (tier !== "low") mesh.name = mesh.name.replaceAll(".", "");
  }
  return set;
}

describe.skipIf(!packed)("lower Mirror banks", () => {
  it.each(["high", "low", "proxy"])("seats the hanging lip and preserves the upland on %s", async tier => {
    const { root, parts } = await source(tier);
    const id = tier === "proxy" ? "global" : "mirror";
    const vertices = () => parts.map(({mesh}) => {
      const p = mesh.geometry.attributes.position;
      return Array.from({length: p.count}, (_,i) => new Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrix));
    });
    const old = vertices();
    settleMirrorBanks(root, id, rev);
    const now = vertices();
    let retired = 0, moved = 0, teeth = 0;
    for (const [k, { mesh, before }] of parts.entries()) {
      const ix = mesh.geometry.index!.array;
      expect(ix.length).toBe(before.length);
      for (const [i,p] of now[k].entries()) {
        const q = old[k][i];
        if (q.equals(p)) continue;
        moved++;
        // The neighbouring upland and the pond share these charts.
        // Keep their seam fixed, and catch signed 16-bit wraparound.
        if (q.z <= -304 || q.z > -169 || q.x >= -283 || q.y > 35) {
          throw new Error("Edited vertex outside the surveyed strip: " + q.toArray().join(","));
        }
        expect(p.distanceTo(q)).toBeLessThan(42);
        if (q.z >= -236 && q.x < -360) {
          expect(p.z).toBeLessThan(q.z - 12);
          teeth++;
        }
      }
      for (let i = 0; i < ix.length; i += 3) {
        const a = before[i], b = before[i+1], c = before[i+2];
        if (a !== ix[i] || b !== ix[i+1] || c !== ix[i+2]) {
          expect(ix[i] + ix[i+1] + ix[i+2]).toBe(0);
          expect(Math.min(old[k][a].z, old[k][b].z, old[k][c].z)).toBeGreaterThan(47);
          retired++;
        } else if (!now[k][a].equals(old[k][a]) || !now[k][b].equals(old[k][b]) || !now[k][c].equals(old[k][c])) {
          const signedArea = (v: Vector3[]) => (v[b].x-v[a].x)*(v[c].z-v[a].z)
            - (v[c].x-v[a].x)*(v[b].z-v[a].z);
          expect(signedArea(now[k])*signedArea(old[k])).toBeGreaterThan(0);
        }
      }
    }
    expect(teeth).toBeGreaterThan(0);
    expect(moved).toBe(id === "global" ? 29 : 463);
    expect(retired).toBe(id === "global" ? 26 : 228);
    settleMirrorBanks(root, id, rev);
    expect(vertices().every((list,k) => list.every((p,i) => p.equals(now[k][i])))).toBe(true);
  });

  it("keeps both halves of the proxy unchanged on a changed export or disabled pass", async () => {
    const { root, parts } = await source("proxy");
    expect(parts).toHaveLength(2);
    const unchanged = () => parts.every(({mesh}) => {
      const p = mesh.geometry.attributes.position;
      return "data" in p && p.data.version === 0 && mesh.geometry.index!.version === 0;
    });
    settleMirrorBanks(root, "global", {...rev, "mirror.glb.gz":"other"});
    expect(unchanged()).toBe(true);
    try {
      vi.stubGlobal("window", { location: { search: "?mirrorBanks=0" } });
      settleMirrorBanks(root, "global", rev);
      expect(unchanged()).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
    const mesh = parts.find(({mesh}) => mesh.name.endsWith("c3"))!.mesh;
    mesh.geometry.index!.array[11783*3] ^= 1;
    settleMirrorBanks(root, "global", rev);
    expect(unchanged()).toBe(true);
  });
});

describe.skipIf(!arenaPacked)("south bank below the Arena", () => {
  it.each(["high", "low", "proxy"])("removes the three open spikes from the Mirror sightline on %s", async tier => {
    const proxy = tier === "proxy", id = proxy ? "global" : "arena";
    const { root, parts } = await joineryFixture(tier === "low" ? "low/" : "", proxy ? "backdrop" : "arena",
      (_, __, node) => node === (proxy ? "proxy.arena.c1" : "arena.baked.A0.detail.ground.c0"));
    expect(parts).toHaveLength(1);
    const { mesh, before } = parts[0];
    if (tier !== "low") mesh.name = mesh.name.replaceAll(".", "");
    root.updateMatrixWorld(true);
    mesh.material.side = DoubleSide;
    const p = mesh.geometry.attributes.position;
    const read = (i: number) => new Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
    const points = Array.from({length: p.count}, (_,i) => read(i));
    const eye = new Vector3(-32.786,105.971,-191.483);
    const target = proxy ? new Vector3(-254.8,67,-347.5) : new Vector3(-269.1,66.4,-353.3);
    const cast = new Raycaster(eye, target.sub(eye).normalize(), 250, 306);
    expect(cast.intersectObject(mesh).length).toBeGreaterThan(0);
    settleArenaBank(root,id,{ ...rev, "arena.glb.gz": "other" });
    expect(points.every((v,i) => read(i).equals(v))).toBe(true);
    settleArenaBank(root,id,rev);
    expect(cast.intersectObject(mesh)).toHaveLength(0);
    expect(mesh.geometry.index!.array.every((n,i) => n === before[i])).toBe(true);
    let changed = 0;
    for (const [i,v] of points.entries()) {
      const q = read(i);
      if (q.equals(v)) continue;
      changed++;
      expect([q.x,q.z]).toEqual([v.x,v.z]);
      expect(q.y).toBeLessThan(v.y);
      expect(q.y).toBeGreaterThan(54);
      expect(q.y).toBeLessThan(57.1);
    }
    expect(changed).toBe(proxy ? 3 : 8);
  });
});
