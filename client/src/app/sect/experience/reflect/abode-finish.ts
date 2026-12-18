import { DoubleSide, MeshBasicMaterial, type IUniform } from "three";
import { cragUniforms } from "../crags";
import { patchMaterial, SECT_PULL } from "../materials";

const varying = /* glsl */ `
varying vec2 vFinish;
`;

const shader = /* glsl */ `
uniform float uAbodeDay;
#ifdef ABODE_DETAIL
  uniform sampler2D tSplit, tLichen;
  uniform float uSplit, uLichen;
#endif

vec3 pedestalAxes(vec3 p) {
  vec2 d = vec2(.75939988,.65062418);
  return vec3(dot(p.xz,d), p.y, dot(p.xz,vec2(-d.y,d.x)));
}

float lantern(vec3 toLight, vec3 n) {
  float d2 = dot(toLight,toLight)+.69;
  float front = max(0.,dot(n,toLight)*inversesqrt(d2));
  return (.23+.77*front)/d2;
}

vec3 abodeFinish(vec3 pigment) {
  vec3 p = pedestalAxes(vSectWorld-vec3(214.082,250.005,-1346.046));
  vec3 V = normalize(pedestalAxes(cameraPosition-vSectWorld));
  vec3 dx = dFdx(p), dy = dFdy(p);
  vec3 n = normalize(cross(dx,dy)+vec3(0.,1.e-9,0.));
  if (dot(n,V)<0.) n=-n;
  vec3 weight = n*n;
  // Work in metres. Mix the sloping edge into the side and top charts
  // to keep the stone's chips rolling around each arris.
  mat3x2 proj = mat3x2(weight.z+weight.y,0., 0.,weight.z+weight.x, weight.x,weight.y);
  vec2 uv = proj*p, gx = proj*dx, gy = proj*dy;
  vec2 detail = vec2(textureGrad(tWetNoise,uv*.89,gx*.89,gy*.89).r,
                     textureGrad(tWetNoise,uv*.139,gx*.139,gy*.139).r);
  float coarse = detail.y-.5;
  vec3 face = vec3(.05*(detail.x-.5),.31*coarse,0.);
  float growth = detail.y;
  #ifdef ABODE_DETAIL
    vec2 scale = vec2(.32,.47);
    vec3 slopes = textureGrad(tSplit,uv*scale+.049*detail,gx*scale,gy*scale).rgb-.5;
    vec3 film = textureGrad(tLichen,uv*.26+.18,gx*.26,gy*.26).rgb;
    face += slopes*uSplit;
    growth += (film.r-.48)*uLichen;
  #endif
  float wet = 1.-smoothstep(.05,1.23,p.y+coarse*.48);
  float growthMask = smoothstep(.38,.96,growth+.12*n.y+.24*wet-.34*face.g);
  float stone = 1.-step(.23,vFinish.x);
  float timber = 1.-stone-step(.60,vFinish.x);
  float metal = step(.60,vFinish.x);
  float brass = smoothstep(.73,.8,vFinish.x);
  float age = smoothstep(.08,.21,vFinish.x);
  vec2 grainUV = vec2(p.x*.45+p.z*.21,p.y*4.);
  if (abs(n.y)>.7) grainUV=vec2(p.x*4.,p.z*.36);
  float grain = texture2D(tWetNoise,grainUV+.043*detail).r;
  float value = exp2(clamp(face.g*mix(2.54,1.27,age)+.69*coarse+.28*(detail.x-.5),-1.1,.66));
  vec3 rock = mix(vec3(.84,.88,.99),vec3(1.13,1.07,.95),detail.y)*value;
  rock = mix(rock,rock*vec3(.54,.69,.31),growthMask*(.57+.32*wet));
  vec3 fray = mix(vec3(.68,.57,.53), vec3(1.38,1.26,1.14),grain);
  vec3 wood = fray*(.69+.53*detail.x+.46*coarse);
  vec3 oxide = mix(vec3(.62,1.06,.88),vec3(1.1,.94,.79),smoothstep(.16,.81,detail.x+.44*coarse));
  pigment *= rock*stone + wood*timber + oxide*metal;
  pigment *= 1.-wet*.44;
  vec3 dent = transpose(proj)*face.rb;
  n = normalize(n + (dent - n*dot(n,dent)) * (.46+stone*(1.19-.77*age)));
  vec3 L = normalize(vec3(-.85,.66,.37));
  vec3 R = reflect(-V,n);
  float key = max(dot(n,L),0.);
  float apron = smoothstep(5.47,6.28,p.y) + (1.-smoothstep(5.47,6.28,p.y))*smoothstep(6.88,10.94,p.z);
  float open = (.51+.49*apron)*vFinish.y * smoothstep(-.29,.52,p.y);
  vec3 sky = vec3(.275,.334,.439)*(.69+.31*max(n.y,0.));
  sky += vec3(.39,.436,.543)*key;
  sky *= (.45+.61*open)*(1.+.54*uAbodeDay);
  float top = smoothstep(5.1,6.06,p.y);
  float bottom = lantern(vec3(-25.7,1.70,22.14)-p,n)+lantern(vec3(-20.1,1.70,22.14)-p,n);
  float entrance = lantern(vec3(-28.29,7.31,2.65)-p,n)+lantern(vec3(-17.49,7.31,2.65)-p,n);
  float pavilion = lantern(vec3(-6.93,9.32,9.22)-p,n)+lantern(vec3(-14.45,9.32,9.22)-p,n);
  float door = lantern(vec3(-22.89,8.3,2.11)-p,n);
  float music = lantern(vec3(-13.37,1.704,11.93)-p,n);
  float warm = 5.8*music*(1.-top)+9.1*bottom + top*(5.7*entrance+17.4*door) + 9.2*pavilion*(.23+.77*apron);
  // The well-lit screens in the passage face one another. Keep their
  // warm light on the inside of the stone opening, with a narrow glow
  // on the reveal and a brighter patch on the polished sill.
  if (p.z<2.07 && p.x< -17.94 && p.y>5.79) {
    vec3 q = p-vec3(-22.89,8.995,0.);
    float tunnel = 1.-smoothstep(2.89,3.341,length(q.xy));
    float depthShade = 1.-smoothstep(1.05,2.01,q.z);
    float spill = 1.-smoothstep(2.9,4.3,length(q.xy));
    vec3 nearest = vec3(2.016*sign(q.x),clamp(q.y,-1.1,1.1),q.z> -2.56 ? -.96 : -4.19);
    vec3 direction = nearest-q;
    float wash = 6.1*lantern(direction,n) + 3.9*lantern(vec3(0.,-.493,-4.92)-q,n);
    warm *= (1.-.84*depthShade*tunnel);
    warm += (.38+.62*depthShade)*spill*wash;
    sky *= (1.-.89*depthShade*tunnel);
  }
  vec3 amber = vec3(1.,.457,.146)*warm;
  vec3 lit = pigment*(sky+amber)*(.73+.27*vFinish.y);
  float fresnel = pow(1.-clamp(dot(n,V),0.,1.),4.);
  float f = (.009+wet*.024+metal*.17) + fresnel*(.033+metal*.21+.09*timber);
  float polished = pow(max(0.,dot(R,L)),12.+26.*metal);
  lit += (sky*(.26+.74*max(R.y,0.)+polished) + amber*.21)*f;
  lit += brass*pigment*warm*.39;
  // Filter cuts in the cedar at sub-pixel angles. Use the support
  // footprints for contact darkening underneath the gallery roof.
  float board = (p.x+29.29)*(49./23.31);
  float width = max(.048,fwidth(board));
  if (abs(p.y-6.022)<.024 && p.z<9.26 && timber>.5) {
    float seam = 1.-smoothstep(0.,width,abs(fract(board+.5)-.5));
    vec2 pavilionFoot = abs(p.xz-vec2(-10.69,5.46));
    float shade = 1.-smoothstep(2.,3.7,length(pavilionFoot));
    float base = 1.-smoothstep(.133,.694,length(pavilionFoot-vec2(1.84)));
    float railing = smoothstep(8.61,9.06,p.z);
    float ring = 1.-smoothstep(.09,.81,length(vec2(abs(p.x+22.89)-2.38,p.z-1.7)));
    lit *= (1.-.037*seam/width)*(1.-.34*shade)*(1.-.59*max(base,ring))*(1.-.46*railing);
  }
  if (p.y<.136 && p.z>10.7) {
    float seat = min(distance(p.xz,vec2(-16.95,16.08)),distance(p.xz,vec2(-14.39,15.60)));
    vec2 table = abs(mat2(.821,.570,-.570,.821)*(p.xz-vec2(-15.095,14.02)));
    vec2 foot = max(vec2(0.),abs(table-vec2(1.082,0.))-vec2(.31,.687));
    float leg = 1.-smoothstep(.012,.42,length(foot));
    float drum = 1.-smoothstep(.601,.969,seat);
    lit *= (1.-.67*max(leg,drum))*(.55+.45*smoothstep(.49,2.17,length(table)));
  }
  if (vFinish.x>.93) lit = pigment*vec3(1.72,.87,.39)*(.81+.36*detail.x);
  return max(lit,vec3(0.));
}
`;

