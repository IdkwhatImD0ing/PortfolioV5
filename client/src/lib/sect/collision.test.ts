import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ownerOf, writeCollision } from "../../../scripts/stage/collision.mjs";
import { Collision } from "./collision";
import type { Vec3 } from "./types";

/** A repeatable random number, 0 to 1. */
function dice(seed: number) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
const file = (soup: number[], owner: (string | null)[]) => {
  const b: Buffer = writeCollision(soup, owner);
  return new Collision(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer);
};
const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** A level square of two triangles at height `y`. */
const square = (x: number, y: number, z: number, half: number) => [x - half, y, z - half, x + half, y, z - half, x + half, y, z + half, x - half, y, z - half, x + half, y, z + half, x - half, y, z + half];

describe("Collision", () => {
  it("gives the first surface on the ray, from either side, and whose it is", () => {
    const c = file([...square(0, 0, 0, 10), ...square(0, 5, 0, 2)], [null, null, "table", "table"]);
    expect(c.raycast([0.3, 20, 0.2], [0, -1, 0])).toEqual({ distance: expect.closeTo(15, 2), id: "table" });
    expect(c.raycast([5, 20, 0.2], [0, -1, 0])).toEqual({ distance: expect.closeTo(20, 2), id: null });
    expect(c.raycast([0.3, 2, 0.2], [0, 1, 0])?.id).toBe("table");
    expect(c.raycast([0.3, 20, 0.2], [0, 1, 0])).toBeNull();
    expect(c.raycast([50, 20, 0.2], [0, -1, 0])).toBeNull();
    expect(c.raycast([0.3, 20, 0.2], [0, -1, 0], 10)).toBeNull();
  });

  it("agrees with trying every triangle, whatever the ray", () => {
    const r = dice(7);
    const soup: number[] = [];
    const owner: (string | null)[] = [];
    for (let i = 0; i < 1500; i++) {
      const at = [r() * 200 - 100, r() * 60, r() * 200 - 100];
      for (let c = 0; c < 3; c++) soup.push(at[0] + r() * 12 - 6, at[1] + r() * 12 - 6, at[2] + r() * 12 - 6);
      owner.push(i % 5 === 0 ? `thing:${i % 7}` : null);
    }
    const all = file(soup, owner);
    // One triangle at a time, through the same reader: no tree to go wrong.
    const alone = owner.map((o, i) => file(soup.slice(i * 9, i * 9 + 9), [o]));
    let hits = 0;
    for (let i = 0; i < 200; i++) {
      const o: Vec3 = [r() * 260 - 130, r() * 90, r() * 260 - 130];
      const d = norm([r() * 2 - 1, r() - 0.7, r() * 2 - 1]);
      let best = Infinity;
      for (const t of alone) best = Math.min(best, t.raycast(o, d)?.distance ?? Infinity);
      const got = all.raycast(o, d);
      if (best === Infinity) expect(got).toBeNull();
      else {
        hits++;
        expect(got!.distance).toBeCloseTo(best, 1);
      }
    }
    expect(hits).toBeGreaterThan(20);
  });

  it("reads an empty scene as sky, and turns away another file", () => {
    expect(file([], []).raycast([0, 0, 0], [0, 0, -1])).toBeNull();
    expect(() => new Collision(new ArrayBuffer(128))).toThrow(/collision/);
  });

  it("answers in far less than a millisecond", () => {
    const r = dice(3);
    const soup: number[] = [];
    // A hilly field of 60,000 triangles.
    const N = 173;
    const h = (x: number, z: number) => 8 * Math.sin(x * 0.11) * Math.cos(z * 0.09);
    for (let x = 0; x < N; x++) {
      for (let z = 0; z < N; z++) {
        const q = [[x, z], [x + 1, z], [x + 1, z + 1], [x, z], [x + 1, z + 1], [x, z + 1]];
        for (const [a, b] of q) soup.push(a * 2, h(a, b), b * 2);
      }
    }
    const c = file(soup, new Array(soup.length / 9).fill(null));
    const rays = Array.from({ length: 2000 }, () => [[r() * 340, 30, r() * 340] as Vec3, norm([r() * 2 - 1, -r() * 0.6, r() * 2 - 1])] as const);
    for (const [o, d] of rays) c.raycast(o, d);
    const t0 = performance.now();
    for (const [o, d] of rays) c.raycast(o, d);
    expect((performance.now() - t0) / rays.length).toBeLessThan(0.2);
  });
});

describe("ownerOf", () => {
  const spots = [
    { id: "gate", center: [0, 52, 12], size: [35, 26, 7] },
    { id: "mirror-pond", center: [-96, 69.6, -181], size: [46, 2, 43], meshes: ["pond"] },
    { id: "mirror-pavilion", center: [-102.5, 74.4, -180], size: [15, 9, 14.5] },
  ];
  const owner = ownerOf(spots);

  it("goes by the mesh's name first, then by the smallest box", () => {
    expect(owner("pond", [-90, 69.6, -181], 1)).toBe("mirror-pond");
    expect(owner("ting.post", [-102, 74, -180], 0)).toBe("mirror-pavilion");
    // Only the water is the pond: the bank in its box is scenery.
    expect(owner("rock.7", [-80, 69.8, -170], 0.2)).toBeNull();
  });

  it("gives a rock or a bush nothing but by its name, whatever box it reaches into", () => {
    expect(owner("gate-12", [0, 52, 12], 0, true)).toBeNull();
    expect(owner("pond", [-90, 69.6, -181], 1, true)).toBe("mirror-pond");
  });

  it("leaves the ground under a landmark to the scenery", () => {
    expect(owner("court.paving", [0, 39.6, 12], 1)).toBeNull();
    expect(owner("gate.plinth", [0, 39.6, 12], 0)).toBe("gate");
    expect(owner("gate.roof", [0, 60, 12], 1)).toBe("gate");
  });
});

describe("the new scene's meta.json", () => {
  const dir = path.resolve(__dirname, "../../../public/sect/stage");
  const meta = JSON.parse(readFileSync(path.join(dir, "meta.json"), "utf8"));
  const old = JSON.parse(readFileSync(path.join(dir, "../full/meta.json"), "utf8"));

  it("has every hotspot, reference and area the page's content knows", () => {
    const ids = (m: { id: string }[]) => m.map((x) => x.id).sort();
    expect(ids(meta.hotspots)).toEqual(ids(old.hotspots));
    expect(ids(meta.lore)).toEqual(ids(old.lore));
    expect(ids(meta.areas)).toEqual(ids(old.areas));
  });

  it("lists the collision file as it is on disk", () => {
    const bytes = readFileSync(path.join(dir, meta.collision.file));
    // A checkout without the big files (GitHub's checks) has a pointer here: it names the size of the real one.
    const pointer = /^version https:\/\/git-lfs[^]*\nsize (\d+)\n/.exec(bytes.subarray(0, 300).toString("latin1"));
    expect(pointer ? Number(pointer[1]) : bytes.length).toBe(meta.collision.bytes);
    if (pointer) return;
    expect(() => new Collision(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer)).not.toThrow();
  });
});
