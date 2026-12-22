import { statSync } from "node:fs";
import {
  DataTexture, InstancedMesh, type IUniform, type Material, RedFormat,
  ShaderLib, Texture, type WebGLRenderer,
} from "three";
import { describe, expect, it, vi } from "vitest";
import { lightGateInscription } from "./gate-inscription";
import { joineryFixture } from "./joinery.fixture";
import { liveClassOfMaterial, patchMaterial, setMaterialLive } from "./materials";
import { disposeObjects } from "./prepare";
import { ridgeEmblem } from "./ridge-emblem";
import { ridgeMaterial } from "./ridge-light";
import { separateRidgeFigures } from "./ridge-sites";
import { lightRafters } from "./ridge-soffit";

function compile(mat: Material) {
  const uniforms: Record<string,IUniform> = {};
  const shader = { ...ShaderLib.basic, uniforms };
  mat.onBeforeCompile(shader as Parameters<Material["onBeforeCompile"]>[0],{} as WebGLRenderer);
  const names = [...shader.fragmentShader.matchAll(/uniform\s+(?:highp\s+)?sampler\w+\s+(\w+)\s*;/g)].map(m=>m[1]);
  expect(names.length).toBe(new Set(names).size);
  expect(names.length+1).toBeLessThanOrEqual(16); // original atlas, declared in <map_pars_fragment>
  return shader;
}

async function gate() {
  const { root, parts } = await joineryFixture("", "gate", (name, _n, node)=>
    node === "hotspot.gate" || name === "baked.craft.gate");
  const metal = parts.find(({mesh})=>mesh.geometry.attributes.position.count===64034)!.mesh;
  const board = parts.find(({mesh})=>mesh.geometry.attributes.position.count===154593)!.mesh;
  const highlight = { value:0 };
  for (const {material:m} of [metal,board]) {
    m.map = new Texture();
    m.userData.baked = true;
    if (m === metal.material) m.userData.sectSurface = "metal";
    patchMaterial(m,{lit:false,exposure:1,highlight,subject:"gate"});
  }
  const disc = new InstancedMesh(ridgeEmblem(false),ridgeMaterial(false,highlight),1);
  disc.name = "gate.ridge.roundels";
  root.add(disc);
  return {root,metal,board,disc,highlight};
}

describe.skipIf(statSync("public/sect/full/gate.glb.gz").size<1024)("gate calligraphy",()=>{
  it.each([false,true])("follows the four gold faces without touching the pick mesh, ridge cut %s",async cut=>{
    const {root,metal,board,disc,highlight} = await gate();
    if (cut) {
      expect(separateRidgeFigures(root,[])).toBe(true);
      lightRafters(board.material);
    }
    const before = metal.geometry.index!.array.slice();
    expect(lightGateInscription(root)).toBe(true);
    expect(lightGateInscription(root)).toBe(false);
    expect(metal.geometry.index!.array.every((v,i)=>v === before[i])).toBe(true);
    const mask = compile(metal.material).uniforms.tGateBrush.value as DataTexture;
    expect(mask.format).toBe(RedFormat);
    expect(mask.generateMipmaps).toBe(true);
    expect([mask.image.width,mask.image.height]).toEqual([768,192]);
    const d = mask.image.data as Uint8Array;
    expect(d.filter(v=>v===255).length).toBe(18865);
    const runs: number[] = [];
    let blank = true;
    for (let x=0; x<768; x++) {
      let written = false;
      for (let y=0; y<192; y++) if (d[y*768+x]) written = true;
      if (blank && written) runs.push(x);
      blank = !written;
    }
    expect(runs).toHaveLength(4);
    const round = compile(disc.material);
    expect(round.fragmentShader).toContain("medallion(outgoingLight,vSectWorld)");
    expect(round.uniforms.tGateBrush).toBeUndefined();
    for (const {material:m} of [metal,board]) {
      const baked = m.customProgramCacheKey();
      expect(baked).toContain("|gateInscription-");
      expect(compile(m).uniforms.tGateBrush.value).toBe(mask);
      setMaterialLive(m,{atlas:"gate_A0",cls:liveClassOfMaterial(m)});
      expect(m.customProgramCacheKey()).not.toBe(baked);
      const live = compile(m);
      expect(live.uniforms.tGateBrush.value).toBe(mask);
      expect(live.uniforms.uSectHighlight).toBe(highlight);
      expect(live.fragmentShader).toContain("sectLiveRadiance(");
      if (m === board.material) {
        // The original board has split UV islands right through its centre.
        // The open-side field and both moving lights must follow the wood.
        expect(live.uniforms.tGateTransport).toBeDefined();
        expect(live.fragmentShader).toContain("gateField(st,1./size,strokeFace)");
        expect(live.fragmentShader).toContain("strokeShadow(p,uSectLiveSunDir,");
        expect(live.fragmentShader).toContain("strokeShadow(p,uSectLiveKeyDir,");
      } else {
        expect(live.uniforms.tGateReflection).toBe(round.uniforms.tGateReflection);
        expect(live.uniforms.tFinishScan).toBe(round.uniforms.tFinishScan);
      }
      setMaterialLive(m,null);
      expect(m.customProgramCacheKey()).toBe(baked);
    }
    let disposed = 0;
    mask.addEventListener("dispose",()=>disposed++);
    disposeObjects([root]);
    expect(disposed).toBe(1);
  });

  it("keeps the original materials and allocates no mask with gateInscription=0",async()=>{
    const {root,metal,board,disc} = await gate();
    const mats = [metal.material,board.material,disc.material];
    const before = mats.map(m=>m.onBeforeCompile);
    try {
      vi.stubGlobal("window",{location:{search:"?gateLacquer=0&gateInscription=0&gateFittings=0"}});
      expect(lightGateInscription(root)).toBe(false);
      expect(mats.map(m=>m.onBeforeCompile)).toEqual(before);
      expect("gateBrush" in metal.material).toBe(false);
    } finally {
      vi.unstubAllGlobals();
      disposeObjects([root]);
    }
  });

  it("declines a displaced inscription or a changed stroke before patching any material",async()=>{
    const {root,metal,board,disc} = await gate();
    const mats = [metal.material,board.material,disc.material];
    const keys = mats.map(m=>m.customProgramCacheKey());
    metal.position.y += .01;
    expect(lightGateInscription(root)).toBe(false);
    metal.position.y -= .01;
    const p = metal.geometry.attributes.position;
    p.array[metal.geometry.index!.getX(167436)*4]++;
    expect(lightGateInscription(root)).toBe(false);
    expect(mats.map(m=>m.customProgramCacheKey())).toEqual(keys);
    disposeObjects([root]);
  });
});
