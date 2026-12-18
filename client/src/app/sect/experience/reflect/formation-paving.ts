import type { Material, Mesh, Object3D } from "three";

/**
 * Bluestone flags between the polished chant and the circular balustrade.
 * Work in the original plane. Do not put a second face over the calligraphy,
 * the central walk or the eight pickable array eyes.
 */
const flags = /* glsl */ `
varying vec3 dialWorld;
float flagHash(vec2 id) {
  vec3 q = fract(id.xyx*vec3(.1031,.1030,.0973));
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float incised(float d,float w,float px) {
  return min(1.,2.*w/px)*clamp((w-abs(d))/px+.5,0.,1.);
}
vec3 flagstone(vec3 baked) {
  vec2 q = dialWorld.xz-vec2(65.,-1195.);
  float r = length(q);
  float px = max(.022,.58*length(fwidth(q)));
  vec2 radial=q/max(r,.01);
  float stride = max(.021,abs(dot(dFdx(q),radial))+abs(dot(dFdy(q),radial)));
  float across = max(.021,abs(dot(dFdx(q),vec2(-radial.y,radial.x)))+abs(dot(dFdy(q),vec2(-radial.y,radial.x))));
  // Glancing light on the ordered rings. A worn trough follows each
  // circular route and spreads at the four broad crossing points.
  if (abs(dialWorld.y-220.)>.008 || r<23.49 || r>45.984) return baked;
  float a = atan(q.y,q.x+.00001);
  float row = floor((r-23.5)/1.5);
  float n = 72.+8.*floor((row+1.)*.5);
  float arc = a*.159154943*n+.5*mod(row,2.);
  float u = fract(arc)-.5;
  float v = fract((r-23.5)/1.5)-.5;
  vec2 stoneId=vec2(mod(floor(arc),n),row);
  float scatter = flagHash(stoneId)-.5;
  float lengthM = 6.2831853*r/n;
  float acrossEdge=(.5-abs(u))*lengthM;
  float radialEdge=(.5-abs(v))*1.5;
  float fault = sin(1.43*q.x+.58*q.y)*cos(1.14*q.y-.26*q.x);
  float grain = sin(dot(q,vec2(7.1,-6.7))+1.36*fault)*cos(3.62*q.y+1.77*q.x);
  grain *= 1.-smoothstep(.19,.62,px);
  float wear=.012*fault+.009*grain;
  float head=incised(acrossEdge,.042+wear,across);
  float bed=incised(radialEdge,.054-wear,stride);
  float joint = head+bed-head*bed;
  // Only one arris throws a bright sliver back to the setting sun.
  vec2 edge=acrossEdge<radialEdge?sign(u)*vec2(-radial.y,radial.x):sign(v)*radial;
  float bevel=incised(min(radialEdge,acrossEdge)-.079,.033,acrossEdge<radialEdge?across:stride);
  float sunset=.27+.73*dot(edge,vec2(-.95106,.30902));
  float sec = mod(a-.51051+.392699,.785398)-.392699;
  vec2 station = vec2(r*cos(sec)-29.,r*sin(sec));
  float d = length(station);
  float foot = 1.-smoothstep(2.9,4.25,d);
  float lane = exp(-.49*abs(r-35.8))+.56*exp(-.67*abs(r-42.6));
  float fade = 1.-smoothstep(.36,1.6,px);
  float chip = .52+scatter+.48*fault+.19*grain;
  float fillet = incised(r-32.78,.045,px)+incised(r-32.95,.022,px)
             +incised(r-44.51,.042,px)+incised(r-44.76,.024,px);
  // Blue limestone, punctuated by three courses of dressed, paler
  // stone. Use the directional shadow already on this exact polygon.
  float clear = smoothstep(.0,.004,abs(row-6.))*smoothstep(.0,.004,abs(row-13.));
  float band = (1.-clear)+.64*(1.-step(.5,row));
  float cut=flagHash(vec2(floor(row/3.),floor(mod(a-.11781,6.2831853)*1.27323954)));
  vec3 stone = baked * mix(vec3(.655,.861,1.16),vec3(.879,.979,1.103),cut);
  // Bronze expansion strips at the foot of each instrument.
  fillet += incised(d-3.48,.068,px);
  vec3 eye = normalize(cameraPosition-dialWorld);
  float grazing = pow(clamp(1.-eye.y,0.,1.),4.);
  float warm = .48+.38*scatter+.13*grain;
  stone *= exp2(scatter*.91 + .052*fault+.12*grain+.154*lane+.43*band+.24*cut);
  stone += vec3(.023,.039,.064)*grazing*(.69+.63*lane+.19*fault);
  #ifndef SHORT_DIAL
    // The nearest pillar screens the reflected sky in the slate. The
    // shadow grows diffuse between runs of foot-polished stone.
    vec3 reflected=reflect(-eye,vec3(0.,1.,0.));
    vec2 stepEye=reflected.xz/max(.04,reflected.y);
    vec2 post=q-29.*vec2(cos(a-sec),sin(a-sec));
    float h=clamp(-dot(post,stepEye)/max(dot(stepEye,stepEye),.01),0.,9.66);
    float spread=1.17+.39*h;
    float plinth=exp(-dot(post+h*stepEye,post+h*stepEye)/(spread*spread));
    float sheenPattern=smoothstep(-.71,.8,sin(q.x*.35+q.y*.17)+cos(q.y*.37-.19*q.x)+.45*fault);
    float gloss=(.28+.38*lane+.34*sheenPattern+.18*scatter)*(.23+.77*grazing);
    vec3 skyLight=mix(vec3(.021,.038,.061),vec3(.11,.101,.092),.61+.39*reflected.y);
    stone+=skyLight*gloss*(1.-.82*plinth);
    stone*=1.-.21*plinth;
  #endif
  stone *= 1.-.82*joint+.53*bevel*sunset*(.86+.39*chip);
  vec3 bronze = mix(vec3(.23,.165,.077),vec3(.089,.126,.104),warm);
  stone = mix(stone,bronze*clamp(7.*baked.g,.22,1.57)*(.85+.44*chip),min(1.,fillet));
  stone *= 1.-.64*foot;
  // Lanterns at r=24.6, just inside the array eyes.
  vec2 lamp = station+vec2(4.4,0.);
  stone += vec3(.24,.071,.009)*exp(-.45*length(lamp))*(1.-.65*joint);
  return mix(baked,stone,fade);
}`;

export function dressFormation(root: Object3D, low=false) {
  const q=new URLSearchParams(typeof window==="undefined"?"":window.location.search);
  if (q.get("dial")==="0"||q.get("courses")==="0") return;
  const receivers = new Set<Material>();
  root.traverse(o => {
    const m = o as Mesh;
    if (!m.isMesh || Array.isArray(m.material) || m.material.name !== "baked.formation_A0") return;
    receivers.add(m.material);
  });
  for (const mat of receivers) {
    const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey;
    mat.customProgramCacheKey = () => key.call(mat)+(low?"|small-course":"|long-course");
    mat.onBeforeCompile = (shader, renderer) => {
      compile.call(mat,shader,renderer);
      shader.vertexShader = "varying vec3 dialWorld;\n"+shader.vertexShader.replace(
        "#include <project_vertex>",
        "#include <project_vertex>\ndialWorld=(modelMatrix*vec4(transformed,1.)).xyz;",
      );
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", (low?"#define SHORT_DIAL\n":"")+flags+"\nvoid main() {")
        .replace("#include <opaque_fragment>", "outgoingLight=flagstone(outgoingLight);\n#include <opaque_fragment>");
    };
  }
}
