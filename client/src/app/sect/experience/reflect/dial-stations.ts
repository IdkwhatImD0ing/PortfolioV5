import { LinearFilter, Mesh, Texture, type Material, type Object3D } from "three";
import { AGX_PUNCHY_GLSL } from "@/lib/sect/glsl";
import { JEWEL_GGX } from "@/lib/sect/jewel";
import { loadFinishTexture } from "../finish-image";

// Indexed corner order from scripts/dial-light.mjs. Both packs use
// the same geometry. No per-fragment dependency on the active stop.
const plate="/sect/fx/dial-light.webp?v=dee237f128a1";
export const INSTRUMENT_SITES = [
  [0,21082],[21082,20948],[42030,21110],[63140,21076],
  [84216,21181],[105397,21147],[126544,21140],[147684,21070],
  [168754,6977],[175731,6972],[182703,6962],[189665,7073],
  [196738,7127],[203865,7169],[211034,7084],[218118,6977],
  [225095,17453],[242548,16054],[258602,14884],[273486,29721],
] as const;

const varyings=/* glsl */ `
varying vec3 vDialP;
varying vec3 vDialDirect;
varying vec4 vDialNormal;
`;

const vertex=/* glsl */ `
uniform int uDialStart;
uniform float uDialBaked;
uniform highp sampler2D tDial;
vec3 unrollDial(vec2 s) {
  vec2 uv=s*2.-1.;
  vec3 n=vec3(uv,1.-abs(uv.x)-abs(uv.y));
  if(n.z<0.) n.xy=(1.-abs(n.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),n.xy));
  return normalize(n);
}
void readDial() {
  vDialP=(modelMatrix*vec4(position,1.)).xyz-vec3(65.,220.,-1195.);
  vDialDirect=vec3(0.);
  vDialNormal=vec4(0.,0.,0.,-1.);
  if (uDialBaked<=0. || uDialStart< -1) return;
  int start=uDialStart;
  if (start<0) {
    // Each quadrant of the bronze frame is a different draw with the
    // same material. Use its static object transform as the binding.
    vec3 o=modelMatrix[3].xyz;
    if(o.x>71.) start=o.z< -1195.?225095:242548;
    else start=o.x>25.?258602:273486;
  }
  int address=start+gl_VertexID;
  ivec2 id=ivec2(address%512,address/512);
  vec3 spot=texelFetch(tDial,id,0).rgb;
  vDialNormal=vec4(unrollDial(spot.rg),spot.b);
  vDialDirect=texelFetch(tDial,id+ivec2(0,593),0).rgb;
  vDialDirect.b*=vDialDirect.b;
}
`;

