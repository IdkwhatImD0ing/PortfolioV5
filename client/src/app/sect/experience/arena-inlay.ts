import { DoubleSide, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { BAGUA, DUEL_PARS, DUEL_VARYING, DUEL_VERTEX } from "@/lib/sect/arena-inlay";
import { FAN_MOUNTS } from "@/lib/sect/banner-drape";
import { cragShadows, CRAG_PARS } from "./crags";
import { finishScan } from "./finish-maps";
import { IDLE_ON, IDLE_TIME } from "./idle";
import { patchMaterial, SECT_LIVE } from "./materials";

export const DUEL = "/sect/fx/arena-court.glb.gz?v=432d41811902";

/** All four seat plaques, original inscriptions and the forty individual
 * cloth pick targets are separate objects. This layer only faces the bed. */
export function installDuelCourt(root: Object3D, pack: Object3D) {
  const court = pack.getObjectByName("duel") as Mesh | undefined;
  if (!court?.isMesh || court.userData.posts !== 40 ||
      !court.geometry.getAttribute("_stone") || !court.geometry.getAttribute("_wear") ||
      !root.getObjectByName("arenabakedA0detailpavingc0")) return false;
  const mat = new MeshBasicMaterial({ name: "sect.arena.paving", side: DoubleSide, toneMapped: false });
  patchMaterial(mat, { lit: false, exposure: 1 });
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "|duel-court";
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    const probe = finishScan("courtProbe"), light = finishScan("courtLight");
    Object.assign(shader.uniforms, cragShadows(SECT_LIVE), finishScan("stone"), {
      tDuelLight: light.tFinishScan, uDuelLight: light.uFinishScan,
      uSectTime: IDLE_TIME, uSectSwayOn: IDLE_ON, uFanMounts: { value: FAN_MOUNTS },
      uFanShadow: { value: typeof window !== "undefined" && /[?&]fanShadow=0\b/.test(window.location?.search ?? "") ? 0 : 1 },
      tGateReflection: probe.tFinishScan, uDuelProbe: probe.uFinishScan, uGateParallax: { value: .83 },
    });
    shader.vertexShader = DUEL_VARYING + "attribute vec4 _stone, _wear;\n" + shader.vertexShader.replace(
      "#include <project_vertex>", "#include <project_vertex>\n" + DUEL_VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "#define CRAG_SHADOW\n" + CRAG_PARS + DUEL_PARS + "\nvoid main() {")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb=chiselled(vSectWorld);");
  };
  if (!Array.isArray(court.material)) court.material.dispose();
  court.material = mat;
  court.updateMatrix();
  court.matrixAutoUpdate = false;
  const inlay = root.getObjectByName("arenabakedA0glowrune_cyan") as Mesh | undefined;
  if (inlay?.isMesh && !Array.isArray(inlay.material)) {
    const cyan = inlay.material;
    const original = cyan.onBeforeCompile, signature = cyan.customProgramCacheKey();
    cyan.customProgramCacheKey = () => signature + "|quartz";
    cyan.onBeforeCompile = (shader, renderer) => {
      original.call(cyan, shader, renderer);
      Object.assign(shader.uniforms, finishScan("stone"));
      const position = "varying vec3 vInlay;\n";
      shader.vertexShader = position + shader.vertexShader.replace(
        "#include <project_vertex>", "#include <project_vertex>\nvInlay=(modelMatrix*vec4(transformed,1.)).xyz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", position + BAGUA + "\nvoid main() {")
        .replace("#include <opaque_fragment>", "outgoingLight=baguaInlay(outgoingLight,vInlay);\n#include <opaque_fragment>");
    };
    cyan.needsUpdate = true;
  }
  root.add(court);
  return true;
}
