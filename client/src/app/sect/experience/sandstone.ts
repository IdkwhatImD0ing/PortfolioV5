import type { MeshBasicMaterial, Texture, Vector3 } from "three";
import { STONE_RELIEF_GLSL } from "@/lib/sect/detail";
import type { DetailUniforms } from "./materials";

/** The vertex bakes and the instanced spires share the scan and the night grade.
 * Only the latter need light computed on the fly. */
export function sandstone(
  mat: MeshBasicMaterial, detail: DetailUniforms | null, noise: Texture,
  day: { value: number }, sun?: Vector3,
) {
  const patch = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + (sun ? "|sandstone" : "|bedrock") + (detail ? "|scan" : "") + "|strata3";
  // One directional calculation per vertex. These are sheared instances, so
  // use the cofactor columns of their basis to transport the normals.
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    if (sun) {
      shader.uniforms.uKarstSun = { value: sun };
      shader.vertexShader = "uniform vec3 uKarstSun;\n" + shader.vertexShader.replace("#include <color_vertex>", /* glsl */ `
      #include <color_vertex>
      mat3 b = mat3(instanceMatrix);
      vec3 n = normalize(mat3(cross(b[1],b[2]), cross(b[2],b[0]), cross(b[0],b[1])) * normal);
      float lit = max(0., dot(n, uKarstSun));
      vColor.rgb *= vec3(.51,.49,.45) * (1. + n.y * .5) + vec3(1.84,1.32,.74) * lit;
    `);
    }
    // No atlas under this stone. Low keeps only the two mip-filtered fields.
    shader.uniforms.uRockField = { value: noise };
    // Unlike the neighbouring rocks, these faces have no second, night bake.
    shader.uniforms.uKarstDay = day;
    if (detail) {
      shader.uniforms.uCliffScan = detail.tSectDetail;
      shader.uniforms.uScanMix = detail.uSectDetailOn;
      shader.uniforms.uStoneSun = detail.uSectSun;
    }
    shader.fragmentShader = `
      uniform sampler2D uRockField;
      uniform float uKarstDay;
      ${detail ? "#define KARST_SCAN" : ""}
      #ifdef KARST_SCAN
      uniform sampler2D uCliffScan;
      uniform float uScanMix;
      uniform vec3 uStoneSun;
      ${STONE_RELIEF_GLSL}
      #endif
    ` + shader.fragmentShader.replace("#include <opaque_fragment>", /* glsl */ `
      vec3 p = vSectWorld;
      // Water descends across the dipping beds. Each field has its own
      // direction and period, so displacements stay coherent around corners.
      float stain = texture2D(uRockField, vec2(dot(p.xz, vec2(.12,-.083)), p.y*.014)).r;
      float crack = texture2D(uRockField, vec2(dot(p.xz, vec2(.046,.059)), dot(p, vec3(.015,.174,-.011)))).r;
      float relief = (stain - .5) * 1.17 + (crack - .5) * 1.26;
      float weather = smoothstep(.55,.88,stain-crack*.22);
      #ifdef KARST_SCAN
      vec3 dx = dFdx(p), dy = dFdy(p);
      vec3 facet = cross(dx, dy);
      float area = max(length(facet), 1e-12);
      facet /= area;
      float side = facet.x * facet.x / max(dot(facet.xz, facet.xz), 1e-12);
      // Use an area footprint on slanted faces. Limit the long axis at
      // silhouettes so no more than four pixels share a slab of detail.
      float pixel = sqrt(max(area, .0625 * max(dot(dx,dx), dot(dy,dy))));
      vec2 tilt = vec2(dot(p.xz, vec2(.076,-.051)), dot(p.xz, vec2(-.058,.107)));
      vec2 a = vec2(p.x, -p.y + tilt.x);
      vec2 b = vec2(-p.z, -p.y + tilt.y);
      vec2 warp = vec2(stain-.5, crack-.5);
      vec3 key = uStoneSun * mix(.28, .82, uKarstDay) + vec3(0., .88, 0.);
      vec3 tangent = key - facet * dot(facet, key);
      float bedLod = log2(max(2.8, pixel * float(textureSize(uCliffScan, 0).x) / 29.));
      vec3 faceA = sectStonePair(uCliffScan, a / vec2(35.3,23.5) + warp*.054, vec2(tangent.x,-tangent.y), bedLod);
      vec3 faceB = sectStonePair(uCliffScan, b / vec2(29.1,27.6) - warp*.043, -tangent.zy, bedLod);
      vec3 stone = mix(faceA, faceB, side);
      float grain = dot(stone.xy, vec2(1.73,2.28)) + 1.21 * sectStoneCut(stone);
      // Only the fine chips need anisotropy. Use gradients from the unwarped
      // projection so a wet furrow doesn't blur the stone alongside it.
      vec2 ua = a / vec2(16.2,13.7), ub = b / vec2(14.2,17.8);
      vec4 ga = vec4(dFdx(ua), dFdy(ua)), gb = vec4(dFdx(ub), dFdy(ub));
      float nearWeight = 1. - smoothstep(.47, 1.32, pixel);
      if (nearWeight > 0.) {
        vec2 flakeA = textureGrad(uCliffScan, ua + warp*.06, ga.xy, ga.zw).rb;
        vec2 flakeB = textureGrad(uCliffScan, ub - warp*.073, gb.xy, gb.zw).rb;
        vec2 flake = mix(flakeA, flakeB, side) - .5;
        grain += nearWeight * dot(flake, vec2(4.48,4.12));
      }
      relief += (grain + .26 * facet.y - .05) * uScanMix;
      // Water darkens the joints, with a little green on upward-facing ledges.
      weather *= mix(1., clamp(.6 + .93 * facet.y - stone.y, .21, 1.), uScanMix);
      outgoingLight *= 1. + vec3(.16, .031, -.17) * stone.y * uScanMix;
      #endif
      outgoingLight *= exp2(clamp(relief,-1.93,1.32));
      outgoingLight *= mix(vec3(1.), vec3(.53,.71,.39), weather);
      outgoingLight *= mix(vec3(.085,.125,.34), vec3(1.), uKarstDay);
      #include <opaque_fragment>
    `);
  };
}
