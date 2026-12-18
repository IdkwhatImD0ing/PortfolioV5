import type { MeshBasicMaterial } from "three";
import { liveParsGlsl } from "@/lib/sect/live";
import { SCAN_PARS, STONE_PARS } from "@/lib/sect/surface-response";
import { finishScan } from "./finish-maps";
import { gateBounceUniforms } from "./gate-radiance";
import { liveReceiverUniforms } from "./materials";

// Separate receivers for the in-place coping and projecting drum stones.
// The courses sit above the cut stone in the original gate lightmap.
// They have no UV set. Read the Cycles vertex field in open-air units.
const field = "varying vec3 vBaseSky; varying vec3 vBaseBounce;\n";
const vertex = /* glsl */ `
  vBaseSky = vec3(.0);
  vBaseBounce = vec3(.0);
  if (uPlinth>.0 && gl_VertexID<13632) {
    ivec2 p = ivec2(gl_VertexID%256,gl_VertexID/256);
    vec3 sky = texelFetch(tPlinth,p,0).rgb;
    vec3 bounce = texelFetch(tPlinth,p+ivec2(0,54),0).rgb;
    vBaseSky = sky*sky*.64;
    vBaseBounce = bounce*bounce*1.78;
  }
`;

const light = /* glsl */ `
uniform float uGateTransport, uGateBounce, uPlinth;
vec3 gatePlinth(vec3 c, vec3 p, vec3 tint) {
  vec3 dx=dFdx(p), dy=dFdy(p);
  vec3 face=cross(dx,dy);
  face/=max(length(face),1.e-9);
  vec2 q=gateFoot(p);
  float h=p.y-40.;
  float r=length(vec2(abs(q.y)-.988,h-1.734));
  vec2 surface=vec2(p.x+p.z*.72,h-p.z*.26);
  vec3 stain=(texture2D(tFinishScan,surface*.228).rgb-.5)*uFinishScan;
  vec3 rain=(texture2D(tFinishScan,vec2(p.z-.61*p.x,h)*vec2(.91,.15)).rgb-.5)*uFinishScan;
  vec3 chips=(texture2D(tFinishScan,vec2(p.x+p.z*.33,h+.65*p.z)*.91).rgb-.5)*uFinishScan;
  if (abs(q.y)>2.41 || h<-.02 || abs(q.x)>1.18) return c;
  float grain=.59*stain.r+.43*rain.r+.61*chips.r;
  float splash=1.-smoothstep(.11,.64,h+grain*.78);
  float patina=smoothstep(.021,.274,stain.g+.43*chips.b+rain.r*.19+.084*splash);
  vec3 pigment=vec3(.273,.249,.215)+.503*tint;
  pigment *= mix(vec3(.988,1.,1.042),vec3(.75,.764,.687),patina);
  pigment *= exp2(1.06*grain-.216*splash);
  vec3 bumped=normalize(face+.17*chips+.079*stain);
  float ramp = uGateTransport*uPlinth*uSectLiveMix*
    (1.-smoothstep(uSectLiveBlend.x,uSectLiveBlend.y,length(p.xz-uSectLiveCentre.xz)));
  if (r<.814 && abs(q.x)<.40 && abs(q.y)>.858) {
    pigment = gateDrum(pigment,p,face,q,dx,dy,grain*.55);
    c = gateDrum(c,p,face,q,dx,dy,grain*.55);
  }
  if (ramp<=.0) return gateSocket(c,q,h,face.y,uGateBounce);
  float sun = sectLiveSunShadow(p,face).x;
  float key = sectLiveShadow(p,face).x;
  vec3 direct = sun*uSectLiveSunE*max(.0,dot(uSectLiveSunDir,bumped))
              + key*uSectLiveKeyE*max(.0,dot(uSectLiveKeyDir,bumped));
  vec3 sky = (vBaseSky+uGateBounce*vBaseBounce)*(.287*uSectLiveAmbient);
  vec3 value = pigment*(direct*.318309886 + sky);
  vec3 view = normalize(cameraPosition-p);
  value += min(value*.3,sectLiveGgx(bumped,view,uSectLiveSunDir,.69,vec3(.032))*sun*uSectLiveSunE);
  vec3 stone = mix(c,sectGrade(sectLivePost(value)),ramp);
  return gateSocket(stone,q,h,face.y,uGateBounce);
}
`;

/** Decorate only the gate workshop. Weathered vertex colour remains
 * underneath and is also the fallback when the gate stops being live. */
export function gatePlinthLight(mat: MeshBasicMaterial) {
  const patch = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "|plinth";
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    const scan = finishScan("plinth");
    const drum = finishScan("drum");
    const { uGateTransport, uGateBounce } = gateBounceUniforms();
    Object.assign(shader.uniforms, liveReceiverUniforms(), finishScan("stone"), {
      uGateTransport, uGateBounce,
      tPlinth: scan.tFinishScan, uPlinth: scan.uFinishScan,
      tDrum: drum.tFinishScan, uDrum: drum.uFinishScan,
    });
    shader.vertexShader = field + "uniform sampler2D tPlinth; uniform float uPlinth;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + vertex);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", field + liveParsGlsl() + SCAN_PARS + STONE_PARS + light + "\nvoid main() {")
      .replace("#include <opaque_fragment>", "outgoingLight = gatePlinth(outgoingLight,vSectWorld,vColor.rgb);\n#include <opaque_fragment>");
  };
}
