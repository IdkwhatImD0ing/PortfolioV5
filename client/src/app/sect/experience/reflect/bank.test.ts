import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, ShaderLib, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { BANK, bankRadius, BLOSSOM_DROP } from "@/lib/sect/still-pond";
import type { LoadedSet, PondReflection } from "../assets";
import { createWaterUniforms } from "../materials";
import { dressMirrorPond, pondBank } from "./bank";
import { tapPond } from "./index";
import { dressKoiPool } from "./koi";

describe("Still Pond", () => {
  it("rejoins the sampled profile at either end of a full turn", () => {
    for (const [i, r] of BANK.radii.entries()) {
      const angle = i * Math.PI / 32;
      expect(bankRadius(angle - 2 * Math.PI)).toBeCloseTo(r, 6);
      expect(bankRadius(angle)).toBeCloseTo(r, 6);
    }
    // Even the most displaced automatic impact stays well inside the shore.
    expect(Math.hypot(BLOSSOM_DROP.x - BANK.x, BLOSSOM_DROP.z - BANK.z) + 2.5).toBeLessThan(Math.min(...BANK.radii));
  });

  it.each([false, true])("makes continuous soil over the exported rim and into the grass (low %s)", (low) => {
    const g = pondBank(69.82, low).geometry;
    const p = g.getAttribute("position");
    const segments = low ? 128 : 256;
    for (let i = 0; i < segments; ++i) {
      expect(p.getY(i * 8)).toBeLessThan(69.82);
      expect(p.getY(i * 8 + 4)).toBeGreaterThan(70.05);
      expect(p.getY(i * 8 + 7)).toBeLessThan(69.60);
    }
    expect(p.count).toBeLessThan(65536);
    expect(p.array.every(Number.isFinite)).toBe(true);
    expect(g.index!.array.every((i) => i < p.count)).toBe(true);
    g.dispose();
  });

  it("uses one clock for both reflections, filters the rim and pads, and leaves a frozen pond still", () => {
    const level = 69.82;
    const uniforms = [createWaterUniforms({ level, disc: null }), createWaterUniforms({ level, disc: null })];
    const pond = { level, uniforms } as PondReflection;
    const sets = [{ drawn: true, pond }] as LoadedSet[];
    const scene = new Group();
    const time = { value: 0 };
    const branches = new BufferGeometry();
    branches.setAttribute("position", new Float32BufferAttribute(new Float32Array(3003).fill(75), 3));
    dressMirrorPond(scene, pond, new Map([["mirror-blossom", [new Mesh(branches)]]]), time, false);
    expect(scene.children.map((m) => m.name)).toEqual(["sect.pond.bank", "sect.pond.blossom"]);
    const p = new Vector3(BANK.x, level, BANK.z);
    expect(tapPond(sets, p)).toBe(false);
    time.value = 12;
    expect(tapPond(sets, p)).toBe(true);
    for (const u of uniforms) {
      expect(u.uWaterTime).toBe(time);
      expect(u.uPondTap.value.toArray()).toEqual([p.x, p.z, 12]);
    }
    expect(tapPond(sets, p.clone().setY(level + 0.045))).toBe(false);
    expect(tapPond(sets, p.clone().setX(BANK.x + 21))).toBe(false);
    sets[0].drawn = false;
    expect(tapPond(sets, p)).toBe(false);
  });
});

describe("Koi Pool", () => {
  it("keeps the floor atlas intact and binds the pour clock to the water surface", () => {
    const main = new Group(), time = { value: 1.6 };
    const water = new MeshBasicMaterial({ name: "baked.abode_A0" });
    const ground = new MeshBasicMaterial({ name: "baked.abode_A0.detail.ground" });
    const original = ground.onBeforeCompile;
    dressKoiPool(main, new Map([["fact:6", [new Mesh(undefined, water), new Mesh(undefined, ground)]]]), time, false);
    expect(ground.onBeforeCompile).toBe(original);
    const shader = { uniforms: {}, vertexShader: ShaderLib.basic.vertexShader, fragmentShader: ShaderLib.basic.fragmentShader };
    water.onBeforeCompile(shader as Parameters<typeof water.onBeforeCompile>[0], {} as WebGLRenderer);
    expect(shader.uniforms).toHaveProperty("uKoiTime", time);
    expect(shader.fragmentShader).toContain("abs( vPool.y - 249.82 )");
    expect(shader.vertexShader).toContain("vPool = ( modelMatrix");
    const rim = main.children[0] as Mesh;
    const p = rim.geometry.getAttribute("position");
    expect(p.count).toBeLessThan(65536);
    expect(p.getY(0)).toBeLessThan(249.82);
    expect(p.getY(4)).toBeGreaterThan(250.05);
    expect(rim.geometry.index!.array.every((i) => i < p.count)).toBe(true);
    rim.geometry.dispose();
  });
});
