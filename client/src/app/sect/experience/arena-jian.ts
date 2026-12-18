import { DoubleSide, Mesh, MeshBasicMaterial, Vector3, type IUniform, type Object3D } from "three";
import { JIAN_FRAGMENT, JIAN_VARYING, JIAN_VERTEX } from "@/lib/sect/arena-jian";
import { cragShadows, CRAG_PARS } from "./crags";
import { finishScan } from "./finish-maps";
import { patchMaterial, SECT_LIVE } from "./materials";
import type { HotspotEntry } from "./prepare";

export const JIAN = "/sect/fx/arena-jian.glb.gz?v=51dada0d69a4";

function blade(highlight: IUniform<number>) {
  const mat = new MeshBasicMaterial({ name: "sect.arena.jian", side: DoubleSide, toneMapped: false });
  // Stay on the existing idle glow track. Only the central stone and
  // actual molten fissures respond to it, never the iron or gold.
  mat.color.setScalar(1.01);
  patchMaterial(mat, { lit: false, exposure: 1, highlight });
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "|jian";
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    const probe = finishScan("jianProbe"), file = finishScan("temper");
    Object.assign(shader.uniforms, cragShadows(SECT_LIVE), finishScan("stone"), {
      tTemper: file.tFinishScan, uTemper: file.uFinishScan,
      tGateReflection: probe.tFinishScan, uJianProbe: probe.uFinishScan, uGateParallax: { value: .82 },
    });
    shader.vertexShader = JIAN_VARYING + "attribute vec4 _alloy, _light;\n" + shader.vertexShader.replace(
      "#include <project_vertex>", "#include <project_vertex>\n" + JIAN_VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "#define CRAG_SHADOW\n" + CRAG_PARS + JIAN_FRAGMENT + "\nvoid main() {")
      .replace("diffuseColor.rgb = sectGraded * diffuse;", "diffuseColor.rgb = sectGrade(tempered(vSectWorld, diffuse.r/1.01));");
  };
  return mat;
}

/** Install only the complete original blade, hilt, cords, guard and
 * jewellery together. Leave the original GLB intact on stale assets. */
export function installJian(
  root: Object3D, pack: Object3D, targets: Map<string, Mesh[]>, catalog: Map<string, HotspotEntry>,
) {
  const entry = catalog.get("arena"), old = targets.get("arena");
  const sword = pack.children[0] as Mesh | undefined;
  const guard = root.getObjectByName("bakedcraftarena") as Mesh | undefined;
  if (!entry || !old?.length || !guard?.isMesh || pack.children.length !== 1 ||
      !sword?.isMesh || sword.userData.hotspot !== "arena" || !sword.geometry.index ||
      !sword.geometry.getAttribute("_alloy") || !sword.geometry.getAttribute("_light")) return false;
  pack.updateMatrixWorld(true);
  const box = sword.geometry.boundingBox?.clone().applyMatrix4(sword.matrixWorld);
  if (!box || box.getCenter(new Vector3()).distanceTo(new Vector3(...entry.center)) > 1 ||
      Math.abs(box.getSize(new Vector3()).y - entry.size[1]) > 3) return false;
  guard.removeFromParent();
  for (const previous of old) previous.removeFromParent();
  if (!Array.isArray(sword.material)) sword.material.dispose();
  sword.material = blade(entry.uniform);
  sword.userData.label = entry.label;
  sword.matrixAutoUpdate = false;
  root.add(sword);
  targets.set("arena", [sword]);
  return true;
}
