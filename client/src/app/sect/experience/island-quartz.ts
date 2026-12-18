import {
  type BufferGeometry, InstancedBufferAttribute, type MeshBasicMaterial,
} from "three";
import { QUARTZ_LIGHT } from "./island-quartz-light";

// Each row covers one complete hanging slab. The 32 corner samples are
// small enough to fit in two instance attributes, with no texture fetch.
// A Low corner addresses the corresponding vertex on the full stone.
export function quartzLight(g: BufferGeometry, east: boolean, count: number) {
  const samples = atob(east ? QUARTZ_LIGHT.east : QUARTZ_LIGHT.west);
  for (let part = 0; part < 2; part++) {
    const words = new Uint32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const base = i * 32 + part * 16;
      for (let j = 0; j < 16; j++) {
        words[i * 4 + (j >> 2)] |= samples.charCodeAt(base+j) << (8 * (j & 3));
      }
    }
    g.setAttribute("islandLight" + part, new InstancedBufferAttribute(words, 4));
  }
  return g;
}

// Sky access and direct sun were traced together with all neighbouring
// stone. Keep them separate so only the sky lights the faces after sunset.
export function quartzShading(mat: MeshBasicMaterial) {
  const patch = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "|quartz";
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    shader.vertexShader = /* glsl */ `
      uniform float uKarstDay;
      attribute float islandCorner;
      attribute uvec4 islandLight0;
      attribute uvec4 islandLight1;
    ` + shader.vertexShader.replace("#include <color_vertex>", /* glsl */ `
      #include <color_vertex>
      int corner = int(islandCorner);
      int word = corner / 4;
      uint samples = word < 4 ? islandLight0[word] : islandLight1[word-4];
      uint light = (samples >> ((corner % 4) * 8)) & 255u;
      float sky = float(light >> 4) * (1. / 15.);
      float directSun = float(light & 15u) * (1. / 15.);
      vColor.rgb *= vec3(.358,.382,.421) * (.25 + 2.63 * sky)
        + vec3(3.39,1.81,.764) * (directSun * directSun * uKarstDay);
    `);
  };
}

export function quartzSurface(mat: MeshBasicMaterial) {
  const patch = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "|quartzLow";
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    // Two taps in the existing cloud-noise mip chain. Break up the
    // near-parallel shafts on Low without a detail atlas or new sampler.
    shader.vertexShader = "varying vec2 vQuartzOffset;\n" + shader.vertexShader.replace(
      "#include <color_vertex>", /* glsl */ `
        #include <color_vertex>
        vQuartzOffset = fract(instanceMatrix[3].xz * vec2(.371,.173));
      `,
    );
    shader.fragmentShader = "varying vec2 vQuartzOffset;\n" + shader.fragmentShader.replace(
      "#include <opaque_fragment>", /* glsl */ `
        // Runoff across a dipping bed. Take derivatives on the unwarped
        // coordinates so a wet patch cannot blur the dry rock beside it.
        vec2 fall = vec2(dot(p, vec3(.189,.022,-.213)), dot(p, vec3(.062,.101,.029)));
        vec2 bed = vec2(dot(p, vec3(-.127,-.025,-.114)), dot(p, vec3(.034,.255,-.056)));
        vec2 drift = vec2(crack, stain) - .5;
        float flute = textureGrad(uRockField, fall + vQuartzOffset + drift*vec2(.34,.26),
          dFdx(fall), dFdy(fall)).r - .5;
        float layer = textureGrad(uRockField, bed + vQuartzOffset.yx + drift.yx*vec2(.32,.45),
          dFdx(bed), dFdy(bed)).r - .5;
        float soak = smoothstep(.07,.25, .7*flute + .39*drift.y - .41*layer);
        float width = min(.19, fwidth(bed.y)*.33);
        float groove = abs(layer + dot(drift, vec2(.21,.22)));
        float cut = 1. - smoothstep(.002, .044 + width, groove);
        vec3 side = cross(dFdx(p), dFdy(p));
        float up = side.y * inversesqrt(max(1.e-12, dot(side, side)));
        float reliefLow = .17 + 2.3*flute + 2.17*layer + .34*up - .77*soak
          - cut*(.76 - width*3.8);
        outgoingLight *= exp2(clamp(reliefLow,-1.85,1.31)) * vec3(1.05,1.,1.12);
        outgoingLight *= mix(vec3(1.), vec3(.81,.93,.69), soak*smoothstep(.21,.68,stain));
        #include <opaque_fragment>
      `,
    );
  };
}
