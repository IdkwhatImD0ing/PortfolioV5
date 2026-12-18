import { type DataTexture, type Material, type Mesh } from "three";
import { carvedSurface } from "./carving-light";
import { finishScan } from "./finish-maps";
import { fitSwordHardware } from "./gate-blade-fittings";
import { dragonCut } from "./gate-blade-inlay";
import { bladeJade, bladeStone } from "./gate-blade-jade";
import { bladeMetal, chaseVarying } from "./gate-blade-metal";
import { bladeUniforms } from "./gate-radiance";
import { SECT_ENV } from "./materials";

const names = ["baked.gate_A0.surface.metal","baked.gate_A0.glow.rune_cyan","baked.gate_A0"];
const sizes = [
  [15451,38787,2218000094],
  [3852,10530,2453031237],
  [6324,18297,4200957007],
];
const scale = 18.873859405517578;
const transform = [scale,0,0,0, 0,scale,0,0, 0,0,scale,0, 0,47.79999923706055,22,1];

// Check before the GPU upload or any BVH construction. The three meshes
// are shared by the two weapons and use the same 16-bit local frame.
function matches(mesh: Mesh,k: number) {
  const g=mesh.geometry, p=g.attributes.position, ix=g.index?.array;
  const [count,n,expected]=sizes[k];
  if (!ix || ix.length!==n || p?.count!==count || !("isInterleavedBufferAttribute" in p) ||
      p.offset || p.data.stride!==4 || !p.normalized || !(p.array instanceof Int16Array)) return false;
  mesh.updateWorldMatrix(true,false);
  if (mesh.matrixWorld.elements.some((x,i)=>Math.abs(x-transform[i])>.0001)) return false;
  if (k===0) {
    const uv=g.attributes.uv;
    if (!uv || !uv.normalized || uv.itemSize!==2 || !(uv.array instanceof Uint16Array) ||
        uv.array.length!==count*2 || g.groups.length || g.drawRange.count!==Infinity ||
        "boundsTree" in g && g.boundsTree || Object.keys(g.attributes).some(a=>a!=="position" && a!=="uv")) return false;
  }
  let hash=0x811c9dc5;
  const a=p.array;
  for (let i=0; i<count*4; i+=4) {
    hash=Math.imul(hash^a[i],0x1000193);
    hash=Math.imul(hash^a[i+1],0x1000193);
    hash=Math.imul(hash^a[i+2],0x1000193);
  }
  for (let i=0; i<n; i++) hash=Math.imul(hash^ix[i],0x1000193);
  return (hash>>>0)===expected;
}

function finish(mat: Material,k: number,cut: DataTexture) {
  const patch=mat.onBeforeCompile, key=mat.customProgramCacheKey;
  const source=[bladeMetal,bladeJade,bladeStone][k];
  const fn=["bladeAlloy","gateJade","gateBindings"][k];
  const original=carvedSurface("gate-swords",names[k])!.glsl;
  mat.customProgramCacheKey=()=>key.call(mat)+"|"+fn;
  mat.onBeforeCompile=(shader,renderer)=>{
    patch.call(mat,shader,renderer);
    if (k===0) {
      shader.vertexShader="attribute vec4 bladeChase;\n"+chaseVarying+
        shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n vBladeChase=bladeChase;");
    }
    if (k===1) {
      Object.assign(shader.uniforms,finishScan("joinery"),bladeUniforms());
    }
    if (k!==0) shader.uniforms.uJadeSun=SECT_ENV.uSectEnvSunDir;
    if (k!==2) shader.uniforms.tBladeCut={value:cut};
    const apply="outgoingLight="+fn+"(outgoingLight,vSectWorld);";
    // Retain the die, gilded foil and lower ashlar on the original mount.
    shader.fragmentShader=shader.fragmentShader
      .replace("void main() {",source+"\nvoid main() {")
      .replace(original,(k===2 ? original : "")+apply);
  };
}

/** Fitted hardware on the full gate set. Only invoked for detail quality.
 * Keep the three original draws, both lore objects and the idle glow. */
export function fitGateBlades(group: Mesh[] | undefined) {
  if (!group || (typeof window!=="undefined" && /[?&]gateBlades=0\b/.test(window.location.search))) return false;
  const blades: Mesh[]=[], materials: Material[]=[];
  for (let i=0; i<names.length; i++) {
    const same=group.filter(m=>!Array.isArray(m.material) && m.material.name===names[i]);
    if (same.length!==1) return false;
    const mesh=same[0], mat=mesh.material;
    if (Array.isArray(mat) || "dragonCut" in mat) return false;
    const key=mat.customProgramCacheKey();
    if (!key.includes("|carving-") || (i!==1 && !key.includes("|whet")) || !matches(mesh,i)) return false;
    blades.push(mesh);
    materials.push(mat);
  }
  const cut=dragonCut(blades[1]);
  fitSwordHardware(blades[0].geometry);
  // Exactly one texture owner in collectTextures and disposeObjects.
  Object.assign(materials[0],{dragonCut:cut});
  materials.forEach((m,k)=>finish(m,k,cut));
  return true;
}
