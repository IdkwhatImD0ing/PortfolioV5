import type { Mesh, MeshBasicMaterial, Object3D } from "three";
import { GARDEN_LAWN } from "@/lib/sect/garden-light";
import { getNoiseTexture } from "../materials";

/**
 * The sunken hollow in library_A1 is 22 cm below the pond datum.
 * The outer slope of the planted bank meets it at a different radius
 * in every direction. Both meshes must agree at the same world point,
 * including detail below the resolution of the old ground bake.
 */
const margin = /* glsl */ `
uniform sampler2D tLotusSoil;
vec3 lotusMargin(vec3 old, vec3 p) {
  vec2 d = p.xz - vec2(102.33,-776.87);
  float r2 = dot(d,d);
  if (r2 < 48. || r2 > 208. || abs(p.y-164.77) > .46) return old;
  float r = sqrt(r2);
  vec2 uv = mat2(.71,-.392,.392,.71)*d;
  float moss = textureLod(tLotusSoil,uv*.093,.0).r;
  float grain = textureLod(tLotusSoil,uv*.72,.72).r;
  float fleck = textureLod(tLotusSoil,uv*2.47,1.92).r;
  float clump = dot(vec3(moss,grain,fleck)-.5,vec3(.61,.35,.24));
  float wet = 1.-smoothstep(7.53,11.7+.8*moss,r);
  vec3 turf = mix(vec3(.073,.077,.016),vec3(.047,.057,.014),wet);
  turf *= clamp(.99+1.65*clump+.61*(grain-.5),.44,1.52);
  float wall = dot(d,vec2(.69,-.724));
  turf *= 1.-.57*smoothstep(7.58,8.54,wall);
  float toe = 1.-smoothstep(-.11,.27,p.y-164.82+.21*clump);
  float carpet = smoothstep(7.21,8.52,r)*(1.-smoothstep(10.94,13.38+1.42*moss,r));
  return mix(old,turf,toe*carpet);
}
`;

/** Keep the blades on the bank lit from root to tip. The surface itself
 * shares the receiver with the main lawn right up to the buried edge. */
export function stitchLotusSoil(mat: MeshBasicMaterial, surfaceVertices = 0) {
  const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key()+"|lotus-soil-"+surfaceVertices;
  mat.onBeforeCompile = (shader,renderer) => {
    compile.call(mat,shader,renderer);
    shader.uniforms.tLotusSoil = { value: getNoiseTexture() };
    const bank = surfaceVertices > 0;
    const varying = bank ? "varying float vLotusSedge;\n" : "";
    if (bank) shader.vertexShader = varying + shader.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>\nvLotusSedge = gl_VertexID < ${surfaceVertices} ? 0. : 1.;`,
    );
    const apply = bank
      ? "if (vLotusSedge < .5) outgoingLight = lotusMargin(outgoingLight,vBank);"
      : "outgoingLight = lotusMargin(outgoingLight,vSectWorld);";
    shader.fragmentShader = varying + margin + shader.fragmentShader.replace(
      "#include <opaque_fragment>",apply+"\n#include <opaque_fragment>",
    );
  };
}

/** Apply the same lawn correction to the two exported atlases. Leave the
 * pond in each garden, which has its own material copy, alone. */
export function joinLawn(root: Object3D) {
  const mats = new Set<MeshBasicMaterial>();
  root.traverse((obj) => {
    const m = obj as Mesh;
    if (!m.isMesh || Array.isArray(m.material) || !/(?:mirror|library|arena|formation|abode)\.?baked\.?A[01]\.?detail\.?ground/i.test(m.userData.name || m.name)) return;
    const mat = m.material as MeshBasicMaterial;
    if (mat.isMeshBasicMaterial && mat.userData.detail === "ground") mats.add(mat);
  });
  for (const mat of mats) {
    const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey;
    mat.customProgramCacheKey = () => key() + "|terrace-lawn";
    mat.onBeforeCompile = (shader, renderer) => {
      compile.call(mat, shader, renderer);
      shader.fragmentShader = GARDEN_LAWN + shader.fragmentShader.replace(
        "vec3 sectGraded = sectGradeWith( sectTexel,",
        "vec3 sectGraded = sectGradeWith( gardenLawn(sectTexel, vSectWorld),",
      );
    };
    if (mat.name.includes("library")) stitchLotusSoil(mat);
  }
}
