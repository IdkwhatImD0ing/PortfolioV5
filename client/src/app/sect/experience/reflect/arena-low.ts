import type { Mesh, MeshBasicMaterial, Object3D } from "three";
import { ARENA_SOCKETS } from "@/lib/sect/arena-inlay";
import { ARENA_HANGS } from "@/lib/sect/idle";
import { getNoiseTexture } from "../materials";
import { bay, cut, grey, RAD, slab, slate } from "./arena-stonework";
import type { GardenMesh } from "./garden-mesh";

/** On the light tier retain the soft cast shadows in the stone atlas.
 * The broad paving is one material, separate from the seat plaques,
 * inscriptions and trigrams. Shade its joints without adding a floor. */
const joint = /* glsl */ `
float courtGroove(float d,float px) {
  return clamp(.5+(.014-d)/max(.001,px),0.,1.)*min(1.,.028/max(.001,px));
}
float course(float angle,float radius,float w,float first,float last,float count,float stagger,float grain) {
  float theta=angle*.159154943+.5;
  float u=theta*count+stagger;
  float turn=(.5-abs(fract(u)-.5))*6.2831853*radius/count;
  float gap=min(turn,min(radius-first,last-radius));
  float block=fract(52.982*fract(.06711*mod(floor(u),count)+.00584*first));
  float rim=1.-min(1.,gap*8.);
  return clamp(.925+.253*(block-.5)+.47*grain-.124*rim-.59*courtGroove(gap,w),.16,1.4);
}
`;

const paving = joint + /* glsl */ `
uniform sampler2D tArenaNoise;
varying vec2 vArenaFloor;
vec3 stoneLaying(vec3 light) {
  vec2 p=vArenaFloor;
  float r=length(p);
  float w=.727*length(fwidth(p));
  float grain=texture2D(tArenaNoise,p*.21).r-.5;
  grain+=.56*(texture2D(tArenaNoise,p*1.4).r-.5);
  // The chain bridge lands on an 8 × 12 m slab. Retain its baked
  // gate shadows beneath the transverse courses and darker margin.
  vec2 deck=vec2(p.x-p.y,p.x+p.y)*.70710678;
  if (deck.y>35.62 && deck.y<45.01 && abs(deck.x)<6.01) {
    vec2 size=vec2(1.5,.8);
    vec2 block=(deck-vec2(.0,37.))/size;
    block.x+=.5*mod(floor(block.y),2.);
    vec2 edge=(.5-abs(fract(block)-.5))*size;
    float d=min(edge.x,edge.y);
    float key=fract(52.982*fract(dot(floor(block),vec2(.06711,.00584))));
    float shade=.741+.231*key+.42*grain-.57*courtGroove(d,w);
    shade*=.71+.29*smoothstep(.0,.18,d);
    return light*vec3(.77,.829,.889)*max(.12,shade);
  }
  if (r<13.78 || r>30.01 || (r>26.42 && r<27.78)) return light;
  // Eleven staggered courses, with narrow binding courses around
  // the script and the centre of the practice court.
  float pitch=11.71/11.;
  float i=clamp(floor((r-14.29)/pitch),0.,10.);
  float a=14.29+i*pitch, b=a+pitch, n=64.+8.*floor(i/3.);
  float phase=.5*mod(i,2.);
  float shade=1.;
  if (r<14.29) { a=13.8; b=14.29; phase=.5; shade=.65; }
  if (r>26.) { a=26.; b=26.4; n=96.; phase=.0; shade=.65; }
  if (r>27.77) { a=27.8; b=28.19; shade=.74; }
  if (r>28.19) { a=28.19; b=29.47; phase=.5; shade=.94; }
  if (r>29.47) { a=29.47; b=30.; n=112.; phase=.0; shade=.57; }
  return light*vec3(.52,.582,.683)*(shade*course(atan(p.y,p.x+.00001),r,w,a,b,n,phase,grain));
}
`;

export function lowPaving(root: Object3D) {
  const floor = root.getObjectByName("arenabakedA0detailpavingc0") as Mesh | undefined;
  if (!floor?.isMesh || Array.isArray(floor.material) ||
      floor.geometry.getAttribute("position")?.count!==2526 || floor.geometry.index?.count!==9306) return false;
  const mat = floor.material;
  if (mat.name!=="baked.arena_A0.detail.paving" || mat.userData.detail!=="paving") return false;
  const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  if (key.endsWith("|arena-courses")) return false;
  mat.customProgramCacheKey = () => key+"|arena-courses";
  mat.onBeforeCompile = (shader,renderer)=>{
    compile.call(mat,shader,renderer);
    shader.uniforms.tArenaNoise = {value:getNoiseTexture()};
    shader.vertexShader = "varying vec2 vArenaFloor;\n"+shader.vertexShader.replace(
      "#include <project_vertex>",
      "#include <project_vertex>\nvArenaFloor=(modelMatrix*vec4(transformed,1.)).xz+vec2(35.,485.);");
    shader.fragmentShader = paving+shader.fragmentShader.replace(
      "#include <opaque_fragment>", "outgoingLight=stoneLaying(outgoingLight);\n#include <opaque_fragment>");
  };
  mat.needsUpdate = true;
  return true;
}

/** The light pack has three overlapping planes in the white stone
 * (20 mm apart), and pinholes through it at 523. Give the disc a
 * continuous face above the highest eye. Share the existing masonry
 * batch and leave the rings carrying the writing completely open. */
