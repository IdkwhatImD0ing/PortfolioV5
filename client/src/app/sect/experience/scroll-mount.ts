import { DoubleSide, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { MOUNT, MOUNT_VARYING } from "@/lib/sect/scroll-mount";
import { finishScan } from "./finish-maps";
import { patchMaterial } from "./materials";

export const MOUNT_URL = "/sect/fx/scroll-mount.glb.gz?v=ffcf2913f4f0";

/** Fittings around the existing chiseled scroll and
 * the garden bed share one mesh. Pick only the original text and hall. */
export function installMount(root: Object3D, pack: Object3D) {
  const piece = pack.getObjectByName("mount") as Mesh | undefined;
  if (!piece?.isMesh || !piece.geometry.index || !piece.geometry.getAttribute("_jade") ||
      !piece.geometry.getAttribute("_beam")) return false;
  const mat = new MeshBasicMaterial({name:"sect.scroll.mount", side:DoubleSide, toneMapped:false});
  patchMaterial(mat, { lit: false, exposure: 1 });
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "|mount";
  mat.onBeforeCompile = (shader,renderer) => {
    patch.call(mat,shader,renderer);
    Object.assign(shader.uniforms, finishScan("stone"));
    shader.vertexShader = MOUNT_VARYING + "attribute vec4 _jade, _beam;\n" + shader.vertexShader.replace(
      "#include <project_vertex>", "#include <project_vertex>\nvMount=_jade.xyz;vMountDay=_beam.xy;");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", MOUNT_VARYING + MOUNT + "\nvoid main() {")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb=mountLight(vSectWorld);");
  };
  if (!Array.isArray(piece.material)) piece.material.dispose();
  piece.name = "scroll.mount";
  piece.material=mat;
  piece.updateMatrix();
  piece.matrixAutoUpdate=false;
  root.add(piece);
  return true;
}
