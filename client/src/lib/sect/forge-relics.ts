/**
 * Fired glaze, nephrite, cast bronze and silk for the forge's project ring.
 * One program for the whole assembly. Dimensions here are local metres,
 * before the ring rotation. Slot numbers come from forge-relics.mjs.
 */
import { gateProbeGlsl } from "./gate-probe";
import { AGX_PUNCHY_GLSL } from "./glsl";
import { JEWEL_GGX } from "./jewel";
import { RELIC_SHADOW } from "./forge-shadow";
import { FORGE_FIRE } from "./forge-fire";

export const RELIC_VARYING = /* glsl */ `
varying vec3 vRelic, vProfile;
varying vec4 vRelicNormal;
varying vec4 vRelicLight;
`;
export const RELIC_VERTEX = /* glsl */ `
  vRelic=position*2.25;
  vProfile=_alloy.rgb*2.-1.;
  vec3 castN=mat3(modelMatrix)*vProfile;
  vRelicNormal=vec4(castN/max(.001,length(castN)),_alloy.a*255.);
  vRelicLight=vec4(_light.rgb,_light.a*255.);
`;

const materials = /* glsl */ `
uniform sampler2D tGateReflection, tFinishScan, tSilversmith;
uniform float uGateParallax, uProbeOn, uFinishScan, uFiligree, uRelicTime;

${JEWEL_GGX}
// Project into object space. Blending three independent projections
// keeps the grain isotropic on the round shoulder of the fruit and bell.
vec3 skin(vec3 p, vec3 weight) {
  return uFinishScan*(weight.x*texture2D(tFinishScan,p.yz).rgb
                    +weight.y*texture2D(tFinishScan,p.zx).rgb
                    +weight.z*texture2D(tFinishScan,p.xy).rgb-.5);
}
vec3 inlayColor(int a) {
  if(a==0) return vec3(.362,.172,.068);    // chased bronze
  if(a==1) return vec3(.911,.558,.137);    // gold
  if(a==2) return vec3(.294,.013,.011);    // carved cinnabar
  if(a==3) return vec3(.027,.011,.008);    // lacquer
  if(a==4) return vec3(.282,.011,.015);    // dyed cord
  if(a==5) return vec3(.441,.181,.029);    // brocade
  if(a==6) return vec3(.008,.004,.003);    // ink
  if(a==7) return vec3(.014,.009,.021);    // black silk
  if(a==8) return vec3(.262,.123,.033);    // bamboo
  if(a==9) return vec3(.789,.219,.026);    // swept flame
  if(a==10) return vec3(.018,.119,.071);   // jade
  if(a==11) return vec3(.046,.236,.148);
  if(a==12) return vec3(.229,.351,.282);   // celadon
  if(a==13) return vec3(.528,.521,.392);
  if(a==14) return vec3(.529,.254,.046);
  if(a==15) return vec3(.493,.022,.014);
  if(a==16) return vec3(.477,.352,.185);
  if(a==17) return vec3(.656,.184,.129);
  if(a==18) return vec3(.044,.12,.018);
  if(a==19) return vec3(.684,.596,.47);
  if(a==20) return vec3(.018,.271,.233);   // inlaid lines
  if(a==21) return vec3(.521,.243,.044);
  if(a==22) return vec3(.623,.596,.54);
  if(a==23) return vec3(.104,.024,.009);
  if(a==24) return vec3(.062,.044,.037);
  if(a==25) return vec3(.538,.282,.073);
  if(a==26) return vec3(.591,.463,.343);
  return vec3(.018,.157,.168);
}
`;

