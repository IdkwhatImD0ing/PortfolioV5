/**
 * Turned stone floor and sockets at the sword court. Distances are from
 * the centre of the Taiji in world metres. Original scripts, trigrams and
 * the four individual seat plaques stay above this facing.
 */
import { gateProbeGlsl } from "./gate-probe";
import { JEWEL_GGX } from "./jewel";
import { AGX_PUNCHY_GLSL } from "./glsl";
import { FAN_SHADOW } from "./banner-shadow";

export const DUEL_VARYING = /* glsl */ `
varying vec4 vCourtNormal, vCourtFacet;
`;

export const DUEL_VERTEX = /* glsl */ `
  vCourtNormal=vec4(_stone.xyz*2.-1.,_stone.w*255.);
  vCourtFacet=_wear;
`;

// The two poles either side of the clear aisle have their own sockets.
// Compute both candidates in the short arc on both tiers.
export const ARENA_SOCKETS = /* glsl */ `
float poleGap(float angle,float r) {
  float t=mod(angle+1.57079633+6.28318531,6.28318531)-.2268928;
  float stepA=5.8293997/39.;
  float i=clamp(floor(t/stepA+.5),0.,39.);
  float d=abs(t-stepA*i+(i==9.?2./32.2:0.))*32.2;
  if(i==8.)d=min(d,abs(t-stepA*9.+2./32.2)*32.2);
  return length(vec2(r-32.2,d));
}
`;

