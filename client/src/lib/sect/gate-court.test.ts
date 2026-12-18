import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { MeshBasicMaterial, ShaderLib, Texture, Vector3, type IUniform, type WebGLRenderer } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COURT_VIEW } from "@/app/sect/experience/court-mirror";
import {
  createDetailUniforms, liveClassOfMaterial, prepareBakedMaterial, setMaterialLive,
} from "@/app/sect/experience/materials";
import { COURT_APPLY } from "./court";
import { GATE_COURT_APPLY } from "./gate-court";

function paving(atlas = "gate_A0", detail = true, live = false) {
  const mat = new MeshBasicMaterial({ map: new Texture() });
  mat.name = "baked." + atlas + ".detail.paving";
  mat.userData = { baked: true, detail: "paving" };
  const uniforms = createDetailUniforms(new Texture(), {
    time: { value: 0 }, sunDir: new Vector3(-.94,.12,.31).normalize(), rockOctaves: 2,
  });
  prepareBakedMaterial(mat, detail ? uniforms : null);
  if (live) setMaterialLive(mat, { atlas, cls: liveClassOfMaterial(mat) });
  const shader = { ...ShaderLib.basic, uniforms: {} as Record<string,IUniform> };
  mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0], {} as WebGLRenderer);
  const program = mat.customProgramCacheKey();
  mat.map!.dispose();
  mat.dispose();
  uniforms.tSectDetail.value.dispose();
  return { ...shader, program };
}

afterEach(() => vi.unstubAllGlobals());

describe("gate court", () => {
  it("keeps the measured grid and the 16 flagstones in one versioned lossless atlas", () => {
    const bytes = readFileSync("public/sect/fx/gate-runoff.webp");
    const revision = createHash("sha256").update(bytes).digest("hex").slice(0,12);
    expect(readFileSync("src/app/sect/experience/finish-maps.ts","utf8"))
      .toContain("gate-runoff.webp?v=" + revision);
    expect(bytes.toString("ascii",12,16)).toBe("VP8L");
    const dimensions = bytes.readUInt32LE(21);
    expect(1+(dimensions&16383)).toBe(4*224);
    expect(1+((dimensions>>14)&16383)).toBe(1296+4*160);
  });

  it("retains the bronze seal, moving court view and live relief in one paving finish", () => {
    for (const live of [false,true]) {
      const {fragmentShader: fs, uniforms, vertexShader} = paving("gate_A0",true,live);
      expect(vertexShader).toContain("vSectUv1 = vec2( uv1.x, 1.0 - uv1.y );");
      expect(fs).toContain("courtSeal(result");
      expect(fs).toContain("#define GATE_COURT_COURSES");
      expect(fs).toContain("frame = gateCourses(seal,radius,id,local);");
      expect(fs.includes("lFrame = gateCourses(")).toBe(live);
      if (live) expect(fs.indexOf("#define GATE_COURT_COURSES"))
        .toBeLessThan(fs.indexOf("#ifdef GATE_COURT_COURSES"));
      expect(fs.split(GATE_COURT_APPLY)).toHaveLength(2);
      expect(fs).not.toContain(COURT_APPLY);
      expect(fs).not.toContain("sectPaving( diffuseColor.rgb");
      expect(fs.indexOf(GATE_COURT_APPLY)).toBeGreaterThan(fs.indexOf("sectGrade( sectTexel )"));
      expect(fs.indexOf(GATE_COURT_APPLY)).toBeLessThan(fs.indexOf("#include <opaque_fragment>"));
      expect(fs.includes("uSectLivePaving.x")).toBe(live);
      expect(uniforms.tCourt).toBe(COURT_VIEW.tCourt);
      expect(uniforms.uCourtReflect).toBe(COURT_VIEW.uCourtReflect);
      expect(uniforms.uFinishScan.value).toBe(0);
      const samplers = Array.from(fs.matchAll(/uniform\s+(?:highp\s+)?sampler\w+\s+(\w+)\s*;/g),m=>m[1]);
      expect(new Set(samplers).size).toBe(samplers.length);
      expect(samplers.length+1).toBeLessThanOrEqual(16); // plus the original diffuse atlas
    }
  });

  it("leaves the other paving programs and the low tier alone", () => {
    for (const {fragmentShader,uniforms} of [paving("gate_A0",false),paving("mirror_A0"),paving("mirror_A0",true,true)]) {
      expect(fragmentShader).not.toContain("#define GATE_COURT_COURSES");
      expect(fragmentShader).not.toContain(GATE_COURT_APPLY);
      expect(uniforms.tFinishScan).toBeUndefined();
      expect(uniforms.tCourt).toBeUndefined();
    }
  });

  it("keeps the two comparison switches isolated from the new program", () => {
    const first = paving().program;
    vi.stubGlobal("window", { location: { search: "?runoff=0" } });
    const previous = paving();
    expect(previous.fragmentShader).toContain(COURT_APPLY);
    expect(paving("gate_A0",true,true).fragmentShader).not.toContain("#define GATE_COURT_COURSES");
    expect(previous.fragmentShader).toContain("sectPaving( diffuseColor.rgb");
    vi.stubGlobal("window", { location: { search: "?court=0" } });
    const plain = paving();
    expect(plain.uniforms.tCourt).toBeUndefined();
    expect(new Set([first,previous.program,plain.program]).size).toBe(3);
  });
});
