import { describe, expect, it } from "vitest";
import { CULL_CLUSTERS, CULL_INSTANCES, CULL_REJECTED, CULL_TRIANGLES, HIZ_FIRST, HIZ_NEXT } from "../geo/cull.wgsl";
import { ASTC, BC5, BC7, MIP } from "../pack/encode.wgsl";
import { DOME, FALL, FLAME, FX_OVER, PUFF } from "../wgsl/fx";
import { LIGHTING } from "../wgsl/light";
import { GLOWS, LANTERNS, petals, SMOKE, WINGS } from "../wgsl/life";
import { QI } from "../wgsl/qi";
import { GBUFFER, SHADOW } from "../wgsl/surface";
import { declared, trim } from "./trim";

describe("trimming a shader", () => {
  it("leaves out what no entry point reaches, and comments", () => {
    const code = `
      // a comment { with a brace
      /* one /* in another */ still one } */
      struct Used { a: f32 }
      struct Idle { a: Used }
      const TWO = 2.0;
      const THREE = 3.0;
      @group(0) @binding(0) var<uniform> u: Used;
      @group(0) @binding(1) var idle: texture_2d<f32>;
      var<private> seed: array<u32, 4>;
      fn deep() -> f32 { return u.a * TWO; }
      fn never() -> f32 { return THREE + textureLoad(idle, vec2u(0u), 0).r; }
      fn half(x: f32) -> f32 { if (x > 0.0) { return deep(); } return x; }
      @compute @workgroup_size(8, 8) fn main() { _ = half(1.0); }`;
    const out = trim(code);
    for (const has of ["struct Used", "TWO", "var<uniform> u", "fn deep", "fn half", "@workgroup_size(8, 8) fn main"]) expect(out).toContain(has);
    for (const no of ["Idle", "THREE", "idle", "never", "comment", "seed"]) expect(out).not.toContain(no);
  });

  it("keeps only the entry points it is asked for", () => {
    const code = "fn a() {}\nfn b() {}\n@vertex fn vs() { a(); }\n@fragment fn fs() { b(); }";
    expect(trim(code, ["vs"])).toBe("fn a() {}\n@vertex fn vs() { a(); }");
    expect(trim(code)).toContain("fn b");
  });

  it("keeps every constant a pipeline can set, and rules without a name", () => {
    const out = trim("enable f16;\noverride NORMAL: bool = false;\n@id(3) override ODD: u32 = 1u;\n@compute @workgroup_size(1) fn main() {}");
    for (const has of ["enable f16;", "override NORMAL", "override ODD"]) expect(out).toContain(has);
  });

  it("is not misled by a local name", () => {
    expect(declared("const A = 1.0;\nfn f() { let b = 2.0; var c = 1; const D = 3; }\nvar<private> e: f32;")).toEqual(["A", "f", "e"]);
  });

  it("gives a shader it cannot read back whole", () => {
    const broken = "fn a() { ( }";
    expect(trim(broken)).toBe(broken);
    const nameless = "fn a() {}";
    expect(trim(nameless)).toBe(nameless);
  });

  const real: Record<string, string> = {
    GBUFFER, SHADOW, CULL_INSTANCES, CULL_CLUSTERS, CULL_REJECTED, CULL_TRIANGLES, HIZ_FIRST, HIZ_NEXT, MIP, BC7, BC5, ASTC,
    FALL, FLAME, DOME, PUFF, QI, FX_OVER, LIGHTING, GLOWS, LANTERNS, SMOKE, WINGS, petals: petals(true),
  };
  it.each(Object.entries(real))("%s still has everything it mentions", (_, code) => {
    const out = trim(code);
    expect(out.length).toBeLessThan(code.length);
    const all = new Set(declared(code));
    const kept = new Set(declared(out));
    expect(kept.size).toBeGreaterThan(0);
    const missing = [...new Set(out.match(/[A-Za-z_]\w*/g))].filter((w) => all.has(w) && !kept.has(w));
    expect(missing).toEqual([]);
    // Once is enough.
    expect(trim(out)).toBe(out);
  });
});