export const DUEL_PARS = DUEL_VARYING+JEWEL_GGX+AGX_PUNCHY_GLSL+ARENA_SOCKETS+FAN_SHADOW+/* glsl */ `
uniform sampler2D tGateReflection, tFinishScan, tDuelLight;
uniform float uGateParallax, uDuelProbe, uFinishScan, uDuelLight, uFanShadow;
`+gateProbeGlsl(1)+/* glsl */ `
vec3 courtHorizon(vec3 ray,vec3 p,float rough) {
  vec3 delta=p-vec3(-9.,1.23,-9.);
  vec2 w=smoothstep(vec2(-9.),vec2(9.),p.xz);
  vec3 a=glossProbe(ray,delta,rough,vec2(0.,0.));
  vec3 b=glossProbe(ray,delta-vec3(0.,0.,18.),rough,vec2(0.,3.));
  vec3 c=glossProbe(ray,delta-vec3(18.,0.,0.),rough,vec2(0.,6.));
  vec3 d=glossProbe(ray,delta-vec3(18.,0.,18.),rough,vec2(0.,9.));
  return mix(mix(a,b,w.y),mix(c,d,w.y),w.x);
}

float courtTrace(float d,float band,float pixel) {
  return clamp(.5+(band-abs(d))/pixel,.0,1.)*min(1.,2.*band/pixel);
}
vec3 chiselled(vec3 world) {
  int mat=int(vCourtNormal.w+.5);
  vec3 p=world-vec3(-35.,120.,-485.);
  vec2 q=vec2(p.x-p.z,-p.x-p.z)*.70710678;
  float r=length(q);
  vec4 lighting=texture2D(tDuelLight,.5+p.xz/70.);
  vec3 fissure=uFinishScan*(texture2D(tFinishScan,q*.342+.71).bgr-.5);
  vec3 bedrock=uFinishScan*(texture2D(tFinishScan,q*.052+.113).rgb-.5);
  float angle=atan(q.y,q.x+.00001);
  vec3 fine=texture2D(tFinishScan,q*.631).rgb-.5;
  vec3 mottle=texture2D(tFinishScan,q*.179-.1).bgr-.5;
  vec3 tint=texture2D(tFinishScan,q*.073+.257).rgb-.5;
  vec3 scratch=texture2D(tFinishScan,vec2(q.x-.731*q.y,q.y)*vec2(.554,.088)).rgb-.5;
  fine*=uFinishScan;
  mottle*=uFinishScan;
  tint*=uFinishScan;
  scratch*=uFinishScan;
  vec2 span=max(vec2(.001),fwidth(q));
  float fw=max(.005,.76*length(span));
  vec3 eye=normalize(cameraPosition-world);
  vec3 n=vCourtNormal.xyz/max(.01,length(vCourtNormal.xyz));
  float shade=vCourtFacet.r, scatterTone=vCourtFacet.g-.5, face=vCourtFacet.b;
  float track=exp(-.71*abs(r-15.51))+.79*exp(-.54*abs(r-25.));
  float lane=exp(-.571*min(abs(q.x),abs(q.y)));
  float polish=.56*face+.23*track+.41*lane;
  float soil=clamp(.54-.85*polish+.83*tint.b+.39*mottle.g+.56*(1.-shade),.0,1.);
  float erosion=fine.g+.61*mottle.b+.53*scratch.r;
  float vein=smoothstep(.096,.31,scratch.r+.61*mottle.b-.23*tint.r);
  float edge=1.-shade;
  vec3 limestone=vec3(.348,.316,.282);
  float warm=clamp(.51+.96*scatterTone+1.14*tint.g+.64*mottle.b,.0,1.);
  vec3 material=mix(vec3(.244,.256,.251),limestone,warm);
  float rough=.635-.13*polish;
  float metal=.0;
  float aa=smoothstep(.029,.24,fw);
  float bed=clamp(.21+.88*erosion+.74*soil+.68*bedrock.r,.0,1.);
  // Weathered chips expose a broad irregular margin, then fill
  // with silt. At distance merge fine bevels into their joint.
  float joint=mix(.54,.93,aa);
  float access=shade+edge*joint*(.82+.18*bed);
  float multiplier=exp2(.464*scatterTone+.45*mottle.r+.26*tint.b+.5*fine.r+.23*fine.g-.36*soil);
  vec3 glow=vec3(.0);
  if(mat==1){
    material=mix(vec3(.152,.144,.135),vec3(.276,.241,.194),warm);
    rough=.443;
  }
  if(mat==0||mat==1||mat==5){
    float puddle=smoothstep(.103,.371,-bedrock.r+.73*tint.b+.34*scratch.r-.1*lane);
    float impact=smoothstep(.169,.38,scratch.r+.66*fissure.b+.095*tint.g);
    float roughBreak=smoothstep(.11,.247,.36*edge+.93*fissure.g+.23*fine.r-.05);
    float boundary=min(abs(r-26.38),abs(r-13.83));
    float foot=exp(-.62*boundary)*(.65+.35*soil);
    multiplier*=exp2(.91*bedrock.b+.64*fine.b+.415*mottle.b+.55*fissure.g-.47*foot);
    multiplier*=1.-.49*roughBreak*(.23+edge*.76)-.182*impact;
    material*=mix(vec3(1.),vec3(.498,.446,.389),puddle*(1.-.38*lane));
    rough-=.319*puddle;
  }
  if(mat==0||mat==1){
    float grout=exp(-9.*min(abs(r-13.81),abs(r-26.395)));
    material*=1.-.39*grout;
    material*=mix(vec3(1.),vec3(.581,.551,.475),soil*soil);
    float rubbed=smoothstep(.12,.34,.77*scratch.r+.56*fine.r+.94*tint.b);
    material+=vec3(.031,.027,.023)*rubbed*polish;
  }
  if(mat==5){
    material=mix(vec3(.076,.066,.067),vec3(.148,.137,.135),warm);
    rough=.57;
    float gap=poleGap(angle,r);
    float pool=exp(-3.2*max(.0,gap-.5));
    float damp=pool*clamp(.86+2.47*erosion,.0,1.);
    access*=1.-.72*pool;
    material*=mix(vec3(1.),vec3(.53,.394,.298),damp);
    material*=1.-.51*exp(-6.6*abs(r-30.4));
    rough-=.31*damp;
  }
  if(mat==2 || mat==4) {
    // Dark inlaid serpentine with traces of blue-green copper oxide
    // around the bronze. The script and trigram solids remain above.
    material=mix(vec3(.026,.025,.023),vec3(.039,.062,.054),warm);
    rough=.286+.096*face;
    float halfWidth=mat==2?2.30:.7;
    float dist=abs(r-(mat==2?10.9:27.1));
    float fillet=courtTrace(dist-halfWidth+.093,.042,fw);
    float inside=courtTrace(dist-halfWidth+.185,.018,fw);
    material=mix(material,vec3(.361,.219,.081),fillet+.53*inside);
    metal=.76*(fillet+inside);
    float lin=min(abs(r-8.705),abs(r-12.695));
    if(mat==2) glow=vec3(.019,.126,.111)*exp(-7.2*lin);
    else glow=vec3(.046,.019,.004)*exp(-2.4*dist)*(.77+fine.g);
    material*=1.-.44*exp(-7.*abs(r-8.59));
    float spill=max(.0,(lighting.a*255.-3.)/252.);
    glow=mix(glow,(mat==2?vec3(.019,.121,.106):vec3(.086,.037,.01))*spill,uDuelLight);
  }
  if(mat==3||mat==8) {
    float stamp=mat==3?abs(r-(r<10.?7.8:13.5)):0.;
    float k=mat==3?(r<10.?.38:.295):0.;
    float ridge=mat==3?courtTrace(stamp-k+.068,.046,fw):face;
    float groove=mat==3?courtTrace(stamp-k+.149,.019,fw):0.;
    float patina=smoothstep(.12,.46,.84*soil+.96*fine.b+.43*tint.g-.65*ridge);
    vec3 gold=mix(vec3(.427,.195,.051),vec3(.941,.55,.149),ridge);
    material=mix(gold,vec3(.023,.118,.078),.79*patina);
    material*=1.-.52*groove;
    material*=exp2(.65*erosion+.78*fine.b);
    metal=.847-.56*patina;
    rough=.344+.146*patina-.12*ridge;
  }
  if(mat==6) {
    // Same handedness, centres and 0.16 eye radii as arena.py. A fine
    // hammered gold joint follows the two inner semicircles and eyes.
    float h=q.y>=.0?1.:-1.;
    float arc=length(q-vec2(.0,3.7*h));
    float fish=h*(3.7-arc);
    if(q.x*h<.0)fish=h*3.7;
    float disk=arc-1.184;
    if(disk<.0)fish=-fish;
    if(abs(disk)<fw)fish=h*disk;
    float yin=smoothstep(-fw*.51,fw*.51,fish);
    float channel=min(min(abs(arc-3.7)+(q.x*h<.0?18.:.0),abs(disk)),abs(r-7.37));
    float line=courtTrace(channel,.056,fw);
    // Lay the two faces in bonded courses of cut stone, with the two
    // circular eyes turned out of whole blocks. Evaluate the horizontal
    // and vertical joints at their own pixel widths at grazing angles.
    vec2 size=vec2(2.47,1.235);
    vec2 stone=q/size;
    stone.x+=.5*mod(floor(stone.y),2.)+.37;
    vec2 cell=floor(stone);
    vec2 uv=fract(stone)-.5;
    vec2 gap=(.5-abs(uv))*size;
    float field=smoothstep(-.025,.025,disk)*(1.-line);
    float joint=max(courtTrace(gap.x,.014,span.x),courtTrace(gap.y,.014,span.y))*field;
    vec3 grain=fract(vec3(cell.xyx)*vec3(.1031,.103,.0973));
    grain+=dot(grain,grain.yzx+33.33);
    grain=fract((grain.xxy+grain.yzz)*grain.zyx)-.5;
    vec2 slip=sign(uv)*exp(-gap*33.)*clamp(.059/span,.0,1.);
    vec2 tilt=field*(.009*grain.xz+.19*slip);
    n.xz+=vec2(tilt.x-tilt.y,-tilt.x-tilt.y)*.70710678;
    // Calcite seams cross the pale stone. The polished basalt retains
    // light veins and a roughened lip where the bronze was let in.
    float trace=(.42+.36*grain.z*field)*scratch.r+.53*mottle.b-.29*tint.r+.33*fine.r+
                .31*fissure.b+.18*bedrock.g+field*.093*grain.y;
    float mineral=smoothstep(.046,.201,trace);
    float inclusion=1.-smoothstep(.003,.057,abs(trace-.173));
    vec3 ebony=mix(vec3(.009,.013,.016),vec3(.041,.053,.052),.56*mineral+.26*inclusion);
    vec3 marble=mix(vec3(.486,.453,.398),vec3(.222,.226,.212),.58*mineral+.27*inclusion+.15*vein);
    material=mix(marble,ebony,yin)*(1.-.72*joint);
    float lip=exp(-18.*abs(channel-.072));
    material*=1.-.41*lip;
    vec3 brass=mix(vec3(.582,.277,.071),vec3(.974,.596,.178),clamp(.37+1.7*erosion,.0,1.));
    material=mix(material,brass,.94*line);
    rough=.178+.101*soil+.044*warm+.221*joint+.098*lip;
    metal=.78*line;
    float scratchLight=smoothstep(.128,.276,.89*scratch.r+.34*mottle.g+.51*fissure.r);
    multiplier=exp2(1.05*mottle.r+.72*tint.g+.76*fine.b-.33*scratchLight+.47*fissure.g+.328*field*grain.y);
    rough+=.084*scratchLight+.136*field*grain.x;
  }
  if(mat==7) {
    material=mix(vec3(.146,.137,.125),vec3(.31,.281,.24),warm);
    rough=.596;
  }
  material*=multiplier;
  // At a grazing angle the 16 mm slopes cover a fraction of a
  // fragment. Blend their normal back into the cut bed.
  if(mat==0||mat==1||mat==5) n=normalize(mix(n,vec3(.0,1.,.0),edge*mix(.19,.96,aa)));
  vec3 bump=vec3(fine.g,.0,fine.r)*.31+vec3(mottle.g,.0,mottle.r)*.15;
  n=normalize(n+bump*(mat==6?.347:.73));
  rough=clamp(rough+.113*mottle.g+.089*fine.r,.161,.785);
  vec3 ray=reflect(-eye,n);
  vec3 sun=vec3(-.94397,.12187,.30671);
  vec3 key=vec3(-.8474,.45399,.27534);
  float useMap=mat<7?uDuelLight:.0;
  vec3 fans=vec3(0.);
  if(useMap*uFanShadow>.0) fans=fanShadow(p,fw,lighting.rg);
  // Near each moving panel look past the old static cloth in the live
  // depth map. The plate supplies all local blockers, even the rods.
  // Without the plate, retain the ordinary live shadow.
  float light=1.-cragUmbra(world+sun*fans.z,vec3(0.,1.,0.));
  float keyLight=mix(.49+.51*light,lighting.g*(1.-fans.y),useMap);
  light=min(light,mix(1.,lighting.r*(1.-fans.x),useMap));
  access*=mix(1.,max(.14,lighting.b),useMap);
  float facing=clamp(dot(n,eye),.0,1.);
  vec3 env=vec3(.321,.447,.658);
  vec3 fill=mix(vec3(.217,.166,.137),env,.5+.5*n.y);
  vec3 a=vec3(9.28,4.8256,2.1344)*light;
  vec3 b=vec3(2.4,1.728,1.2)*keyLight;
  vec3 lambert=fill+.31831*(a*max(.0,dot(n,sun))+b*max(.0,dot(n,key)));
  float width=clamp(pow(rough,4.)+.003,.005,.878);
  vec3 spec=a*jewelHighlight(n,eye,sun,width)+b*jewelHighlight(n,eye,key,width);
  vec3 f0=mix(vec3(.042),material,metal);
  vec3 fres=f0+max(vec3(1.-rough)-f0,vec3(.0))*pow(1.-facing,5.);
  vec3 diffuse=material*(1.-metal)*lambert;
  vec3 lit=sectAgxPunchy(2.2974*(access*(diffuse+.73*f0*min(vec3(7.),spec))+glow));
  if(uDuelProbe>.0 && r<14.11)env=courtHorizon(ray,p,rough);
  else env*=mix(.078,.33+.137*light,smoothstep(-.06,.38,ray.y));
  lit+=env*fres*access*(1.-.66*rough);
  lit*=1.-.11*edge;
  return lit;
}
`;


