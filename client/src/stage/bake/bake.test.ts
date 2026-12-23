import { CLOUDS } from "../scene/layout";
import { describe, expect, it } from "vitest";
import { foldLight, expandLight, foldVertices, rgb9e5 } from "../pack/pack";
import { GBUFFER } from "../wgsl/surface";
import { LIGHTING } from "../wgsl/light";
import { buildBvh, hitTriangle, traceHost } from "./bvh";
import { box, bowl, plainPaint, plane, roomPack, STILL, type Room } from "./check";
import { cloudTop, levelSky, skyDirection, sunFor } from "./light";
import { buildScene, packDirection, unpackDirection } from "./scene";
import { nookLight, settleProbes } from "./settle";
import { atlasOf, gridUniforms, half, packProbes, shadeProbe, unpackProbes, type ProbeGrid } from "./volume";

/** Whole-number random numbers, the same on every run. */
function dice(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 747796405) + 2891336453) >>> 0;
    const w = Math.imul((s >>> ((s >>> 28) + 4)) ^ s, 277803737) >>> 0;
    return (((w >>> 22) ^ w) >>> 8) / 16777216;
  };
}
const corners = (r: Room) => Float32Array.from(r.indices.flatMap((i) => r.positions.slice(i * 3, i * 3 + 3)));
const boxesOf = (c: Float32Array) => {
  const out = new Float32Array((c.length / 9) * 6);
  for (let t = 0; t < c.length / 9; t++)
    for (let k = 0; k < 3; k++) {
      out[t * 6 + k] = Math.min(c[t * 9 + k], c[t * 9 + 3 + k], c[t * 9 + 6 + k]);
      out[t * 6 + 3 + k] = Math.max(c[t * 9 + k], c[t * 9 + 3 + k], c[t * 9 + 6 + k]);
    }
  return out;
};
const unpackWord = (w: number) => [0, 9, 18].map((s) => ((w >>> s) & 511) * 2 ** ((w >>> 27) - 24));

/** The baker's sum on the CPU: light through a hemisphere around n, sky 1 all over, sun 1 on a facing surface. */
function gather(room: Room, albedo: number, sun: number[], p: number[], n: number[], samples: number, bounces: number) {
  const c = corners(room);
  const tree = buildBvh(boxesOf(c));
  const rnd = dice(7);
  const cosine = (m: number[]) => {
    const z = 1 - 2 * rnd();
    const a = 2 * Math.PI * rnd();
    const r = Math.sqrt(1 - z * z);
    const d = [m[0] + r * Math.cos(a), m[1] + z, m[2] + r * Math.sin(a)];
    const l = Math.hypot(...d) || 1;
    return d.map((x) => x / l);
  };
  let sky = 0;
  let bounce = 0;
  for (let s = 0; s < samples; s++) {
    let o = p.map((x, k) => x + n[k] * 1e-3);
    let d = cosine(n);
    let carry = 1;
    for (let b = 0; b <= bounces; b++) {
      const h = traceHost(tree, c, o, d);
      if (!h) {
        if (d[1] > 0) sky += carry;
        break;
      }
      if (b === bounces) break;
      const e = Array.from(c.slice(h.tri * 9, h.tri * 9 + 9));
      const u = [e[3] - e[0], e[4] - e[1], e[5] - e[2]];
      const v = [e[6] - e[0], e[7] - e[1], e[8] - e[2]];
      let m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...m) * (m[0] * d[0] + m[1] * d[1] + m[2] * d[2] > 0 ? -1 : 1);
      m = m.map((x) => x / l);
      o = o.map((x, k) => x + d[k] * h.t + m[k] * 1e-3);
      const facing = m[0] * sun[0] + m[1] * sun[1] + m[2] * sun[2];
      if (facing > 0 && !traceHost(tree, c, o, sun)) bounce += carry * albedo * facing;
      carry *= albedo;
      d = cosine(m);
    }
  }
  return { sky: sky / samples, sun: bounce / samples };
}

