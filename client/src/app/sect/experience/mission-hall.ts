import { DoubleSide, Mesh, MeshBasicMaterial, type IUniform, type Object3D } from "three";
import { REGISTRY, REGISTRY_VARYING } from "@/lib/sect/mission-hall";
import { finishScan } from "./finish-maps";
import { type Fit, prepareFit } from "./fit";
import { patchMaterial } from "./materials";
import type { HotspotEntry } from "./prepare";

export const REGISTRY_URL = "/sect/fx/mission-joinery.glb.gz?v=c42f443393d6";

function furnish(time: IUniform<number>, highlight?: IUniform<number>) {
  const mat = new MeshBasicMaterial({ name: "sect.mission.registry", side: DoubleSide, toneMapped: false });
  patchMaterial(mat, { lit: false, exposure: 1, highlight });
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "|registry";
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    Object.assign(shader.uniforms, finishScan("stone"), { uRegistryTime: time });
    shader.vertexShader = REGISTRY_VARYING + "attribute vec4 _wood, _beam;\n" + shader.vertexShader.replace(
      "#include <project_vertex>", "#include <project_vertex>\nvScreen=_wood;vArc=_beam.xy;");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", REGISTRY_VARYING + REGISTRY + "\nvoid main() {")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb=registryLight(vSectWorld);");
  };
  return mat;
}

/** The record hall can be clicked through the newly opened doors.
 * The seven jade plaques remain independent, with their original bounds,
 * text relief and pulse. The joinery behind them has no target of its own.
 */
export function installRegistry(
  root: Object3D, pack: Object3D, targets: Map<string, Mesh[]>, catalog: Map<string, HotspotEntry>,
  time: IUniform<number>,
) {
  const mission = catalog.get("mission"), meshes = targets.get("mission");
  if (!mission || !meshes?.length) return false;
  const parts: Mesh[] = [];
  for (const name of ["registry", "archive", "accounts"]) {
    const piece = pack.getObjectByName(name) as Mesh | undefined;
    if (!piece?.isMesh || !piece.geometry.index || !piece.geometry.getAttribute("_wood") ||
        !piece.geometry.getAttribute("_beam")) return false;
    parts.push(piece);
  }
  const cuts = parts[0].userData.cuts as Fit[] | undefined;
  if (!Array.isArray(cuts) || cuts.length !== 3) return false;
  const applyFit = prepareFit(root, cuts, name => /^hotspotmission_[157]$/.test(name));
  if (!applyFit) return false;
  applyFit();
  const timber = furnish(time, mission.uniform);
  const backing = furnish(time);
  for (const piece of parts) {
    if (!Array.isArray(piece.material)) piece.material.dispose();
    if (piece.name === "accounts") piece.material = backing;
    else {
      piece.material = timber;
      piece.userData.label = mission.label;
      meshes.push(piece);
    }
    piece.name = "mission." + piece.name;
    piece.updateMatrix();
    piece.matrixAutoUpdate = false;
  }
  root.add(...parts);
  return true;
}