const fragment=/* glsl */ `
uniform float uDialLocal;
#ifndef DIAL_COPPER
uniform highp sampler2D tDial;
#endif

vec3 dialLight(vec3 baked) {
  vec3 p=vDialP;
  float r=length(p.xz);
  vec3 eye=normalize(cameraPosition-(p+vec3(65.,220.,-1195.)));
  vec3 fn=cross(dFdx(p),dFdy(p));
  fn*=inversesqrt(max(1.e-18,dot(fn,fn)));
  if (r>33.05 || p.y<-.09) return baked;

  const vec3 sun=vec3(-.94397,.12187,.30671);
  const vec3 key=vec3(-.8474,.45399,.27534);
  vec3 n=fn;
  float y=p.y;
  float sector=floor((.50980783-atan(p.z,p.x+.00001))*1.27323954+.5);
  float heading=.50980783-sector*.78539816;
  vec2 axis=vec2(cos(heading),sin(heading));
  bool arm=r<13.;
  bool fire=!arm && y<7.;
  vec3 emitter=arm?vec3(0.,10.5,0.):vec3(axis.x,.0,axis.y)*(fire?24.6:29.)+vec3(.0,fire?2.70:10.45,.0);
  vec3 l=emitter-p;
  float dist=max(.02,length(l));
  l/=dist;
  bool measured=vDialNormal.a>=.0;
  if(measured && dot(vDialNormal.xyz,vDialNormal.xyz)>.15) {
    vec3 cut=normalize(vDialNormal.xyz);
    float side=smoothstep(.04,.56,dot(fn,cut));
    n=normalize(mix(fn,cut,.76*side));
  }
  float open=measured ? vDialNormal.a : .52+.28*n.y;
  vec2 ray=max(vec2(dot(n,sun),dot(n,key)),.0);
  vec2 fill=measured ? vDialDirect.xy : ray*.67;
  float incident=measured ? vDialDirect.z : max(.0,dot(l,n))/(1.+dist*dist*.17);
  vec3 source=(arm?vec3(4.7,2.53,.61):fire?vec3(5.5,1.55,.31):vec3(.42,1.57,1.28))*uDialLocal;
  #ifndef DIAL_COPPER
    // The bevels and coiled animals have their own visibility. Confine
    // the continuous wall chart to the smooth octagonal faces.
    vec2 local=p.xz-axis*29.;
    float octant=floor((.50980783-atan(local.y,local.x+.00001))*1.27323954+.5);
    float angle=.50980783-.78539816*octant;
    vec2 facing=vec2(cos(angle),sin(angle));
    float apothem=1.3-.02894737*(y-1.25);
    if(y>1.277 && y<8.823 && abs(dot(facing,local)-apothem)<.005) {
      n=normalize(vec3(facing.x,.02894737,facing.y));
      ray=max(vec2(dot(n,sun),dot(n,key)),.0);
      if(measured) {
        float side=mod(octant,8.);
        float k=mod(sector,8.);
        float u=dot(vec2(-facing.y,facing.x),local)/(apothem*.41421356-.03);
        vec2 id=vec2(mod(k,4.)*128.+side*16.,1186.+128.*floor(k*.25));
        vec2 uv=clamp(vec2(u*.5+.5,(y-1.28)/7.54),0.,1.)*vec2(15.,127.);
        vec3 wall=textureLod(tDial,(id+uv+.5)/vec2(512.,1442.),.0).rgb;
        open=wall.b;
        fill=wall.rg;
      } else {
        open=.64;
        fill=ray*.83;
      }
      incident=max(.0,dot(l,n))*smoothstep(.06,.5,open)/(1.+dist*dist*(fire?.112:.2));
    }
  #endif
  float pore=sin(dot(p,vec3(2.7,1.2,4.3))+.7*sin(dot(p,vec3(-5.1,4.1,2.5)))) *
    cos(dot(p,vec3(-2.4,5.7,1.2)));
  float seen=smoothstep(.05,.68,open);
  vec3 alabaster=vec3(.538,.541,.54)*(.97+.066*pore);
  float face=length(p.xz-axis*29.);
  float foot=1.-smoothstep(1.22,1.52,y);
  float washed=smoothstep(.0,.24,y)*smoothstep(.06,.38,open);
  float relief=smoothstep(1.16,1.4,face)*smoothstep(1.46,2.5,y)*(1.-smoothstep(8.45,8.7,y));
  alabaster*=mix(vec3(.56,.511,.456),vec3(1.),washed);
  alabaster*=1.-.21*foot-.12*relief;
  vec3 metal=vec3(.56,.302,.108);
  float verdigris=clamp(.6+.39*pore-.72*seen+.21*n.y,.0,1.);
  float spec=.05;
  float rough=.61+.048*pore;
  vec3 f0=vec3(.035), pigment=alabaster;
  #ifdef DIAL_COPPER
    // Saddle faces are worn clean. Blue green remains in the narrow
    // relief beside them and under the lip of the horizontal ring.
    float polish=smoothstep(.16,.7,open)*(1.-.33*verdigris);
    f0=mix(metal,vec3(.052,.15,.119),verdigris);
    pigment=mix(vec3(.071,.037,.015),vec3(.029,.088,.084),verdigris);
    rough=clamp(.45-.175*polish+.12*verdigris+.038*pore,.265,.66);
    spec=.87;
  #endif
  vec3 reflected=reflect(-eye,n);
  vec3 dome=mix(vec3(.063,.058,.067),vec3(.237,.303,.42),smoothstep(-.2,.26,reflected.y));
  float fres=pow(1.-clamp(dot(n,eye),.0,1.),5.);
  vec3 ground=vec3(.114,.111,.124);
  vec3 skylight=mix(ground,vec3(.224,.301,.427),smoothstep(-.5,.66,n.y))*open;
  vec3 mainE=vec3(8.,4.16,1.84), softE=vec3(2.4,1.728,1.2);
  vec3 body=pigment*(skylight+.31831*(fill.x*mainE+fill.y*softE+source*incident));
  float a2=rough*rough;
  a2*=a2;
  vec2 visible=clamp(fill/max(ray,vec2(.087)),.0,1.);
  vec3 hot=mainE*visible.x*jewelHighlight(n,eye,sun,a2)
    +softE*visible.y*jewelHighlight(n,eye,key,a2+.02)
    +source*(incident/max(.18,dot(n,l)))*jewelHighlight(n,eye,l,a2+.035);
  vec3 bright=mix(f0,vec3(1.-.7*rough),fres);
  vec3 specular=bright*(hot+dome*open)*(.68+.32*spec);
  vec3 illuminated=sectAgxPunchy((body+specular)*1.55);
  // Keep the inlaid trigrams, baked stains, the coloured parts of the
  // dragons and the fine, moving reflection already on the core.
  float keep=measured?.245:.39;
  #ifdef DIAL_COPPER
    keep=measured?.31:.51;
  #endif
  return mix(illuminated,baked*(.56+.4*seen),keep);
}
`;

