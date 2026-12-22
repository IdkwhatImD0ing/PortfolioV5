import { STEEL_PROBE } from "@/lib/sect/gate-probe";
import { SCAN_PARS } from "@/lib/sect/surface-response";
import { INLAY } from "./gate-blade-inlay";
import { bladeSpace } from "./gate-blade-metal";

export const bladeJade = bladeSpace + INLAY + SCAN_PARS + STEEL_PROBE + /* glsl */ `
// The pulse comes from the original rune primitive. A seam between the
// bright core and its softer shell follows each stroke around the dragon.
uniform vec3 uJadeSun;
vec3 gateJade(vec3 old,vec3 world) {
  float side=sign(world.x);
  mat3 frame=swordBasis(side);
  vec3 q=bladeSpace(world,frame);
  vec3 view=normalize(cameraPosition-world);
  float w=max(.001,max(length(dFdx(q)),length(dFdy(q))));
  vec2 st=mat2(.827,-.52,.52,.827)*q.xy;
  float cloud=(texture2D(tFinishScan,st*.98).r-.5)*uFinishScan;
  float vein=(texture2D(tFinishScan,vec2(st.x*4.01,st.y*1.55)).r-.5)*uFinishScan;
  bool gem=side<.0 && q.y>11.26;
  vec3 n=vec3(.0,.0,1.);
  float shelter=1., intensity=.0;
  vec3 bevel=vec3(.0);
  vec3 transmission=vec3(1.);
  if (gem) {
    bool upper=q.y>14.;
    vec2 p=vec2(q.x,q.y-(upper?15.:11.48))/(upper?.13:.17);
    float d=length(p);
    n=normalize(vec3(p*.88,sign(q.z)*max(.28,1.-d*d*.77)));
    vec2 ray=(view*frame).xy;
    float r=length(p-.22*ray);
    float heart=exp(-3.6*r*r);
    shelter=smoothstep(.02,.32,1.-d);
    intensity=.11+.27*shelter+.44*heart;
  } else if (side>.0) {
    vec3 field=bladeCut(q.xy,w);
    float lip=exp(-31.*abs(field.z));
    float body=smoothstep(.002,.043,field.z);
    float fine=smoothstep(.013,.064,w);
    // Refraction at the inner bevel lights a sliver opposite the sun.
    // Preserve the fine strokes where that bevel shrinks below a pixel.
    float through=clamp(dot(field.xy,(uJadeSun*frame).xy),.0,1.);
    float roll=bladeLine(field.z-.021,.011,w);
    float thin=smoothstep(.0,.9,abs(field.y));
    n=normalize(vec3(.116+.28*cloud,-.026+.16*vein,1.)-vec3(field.xy,.0)*(.85*lip+.128));
    shelter=.11+.89*body;
    intensity=.063+.247*body+.179*fine*(1.-body)+thin*.072;
    intensity+=.091*through+.08*lip*thin;
    bevel=vec3(.091,.185,.142)*roll*(through+thin*.32);
    vec2 eye=ironPupil(q.xy);
    float eyeCut=exp(-2.63*abs(length(eye)-.97))*(1.-fine);
    n.xy-=eye*.36*eyeCut;
    intensity*=1.-.72*eyeCut;
    // Roll the broad cheek along the original 168 degree snout. A
    // longer light path darkens thick jade, especially around clouds
    // in the stone. Leave the fine antlers and whiskers translucent.
    vec2 skull=mat2(-.978148,.207912,.207912,.978148)*(q.xy-vec2(.66,3.60));
    float cheek=smoothstep(-.12,.07,skull.x)*(1.-smoothstep(.942,1.074,skull.x));
    cheek*=1.-smoothstep(.096,.198,abs(skull.y-.068));
    float thick=smoothstep(.024,.102,field.z)*(1.-.57*fine);
    n.xy+=vec2(.207912,.978148)*(skull.y-.063)*4.41*cheek;
    float density=.54+.87*smoothstep(-.079,.125,cloud+.56*vein);
    transmission=exp2(-vec3(1.47,.94,1.02)*thick*density);
    intensity+=.064*cheek*smoothstep(-.12,.14,skull.y-.073);
  } else {
    float width=.004+.081*smoothstep(3.5,4.4,q.y)*(1.-.4*smoothstep(10.5,11.25,q.y));
    float x=q.x/width;
    shelter=1.-smoothstep(.58,.98,abs(x));
    n=normalize(vec3(.58*x,.0,sign(q.z)));
    intensity=.143+.211*exp(-2.7*x*x);
  }
  n=frame*normalize(n+vec3(.091*vein,.09*cloud,.0));
  vec3 ray=reflect(-view,n);
  vec3 colour=max(old,.0)*vec3(.592,1.,.917)*transmission*intensity;
  colour*=exp2(2.53*cloud+1.69*vein-.42*(1.-shelter));
  float nv=clamp(dot(view,n),.0,1.);
  float fres=.061+.418*pow(1.-nv,4.);
  float glint=pow(clamp(dot(ray,uJadeSun),.0,1.),82.);
  if (uSteel>.0) {
    vec3 image=bladeMirror(world,ray,.188+.095*vein);
    colour+=image*uSteel*(fres+.108*shelter);
  }
  return colour+vec3(.612,.533,.39)*glint+bevel;
}
`;