// The luminous seams were poured as two 21 cm annuli and .546 m strokes.
// Thin them toward their oxidized shoulders. The centre still transmits
// blue-green light through the body of the cloudy quartz.
export const BAGUA = /* glsl */ `
uniform sampler2D tFinishScan;
uniform float uFinishScan;
vec3 baguaInlay(vec3 base, vec3 world) {
  vec2 p=world.xz-vec2(-35.,-485.);
  float r=length(p);
  vec2 u=vec2(p.x+.45*p.y,p.y);
  vec3 vein=(texture2D(tFinishScan,u*vec2(.684,1.4)).rgb-.5)*uFinishScan;
  vec3 grain=(texture2D(tFinishScan,p*.1721).rgb-.5)*uFinishScan;
  float px=max(.001,fwidth(r));
  float bar=abs(mod(r-10.28,.84)-.42);
  float span=abs(mod(atan(p.y,p.x+.0001)+.392699,.785398)-.392699);
  if(span>.16 || abs(r-10.7)>1.15)bar=.103;
  float arc=abs(abs(r-10.7)-1.995);
  float d=mix(.273-bar,.105-arc,step(1.78,abs(r-10.7)));
  float metal=(1.-smoothstep(.009,.036+.57*px,d-.032*vein.b))*min(1.,.049/px);
  float bed=.31+.158*smoothstep(.0,.11,d);
  float mark=smoothstep(.055,.273,.76*grain.b+.47*vein.b+.77*vein.g);
  float transmission=bed*exp2(1.6*vein.g+1.17*grain.r+.64*vein.r)*(1.-.63*mark);
  vec3 gleam=vec3(.142,.09,.038)*max(.0,.83+1.3*vein.g+.64*grain.g);
  vec3 turquoise=base*transmission*vec3(.76,.91,.807)+vec3(.011,.039,.029);
  return mix(base,mix(turquoise,gleam,metal*.88),step(8.55,r)*step(r,12.85));
}
`;
