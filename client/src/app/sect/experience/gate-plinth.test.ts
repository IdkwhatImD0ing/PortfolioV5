import { Group, MeshBasicMaterial, ShaderLib, Texture, Vector3, type Mesh, type WebGLRenderer } from "three";
import { it, expect } from "vitest";
import { STONE_PARS } from "@/lib/sect/surface-response";
import { addArchitecturalDetail } from "./architecture";
import { getGateCollarGeometry } from "./gate-collar-geometry";
import { createDetailUniforms, patchMaterial } from "./materials";
import { disposeObjects } from "./prepare";

function compile(mat: MeshBasicMaterial) {
  const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<typeof mat.onBeforeCompile>[0];
  mat.onBeforeCompile(shader, {} as WebGLRenderer);
  return shader;
}

it("continues the socket contact across the old base and the added square coping", () => {
  const collar = getGateCollarGeometry(false);
  const p = collar.getAttribute("position");
  let lip = 0;
  for (let i=0; i<p.count; i++) {
    if (p.getY(i)<2.14) lip = Math.max(lip, Math.hypot(p.getX(i),p.getZ(i)));
  }
  expect(lip).toBeCloseTo(.832,4);
  expect(STONE_PARS).toContain("length(q)-.832");
  const gate = new MeshBasicMaterial({ name: "baked.gate_A0" });
  patchMaterial(gate, { subject: "gate", lit: false, exposure: 1, highlight: {value:0} });
  const base = compile(gate);
  expect(base.fragmentShader).toContain("gateSocket(c,q,h,N.y,uTerraceBounce)");

  const root = new Group();
  const detail = createDetailUniforms(new Texture(), {
    time: {value:0}, sunDir: new Vector3(-.94,.12,.31).normalize(), rockOctaves: 2,
  });
  addArchitecturalDetail(root,"gate",detail);
  const coping = compile((root.children[0] as Mesh).material as MeshBasicMaterial);
  expect(coping.fragmentShader).toContain("gateSocket(c,q,h,face.y,uGateBounce)");
  expect(coping.fragmentShader).toContain("gateSocket(stone,q,h,face.y,uGateBounce)");
  for (const shader of [base,coping]) {
    expect(shader.fragmentShader.split(STONE_PARS)).toHaveLength(2);
    expect(shader.fragmentShader).toContain("gateSocket(vec3 c");
  }
  disposeObjects([root]);
  detail.tSectDetail.value.dispose();
  collar.dispose();
  gate.dispose();
});