export function* lowFacing(stone: GardenMesh) {
  const center = stone.vertex(-35,120.365,-485,grey,1,0,1,0);
  const sides = 192;
  for (let i=0; i<sides; ++i) {
    const {vertex} = bay(stone,360*i/sides);
    const first = stone.count;
    vertex(7.409,0,120.365,grey,1,0,0,1,0);
    vertex(7.425,0,120.331,slate,.84,0,0,1,0);
    // Cover the pale vertical edges of the two concentric stairs.
    // The inner lip stops at the inner rim of the first cyan stripe.
    vertex(8.211,0,120.331,grey,.77,1,0,.83,.38);
    vertex(8.218,0,120.174,slate,.74,1,0,.71,.52);
    vertex(8.602,0,120.174,grey,.72,1,0,.85,.32);
    vertex(8.607,0,120.012,slate,.57,1,0,.59,.46);
    vertex(13.2,0,120.023,grey,1,0,0,1,0);
    vertex(13.798,0,120.023,grey,1,0,0,1,0);
    vertex(30.016,0,120.009,grey,.75,1,0,.83,.35);
    vertex(30.024,0,119.849,slate,.79,1,0,.54,.48);
    vertex(30.414,0,119.849,grey,.76,1,0,.81,.35);
    vertex(30.423,0,119.679,slate,.52,1,0,.71,.53);
    vertex(33.999,0,119.679,slate,1,0,0,1,0);
    const next = i===sides-1 ? center+1 : stone.count;
    stone.index.push(center,first,next);
    for (const k of [0,1,2,3,4,6,8,9,10,11]) {
      const p = first+k, q = next+k;
      stone.index.push(p,q,p+1,q,q+1,p+1);
    }
    if (i%32===31) yield;
  }
  for (const [i,h] of ARENA_HANGS.entries()) {
    const arm = .75+.6*h.width;
    const x = h.hook[0]-arm*h.out[0]+35, z = h.hook[2]-arm*h.out[1]+485;
    const {point} = bay(stone,Math.atan2(z,x)/RAD);
    slab(stone,[point(31.74,-.46),point(32.66,-.46),point(32.66,.46),point(31.74,.46)],119.711,cut,.73,.052);
    if (i%20===19) yield;
  }
}

const facing = joint + ARENA_SOCKETS + /* glsl */ `
vec3 courtFace(vec3 old,vec3 world) {
  vec3 p=world-vec3(-35.,120.,-485.);
  vec2 q=vec2(p.x-p.z,-p.x-p.z)*.70710678;
  float r=length(q);
  vec2 dx=dFdx(q),dy=dFdy(q);
  vec2 span=max(vec2(.001),abs(dx)+abs(dy));
  float w=.727*length(span);
  bool posts=r>30.38 && r<34.01 && abs(p.y+.321)<.004;
  if((r>13.82 && !posts) || (r>8.206 && r<8.62)) return old;
  float fine=textureGrad(tGardenNoise,q*.61,dx*.61,dy*.61).r-.5;
  float cloud=textureGrad(tGardenNoise,q*.184,dx*.184,dy*.184).r-.5;
  float grain=cloud+.53*fine;
  if(posts) {
    float a=r<31.43?30.4:r<32.92?31.43:r<33.63?32.92:33.63;
    float b=r<31.43?31.43:r<32.92?32.92:r<33.63?33.63:34.;
    float angle=atan(q.y,q.x+.00001);
    float shade=course(angle,r,w,a,b,112.,(a==31.43||a==33.63)?.5:.0,grain);
    float contact=.33+.67*smoothstep(.372,1.09,poleGap(angle,r));
    float shoulder=smoothstep(.0,.36,r-30.4);
    vec3 tint=r<33.63?vec3(.068,.075,.098):vec3(.146,.154,.186);
    return tint*shade*contact*(.52+.48*shoulder);
  }
  if(r>7.41) {
    bool outer=r>10.;
    float d=outer?abs(r-13.5):abs(r-7.8);
    float edge=outer?.30:.396;
    float gilt=courtGroove(abs(d-edge+.075),w);
    float stone=course(atan(q.y,q.x+.00001),r,w,outer?13.2:7.4,outer?13.8:8.21,outer?64.:32.,.5,grain);
    return mix(vec3(.163,.089,.046),vec3(.54,.307,.081),gilt)*stone;
  }
  // Same S curve and whole eyes as the larger court.
  float h=q.y>=0.?1.:-1.;
  float arc=length(q-vec2(0.,3.7*h));
  float fish=q.x*h<0.?h*3.7:h*(3.7-arc);
  float eye=arc-1.184;
  if (eye<0.) fish=-fish;
  if (abs(eye)<w) fish=h*eye;
  float yin=smoothstep(-.51*w,.51*w,fish);
  float margin=min(abs(eye),min(abs(r-7.37),q.x*h<0.?18.:abs(arc-3.7)));
  float line=1.-smoothstep(.056-.5*w,.056+.5*w,margin);
  vec2 size=vec2(2.47,1.235);
  vec2 uv=q/size;
  uv.x+=.5*mod(floor(uv.y),2.)+.37;
  vec2 gap=(.5-abs(fract(uv)-.5))*size;
  float seam=max(courtGroove(gap.x,span.x),courtGroove(gap.y,span.y))*step(.0,eye);
  vec3 stone=mix(vec3(.47,.51,.575),vec3(.021,.027,.039),yin);
  stone*=1.-.51*seam-.27*smoothstep(.09,.34,grain)*(1.-1.64*yin);
  return mix(stone,vec3(.31,.166,.073),line)*(.974+.42*fine+.27*cloud);
}
`;

export function shadeLowFacing(mat: MeshBasicMaterial) {
  const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key+"|arena-facing";
  mat.onBeforeCompile = (shader,renderer)=>{
    compile.call(mat,shader,renderer);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",facing+"\nvoid main() {")
      .replace("#include <opaque_fragment>", "outgoingLight=courtFace(outgoingLight,vGardenWorld);\n#include <opaque_fragment>");
  };
}
