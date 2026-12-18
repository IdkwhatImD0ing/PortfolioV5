import { DoubleSide, Mesh, MeshBasicMaterial, Vector3, type IUniform, type Object3D } from "three";
import { relicFragment, RELIC_VERTEX, RELIC_VARYING } from "@/lib/sect/forge-relics";
import { cragShadows, CRAG_PARS } from "./crags";
import { finishScan } from "./finish-maps";
import { ORBIT_VIEW } from "./forge-shadow";
import { patchMaterial, SECT_LIVE } from "./materials";
import type { HotspotEntry } from "./prepare";

export const RELICS = "/sect/fx/forge-relics.glb.gz?v=1f20c68f9af0";

function casting(highlight: IUniform<number>, time: IUniform<number>) {
  const mat = new MeshBasicMaterial({ name:"sect.forge.mobile", side:DoubleSide, toneMapped:false });
  patchMaterial(mat,{lit:false,exposure:1,highlight});
  const patch=mat.onBeforeCompile, key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+"|mobile";
  mat.onBeforeCompile=(shader,renderer)=>{
    patch.call(mat,shader,renderer);
    const probe=finishScan("vesselProbe");
    const mask=finishScan("fireMask");
    Object.assign(shader.uniforms,ORBIT_VIEW,cragShadows(SECT_LIVE),finishScan("stone"),{
      uRelicTime:time, uGateParallax:{value:.68}, tGateReflection:probe.tFinishScan,
      uProbeOn:probe.uFinishScan,tSilversmith:mask.tFinishScan,uFiligree:mask.uFinishScan,
    });
    shader.vertexShader=RELIC_VARYING+"attribute vec4 _alloy, _light;\n"+shader.vertexShader.replace(
      "#include <project_vertex>", "#include <project_vertex>\n"+RELIC_VERTEX);
    shader.fragmentShader=shader.fragmentShader
      .replace("void main() {","#define CRAG_SHADOW\n"+CRAG_PARS+relicFragment()+"\nvoid main() {")
      .replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb=mobile(vSectWorld);");
  };
  return mat;
}

/**
 * The book, bell and other projects are rigid assemblies. Replace the
 * material islands by one draw each, retaining the real id and hover
 * uniform. The idle rig and picking BVH see exactly the moving geometry
 * that casts shadows. Older packs are kept if any attachment is off.
 */
export function installRelics(
  root: Object3D, pack: Object3D, targets: Map<string, Mesh[]>, catalog: Map<string, HotspotEntry>,
  time: IUniform<number>,
) {
  const next=new Map<string,Mesh>();
  pack.updateMatrixWorld(true);
  for (const item of pack.children) {
    const mesh=item as Mesh;
    const id=item.userData.hotspot;
    if (!mesh.isMesh || typeof id!=="string" || !id.startsWith("project:") || next.has(id)) return false;
    const entry=catalog.get(id), previous=targets.get(id);
    if(!entry || !previous?.length) return false;
    if(!mesh.geometry.index || !mesh.geometry.getAttribute("_alloy") || !mesh.geometry.getAttribute("_light")) return false;
    const p=new Vector3();
    const box=mesh.geometry.boundingBox;
    if(!box || box.getCenter(p).applyMatrix4(mesh.matrixWorld).distanceTo(new Vector3(...entry.center))>1.21) return false;
    next.set(id,mesh);
  }
  const old=[...targets.keys()].filter(id=>id.startsWith("project:"));
  if(next.size!==11 || old.length!==next.size) return false;
  for(const id of old) {
    const item=next.get(id)!;
    const entry=catalog.get(id)!;
    for(const original of targets.get(id)!) original.removeFromParent();
    if(!Array.isArray(item.material)) item.material.dispose();
    item.material=casting(entry.uniform,time);
    item.userData.label=entry.label;
    item.matrixAutoUpdate=false;
    root.add(item);
    targets.set(id,[item]);
  }
  return true;
}
