import type { MeshBasicMaterial, Texture, Vector3 } from "three";
import { STONE_RELIEF_GLSL } from "@/lib/sect/detail";
import type { DetailUniforms } from "./materials";
import { cragShadows, cragUniforms, CRAG_PARS } from "./crags";
import { finishScan } from "./finish-maps";
import { SCAN_PARS } from "@/lib/sect/surface-response";
import { CROWN_FINISH, CROWN_PARS } from "./reflect/rock-crown";
import { stoneGrain } from "./sandstone-grain";

const WEATHER = /* glsl */ `
      float stain = texture2D(uRockField, vec2(dot(p.xz, vec2(.12,-.083)), p.y*.014)).r;
      float crack = texture2D(uRockField, vec2(dot(p.xz, vec2(.046,.059)), dot(p, vec3(.015,.174,-.011)))).r;
      float relief = (stain - .5) * .84 + (crack - .5) * .94;
      float weather = smoothstep(.55,.88,stain-crack*.22);`;

// Low crosses a broad dipping joint with a finer fracture, at the scale
// of the near chips and flakes on High. Each of the two reads returns
// relative brightness and the measured slope across the joint.
const LOW_STONE = /* glsl */ `
      // Both projections dip into the horizontal shelves. Ease off a
      // field where its projected plane turns edge-on to the stone.
      vec2 bed = vec2(dot(p,vec3(.075,-.005,-.035)),dot(p,vec3(.012,-.081,.037)));
      vec2 dip = vec2(dot(p,vec3(-.128,.053,-.128)),dot(p,vec3(-.141,-.175,.068)));
      vec2 wall = texture2D(uRockField,bed).rg-.5;
      vec2 chip = texture2D(uRockField,dip).rg-.5;
      vec3 face = normalize(cross(dFdx(p),dFdy(p))+vec3(0.,1.e-10,0.));
      wall *= clamp(3.5*abs(dot(face,vec3(.406,.422,.811))),.14,1.);
      chip *= clamp(3.5*abs(dot(face,vec3(-.425,.604,.674))),.14,1.);
      vec3 key = mix(vec3(.36,.31,-.89),vec3(-.944,.122,.303),uKarstDay);
      vec3 slope = vec3(.905,-.06,-.422)*wall.g + vec3(-.679,.28,-.679)*chip.g;
      float rake = dot(slope,key-face*dot(face,key));
      float joint = dot(vec2(wall.r,chip.r),vec2(.62,.38));
      float weather = smoothstep(.13,.47,.43*face.y-1.18*joint);
      float relief = 3.18*wall.r + 2.91*chip.r + 2.63*rake +
        .21*face.y - .55 - .46*smoothstep(.06,.22,-joint);`;

/** The vertex bakes and the instanced spires share the scan and the night grade.
 * Only the latter need light computed on the fly. */
