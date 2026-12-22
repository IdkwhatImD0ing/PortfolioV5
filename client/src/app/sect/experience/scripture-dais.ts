import type { MeshBasicMaterial } from "three";
import { centre, yaw } from "./scripture-plan";

const c = Math.cos(yaw), s = Math.sin(yaw);

// On the carved pedestal the cap, the recessed waist and the foot
// project by different amounts. The original baked chart has little
// contrast in this area. Follow its actual mouldings and relief.
const limestone = /* glsl */ `
  vec3 daisStone(vec3 base, vec3 p) {
    vec3 q = p-vec3(${centre.x},${centre.y},${centre.z});
    q.xz = mat2(${c},${s},${-s},${c})*q.xz;
    vec2 a = abs(q.xz);
    float diagonal = (a.x+a.y)*.70710678;
    float radius = max(diagonal,max(a.x,a.y));
    float along = diagonal==radius ? abs(a.x-a.y)*.70710678:min(a.x,a.y);
    float h = q.y;
    float foot = 1.-smoothstep(-1.62,-1.22,h);
    float waist = smoothstep(-1.146,-.996,h)*(1.-smoothstep(-.62,-.442,h));
    float coping = smoothstep(-.125,-.041,h);

    // Stagger the stone joints in the three courses. Measure the
    // part of a pixel covered by the recess, so distant joints fade.
    float dx = max(.001,fwidth(along));
    float dy = max(.001,fwidth(h));
    float offset = .5*(step(-1.005,h)-step(-.62,h));
    float block = along/1.135+offset;
    vec2 seam = vec2(1.135*abs(fract(block+.5)-.5),
      min(min(abs(h+1.424),abs(h+1.005)),abs(h+.621)));
    vec2 pixel = vec2(dx,dy);
    vec2 part = min(seam+.5*pixel,vec2(.012))-max(seam-.5*pixel,vec2(-.012));
    vec2 dark = max(vec2(.0),part/pixel);
    float joint = max(dark.x,dark.y);
    float grime = 1.-smoothstep(.003,.048,min(seam.x,seam.y));

    vec2 uv = vec2(q.x+.716*q.z,h+.08*q.z);
    float streak = texture2D(tWetNoise,uv*vec2(.693,.154)).r-.5;
    float grain = texture2D(tWetNoise,uv*vec2(2.31,1.81)).r-.5;
    float course = step(-1.424,h)+step(-1.005,h)+step(-.62,h);
    float tone = fract(dot(vec2(floor(block+.5),course),vec2(.75488,.56984)))-.5;
    float depth = 1.-smoothstep(.0,.17,abs(h+.603));
    float raised = smoothstep(8.112,8.151,radius)*waist;
    float scale = 1.+.47*grain+.29*streak+.131*tone;
    scale *= 1.-.45*joint-.117*grime;
    scale *= 1.-.356*depth-.26*waist+.391*raised;
    vec3 tint = mix(vec3(.601,.674,.735),vec3(.323,.396,.425),foot);
    tint = mix(tint,vec3(.931,.948,.938),coping);
    float finish = step(7.99,radius)*step(radius,8.279)*step(h,.008);
    // Preserve the original carved stair and balustrades in front.
    finish *= 1.-step(7.94,q.z)*step(a.x,2.21);
    return mix(base,base*tint*scale,finish);
  }
`;

/** The hotspot owns this material. Its original live and pointer
 * uniforms stay connected. Reuse the resident weather noise sample. */
export function dressDais(mat: MeshBasicMaterial) {
  const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.customProgramCacheKey = ()=>key.call(mat)+"|scripture-dais";
  mat.onBeforeCompile = (shader,renderer)=>{
    compile.call(mat,shader,renderer);
    if (!shader.uniforms.tWetNoise) return;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",limestone+"\nvoid main() {")
      .replace("#include <opaque_fragment>",
        "outgoingLight = daisStone(outgoingLight,vSectWorld);\n#include <opaque_fragment>");
  };
}
