import { SUMMIT_LAMPS } from "./summit-lamps";

/** The broad shelves at the Library and Summit have almost horizontal
 * tops. A vertical-only projection stretches fine cracks to the full
 * depth of the shelf. Use the two existing scans on the exposed plane,
 * including their measured slopes and the shadow under each chip. */
export const CROWN_PARS = /* glsl */ `
uniform bool uUpperLamps;
${SUMMIT_LAMPS}
#ifdef KARST_SCAN
void crownLight(
  vec3 p, vec3 dx, vec3 dy, vec3 facet, vec3 l, vec2 warp, float flatness, float bedLod, float nearWeight,
  inout vec3 micro, inout vec3 stone, inout float chips, inout float grain
) {
  if (flatness<=.001) return;
  mat3x2 chart = mat3x2(.938,.347, .057,-.064, -.347,.938);
  vec2 q = chart*p, gx = chart*dx, gy = chart*dy;
  vec2 sun = chart*(l - facet*dot(facet,l));
  vec3 top = sectStonePair(uCliffScan,q/vec2(26.,32.) + warp*.047,sun,bedLod);
  vec2 scale = vec2(.084,.068);
  vec2 flakes = textureGrad(uCliffScan,q*scale-warp*.063,gx*scale,gy*scale).rb-.5;
  float fleck = dot(top.xy,vec2(1.79,2.34))+1.23*sectStoneCut(top);
  fleck += nearWeight*dot(flakes,vec2(4.27,3.86));
  vec3 wall = textureGrad(tFinishScan,q*.124+warp*.027,gx*.124,gy*.124).rgb-.5;
  vec3 slope = transpose(chart)*wall.gb;
  vec3 n = normalize(facet + 2.65*(slope-facet*dot(facet,slope)));
  float light = max(0.,dot(n,l))-max(0.,dot(facet,l));
  float rough = wall.r*3.26 + light*2.18 + (n.y-facet.y)*.65;
  micro = normalize(mix(micro,n,flatness));
  stone = mix(stone,top,flatness);
  grain = mix(grain,fleck,flatness);
  chips = mix(chips,rough,flatness);
}
#endif
`;

export const CROWN_FINISH = /* glsl */ `
  {
    vec3 p = vSectWorld;
    vec3 f = normalize(cross(dFdx(p),dFdy(p))+vec3(0.,1.e-10,0.));
    float nearTop = smoothstep(-13.,-2.,p.y-(uUpperLamps ? 320. : 165.));
    // Scattered light from the surrounding stone cools the saturated
    // green over the highest shoulders. Preserve the darker crevices.
    float flatness = smoothstep(.26,.86,abs(f.y))*nearTop;
    float openSky = .4+.6*max(f.y,0.);
    #ifdef KARST_SCAN
      f = micro;
      float grit = exp2(clamp(relief*.81,-1.4,.86));
    #else
      vec2 plane = p.xz*vec2(.18,.26)+vec2(.071,-.028)*p.y;
      float grit = .43+1.11*texture2D(uRockField,plane).r;
    #endif
    float value = dot(outgoingLight,vec3(.25,.65,.10));
    vec3 mineral = vec3(.96,.97,.93)*value;
    mineral += vec3(.023,.027,.029)*openSky*grit;
    outgoingLight = mix(outgoingLight,mineral,flatness*.69);
    if (uUpperLamps) outgoingLight += vec3(.172,.159,.147)*grit*summitLamps(p,f);
  }
`;