export function relicFragment() {
  return RELIC_VARYING+AGX_PUNCHY_GLSL+RELIC_SHADOW+materials+gateProbeGlsl(1)+FORGE_FIRE+/* glsl */ `
vec3 mobile(vec3 p) {
  vec3 local=vRelic;
  int mat=int(floor(vRelicNormal.w+.5));
  int piece=int(floor(vRelicLight.w+.5));
  float access=vRelicLight.x, clean=vRelicLight.y;
  float depth=vRelicLight.z*vRelicLight.z;
  vec3 face=cross(dFdx(p),dFdy(p));
  face*=inversesqrt(max(dot(face,face),1.e-16));
  vec3 eye=normalize(cameraPosition-p);
  vec3 n=vRelicNormal.xyz/max(.03,length(vRelicNormal.xyz));
  if(dot(n,face)<.0) n=-n;
  n=normalize(mix(face,n,smoothstep(.32,.87,dot(n,face))));
  vec3 normWidth=fwidth(n);
  vec3 material=inlayColor(mat);
  float glow=.5+.5*sin(dot(p,vec3(.36,.279,.25))+.92*uRelicTime);
  vec2 uv=vec2(local.x+.532*local.y,local.z-.416*local.y-.11*local.x);
  vec3 weight=vProfile*vProfile;
  weight*=weight;
  weight/=max(.0001,weight.x+weight.y+weight.z);
  vec3 grit=skin(local*1.538,weight);
  vec3 broad=skin(local*.413+vec3(.217,.03,.349),weight);
  vec3 scale=(texture2D(tFinishScan,uv*vec2(1.97,.231)+.731).rgb-.5)*uFinishScan;
  float speck=.49*grit.g+.68*broad.r;
  float crack=smoothstep(.049,.21,broad.b-.68*grit.r+.238*broad.g);
  float soil=clamp(.84*(1.-clean)+.54*(1.-access),.0,1.);
  if(piece==4) {
    // The lower bowl catches sky and pavement between two gilded seams.
    access=max(.54,access);
    soil*=.57;
  }
  if(piece==2) {
    // The guwen studs sink slightly into the jade. Light diffuses
    // through both sides of the tablet, including the roots of the studs.
    access=mix(access,.91,.44);
    soil*=.57;
  }
  float frost=clamp(.61+1.29*broad.g+.61*grit.b,.0,1.);
  float rough=.634, metallic=.0, scatter=.0;
  vec3 emission=vec3(.0);
  bool brass=mat==0 || mat==1 || mat==22 || mat==24 || mat==25;
  bool jade=mat==10 || mat==11 || mat==12 || mat==13;
  float rim=pow(1.-clamp(dot(n,eye),.0,1.),3.);
  vec3 warm=vec3(.57,.269,.075);
  if(brass || mat==9 || mat==21) {
    float coat=(mat==1 ? .119:.427)+1.12*soil+.83*speck-.18*n.y;
    float oxide=smoothstep(.13,.73,coat);
    metallic=mix(.96,.24,oxide);
    rough=(mat==1 ? .232:.31)+.19*oxide+.09*crack;
    vec3 tarnish=mat==0 ? vec3(.043,.155,.114) : vec3(.175,.077,.013);
    if(mat==22 || mat==24) tarnish=vec3(.072,.061,.039);
    material=mix(material,tarnish,oxide);
    if(mat==21) emission=vec3(.621,.257,.017)*(.9+.22*glow);
    if(mat==9) {
      float flame=smoothstep(1.36,2.1,length(local.xz)+.13*speck);
      material=mix(warm,vec3(.598,.093,.008),flame);
      emission=vec3(.922,.137,.003)*(.11+.46*flame)*(.47+.53*glow);
      if(piece==12) emission=vec3(2.88,.722,.047)*(.81+.25*glow);
    }
  } else if(jade || mat==20 || mat==27) {
    rough=.241+.21*crack;
    float body=exp(-2.83*depth);
    scatter=.173+.493*body;
    material*=mix(vec3(.49,.62,.537),vec3(1.1,1.05,.982),frost);
    float intrusion=smoothstep(.076,.206,.84*broad.b+.642*broad.g+.103*grit.b);
    material=mix(material,material*vec3(.721,.491,.314),intrusion);
    if(mat==10 || mat==11) {
      material*=exp2(-1.11*crack+1.1*speck);
      material=mix(material,vec3(.352,.45,.328),.23*frost*body);
      emission=vec3(.023,.153,.092)*body*(.47+.5*glow)*frost;
    }
    if(mat==20) emission=vec3(.064,.425,.341)*(.61+.35*glow);
    if(piece==2) {
      material=mix(material,vec3(.421,.296,.138),.61*intrusion);
      emission=vec3(.016,.089,.052)*(.41+.65*frost);
    }
    if(piece==13) material*=vec3(.692,1.,.88);
  } else if(mat==2 || mat==3) {
    rough=.24+.186*crack+.13*soil;
    material*=exp2(1.217*speck);
  } else if(mat==8 || mat==23) {
    float stripe=sin((local.x+.37*local.y)*211.+scale.g*4.);
    float patina=smoothstep(.026,.217,scale.g+broad.r);
    material*=exp2(1.18*scale.r+.44*broad.b+.063*stripe);
    material=mix(material,vec3(.172,.057,.017),patina*.63);
    rough=.413+.126*crack;
  } else if(mat==17) {
    // A pale golden shoulder in the pink skin, with a fine velvet edge.
    float crown=dot(vProfile,vec3(.0,.29552,.95533));
    float blush=smoothstep(-.59,.644,crown+.84*broad.b+.293*grit.r+.13*sin(local.x*19.+.871*local.z));
    material=mix(vec3(.601,.313,.116),vec3(.559,.039,.049),blush);
    material*=exp2(.456*grit.r+.436*broad.r);
    scatter=.23;
    rough=.83;
    emission=vec3(.24,.077,.036)*rim;
  } else {
    scatter=(mat==6 || mat==7) ? .0:.16;
    rough=.71;
    material*=exp2(.37*grit.r+.27*broad.g);
    if(mat==5 || mat==14) {
      metallic=.52;
      rough=.378;
    }
  }

  // Spiral ridges on the girt of the bell and the two facing wheel
  // cheeks. Unwrap in the casting's own coordinates, before it turns.
  vec2 around=piece==3||piece==4 ? local.xy:local.xz;
  if(piece==2) around.y-=.334;
  float rad=max(.01,length(around));
  float theta=atan(around.y,around.x+.0001);
  vec2 profile=vec2(theta*1.2732395,rad*2.8);
  if(piece==3) profile=vec2(theta*.95493,local.z*1.91+.773);
  if(piece==4) profile=vec2(theta*1.90986,local.z*2.2);
  vec3 marks=textureLod(tSilversmith,profile,clamp(log2(117.*length(fwidth(local))),.0,5.)).rgb;
  float relief=.0;
  float gilt=.0;
  if(piece==1) {
    relief=1.-smoothstep(.153,.236,abs(rad-1.11));
    gilt=.74*smoothstep(.1,.145,abs(rad-1.11));
  }
  if(piece==2) relief=smoothstep(1.01,1.07,rad)*(1.-smoothstep(1.22,1.288,rad));
  if(piece==3) relief=step(local.z,-.32);
  if(piece==4) relief=.81;
  relief*=uFiligree;
  float cut=relief*(marks.b-.356);
  vec2 slope=(marks.rg-.5)*relief;
  if(piece==1 || piece==3 || piece==4 || piece==2) {
    material*=exp2(1.61*cut);
    float gold=clamp((.16*relief+gilt)*smoothstep(.27,.61,marks.b),.0,1.);
    material=mix(material,warm,gold);
    metallic=mix(metallic,.92,gold);
  }
  ForgeEmitter plume=forgeEmitter(uRelicTime);
  vec3 relative=p-hearth;
  vec3 toFire=plume.center-relative;
  vec3 heatDir=normalize(toFire);
  float day=1.-cragUmbra(p,face);
  float directSun=watchRelic(p,face,forgeSun,0.)*day;
  float secondary=watchRelic(p,face,forgeKey,1.);
  float facing=clamp(dot(n,eye),.0,1.);
  vec3 abrasion=grit*.131+scale*.034;
  vec3 tangent=cross(n,abs(n.y)<.986 ? vec3(0.,1.,0.) : vec3(1.,0.,0.));
  tangent*=inversesqrt(max(.0001,dot(tangent,tangent)));
  vec3 patina=(slope.x*tangent+slope.y*cross(n,tangent));
  n=normalize(n+abrasion*.6+.62*patina);
  vec3 ray=reflect(-eye,n);
  rough=clamp(rough+.131*grit.r+.061*broad.b,.21,.91);
  vec3 metal=mix(vec3(.043),material,metallic);
  vec3 film=metal+max(vec3(1.-rough)-metal,vec3(.0))*pow(1.-facing,5.);
  float width=clamp(rough*rough*rough*rough+.061*dot(normWidth,normWidth),.005,.96);
  vec3 key=vec3(2.4,1.728,1.2)*secondary;
  vec3 light=vec3(8.728,4.5386,2.007)*directSun;
  // At the low end of the orbit the lip of the vessel hides the roots
  // of the fire. Estimate its solid angle from the actual moving point.
  float radius=max(3.136,length(relative.xz));
  float atRim=mix(plume.center.y,relative.y,3.136/radius);
  float openFire=smoothstep(5.94,7.56,atRim);
  float solidAngle=12.8/(9.+dot(toFire,toFire));
  vec3 sky=mix(vec3(.331,.225,.152),vec3(.317,.479,.689),clamp(.5+.5*n.y,.0,1.));
  vec3 diffuse=sky*access;
  diffuse+=.31831*(light*max(.0,dot(n,forgeSun))+key*max(.0,dot(n,forgeKey)));
  diffuse+=plume.light*solidAngle*openFire*(.059+.93*max(.0,dot(n,heatDir)));
  vec3 spec=light*jewelHighlight(n,eye,forgeSun,width)+key*jewelHighlight(n,eye,forgeKey,width);
  vec3 sun=vec3(1.,.81,.58)*(.25+.72*day);
  float backlight=max(.0,dot(-n,forgeSun));
  diffuse+=scatter*(sun*(.37+backlight)+sky)*(.93-.54*soil);
  float tint=clamp(1.03-.562*soil+(brass ? .61:.173)*speck,.34,1.36);
  vec3 color=material*(1.-metallic)*diffuse*tint;
  color+=metal*min(vec3(8.),spec)*(.42+.58*clean);
  color+=emission*(.31+.77*access);
  if(mat==21) color+=vec3(.62,.238,.052);
  if(mat==6) color*=.41;
  vec3 reflection=sky;
  if(uProbeOn>.0 && rough<.723) {
    vec3 delta=p-vec3(107.676,104.,-329.769);
    reflection=glossProbe(ray,delta,rough,vec2(.0,9.));
  }
  if (rough<.79 && dot(ray,heatDir)>.32) {
    // Test the reflected ray against the near edge of the bowl. On
    // rough metal the widened cone sees only part of the flame here.
    float approach=max(.1,-dot(relative.xz,ray.xz)/radius);
    float distanceToRim=(radius-3.136)/approach;
    float height=relative.y+distanceToRim*ray.y;
    float cone=.096+rough*rough*distanceToRim;
    float flameSeen=smoothstep(6.52-cone,6.52+cone,height);
    float gloss=1.-smoothstep(.49,.79,rough);
    reflection+=plume.light*flameSeen*gloss*flameImage(plume,relative,ray,rough);
  }
  color=sectAgxPunchy(max(.0,tint-.063)*2.2974*color);
  color+=film*reflection*(.227+.844*access)*(1.-.49*rough)*(mat==6 ? .11:1.);
  return max(vec3(.0),color);
}
`;
}
