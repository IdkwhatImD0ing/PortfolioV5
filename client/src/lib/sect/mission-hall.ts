/**
 * The records office. Each corner carries short and long visibility,
 * a finite oil light and the two sun masks. The paper is backed by
 * separate pools of transmitted light. The leaves at the inner three
 * bays have been opened and their paper moves with the timber.
 */
import { AGX_PUNCHY_GLSL } from "./glsl";
import { SCAN_PARS } from "./surface-response";

export const MISSION_AXES = /* glsl */ `
vec3 missionSpace(vec3 p) {
  vec2 v=p.xz-vec2(-150.,-625.);
  return vec3(mat2(.772726,-.634739,-.634739,-.772726)*v,p.y-140.);
}
`;

export const REGISTRY_VARYING = /* glsl */ `
varying vec4 vScreen;
varying vec2 vArc;
`;

export const REGISTRY = SCAN_PARS + AGX_PUNCHY_GLSL + MISSION_AXES + /* glsl */ `
uniform float uRegistryTime;

vec3 timber(int id) {
  if (id==0) return vec3(.158,.049,.019);
  if (id==1) return vec3(.369,.028,.015);
  if (id==2) return vec3(.125,.025,.011);
  if (id==3) return vec3(.67,.347,.102);
  if (id==4) return vec3(.026,.125,.104);
  if (id==5 || id==20 || id==19) return vec3(.352,.279,.19);
  if (id==6) return vec3(.532,.441,.279);
  if (id==7) return vec3(.026,.06,.095);
  if (id==8) return vec3(.178,.027,.011);
  if (id==9) return vec3(.034,.025,.021);
  if (id==10) return vec3(.093,.264,.213);
  if (id==13) return vec3(.291,.021,.014);
  if (id==14) return vec3(.543,.034,.017);
  if (id==15) return vec3(.325,.298,.261);
  if (id==16) return vec3(.196,.141,.076);
  if (id==17) return vec3(.604,.044,.01);
  if (id==18) return vec3(.114,.091,.078);
  return vec3(.056,.042,.032);
}

float lampFalloff(vec2 offset) {
  return 1./(1.+dot(offset,offset));
}

vec3 registryLight(vec3 world) {
  vec3 q=missionSpace(world);
  vec3 g=cross(dFdx(world),dFdy(world));
  vec3 n=g*inversesqrt(max(1.e-18,dot(g,g)));
  vec3 eye=normalize(cameraPosition-world);
  vec3 r=reflect(-eye,n);
  vec3 sun=vec3(-.94397,.12187,.30671);
  vec3 key=vec3(-.8474,.45399,.27534);
  float grazing=pow(1.-clamp(dot(n,eye),.0,1.),3.);
  int id=int(vScreen.x*255.+.5);
  float ao=vScreen.y, sky=vScreen.z, oil=vScreen.w*vScreen.w;
  float side=dot(n.xz,vec2(.772726,-.634739));
  vec2 st=abs(n.y)>.74?q.xy:vec2(abs(side)>.74?q.y:q.x,q.z);
  vec3 grain=(texture2D(tFinishScan,st*vec2(.384,2.18)).rgb-.5)*uFinishScan;
  vec3 grit=(texture2D(tFinishScan,st*1.194).rgb-.5)*uFinishScan;
  vec3 tide=(texture2D(tFinishScan,st*.156).rgb-.5)*uFinishScan;
  float textureValue=.86*grain.r+.557*grit.b+.47*tide.g;
  vec2 z=q.xz;
  vec2 width=max(vec2(.004),fwidth(st));
  float pool=lampFalloff((z-vec2(3.951,7.642))*vec2(1.13,.86));
  pool+=.57*lampFalloff((z-vec2(-5.54,7.957))*vec2(1.11,1.1));
  pool+=.31*lampFalloff((z-vec2(-9.02,6.65))*vec2(.972,.962));
  pool+=.21*lampFalloff((z-vec2(12.88,8.91))*vec2(.84,.978));
  // These lanterns light the records office. The freestanding register
  // sits across the courtyard, over fifty metres from the paper screens.
  float office=step(0.,q.y);
  pool*=office;
  float front=1.-smoothstep(22.136,25.64,q.y);
  float skyFill=.056+.463*sky;
  // The terrace bounces cool daylight upward under the tiles. A much
  // smaller warm component comes back from the adjacent vermilion bays.
  vec3 daylight=skyFill*vec3(.632,.79,1.046);
  daylight+=vec3(.137,.101,.074)*(.283+.717*front)*(.56-.39*n.y);
  daylight+=vec3(.278,.156,.057)*pool;
  daylight+=vec3(2.87,1.493,.66)*max(.0,dot(sun,n))*vArc.x;
  daylight+=vec3(.764,.55,.382)*max(.0,dot(key,n))*vArc.y;
  float wick=.975+.055*sin(3.71*uRegistryTime+q.x*1.81)+.023*sin(6.84*uRegistryTime+q.z*.852);
  vec3 lamp=vec3(1.,.396,.086)*wick;
  float depth=smoothstep(22.37,23.66,q.y);
  vec3 lighting=daylight*(1.-.24*depth)+lamp*(4.571*oil+.076*depth);
  float arrival=clamp(.24+.91*ao,.0,1.);
  vec3 albedo=timber(id)*exp2(.91*textureValue);
  vec3 hot=vec3(.0);
  // Only the two lower rows of small hanging slips show freshly
  // planed wood. The backs, rail, cords and red ties stay dark.
  if ((id==0||id==16) && q.y< -30.1 && abs(q.x)>8.94 && abs(q.x)<11.63 && q.z<3.12) {
    float face=smoothstep(.62,.98,dot(n,vec3(.634739,.0,.772726)));
    albedo*=mix(vec3(1.),vec3(2.07,2.42,2.47),face);
  }
  if (id==3||id==21) {
    float rust=smoothstep(.08,.26,grain.g+.55*tide.b+.1*(1.-ao));
    albedo=mix(albedo,vec3(.042,.119,.096),.68*rust);
  }
  if (id==5||id==20||id==19) {
    if (id==20) {
      pool=.45*lampFalloff((z-vec2(-6.21,16.643))*vec2(.834,1.74))+
           .19*lampFalloff((z-vec2(11.42,16.786))*vec2(.86,1.5))+
           .62*lampFalloff((z-vec2(1.258,16.553))*vec2(1.23,1.52));
    }
    float rice=.85+.43*grit.b+.62*tide.b;
    hot=lamp*rice*(.044+pool*1.218);
    if (id==19) {
      // A diagonal lattice on the folding panels. Filter line coverage
      // before the highlights are put back.
      vec2 uv=vec2(st.x*.86+st.y,st.x*.86-st.y)*4.2;
      vec2 fw=max(vec2(.01),fwidth(uv));
      vec2 lines=1.-smoothstep(vec2(.018),.087+.6*fw,abs(fract(uv)-.5));
      vec2 cover=mix(lines,vec2(.205),smoothstep(.16,.871,fw));
      hot*=(.96-.71*max(cover.x,cover.y));
    }
    albedo*=.714;
  }
  if (id==11||id==12) {
    float rib=.6+.4*smoothstep(.04,.219,abs(fract(q.z*8.)-.5)+.39*width.y);
    hot=lamp*vec3(1.,.864,.63)*(id==12?2.91:.933*rib);
  }
  if(id==13) {
    float seam=abs(abs(q.x)-1.332);
    if(q.z<5.28) albedo=mix(albedo,vec3(.532,.31,.101),1.-smoothstep(.007,.031+.47*width.x,seam));
  }
  vec3 colour=albedo*lighting*arrival;
  if(id==3||id==21||id==1||id==4) {
    float f0=(id==3?.56:.064);
    vec3 reflectance=mix(vec3(f0),vec3(.859),grazing*.83);
    float gloss=pow(max(.0,dot(r,sun)),39.)*vArc.x+.45*pow(max(.0,dot(r,key)),25.)*vArc.y;
    vec3 outside=mix(vec3(.31,.24,.164),vec3(.321,.496,.729),smoothstep(-.17,.39,r.y));
    vec3 sheen=outside*(sky*.72+.142*front)+gloss*vec3(1.03,.74,.484)+lamp*(1.214*oil+.039*office);
    if (id==3 && q.y<0.) {
      // Under the eave the brass sees the dark soffit in its upper
      // facet and the jade or terrace in the lower one.
      float soffit=smoothstep(.19,.58,r.y);
      float terrace=1.-smoothstep(-.57,-.06,r.y);
      sheen*=mix(vec3(.83,1.066,.912),vec3(1.168,1.127,1.12),terrace);
      sheen*=mix(vec3(1.),vec3(.421,.342,.291),soffit);
    }
    if(id==3) reflectance*=vec3(1.,.726,.411);
    colour+=sheen*reflectance*arrival;
  }
  return sectAgxPunchy(2.2974*(colour+hot))+.141*hot;
}
`;
