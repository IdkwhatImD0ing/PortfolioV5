/**
 * Mission tablet installation. The seven pieces use the same setting
 * with separate fields of stone. Only the thin inner fillet runs the
 * active light wave. Gold leaf, cinnabar and the moon stand in relief.
 */
import { gateProbeGlsl } from "./gate-probe";
import { MISSION_AXES } from "./mission-hall";
import { SCAN_PARS } from "./surface-response";

export const SIGN_PARS = SCAN_PARS + MISSION_AXES + /* glsl */ `
uniform sampler2D tGateReflection;
uniform float uGateParallax, uSignProbe;
` + gateProbeGlsl(1) + /* glsl */ `
vec3 yardRay(vec3 p, vec3 r, float u, float rough) {
  float x=clamp((u+8.7)/5.8,.0,3.);
  float i=min(2.,floor(x));
  vec3 across=vec3(.772726,.0,-.634739);
  vec3 delta=p-(vec3(-150.,144.29,-625.)+vec3(.634739,0.,.772726)*31.26+across*(i*5.8-8.7));
  vec3 lo=glossProbe(r,delta,rough,vec2(0.,3.*i));
  vec3 hi=glossProbe(r,delta-5.8*across,rough,vec2(0.,3.*(i+1.)));
  vec3 sky=mix(vec3(.321,.29,.262),vec3(.326,.47,.621),smoothstep(-.12,.27,r.y));
  return mix(sky,mix(lo,hi,smoothstep(.0,1.,x-i)),uSignProbe);
}

vec3 hangingJade(vec3 inputColour, vec3 world, int surface) {
  vec3 p=missionSpace(world);
  float row=step(p.z,4.45);
  float col=floor((p.x+2.9*row)/5.8)+2.-row;
  vec2 q=p.xz-vec2(5.8*(col-1.5+.5*row),5.75-2.91*row);
  vec2 joint=vec2(2.6,1.10)-abs(q);
  float edge=min(joint.x,joint.y);
  // 448 by 208 sites at 80/m. The 16-texel border prevents the
  // neighbouring face from leaking into the bevels as the view recedes.
  vec2 uv=(vec2(col,row)+.5+vec2(q.x,-q.y)/vec2(5.6,2.6))*vec2(.25,.5);
  vec3 chart=mix(vec3(.46,.89,.5),texture2D(tFinishScan,uv).rgb,uFinishScan);
  float stone=chart.r, raised=chart.b-.5;
  float width=max(.008,fwidth(edge));
  float clip=exp(-6.34*length(joint-vec2(.216,.236)));
  if(surface==2){
    // Preserve the moving wave in its original, narrow metal channel.
    float cut=1.-smoothstep(.008,.024+.6*width,abs(edge-.1775));
    return inputColour*(.09+.21*cut+.048*stone)*(1.-.86*clip)+vec3(.036,.021,.009);
  }
  vec3 g=cross(dFdx(world),dFdy(world));
  vec3 n=g*inversesqrt(max(dot(g,g),1.e-19));
  vec3 eye=normalize(cameraPosition-world);
  float fresnel=pow(1.-clamp(dot(eye,n),.0,1.),5.);
  float polish=stone-.47;
  vec3 ray=reflect(-eye,normalize(n+vec3(-.039,.122,.032)*polish));
  vec3 horizon=yardRay(world,ray,p.x,.236-.155*polish);
  float shine=clamp(dot(horizon,vec3(.27,.595,.135)),.0,1.52);
  float day=.949+.126*row-.097*q.y-.006*p.x;
  float front=smoothstep(.23,.91,dot(n,vec3(.634739,.0,.772726)));
  if(surface==1) {
    // In the shadow of the turned lip. Keep the bright crescent and
    // the ring around the sun distinct from the chased border.
    // The gold border is inset by at most 130 mm. Measure from the
    // edge so the shorter dates can keep the whole ring and crescent.
    float moon=step(.223,edge);
    vec3 gold=mix(vec3(.568,.274,.056),vec3(1.08,.709,.215),moon);
    vec3 metal=gold*(.143+.61*horizon+.103*fresnel)+.226*inputColour;
    return metal*day*exp2(1.62*raised+.71*polish-.95*clip);
  }
  if(edge<-.011) return inputColour*vec3(1.64,.86,.61);
  if(-p.y>30.373) {
    // The original cinnabar discs are part of the letter mesh. Their
    // centres follow the measured widths of the dates in areas/mission.py.
    float slot=col+4.*row;
    float centre=slot<.5 ? 1.352 : (slot==3. ? .695 : (slot==6. ? .993 : 1.304));
    vec2 disc=(q+vec2(centre,.446))/.168;
    if(dot(disc,disc)<1.42) {
      // The seal has a lacquer meniscus and a small moving sky catch.
      vec2 delta=disc-vec2(-.32,.53)-.41*vec2(dot(eye,vec3(.772726,.0,-.634739)),eye.y);
      vec3 spot=vec3(.311,.155,.072)*exp2(-7.*dot(delta,delta));
      vec3 amber=vec3(.619,.058,.014)*(.89+.43*disc.y-.172*disc.x);
      return day*front*(spot+amber*exp2(.68*raised-.45*dot(disc,disc)+.71*polish));
    }
    float year=step(q.y,-.209);
    float shoulder=smoothstep(.042,.543,q.y);
    vec3 gold=mix(vec3(.991,.529,.146),vec3(1.151,.882,.478),shoulder);
    vec3 leaf=mix(gold,vec3(.823,.678,.402),year);
    float sheen=.649+.507*shine+.276*polish;
    return leaf*day*sheen*(.143+.857*front)*exp2((2.97-.72*year)*raised);
  }
  // The receiver is backlit. Scatter light through the pale veins and
  // the thin rim. Keep the original atlas light in the milky ground.
  float lip=exp(-10.8*abs(edge-.237));
  float thin=smoothstep(.551,.932,stone);
  float pooled=.146+.854*chart.g;
  vec3 dense=vec3(.006,.034,.026)+inputColour*vec3(.014,.061,.039);
  vec3 clear=vec3(.083,.165,.127)*(.62+.38*inputColour);
  vec3 body=mix(dense,clear,thin)*exp2(1.9*polish);
  body+=vec3(.057,.201,.147)*lip*(.28+stone);
  body+=horizon*(.042+.26*fresnel)*(.87+.49*polish);
  return body*pooled*day*(1.-.614*clip);
}
`;

