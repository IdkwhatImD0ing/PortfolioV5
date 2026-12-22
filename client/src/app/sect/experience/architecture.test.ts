import {
  Group, MeshBasicMaterial, ShaderLib, Texture, Vector3,
  type Mesh, type WebGLRenderer,
} from "three";
import { describe, expect, it } from "vitest";
import paths from "@/lib/sect/bridge-paths.json";
import { addArchitecturalDetail } from "./architecture";
import { bridgeTrim } from "./bridges";
import { carvedSurface } from "./carving-light";
import { createDetailUniforms, patchMaterial } from "./materials";
import { PAGODA_SHADE } from "./pagoda-light";
import { disposeObjects } from "./prepare";

const detail = createDetailUniforms(new Texture(), { time: { value: 0 }, sunDir: new Vector3(), rockOctaves: 1 });

function compile(name: string, subject?: string) {
  const material = new MeshBasicMaterial({ name });
  patchMaterial(material, { subject, lit: false, exposure: 1, highlight: subject === undefined ? undefined : { value: 0 } });
  const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader, {} as WebGLRenderer);
  return { source: shader.fragmentShader, key: material.customProgramCacheKey() };
}

describe("architectural joinery and relief", () => {
  it("leaves unrelated areas alone and fits each addition into one indexed batch", () => {
    const root = new Group();
    addArchitecturalDetail(root, "global", detail);
    expect(root.children).toHaveLength(0);
    for (const uniforms of [detail, null]) {
      for (const area of ["gate", "library", "forge", "mission", "steles"] as const) {
        const group = new Group();
        addArchitecturalDetail(group, area, uniforms);
        expect(group.children).toHaveLength(1);
        const mesh = group.children[0] as Mesh;
        const g = mesh.geometry;
        const p = g.getAttribute("position");
        expect(g.index!.array).toBeInstanceOf(Uint16Array);
        expect(g.index!.array.every((i) => i < p.count)).toBe(true);
        expect(p.array.every(Number.isFinite)).toBe(true);
        expect(g.getAttribute("color").count).toBe(p.count);
        expect(g.index!.count / 3).toBeLessThan(25000);
        if (area === "gate") {
          expect(g.boundingBox!.min.x).toBeCloseTo(-14.898 - 1.157, 4);
          expect(g.boundingBox!.max.x).toBeCloseTo(14.898 + 1.157, 4);
          expect(g.boundingBox!.min.y).toBeLessThan(40);
          expect(g.boundingBox!.max.y).toBeGreaterThan(42.5);
        } else if (area === "library") {
          const moment = new Vector3();
          g.boundingBox!.getCenter(moment);
          expect(moment.x).toBeCloseTo(132.129305, 3);
          expect(moment.z).toBeCloseTo(-768.629464, 3);
          expect(g.boundingBox!.min.y).toBeCloseTo(166.75 - 0.047, 3);
          expect(g.boundingBox!.max.y).toBeGreaterThan(203.9);
        } else {
          // Each workshop is correctly registered against its platform,
          // from the pavement downstand to the last rafter under the roof.
          const [base, height] = { forge: [95, 9.17], mission: [140, 8.42], steles: [185.5, 11.42] }[area];
          expect(g.boundingBox!.min.y).toBeCloseTo(base, 0);
          expect(g.boundingBox!.max.y).toBeCloseTo(base + height, 1);
        }
        let releases = 0;
        g.addEventListener("dispose", () => { releases++; });
        disposeObjects([group]);
        expect(releases).toBe(1);
      }
    }
  });

  it("keeps high-detail tread wear inside the gate batch and on its surveyed flights", () => {
    const g = bridgeTrim("gate", paths.gate.rev, false, detail)!.geometry;
    const p = g.getAttribute("position");
    expect(g.index!.array).toBeInstanceOf(Uint16Array);
    // The central carvings share this draw with the twelve dressed flights.
    // Bound the combined mesh and keep the simpler silhouette on Low.
    expect(g.index!.count / 3).toBeLessThan(94_000);
    expect(p.count).toBeLessThan(57_000);
    const low = bridgeTrim("gate", paths.gate.rev)!.geometry;
    expect(low.index!.count / 3).toBeLessThan(45_000);
    expect(low.getAttribute("railMetric")).toBeUndefined();
    // The first nosing on the right-hand flight recedes in the centre.
    let worn = 0, corner = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      if (p.getY(i) < 39.964 || p.getY(i) >= 40 || z < 46.24 || z > 46.28) continue;
      if (Math.abs(x - 4.45) < 0.001) worn = z;
      if (Math.abs(x - 6.5) < 0.001) corner = z;
    }
    expect(worn).toBeGreaterThan(46.24);
    expect(corner - worn).toBeGreaterThan(0.012);
  });

  it("shades only the pagoda timber and lamps, with a distinct shader key and no new samplers", () => {
    const roof = compile("baked.library_A0.detail.tiles.surface.glaze");
    expect(roof.source).not.toContain(PAGODA_SHADE);
    for (const name of ["baked.library_A0", "baked.library_A0.glow.lamplight"]) {
      const wall = compile(name, "library");
      expect(wall.key).not.toBe(roof.key);
      expect(wall.source).toContain(PAGODA_SHADE);
      expect(wall.source).toContain("varying vec3 vSectWorld");
      expect(PAGODA_SHADE).not.toContain("sampler");
    }
  });

  it("keeps the spiral shadow on the moving books, separate from timber and paper lamps", () => {
    for (const name of ["baked.library_A0", "baked.library_A0.glow.jade_glow", "baked.library_A0.glow.rune_gold"]) {
      const book = compile(name);
      expect(book.key).toContain("|carving-spiral");
      expect(book.source).toContain("varying vec3 vSectWorld");
      expect(book.source).toContain("float incidence");
      expect(book.source).not.toContain(PAGODA_SHADE);
      expect(compile(name, "library").key).not.toContain("|carving-spiral");
    }
    expect(compile("baked.library_A0.glow.lamplight").key).not.toContain("|carving-spiral");
  });

  it("reflects the scene sky on blade metal and keeps jade runes on a separate program", () => {
    const blade = compile("baked.gate_A0.surface.metal", "gate-swords");
    expect(blade.source).toContain("vec3 sectEnvSky(");
    expect(blade.source).toContain("sectEnvSky( refl, rough )");
    expect(blade.key).toContain("|carving-blades");
    expect(compile("baked.gate_A0", "gate-swords").key).toContain("|carving-weapon-mount");
    expect(compile("baked.gate_A0.glow.rune_cyan", "gate-swords").key).toContain("|carving-weapon-light");
    expect(compile("baked.gate_A0.surface.metal", "gate").key).not.toContain("|carving-blades");
  });

  it.each([
    ["role:0", "baked.mission_A0", "jade"],
    ["role:6", "baked.mission_A0", "jade"],
    ["steles", "baked.steles_A0", "stele"],
    ["skills:4", "baked.steles_A0", "stele"],
    ["resume", "baked.scroll_A0.glow.other", "slip"],
  ])("shades the stone of %s separately from its lettering and adjacent buildings", (subject, name, key) => {
    const carved = carvedSurface(subject, name)!;
    const stone = compile(name, subject);
    expect(carved.key).toBe(key);
    expect(carved.glsl).not.toContain("sampler");
    expect(stone.key).toContain("|carving-" + key);
    expect(stone.source).toContain(carved.glsl);
    expect(stone.source).toContain("varying vec3 vSectWorld");
    expect(compile(name).key).not.toBe(stone.key);
    expect(compile(name, "gate").source).not.toContain(carved.glsl);
    expect(compile(name.split(".glow")[0] + ".glow.rune_gold", subject).source).not.toContain(carved.glsl);
  });
});