export function abodeMaterial(low: boolean, highlight?: IUniform<number>) {
  const mat = new MeshBasicMaterial({
    name: "sect.abode.craft", vertexColors: true, side: DoubleSide, toneMapped: false,
  });
  patchMaterial(mat, { lit: false, exposure: 1, highlight });
  const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "|abode-craft" + (low ? "|low" : "");
  mat.onBeforeCompile = (program, renderer) => {
    compile.call(mat, program, renderer);
    program.uniforms.uAbodeDay = SECT_PULL.uSectPullAmount;
    if (!low) Object.assign(program.uniforms, cragUniforms("baked.craft.mirror.rock"));
    program.vertexShader = varying + "attribute vec2 garden;\n" + program.vertexShader.replace(
      "#include <project_vertex>", "vFinish = garden;\n#include <project_vertex>",
    );
    program.fragmentShader = program.fragmentShader
      .replace("void main() {", (low ? "" : "#define ABODE_DETAIL\n") + varying + shader + "\nvoid main() {")
      .replace("vec3 sectGraded = sectGrade( sectTexel );", "vec3 sectGraded = sectGrade(abodeFinish(sectTexel*1.5));")
      .replace("sectWetRock( diffuseColor.rgb, vSectWorld )", "diffuseColor.rgb");
  };
  return mat;
}
