import { DoubleSide, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { DISTANCE_LIGHT, DISTANCE_VARYING } from "@/lib/sect/far-entries";
import { type Fit, prepareFit } from "./fit";
import { patchMaterial } from "./materials";

export const FAR_ENTRIES = "/sect/fx/far-entries.glb.gz?v=203e9137dce2";

function entryPaint() {
  const mat = new MeshBasicMaterial({ name: "sect.far.entries", side: DoubleSide, toneMapped: false });
  patchMaterial(mat, { lit: false, exposure: 1 });
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "|entries";
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    shader.vertexShader = DISTANCE_VARYING + "attribute vec4 _course, _beam;\n" + shader.vertexShader.replace(
      "#include <project_vertex>", "#include <project_vertex>\nvCourse=_course.xyz;vDay=_beam.xy;");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", DISTANCE_VARYING + DISTANCE_LIGHT + "\nvoid main() {")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb=distanceLight(vSectWorld);");
  };
  return mat;
}

/** The backdrop's original names and indices are available only before
 * merging. Validate all four cuts while we still have them. Add the
 * replacement models afterwards, to the same visibility groups.
 */
export function fitEntries(root: Object3D, pack: Object3D) {
  const parts: Mesh[] = [];
  const edits: (() => void)[] = [];
  for (const area of ["formation", "steles"]) {
    const m = pack.getObjectByName(area) as Mesh | undefined;
    if (!m?.isMesh || !m.geometry.index || !m.geometry.getAttribute("_course") ||
        !m.geometry.getAttribute("_beam")) return false;
    const cuts = m.userData.cuts as Fit[] | undefined;
    if (!Array.isArray(cuts) || cuts.length !== 2) return false;
    const apply = prepareFit(root, cuts, name => name.startsWith("proxy" + area + "c"));
    if (!apply) return false;
    parts.push(m);
    edits.push(apply);
  }
  for (const apply of edits) apply();
  return (proxies: Map<string, Mesh[]>) => {
    const finish = entryPaint();
    for (const part of parts) {
      const area = part.name;
      if (!Array.isArray(part.material)) part.material.dispose();
      part.material = finish;
      part.name = "far." + area;
      part.userData.proxyOf = area;
      part.updateMatrix();
      part.matrixAutoUpdate = false;
      root.add(part);
      const group = proxies.get(area);
      if (group) group.push(part);
      else proxies.set(area, [part]);
    }
  };
}