export function sandstone(
  mat: MeshBasicMaterial, detail: DetailUniforms | null, noise: Texture,
  day: { value: number }, sun?: Vector3,
  shadows?: ReturnType<typeof cragShadows>,
) {
  const patch = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  const summit = mat.name === "baked.craft.summit.rock";
  const crown = summit || mat.name === "baked.craft.library.rock";
  const grain = !detail && mat.name.startsWith("baked.craft.") &&
    !(typeof window!=="undefined" && /[?&]lowRock=0\b/.test(window.location?.search ?? ""));
  mat.customProgramCacheKey = () => key + (sun ? "|sandstone" : "|bedrock") + (detail ? "|scan" : "") +
    (shadows ? "|shadow" : "") + (crown ? "|crown" : "|strata4") + (grain ? "|grain" : "");
  // One directional calculation per vertex. These are sheared instances, so
  // use the cofactor columns of their basis to transport the normals.
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    if (sun) {
      shader.uniforms.uKarstSun = { value: sun };
      shader.vertexShader = "uniform vec3 uKarstSun;\nuniform float uKarstDay;\n" + shader.vertexShader.replace("#include <color_vertex>", /* glsl */ `
      #include <color_vertex>
      mat3 b = mat3(instanceMatrix);
      vec3 n = normalize(mat3(cross(b[1],b[2]), cross(b[2],b[0]), cross(b[0],b[1])) * normal);
      float lit = max(0., dot(n, uKarstSun)) * uKarstDay;
      vColor.rgb *= vec3(.34,.364,.403) * (1. + n.y * .73) + vec3(2.52,1.48,.645) * lit;
    `);
    }
    // No atlas under this stone. Low keeps only the two mip-filtered fields.
    shader.uniforms.uRockField = { value: grain ? stoneGrain() : noise };
    // Unlike the neighbouring rocks, these faces have no second, night bake.
    shader.uniforms.uKarstDay = day;
    if (crown) shader.uniforms.uUpperLamps = { value: summit };
    if (detail) {
      Object.assign(shader.uniforms, finishScan("stone"), cragUniforms(mat.name));
      if (shadows) Object.assign(shader.uniforms, shadows);
      shader.uniforms.uCliffScan = detail.tSectDetail;
      shader.uniforms.uScanMix = detail.uSectDetailOn;
      shader.uniforms.uStoneSun = detail.uSectSun;
    }
    shader.fragmentShader = `
      uniform sampler2D uRockField;
      uniform float uKarstDay;
      ${detail ? "#define KARST_SCAN" : ""}
      #ifdef KARST_SCAN
      ${shadows ? "#define CRAG_SHADOW" : ""}
      ${SCAN_PARS}
      ${CRAG_PARS}
      uniform sampler2D uCliffScan;
      uniform float uScanMix;
      uniform vec3 uStoneSun;
      ${STONE_RELIEF_GLSL}
      #endif
      ${crown ? CROWN_PARS : ""}
    ` + shader.fragmentShader.replace("#include <opaque_fragment>", /* glsl */ `
      vec3 p = vSectWorld;
      // Water descends across the dipping beds. Each field has its own
      // direction and period, so displacements stay coherent around corners.
      ${grain ? LOW_STONE : WEATHER}
      #ifdef KARST_SCAN
      vec3 dx = dFdx(p), dy = dFdy(p);
      vec3 facet = cross(dx, dy);
      float area = max(length(facet), 1e-12);
      facet /= area;
      float side = smoothstep(.19,.81,facet.x * facet.x / max(dot(facet.xz, facet.xz), 1e-12));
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
      // Signed slopes measured in the scanned wall's tangent plane.
      // Reorient each projection into the dipping beds and remove the
      // flat-wall response already present in the vertex bake.
      vec3 sx = textureGrad(tFinishScan, ua*1.13 + warp*.053, ga.xy*1.13, ga.zw*1.13).rgb - .5;
      vec3 sz = textureGrad(tFinishScan, ub*1.24 - warp*.048, gb.xy*1.24, gb.zw*1.24).rgb - .5;
      vec3 slope = mix(vec3(sx.g,sx.b,0.),vec3(0.,sz.b,-sz.g),side);
      vec3 l = normalize(mix(vec3(.36,.31,-.89),uStoneSun,uKarstDay));
      vec3 micro = normalize(facet + (slope-facet*dot(facet,slope))*2.35);
      float lightRatio = max(0.,dot(micro,l)) - max(0.,dot(facet,l));
      float chips = mix(sx.r,sz.r,side)*2.4 + lightRatio*1.58 + (micro.y-facet.y)*.67;
      // On a cliff below the flight, half a metre of stone can fill a
      // few pixels. Read the small-scale strata across an oblique second
      // projection. Hold the fine cracks in shade where the sun term drops.
      vec2 fracture = vec2(dot(p.xz, vec2(.096,-.084)), p.y*-.155 + .022*p.x);
      vec3 fine = textureGrad(tFinishScan, fracture + warp*.016,
        dFdx(fracture), dFdy(fracture)).rgb - .5;
      float chipMask = (1. - smoothstep(.14,.54,pixel)) * smoothstep(.14,.48,abs(dot(facet.xz,vec2(.66,.75))));
      chips += chipMask * (3.4*fine.x + .74*fine.z + .36*fine.y);
      ${crown && detail ? "crownLight(p,dx,dy,facet,l,warp,smoothstep(.52,.86,abs(facet.y)),bedLod,nearWeight,micro,stone,chips,grain);" : ""}
      relief += (grain*.73 + .37*facet.y - .19 + chips*uFinishScan) * uScanMix;
      // Water darkens the joints, with a little green on upward-facing ledges.
      weather *= mix(1., clamp(.6 + .93 * facet.y - stone.y, .21, 1.), uScanMix);
      // Damp flutes follow the steepest descent through many bedding
      // planes. On the shoulders the same runoff feeds small patches of
      // trees. Tie their boundaries to chips measured in the scan.
      vec2 fall = vec2(dot(p.xz, vec2(.034,-.026)) + p.y*.0018, p.y*.0044);
      float seep = textureGrad(uRockField, fall + warp*.009, dFdx(fall), dFdy(fall)).r;
      float seam = smoothstep(.54, .77, seep + .25*(stain-.5) - .23*stone.y);
      float growth = smoothstep(.56,.84,.68*seep+.32*stain+.32*micro.y-.17*stone.x+.13*chips);
      relief -= uScanMix * (.65*seam + .6*growth);
      weather = max(weather, growth*uScanMix);
      float ledge = smoothstep(.47,.81,.59*stain+.41*seep+.44*micro.y-.15*stone.x);

      float closeStone = uSplit * uScanMix * (1.-smoothstep(.18,.53,pixel));
      float legacyMoss = 1. - .86*closeStone;
      outgoingLight *= mix(vec3(1.), vec3(.42,.63,.23), ledge * uScanMix * legacyMoss);
      relief += closeStone * (.45*growth + .22*seam);
      weather *= legacyMoss;
      outgoingLight *= mix(vec3(1.), vec3(.81,.95,.82), growth*uScanMix);
      // Light breaking through in patches. The seven-degree sun projects
      // even a small gap across many metres of face. Use the same world
      // space ray for adjacent rocks, and preserve the cool upward fill.
      vec2 sunRay = p.xz - p.y*uStoneSun.xz/max(.04,uStoneSun.y);
      vec2 aperture = sunRay*.00142;
      float clear = textureGrad(uRockField, aperture, dFdx(aperture), dFdy(aperture)).r;
      float direct = smoothstep(.355,.69,clear) * smoothstep(-.04,.74,dot(micro,l));
      outgoingLight *= 1. + uKarstDay * uScanMix * direct * vec3(1.35,.51,.082);
      outgoingLight *= 1. + vec3(.16, .031, -.17) * stone.y * uScanMix;
      #endif
      outgoingLight *= exp2(clamp(relief,-2.28,1.32));
      outgoingLight *= mix(vec3(1.), vec3(.53,.71,.39), weather);
      outgoingLight *= mix(vec3(.119,.161,.213), vec3(1.), uKarstDay);
      #ifdef KARST_SCAN

      if (closeStone > .0) {
        // The cool alcoves receive light scattered back from the stair.
        vec3 slate = mix(outgoingLight, vec3(dot(outgoingLight,vec3(.24,.64,.12))),.24);
        vec3 returnLight = slate*vec3(1.23,1.12,1.09)+vec3(.005,.006,.007);
        #ifdef CRAG_SHADOW
        returnLight *= 1. - vec3(.71,.62,.44)*cragUmbra(p,facet);
        #endif
        outgoingLight = mix(outgoingLight,returnLight*cragLight(p,dx,dy,facet,l,warp,seep),closeStone);
      }
      // The sun bake already accounts for local occlusion. The moon rises
      // behind the perched eagle, grazing the rough summit and the talus.
      float night = (1.-uKarstDay) * smoothstep(226.,317.,p.y);
      float skyView = smoothstep(-.47,.52,micro.y+.31*relief);
      float moon = smoothstep(-.24,.78,dot(l,micro));
      // The formation's outer shoulders sit below the high moon band.
      // The top of each stone sees the evening sky between the pines.
      if (p.y>202. && p.y<231. && abs(p.z+1195.)<92.) {
        float rim = abs(length(p.xz-vec2(65.,-1195.))-72.);
        float view = (1.-smoothstep(7.,17.,rim))*smoothstep(202.,218.,p.y);
        outgoingLight += view*vec3(.031,.047,.061)*(.26+.74*skyView)
          * exp2(clamp(.57*relief+stone.g,-1.5,1.));
      }
      outgoingLight += night * vec3(.094,.132,.175) * (.15+.75*moon) *
        (.29+.71*skyView) * exp2(clamp(relief*.63,-.8,.8));
      #endif
      ${crown ? CROWN_FINISH : ""}
      #include <opaque_fragment>
    `);
  };
}