describe("the traced tree", () => {
  it("finds the same nearest triangle as trying them all", () => {
    const rnd = dice(3);
    const c = Float32Array.from({ length: 400 * 9 }, (_, i) => (i % 9 < 3 ? rnd() * 20 : 0));
    for (let t = 0; t < 400; t++) for (let k = 3; k < 9; k++) c[t * 9 + k] = c[t * 9 + (k % 3)] + rnd() * 2 - 1;
    const tree = buildBvh(boxesOf(c));
    expect([...tree.order].sort((a, b) => a - b)).toEqual(Array.from({ length: 400 }, (_, i) => i));
    let hits = 0;
    for (let i = 0; i < 500; i++) {
      const o = [rnd() * 20, rnd() * 20, rnd() * 20];
      const d = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5];
      let want = Infinity;
      for (let t = 0; t < 400; t++) want = Math.min(want, hitTriangle(c, t * 9, o, d)?.t ?? Infinity);
      expect(traceHost(tree, c, o, d)?.t ?? Infinity).toBe(want);
      if (want < Infinity) hits++;
    }
    expect(hits).toBeGreaterThan(25);
  });
});

describe("light with a known answer", () => {
  const sun = [0, 0.6, -0.8];
  it("open ground receives the whole sky and no bounce", () => {
    const r = gather(plane(0, 50), 0.5, sun, [0, 0, 0], [0, 1, 0], 500, 3);
    expect(r).toEqual({ sky: 1, sun: 0 });
  });
  it("a surface facing open ground receives what the ground sends back", () => {
    const r = gather(plane(0, 4000), 0.5, sun, [0, 2, 0], [0, -1, 0], 500, 3);
    expect(r.sky).toBeCloseTo(0.5, 2);
    expect(r.sun).toBeCloseTo(0.5 * 0.6, 2);
  });
  it("a closed white box stays black", () => {
    const r = gather(box([0, 0, 0], 5), 0.8, sun, [1, -5, 2], [0, 1, 0], 2000, 3);
    expect(r.sky).toBeLessThan(2e-3);
    expect(r.sun).toBeLessThan(2e-3);
  });
  it("a white ball with a hole fills up evenly", () => {
    const cap = 0.6;
    const hole = (1 - Math.cos(cap)) / 2;
    const back = 0.7 * (1 - hole);
    const want = hole * (1 + back + back ** 2 + back ** 3);
    const r = gather(bowl([0, 0, 0], 5, cap, 24), 0.7, [0, 1, 0], [0, -4.98, 0], [0, 1, 0], 12000, 3);
    expect(Math.abs(r.sky - want)).toBeLessThan(0.012);
  });
});