export const bladeStone = bladeSpace + /* glsl */ `
// The cloth grip and tassel share a draw with the dark Sumeru pedestal.
// The tablet, couplets and carved stone step below the cap stay original.
uniform vec3 uJadeSun;
vec3 gateBindings(vec3 old,vec3 p) {
  float side=sign(p.x);
  mat3 frame=swordBasis(side);
  vec3 q=bladeSpace(p,frame);
  float h=q.y;
  float w=max(.001,max(length(dFdx(q)),length(dFdy(q))));
  float grain=(texture2D(tFinishScan,mat2(.42,.328,-.31,.486)*q.xz).r-.5)*uFinishScan;
  float wear=(texture2D(tFinishScan,(q.xy+q.z*vec2(-.62,.67))*1.32).r-.5)*uFinishScan;
  vec3 n=cross(dFdx(p),dFdy(p));
  n*=inversesqrt(max(dot(n,n),1.e-16));
  float direct=max(.0,dot(n,uJadeSun));
  if (h<2.42) return old;
  bool dao=side>.0;
  if (h<3.) {
    // Respect the octagonal chamfers of the die and the fitted socket.
    float diagonal=abs(q.x)+abs(q.z);
    float rim=min(2.4-max(abs(q.x),abs(q.z)),.707107*(4.06-diagonal));
    float x=abs(q.x-(dao?.33:.0))-(dao?1.24:.95);
    float z=abs(q.z)-(dao?.4:.42);
    float seat=max(max(x,z),.707107*(x+z+.14));
    float joint=exp(-3.6*max(.0,seat-.13));
    float mark=bladeLine(rim-.176,.014,w);
    float corner=bladeLine(rim-.213,.009,w);
    float border=bladeLine(rim-.094,.045,w);
    float contact=exp(-14.*max(.0,seat-.149));
    vec3 stone=mix(vec3(.131,.147,.154),vec3(.281,.215,.16),direct);
    stone*=exp2(2.41*grain+1.52*wear-.63*joint);
    stone*=1.-.28*border-.39*mark-.59*contact;
    stone+=vec3(.094,.081,.057)*corner;
    if (h>2.565) {
      float edge=bladeLine(h-2.68,.019,w)+bladeLine(h-2.80,.012,w);
      float roll=exp(-34.*abs(seat+.028));
      float pressure=exp(-11.*abs(h-2.56));
      vec3 base=vec3(.026,.043,.042)*(1.+.55*n.y+.62*direct);
      base*=exp2(1.84*grain+1.15*wear-.67*pressure);
      base+=vec3(.217,.124,.043)*edge*(.31+.64*direct);
      base+=vec3(.108,.081,.047)*roll;
      return mix(old,base,.82);
    }
    // Recessed begonia punches on the four chamfers echo the iron guard.
    // Compute cos(4a) from the local crossing without a polar seam.
    vec2 stamp=abs(q.xz)-1.623;
    float dist=length(stamp);
    float lobes=(stamp.x*stamp.x-stamp.y*stamp.y)/max(.001,dist*dist);
    float flower=dist-.263-.061*(2.*lobes*lobes-1.)+.044*wear;
    float cut=bladeLine(flower,.019,w)+bladeLine(dist-.123,.016,w);
    float lip=bladeLine(flower-.037,.014,w)+bladeLine(dist-.093,.012,w);
    float lit=dot((uJadeSun*frame).xz,sign(q.xz)*stamp)/max(.001,dist);
    stone*=1.-.36*cut-.161*(1.-smoothstep(-.02,.0,flower));
    stone+=vec3(.135,.104,.068)*lip*(.37+.34*lit);
    float stud=bladeLine(dist,.084,w);
    vec3 bronze=vec3(.236,.143,.044)*(.63+.61*lit);
    bronze+=vec3(.354,.273,.151)*bladeLine(dist-.069,.015,w)*max(.0,lit);
    stone=mix(stone,bronze,stud);
    return mix(old,stone,smoothstep(2.445,2.561,h)*.839);
  }
  bool fringe=abs(q.x)>.55;
  float y0=dao?11.78:12.05;
  float wraps=(h-y0)*(dao?(13./2.24):(16./1.95));
  float valley=abs(fract(wraps+.5)-.5);
  float thread=bladeLine(valley,.083,max(.01,w*7.));
  float satin=sin(176.*q.x+21.*h+38.*q.z)*(1.-smoothstep(.006,.071,w));
  vec3 pigment=dao||fringe ? vec3(.206,.011,.004) : vec3(.012,.076,.07);
  if (!dao && fringe) pigment*=vec3(.88,1.11,1.07);
  float shield=smoothstep(.0,.24,h-y0)*smoothstep(.0,.26,14.06-h);
  if (fringe) shield=.71+.21*smoothstep(11.92,12.52,h);
  float relief=fringe ? .43+.26*satin : 1.-.56*thread+.091*satin;
  if (!fringe) {
    // Suppress light under both helices and in the little gaps under
    // the crossings. These are the centre lines swept in grip().
    vec2 radial=vec2(q.x,q.z/(dao?.8:.78));
    radial/=max(.001,length(radial));
    float theta=15.70796*(h-y0+.049)/(dao?2.338:2.048);
    float d=abs(abs(radial.x*sin(theta))-abs(radial.y*cos(theta)));
    float under=exp(-5.*d)*(1.-smoothstep(.02,.083,w));
    relief*=1.-.96*under;
    old*=1.-.62*under;
  }
  pigment*=vec3(.221,.25,.314)+vec3(.671,.395,.196)*direct;
  pigment*=exp2(1.13*wear)*relief*(.49+.51*shield);
  return old*(fringe?.41:.52)+pigment*.77;
}
`;
