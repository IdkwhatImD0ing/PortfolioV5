import { AGX_PUNCHY_GLSL } from "./glsl";
import { SCAN_PARS } from "./surface-response";
import { SLIP_SPACE } from "./jade-slip";

export const MOUNT_VARYING = /* glsl */ `
varying vec3 vMount;
varying vec2 vMountDay;
`;

export const MOUNT = SCAN_PARS + SLIP_SPACE + AGX_PUNCHY_GLSL + /* glsl */ `
vec3 mountLight(vec3 world) {
  vec3 p=pavilionSpace(world);
  int id=int(255.*vMount.x+.5);
  vec3 g=cross(dFdx(world),dFdy(world));
  vec3 n=g*inversesqrt(max(dot(g,g),1.e-18));
  vec3 eye=normalize(cameraPosition-world);
  vec3 sun=vec3(-.94397,.12187,.30671);
  vec3 key=vec3(-.8474,.45399,.27534);
  float fresnel=pow(1.-clamp(dot(eye,n),.0,1.),4.);
  vec2 st=mix(p.xz,p.xy,step(.75,abs(n.y)));
  vec3 scratch=(texture2D(tFinishScan,st*vec2(1.289,2.61)).rgb-.5)*uFinishScan;
  vec3 rust=(texture2D(tFinishScan,st*.487).bgr-.5)*uFinishScan;
  vec3 cloud=(texture2D(tFinishScan,st*.148).rgb-.5)*uFinishScan;
  float rough=smoothstep(.09,.244,.54*rust.r+scratch.g+.526*cloud.r);
  float oxide=smoothstep(.023,.241,.746*rust.r+.52*scratch.r+.57*cloud.g);
  float fleck=.804*scratch.r+.728*rust.g+.431*cloud.b;
  vec3 albedo=vec3(.127,.033,.012);
  if(id==0)albedo=vec3(.034,.153,.118);
  if(id==1)albedo=mix(vec3(.286,.147,.016),vec3(.033,.06,.051),oxide*.852);
  if(id==2)albedo=vec3(.704,.361,.098);
  if(id==3)albedo=vec3(.026,.022,.019);
  if(id==5)albedo=vec3(.183,.014,.008);
  if(id==6)albedo=vec3(.238,.209,.164);
  if(id==7)albedo=vec3(.054,.033,.018);
  if(id==8)albedo=vec3(.056,.097,.021);
  if(id==9)albedo=vec3(.484,.046,.035);
  if(id==10)albedo=vec3(.807,.331,.278);
  float sky=vMount.z, ao=vMount.y;
  float top=max(.0,n.y);
  vec3 light=vec3(.701,.754,.936)*(.032+.428*sky);
  light+=vec3(.19,.125,.068)*(.589-.519*n.y);
  light+=vec3(3.106,1.615,.714)*vMountDay.x*max(.0,dot(n,sun));
  light+=vec3(.764,.55,.382)*vMountDay.y*max(.0,dot(n,key));
  float trans=id==9||id==10?.36:id==8?.19:.0;
  light+=vec3(.964,.627,.287)*trans*(.427+.831*abs(dot(n,sun)));
  vec3 c=albedo*light*exp2(1.04*fleck);
  vec3 ray=reflect(-eye,normalize(n+.081*scratch));
  float direct=pow(max(.0,dot(ray,sun)),mix(89.,21.,rough))*vMountDay.x;
  vec3 sunset=mix(vec3(.491,.316,.157),vec3(.342,.337,.358),smoothstep(-.221,.31,ray.y));
  if(id<3 || id==5){
    vec3 metallic=vec3(1.,.733,.331)*(.964-.32*rough);
    vec3 f0=id==1||id==2?metallic*(id==1?.41:.69):vec3(.057);
    vec3 spec=sky*sunset+direct*vec3(1.923,.917,.472);
    c+=spec*mix(f0,vec3(.781),fresnel*.68);
  }
  if(id==6)c=c*(.94+.256*top-.151*oxide)+albedo*vec3(.376,.351,.318)*(.41+.62*ao);
  return sectAgxPunchy(2.2974*c*(.163+.837*ao));
}
`;