describe("probes", () => {
  const grids: ProbeGrid[] = [
    { min: [0, 0, 0], size: [4, 4, 4], dim: [2, 2, 2] },
    { min: [-10, 0, -10], size: [30, 20, 30], dim: [3, 2, 4] },
  ];
  const count = 8 + 24;
  it("give an open sky and a glowing floor back exactly", () => {
    // Half the directions bring 1 and half bring 0.4: level 0.7, lean straight up by (1 - 0.4) / 4 / 0.7.
    const lean = [0, 0.6 / 4 / 0.7, 0];
    expect(shadeProbe(0.7, lean, [0, 1, 0])).toBeCloseTo(1, 6);
    expect(shadeProbe(0.7, lean, [0, -1, 0])).toBeCloseTo(0.4, 6);
    expect(shadeProbe(0.7, lean, [1, 0, 0])).toBeCloseTo(0.7, 6);
  });
  it("survive the way to the card", () => {
    const rnd = dice(5);
    const light = () => ({ level: Float32Array.from({ length: count * 3 }, () => 0.1 + rnd() * 1.1), lean: Float32Array.from({ length: count * 9 }, () => rnd() * 0.5 - 0.25) });
    const [sky, sun] = [light(), light()];
    const out = unpackProbes(packProbes(count, sky, sun), grids);
    const a = atlasOf(grids);
    expect([a.width, a.height, a.depth]).toEqual([3, 8, 6]);
    const float = (h: number) => (h ? 2 ** ((h >> 10) - 15) * (1 + (h & 1023) / 1024) : 0);
    let i = 0;
    grids.forEach((g, n) => {
      for (let z = 0; z < g.dim[2]; z++)
        for (let y = 0; y < g.dim[1]; y++)
          for (let x = 0; x < g.dim[0]; x++, i++)
            for (const [t, l] of [[out.sky, sky], [out.sun, sun]] as const) {
              const at = (slab: number) => (((a.z[n] + z) * a.height + slab * a.rows + y) * a.width + x) * 4;
              for (let c = 0; c < 3; c++) {
                expect(float(t[at(0) + c]) / l.level[i * 3 + c]).toBeCloseTo(1, 1);
                // The shader reads the lean as value * 2 - 1.
                for (let k = 0; k < 3; k++) expect(Math.abs(float(t[at(k + 1) + c]) * 2 - 1 - l.lean[i * 9 + c * 3 + k])).toBeLessThan(0.012);
              }
            }
    });
  });
  it("are looked up by the shader the way they are laid out", () => {
    const u = gridUniforms(grids);
    expect(Array.from(u.scale.slice(0, 4))).toEqual([0.5, 0.5, 0.5, 2]);
    expect(Array.from(u.dim.slice(4, 8))).toEqual([3, 2, 4, 2]);
    expect(GBUFFER).toContain("let slab = vec3f(0.0, 0.25, 0.0);");
    expect(GBUFFER).toContain("(x * 2.0 - 1.0) * n.x + (y * 2.0 - 1.0) * n.y + (z * 2.0 - 1.0) * n.z");
    expect(GBUFFER).toContain("level * max(1.0 + 2.0 * lean, vec3f(0.0))");
  });
  it("buried ones take the light of the side they can be seen from", () => {
    const g: ProbeGrid = { min: [0, 0, 0], size: [5, 1, 1], dim: [5, 1, 1] };
    const sums = new Float32Array(5 * 32);
    const sight = new Float32Array(5 * 26);
    [1, 1, 0, 0.1, 0.1].forEach((l, i) => {
      if (i !== 2) sums.set([l, l, l, 1], i * 32);
      sums[i * 32 + 7] = 1;
    });
    // Probe 1 looks at probe 2 freely (offset +x is the 14th of 26), probe 3 has a wall in between.
    sight[1 * 26 + 13] = 1;
    sight[3 * 26 + 12] = 0;
    const r = settleProbes([g], { sums, sight });
    expect(r.buried).toBe(1);
    expect(r.sky.level[2 * 3]).toBeGreaterThan(0.95);
  });
  it("half floats", () => {
    expect(half(1)).toBe(0x3c00);
    expect(half(0.5)).toBe(0x3800);
    expect(half(0)).toBe(0);
  });
});

describe("the light it bakes with", () => {
  it("levels any sky to 1 on open ground", () => {
    const size = 64;
    const map = new Float32Array(size * size * 4);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) map.set([5, 1 + skyDirection(i, j, size)[1], 0.2], (j * size + i) * 4);
    const got = levelSky(map, size);
    // An even sky of radiance L gives pi L.
    expect(got[0] / (5 * Math.PI)).toBeCloseTo(1, 2);
    expect(got[1] / (Math.PI + (2 * Math.PI) / 3)).toBeCloseTo(1, 2);
    expect(map[(32 * size + 32) * 4]).toBeCloseTo(1, 1);
  });
  it("puts the cloud where the layout says", () => {
    expect(cloudTop(0, 90)).toBeCloseTo(CLOUDS.front, 0);
    expect(cloudTop(-60, -125)).toBeCloseTo(CLOUDS.gorge, 0);
    expect(cloudTop(-10, -260)).toBeCloseTo(CLOUDS.behindRidge, 0);
    // It comes down over the ridge on the gorge's side.
    expect(cloudTop(-17, -190)).toBeLessThan(cloudTop(-17, -215));
    expect(cloudTop(-2000, 0)).toBeCloseTo(CLOUDS.far, 0);
  });
  it("lights the terrace with a higher sun than the gate", () => {
    const path = [27, 93, 150, 217].map((f, i) => ({ f, p: [0, 50, 60 - i * 80] as [number, number, number] }));
    expect(sunFor(path, [0, 50, -180])[1]).toBeGreaterThan(sunFor(path, [0, 50, 60])[1] + 0.03);
  });
  it("takes out exactly what the page will take away in a nook", () => {
    // The page's own numbers; if they change there, the baker has to follow.
    for (const x of ["2.0404", "0.3324", "4.7951", "0.6417", "2.7552", "0.6903"]) expect(LIGHTING).toContain(x);
    expect(nookLight(1, 0.4)).toBeCloseTo(1, 2);
    expect(nookLight(0.2, 0)).toBeGreaterThanOrEqual(0.2);
  });
});

