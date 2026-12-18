import {
  BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, ShaderLib, Vector3,
  type DataTexture, type WebGLRenderer,
} from "three";
import { describe, expect, it } from "vitest";
import { BANK, POND_GRID } from "@/lib/sect/still-pond";
import type { LoadedSet, PondReflection } from "../assets";
import { FOOTGATE_POSE, landingFootprint } from "../footgate-poses";
import { createWaterUniforms } from "../materials";
import { dressMirrorPond } from "./bank";
import { addGardenSliced } from "./garden";
import { walks } from "./garden-path";
import { tapPond } from "./index";
import { advancePondSurface } from "./pond-surface";

function water(low: boolean) {
  const level = 69.82;
  const uniforms = [createWaterUniforms({ level, disc: null }), createWaterUniforms({ level, disc: null })];
  const pond = { level, uniforms } as PondReflection;
  const main = new Group(), picked: Mesh[] = [];
  const time = { value: 3 };
  dressMirrorPond(main, pond, new Map([["mirror-pond", picked]]), time, low);
  const bank = main.getObjectByName("sect.pond.bank") as Mesh<BufferGeometry, MeshBasicMaterial>;
  return { pond, main, time, picked, bank, uniforms };
}

describe("garden preparation", () => {
  it.each([false, true])("keeps the wet shore on the original pond hotspot (low %s)", async low => {
    const { main, time, picked, bank, pond, uniforms } = water(low);
    await addGardenSliced(main, "mirror", time, low, { pause: async () => {} });
    const garden = main.children.filter(m => m.name.startsWith("sect.garden.")) as Mesh<BufferGeometry, MeshBasicMaterial>[];
    expect(garden.map(m => m.name)).toEqual(["sect.garden.masonry", "sect.garden.shore", "sect.garden.undergrowth"]);
    expect(picked).toHaveLength(1);
    expect(picked[0]).toBe(garden[1]);
    for (const m of garden) {
      const { geometry: g, material: mat } = m;
      const p = g.getAttribute("position");
      expect(p.array.every(Number.isFinite)).toBe(true);
      expect(g.index!.array.every(i => i < p.count)).toBe(true);
      expect(g.getAttribute("color").normalized).toBe(true);
      expect(g.getAttribute("normal").count).toBe(p.count);
      expect(g.getAttribute("garden").count).toBe(p.count);
      const shader = { uniforms: {}, vertexShader: ShaderLib.basic.vertexShader, fragmentShader: ShaderLib.basic.fragmentShader };
      mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0], {} as WebGLRenderer);
      expect(shader.fragmentShader).toContain("gardenLight(sectTexel * 1.5)");
      expect(shader.fragmentShader.includes("#define CRAG_SHADOW")).toBe(!low);
      expect(shader.vertexShader.includes("sectGust(position")).toBe(!!mat.map);
    }
    const field = uniforms[0].tPondWaves.value as DataTexture | null;
    expect(uniforms[1].tPondWaves.value).toBe(field);
    if (low) {
      expect(field).toBeNull();
      expect(uniforms[0].uPondPhase.value).toBeLessThan(0);
    } else {
      expect(field?.image.width).toBe(POND_GRID.width);
      const sets = [{ pond, drawn: true }] as LoadedSet[];
      const before = field!.version;
      advancePondSurface(pond, 3);
      expect(tapPond(sets, new Vector3(BANK.x, pond.level, BANK.z))).toBe(true);
      advancePondSurface(pond, 3.07);
      expect(field!.version).toBeGreaterThan(before);
      expect(uniforms[0].uPondPhase.value).toBe(uniforms[1].uPondPhase.value);
      advancePondSurface(pond, 0);
      expect(uniforms[0].uPondTap.value.z).toBeLessThan(0);
      let released = 0;
      field!.addEventListener("dispose", () => released++);
      bank.material.dispose();
      bank.material.dispose();
      expect(released).toBe(1);
      expect(uniforms[1].tPondWaves.value).toBeNull();
      expect(uniforms[0].uPondPhase.value).toBeLessThan(0);
    }
  });

  it("drops a cancelled arrival without publishing a partial bank", async () => {
    const { main, time, picked, uniforms } = water(false);
    const stop = new AbortController();
    let clock = 0;
    await addGardenSliced(main, "mirror", time, false, {
      signal: stop.signal, budgetMs: 1, now: () => ++clock, pause: async () => stop.abort(),
    });
    expect(stop.signal.aborted).toBe(true);
    expect(main.children.map(m => m.name)).toEqual(["sect.pond.bank"]);
    expect(picked).toHaveLength(0);
    expect(uniforms[0].tPondWaves.value).toBeNull();
  });
});

describe("terrace edges", () => {
  it("keeps only exposed paving sides across two mitred strips", () => {
    const pos = new Float32BufferAttribute([
      -1, 70.13, 4, 1, 70.13, 4, 1, 70.13, 0, -1, 70.13, 0,
      1, 70.13, -4, -1, 70.13, -4,
    ], 3);
    const g = new BufferGeometry();
    g.setAttribute("position", pos);
    g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 3, 4, 5]);
    const name = "mirror.baked.A0.detail.paving.c0";
    const m = new Mesh(g);
    m.name = name;
    const paths = walks(m, "mirror");
    expect(paths.edges).toHaveLength(6);
    expect(paths.inside(0, 1)).toBe(true);
    expect(paths.inside(0.93, -2)).toBe(true);
    expect(paths.inside(1.21, -1)).toBe(false);
  });

  it("excludes the portal slab in each landing's own frame", () => {
    expect(landingFootprint("library-steps")).toBeUndefined();
    for (const [id, [x, y, z, yaw]] of Object.entries(FOOTGATE_POSE)) {
      const solid = landingFootprint(id)!;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const covered = (u: number, v: number) => solid(x + c * u + s * v, y, z - s * u + c * v);
      expect(covered(5.59, -2.49)).toBe(true);
      expect(covered(-5.59, 2.49)).toBe(true);
      expect(covered(6, 0)).toBe(false);
      expect(covered(-2.99, 9.2)).toBe(id === "mirror" || id === "abode");
      expect(covered(1.49, 14)).toBe(id === "abode");
      expect(covered(1.51, 14)).toBe(false);
      expect(solid(x, y + 1.5, z)).toBe(false);
    }
  });

  it("clears the buried lawn that comes through the first off-terrace stair", () => {
    const underMirrorSteps = landingFootprint("mirror")!;
    expect(underMirrorSteps(-56, 69.55, -219.61)).toBe(true);
    expect(underMirrorSteps(-56, 72.32, -219.61)).toBe(false);
    expect(underMirrorSteps(-66.3, 69.92, -192.04)).toBe(false);
  });
});