const installed = new WeakSet<Material>();
/** Each hotspot has its own existing material. The four fixed bronze
 * chunks share a program and a material, so they read the start index
 * from the original object transform instead. */
export function lightInstrument(root: Object3D, low: boolean) {
  const params = new URLSearchParams(typeof window==="undefined" ? "" : window.location.search);
  if (params.get("dial")==="0" || params.get("instrument")==="0") return;
  const links=new Map<Material, number>();
  const frame = new Set<number>();
  root.traverse(o=>{
    if (!(o as Mesh).isMesh) return;
    const {geometry:g,material:m}=o as Mesh;
    if (Array.isArray(m) || installed.has(m)) return;
    const station=/^hotspotarch([0-7])_([13])$/.exec(o.name);
    const face=/^formationbakedA0surfacemetalc([0-3])$/.exec(o.name);
    if (o.name==="hotspotformation_2" && m.name==="baked.formation_A0.surface.metal") {
      links.set(m,-2);
      return;
    }
    if (!station && !face) return;
    const site=face ? 16+Number(face[1]) : Number(station![1])+(station![2]==="3"?8:0);
    if (m.name!==(site<8?"baked.formation_A0":"baked.formation_A0.surface.metal")) return;
    const [address,count]=INSTRUMENT_SITES[site];
    if (g.attributes.position.count!==count) return;
    if (face) frame.add(site);
    links.set(m,face?-1:address);
  });
  if (!links.size) return;
  const map={value:null as Texture|null}, ready={value:0};
  let remaining=links.size;
  if (!low && params.get("dialBake")!=="0" && typeof window!=="undefined") {
    const texture=new Texture();
    texture.name="sect.finish.instrument";
    texture.magFilter=texture.minFilter=LinearFilter;
    texture.flipY=false;
    texture.generateMipmaps=false;
    loadFinishTexture(plate,texture,map,ready,()=>console.warn("[sect] instrument uses analytic light"));
  }
  for (const [m,index] of links) {
    const copper=m.name.endsWith(".surface.metal");
    const compile=m.onBeforeCompile, key=m.customProgramCacheKey;
    installed.add(m);
    m.addEventListener("dispose",function release() {
      m.removeEventListener("dispose",release);
      if (--remaining===0) {
        map.value?.dispose();
        map.value=null;
        ready.value=0;
      }
    });
    m.customProgramCacheKey=()=>key.call(m)+(copper?"|dialBronze":"|dialStone");
    m.onBeforeCompile=(shader,renderer)=>{
      compile.call(m,shader,renderer);
      Object.assign(shader.uniforms,{
        tDial:map,
        uDialBaked:ready,
        uDialStart:{value:index===-1 && frame.size!==4 ? -2 : index},
        uDialLocal:{value:params.get("dialEmit")==="0"?0:1},
      });
      shader.vertexShader=varyings+vertex+shader.vertexShader.replace("#include <project_vertex>","readDial();\n#include <project_vertex>");
      const tone=shader.fragmentShader.includes("vec3 sectAgxPunchy(")?"":AGX_PUNCHY_GLSL;
      shader.fragmentShader=shader.fragmentShader
        .replace("void main() {",(copper?"#define DIAL_COPPER\n":"")+varyings+JEWEL_GGX+tone+fragment+"\nvoid main() {")
        .replace("#include <opaque_fragment>","outgoingLight=dialLight(outgoingLight);\n#include <opaque_fragment>");
    };
  }
}