describe("spots", () => {
  const room = plane(2, 3, 1, 4);
  const pack = roomPack([room], [{ mesh: 0, matrix: STILL }]);
  const words = new Uint32Array(pack.vertices.buffer);
  const meshes = new Uint32Array(pack.meshes.buffer);
  it("fold the copies of a vertex into one", () => {
    const into = new Uint32Array(words.length / 6);
    expect(foldVertices(words, 0, into.length, into)).toBe(25);
    const scene = buildScene([{ id: "room", data: pack }], { reach: 1.5, sun: () => [0, 1, 0], paints: [plainPaint(0.5)] });
    expect(scene.lit).toBe(25);
    expect(Array.from(scene.spotOf[0])).toEqual(Array.from(into));
    expect(scene.triangles).toBe(32);
  });
  it("light comes back from the file within a few percent, for every copy", () => {
    const into = new Uint32Array(words.length / 6);
    foldVertices(words, 0, into.length, into);
    const rnd = dice(9);
    const colors = Array.from({ length: 50 }, () => [0.02 + rnd(), 0.02 + rnd(), 0.02 + rnd()]);
    const light = new Uint32Array(into.length * 2);
    into.forEach((s, i) => [0, 1].forEach((h) => (light[i * 2 + h] = rgb9e5(...(colors[s * 2 + h] as [number, number, number])))));
    const folded = foldLight(light, words, meshes);
    expect(folded.length).toBe(25 * 8);
    const back = expandLight(folded, words, meshes);
    expect(back.length).toBe(light.length);
    into.forEach((s, i) => [0, 1].forEach((h) => unpackWord(back[i * 2 + h]).forEach((x, c) => expect(Math.abs(x / colors[s * 2 + h][c] - 1)).toBeLessThan(0.1))));
  });
  it("directions keep their way", () => {
    const d = unpackDirection(packDirection([0.6, -0.64, 0.48]));
    [0.6, -0.64, 0.48].forEach((x, k) => expect(d[k]).toBeCloseTo(x, 3));
  });
});

describe("cutting lit meshes finer", () => {
  it("leaves no long edge, no crack and the same area", async () => {
    const { subdivide } = await import("../../../scripts/stage/lit.mjs");
    // A wedge: two faces that meet in an edge with split vertices.
    const mesh = {
      positions: new Float32Array([0, 0, 0, 9, 0, 0, 0, 0, 4, 0, 0, 0, 9, 0, 0, 0, 5, 0]),
      normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
      indices: new Uint32Array([0, 2, 1, 3, 4, 5]),
    };
    const out = subdivide(mesh, (x: number) => 0.4 + x * 0.2) as typeof mesh;
    const P = out.positions;
    let area = 0;
    const sides = [new Set<number>(), new Set<number>()];
    for (let t = 0; t < out.indices.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => Array.from(P.slice(out.indices[t + k] * 3, out.indices[t + k] * 3 + 3)));
      for (const [p, q] of [[a, b], [b, c], [c, a]]) expect(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])).toBeLessThanOrEqual(0.4 + (p[0] + q[0]) * 0.1 + 1e-6);
      const [u, v] = [b, c].map((q) => q.map((x, k) => x - a[k]));
      area += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
      for (const q of [a, b, c]) if (q[1] === 0 && q[2] === 0) sides[out.normals[out.indices[t] * 3 + 1] > 0.5 ? 0 : 1].add(q[0]);
    }
    expect(area).toBeCloseTo(18 + 22.5, 3);
    expect([...sides[0]].sort()).toEqual([...sides[1]].sort());
    expect(sides[0].size).toBeGreaterThan(8);
  });
});
