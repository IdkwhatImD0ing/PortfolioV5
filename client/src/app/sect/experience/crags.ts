import { emptySunMap, finishScan } from "./finish-maps";

type Live = typeof import("./materials").SECT_LIVE;

// Bind the stop's existing orthographic sun map. No extra shadow pass.
export function cragShadows(live: Live) {
  return {
    tCragShadow: { get value() { return live.tSectLiveSunShadow.value ?? emptySunMap(); } },
    uCragShadow: live.uSectLiveSunShadowOn,
    uCragRamp: live.uSectLiveMix,
    uCragMatrix: live.uSectLiveSunShadowMatrix,
    uCragMap: live.uSectLiveSunShadowMap,
    uCragBias: live.uSectLiveSunShadowBias,
    uCragSun: live.uSectLiveSunDir,
  };
}

/** Share the bedrock program and the same two maps on the exposed cliffs. */
export function cragUniforms(name: string) {
  const approach = name === "baked.craft.gate.rock" || name === "baked.craft.mirror.rock" ||
    name === "baked.craft.formation.rock" || name === "baked.craft.arena.rock";
  const split = approach ? finishScan("split") : null;
  const lichen = approach ? finishScan("lichen") : null;
  return {
    tSplit: split?.tFinishScan ?? { value: null },
    tLichen: lichen?.tFinishScan ?? { value: null },
    uSplit: split?.uFinishScan ?? { value: 0 },
    uLichen: lichen?.uFinishScan ?? { value: 0 },
  };
}

export const CRAG_PARS = /* glsl */ `
  uniform sampler2D tSplit, tLichen;
  uniform float uSplit, uLichen;

  #ifdef CRAG_SHADOW
  uniform highp sampler2DShadow tCragShadow;
  uniform float uCragRamp, uCragShadow;
  uniform mat4 uCragMatrix;
  uniform vec4 uCragMap, uCragBias;
  uniform vec3 uCragSun;

  // A 4-point tent over the hardware-filtered comparisons. Let very oblique
  // facets keep their baked shadow. Fade off the crop as the stop changes.
  float cragUmbra(vec3 p, vec3 n) {
    float mixIn = uCragRamp * uCragShadow;
    if (mixIn <= .0) return 0.;
    vec3 ndc = (uCragMatrix * vec4(p+n*uCragBias.y,1.)).xyz;
    float border = max(abs(ndc.x),max(abs(ndc.y),abs(ndc.z)));
    if (border >= 1.) return 0.;
    float light = clamp(dot(n,uCragSun),0.,1.);
    float slope = min(sqrt(1.-light*light)/max(.01,light),uCragBias.w);
    vec3 uvz = ndc*.5+.5;
    uvz.z -= (uCragBias.x+slope*uCragMap.w*2.65) / uCragMap.y;
    vec3 offset = vec3(.94,.42,0.) * (uCragMap.w/uCragMap.x);
    float lit = textureGrad(tCragShadow,uvz+offset,vec2(0.),vec2(0.))
              + textureGrad(tCragShadow,uvz-offset,vec2(0.),vec2(0.));
    offset.xy = vec2(offset.y,-offset.x);
    lit += textureGrad(tCragShadow,uvz+offset,vec2(0.),vec2(0.))
         + textureGrad(tCragShadow,uvz-offset,vec2(0.),vec2(0.));
    return mixIn*(1.-smoothstep(.74,1.,border))*(.22+.78*smoothstep(.04,.48,light))*(1.-lit*.25);
  }
  #endif

  // Pass derivatives of the continuous projections, including across chart
  // boundaries. Splitting the joint plane and the lichen growth direction
  // avoids stamping the same pattern through the fault and its shoulders.
  vec3 cragFace(vec3 q, vec3 dx, vec3 dy, vec2 warp) {
    return textureGrad(tSplit, q.xy + warp, dx.xy, dy.xy).rgb - .5;
  }

  vec3 cragLight(vec3 p, vec3 dx, vec3 dy, vec3 n, vec3 l, vec2 warp, float seep) {
    vec3 w = n*n;
    w *= w;
    w /= max(.0001,w.x+w.y+w.z);
    // Sample each world-space plane independently, with dipping vertical
    // joints. No directional choice depends on the camera or a screen axis.
    mat3 bed = mat3(.061,.011,0., -.006,-.053,.004, 0.,.008,-.072);
    vec3 q = bed*p, gx = bed*dx, gy = bed*dy;
    vec3 front = cragFace(q, gx, gy, .019*warp);
    vec3 side = cragFace(q.zyx, gx.zyx, gy.zyx, .019*warp.yx);
    vec3 top = cragFace(q.xzy, gx.xzy, gy.xzy, .019*warp);
    float cell = dot(w, vec3(side.g,top.g,front.g));
    // Project the measured slopes onto the same tangent plane before
    // blending. The vertex colours already contain large scale occlusion.
    vec3 slope = w.z*vec3(front.r,front.b,0.) + w.x*vec3(0.,side.b,-side.r)
      + w.y*vec3(top.r,0.,top.b);
    vec3 normal = normalize(n + 3.15*(slope-n*dot(n,slope)));
    float sun = max(0., dot(normal,l)) - max(0., dot(n,l));
    float shade = 3.9*cell + 2.23*sun + .96*(normal.y-n.y);

    // One oblique projection follows the runoff over the rim. Weight its
    // colour by exposure to the sky and how much water the stone traps.
    mat3x2 bank = mat3x2(.133,.021, .025,-.157, -.097,.078);
    vec3 fleck = textureGrad(tLichen, bank*p+.018*warp, bank*dx, bank*dy).rgb;
    float damp = smoothstep(.26,.92,.45*normal.y+.52*seep+.29*warp.x-.53*cell+.21);
    float moss = smoothstep(.49,.88,fleck.r + .43*damp - .22) * damp * uLichen;
    shade += uLichen * (2.66*(fleck.g-.5) + .76*(fleck.b-.92));
    vec3 mineral = mix(vec3(.85,.90,.99), vec3(1.14,1.03,.89),
      smoothstep(-.16,.12,cell-.074*warp.x));
    return mineral * mix(vec3(1.),vec3(.44,.69,.29),moss)
      * exp2(clamp(shade,-2.93,1.76));
  }
`;