// Tread returns, red posts and light around the two original lower
// lanterns. The fixture locations come from the shipped hall assembly.
export const MISSION_SPILL = SCAN_PARS + MISSION_AXES + /* glsl */ `
vec3 terraceJoinery(vec3 c,vec3 world) {
  vec3 p=missionSpace(world);
  vec3 n=cross(dFdx(world),dFdy(world));
  n*=inversesqrt(max(dot(n,n),1.e-19));
  vec3 v=normalize(cameraPosition-world);
  float facing=clamp(dot(v,n),.0,1.);
  vec2 surface=vec2(p.x,p.z);
  if(abs(n.y)>.67)surface=p.xy;
  vec3 stone=(texture2D(tFinishScan,surface*.243).bgr-.5)*uFinishScan;
  vec3 crack=(texture2D(tFinishScan,surface*.557).rgb-.5)*uFinishScan;
  vec3 drag=(texture2D(tFinishScan,surface*vec2(.782,.173)).rgb-.5)*uFinishScan;
  vec3 L=vec3(6.5,18.696,10.136)-vec3(abs(p.x),p.y,p.z);
  vec3 vest=vec3(1.59,23.91,8.247)-vec3(abs(p.x),p.y,p.z);
  float oil=.173/(.57+.571*dot(L,L))+.196/(.82+.673*dot(vest,vest));
  float warmth=exp(-.782*abs(p.z-8.057)-.536*abs(p.y-22.46));
  float spill=oil+.031*warmth;
  float bounce=.37+.63*clamp(1.-n.y,.0,1.);
  bool colonnade=p.z>5.011&&p.z<11.743;
  if(colonnade){
    float d=abs(p.y-17.395);
    float post=1.-smoothstep(.242,.413,d);
    float varnish=pow(1.-facing,2.4);
    float light=.77+.48*stone.g+.47*drag.r;
    float edge=smoothstep(22.291,22.487,p.y)*(1.-smoothstep(22.58,22.9,p.y));
    vec3 vermilion=vec3(.074,.0068,.0032)*(post+.55*edge);
    c+=vermilion*light+vec3(.073,.041,.03)*varnish*post;
    c+=vec3(.77,.292,.075)*spill*bounce;
  }
  if(p.z<=5.021){
    float leak=smoothstep(.072,.262,.84*drag.r+.676*crack.r+.195*stone.b);
    float foot=exp(-5.63*abs(p.z-3.026))+exp(-3.91*abs(p.z-2.4));
    float silt=1.-smoothstep(.0,.457,p.z-2.4);
    vec2 a=surface/vec2(1.751,.52);
    a.x+=.548*floor(a.y);
    vec2 arc=abs(.5-abs(fract(a)-.5))*vec2(1.751,.52);
    float dx=max(.013,.86*length(fwidth(surface)));
    float joint=1.-smoothstep(.002,.012+.63*dx,min(arc.x,arc.y)+.014*crack.b);
    float riser=1.-smoothstep(.227,.664,abs(n.y));
    c*=exp2(.86*stone.g+.52*crack.r-.591*leak-.39*foot-.25*silt);
    c*=1.-.639*joint*riser*.079/(.067+dx);
  }
  return c;
}
`;
