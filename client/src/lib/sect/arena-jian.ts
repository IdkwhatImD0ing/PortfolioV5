/** The blunt sword of the arena. Slots are authored by arena-jian.mjs.
 * Its grade and atmospheric veil still come from the ordinary scene.
 */
import { gateProbeGlsl } from "./gate-probe";
import { AGX_PUNCHY_GLSL } from "./glsl";
import { JEWEL_GGX } from "./jewel";

export const JIAN_VARYING = /* glsl */ `
varying vec3 vForged, vEyeSmith;
varying vec4 vTempered, vJianLight;
`;

export const JIAN_VERTEX = /* glsl */ `
  vForged = position*40.25 - vec3(0.,0.,26.);
  vTempered = vec4(normalize(mat3(modelMatrix)*(_alloy.rgb*2.-1.)), _alloy.a*255.);
  vJianLight = _light;
  vEyeSmith=(cameraPosition - (modelMatrix*vec4(position,1.)).xyz)*mat3(modelMatrix);
`;

export const JIAN_FRAGMENT = JIAN_VARYING + JEWEL_GGX + AGX_PUNCHY_GLSL + /* glsl */ `
uniform sampler2D tFinishScan, tGateReflection, tTemper;
uniform float uFinishScan, uGateParallax, uJianProbe, uTemper;
` + gateProbeGlsl(1) + /* glsl */ `
vec3 bladeProbe(vec3 p,vec3 ray,float rough) {
  float id=clamp((p.y-122.)/9.,0.,2.99999);
  float band=floor(id);
  vec3 stepY=vec3(-.03706,1.,-.11158);
  vec3 delta=p-vec3(-63.28427,144.,-513.28427)-stepY*(9.*band-22.);
  vec3 a=glossProbe(ray,delta,rough,vec2(0.,band*3.));
  vec3 b=glossProbe(ray,delta-stepY*9.,rough,vec2(0.,(band+1.)*3.));
  return mix(a,b,smoothstep(.0,1.,id-band));
}

// Reflectance at normal incidence of metal, diffuse albedo of cord,
// soft leather or nephrite. The three blade bands come from the
// original hammer strikes. There is no new sharpened cutting edge.
vec3 stockMetal(int id) {
  if(id==0) return vec3(.078,.085,.091);
  if(id==1) return vec3(.153,.141,.133);
  if(id==2) return vec3(.417,.424,.418);
  if(id<=5) return vec3(.081,.073,.069);
  if(id==6) return vec3(.044,.109,.118);
  if(id==7) return vec3(.334,.148,.063);
  if(id==8) return vec3(.539,.262,.073);
  if(id==9) return vec3(.829,.473,.133);
  if(id==10)return vec3(.978,.697,.291);
  if(id==11)return vec3(.023,.153,.114);
  if(id==12)return vec3(.157,.428,.294);
  if(id==13)return vec3(.276,.699,.555);
  if(id==14)return vec3(.198,.027,.012);
  if(id==15)return vec3(.081,.023,.011);
  if(id==16)return vec3(.017,.011,.011);
  return vec3(.147,.082,.043);
}
vec3 tempered(vec3 p, float pulse) {
  vec3 q=vForged;
  int id=int(floor(vTempered.w+.5));
  float sky=vJianLight.b, access=vJianLight.a;
  bool stone=id>=11 && id<=13;
  bool trim=id>=7 && id<=10;
  vec3 eye=normalize(cameraPosition-p);
  vec3 plane=cross(dFdx(p),dFdy(p));
  plane*=inversesqrt(max(dot(plane,plane),1.e-16));
  vec3 n=vTempered.xyz/max(length(vTempered.xyz),.04);
  if(dot(n,plane)<.0)n=-n;
  n=normalize(mix(plane,n,smoothstep(.31,.79,dot(n,plane))));
  vec3 spread=fwidth(n);

  // Salt blooms in the recesses, temper colours and the long marks
  // of the draw file. Work in metres so the grain follows the sword.
  vec2 uv=q.xz+vec2(.589,-.461)*q.y;
  vec3 mottled=uFinishScan*(texture2D(tFinishScan,.137*uv).rgb-.5);
  vec3 marks=uFinishScan*(texture2D(tFinishScan,1.591*uv).bgr-.5);
  vec2 drag=vec2(.921*uv.x-.061*uv.y,.276*uv.y+.083*uv.x);
  vec3 file=uFinishScan*(texture2D(tFinishScan,drag+.075*mottled.rg).rgb-.5);
  vec2 uvBlade=vec2(.25+.5*step(0.,q.y)+q.x/13.44, -q.z/26.88);
  vec2 uvGrad=vec2(q.x/13.44,-q.z/26.88);
  vec4 weld=textureGrad(tTemper,uvBlade,dFdx(uvGrad),dFdy(uvGrad));
  float forged=uTemper*smoothstep(-26.66,-26.04,q.z);
  float cut=forged*(weld.b-.51);
  float heat=forged*clamp((weld.a*255.-4.)/251.,0.,1.);
  float salt=smoothstep(.21,.55,.57*(1.-access)+.61*marks.b+.75*mottled.r+.053);
  vec3 color=stockMetal(id);
  float metal=id<11?.89:.0;
  float rough=stone?.207:id>=14?.694:trim?.292:.389;
  float polish=smoothstep(.68,.985,access);
  float tint=exp2(.64*mottled.r+1.26*marks.g-.63*(1.-access));
  float oxide=trim?.71*salt:.0;
  vec3 glow=vec3(.0);
  if(trim) {
    tint*=1.21;
    metal=.831;
    rough-=.021;
  }
  if(id<=2){
    rough=id==2?.263:id==1?.35:.443;
    tint*=exp2(.42*file.g-.29*file.r+1.52*cut);
    rough=rough+.027-.115*cut;
    color*=vec3(.7,.628,.602);
    color*=mix(vec3(1.047,.85,.79),vec3(.791,.987,1.13),smoothstep(-.23,.31,mottled.b+file.g));
    // A few intermittent welds in the spine remain hot. The radiant
    // filaments are the actual inset broken ribbons from arena.py.
    color+=vec3(.136,.021,.006)*heat;
    glow+=vec3(.229,.023,.003)*heat*heat*sqrt(heat)*pulse*exp2(.85*marks.r+.68*cut);
    metal=.832;
  }
  if(stone) {
    color*=exp2(mottled.g+.93*marks.r+.68*file.g);
    glow+=color*(id==11?.059:id==12?.15:.671)*sky;
  }
  if(stone) {
    vec2 near=q.xz-vec2(0.,1.31);
    if(length(near)<.853 && abs(q.y)>2.) {
      // Follow the eye into the lens. A much smaller emitting core
      // scatters through a cloudy, weakly veined nephrite shell.
      vec3 E=normalize(vEyeSmith);
      float thickness=max(.01,abs(q.y)-2.061);
      vec2 centre=near-.62*thickness*E.xz;
      float l=length(centre);
      float cloud=.37*marks.b+.88*mottled.r+.37*file.b;
      float core=exp2(-28.*l*l);
      float cloudLight=exp2(-4.6*l*l+cloud);
      glow+=vec3(.14,.871,.789)*(.213*cloudLight+.841*core)*pulse;
      color=mix(vec3(.008,.064,.057),vec3(.164,.596,.439),clamp(.597*cloudLight+cloud,.0,1.));
      color*=.876+.124*exp2(3.*cloud);
      rough=.172+.052*mottled.r;
    }
  }
  color=mix(color,vec3(.032,.118,.095),oxide);
  metal*=1.-.84*oxide;
  rough=clamp(rough+.134*(1.-polish)+.177*marks.r+.12*file.g+.13*oxide,.188,.923);
  vec3 grain=id<=2?file*.297+marks*.14:marks*.247;
  if(id<=2) {
    vec2 slope=(weld.rg-.5)*forged;
    vec3 strike=vec3(.686,.011,-.724)*slope.x+vec3(-.037,.993,-.111)*slope.y;
    grain=.48*grain+.394*strike;
  }
  n=normalize(n+(grain+mottled*.096)*(stone?.33:1.));
  float nv=clamp(dot(n,eye),.0,1.);
  float width=clamp(pow(rough,4.)+.058*dot(spread,spread),.0037,.91);
  vec3 key=vec3(-.847398,.45399,.275336);
  vec3 sun=vec3(-.943968,.121869,.306714);
  vec3 a=vec3(9.28,4.8256,2.1344)*vJianLight.r*(1.-cragUmbra(p,plane));
  vec3 b=vec3(2.4,1.728,1.2)*vJianLight.g;
  vec3 f0=mix(vec3(.043),color,metal);
  vec3 fres=f0+max(vec3(1.-rough)-f0,vec3(0.))*pow(1.-nv,5.);
  vec3 ambient=mix(vec3(.312,.237,.179),vec3(.313,.466,.697),.5+.5*n.y);
  vec3 lambert=sky*ambient+.31831*(a*max(.0,dot(sun,n))+b*max(.0,dot(key,n)));
  if(stone)lambert+=vec3(.198,.173,.137)*(.71+.47*max(.0,-dot(key,n)))*access;
  vec3 body=color*tint*(1.-metal)*lambert;
  vec3 spec=a*jewelHighlight(n,eye,sun,width)+b*jewelHighlight(n,eye,key,width);
  vec3 result=sectAgxPunchy(2.2974*(body+glow+f0*min(vec3(9.),spec)*(.21+.79*access)));
  vec3 ray=reflect(-eye,n);
  vec3 env=ambient;
  if(uJianProbe>.0 && rough<.694)env=bladeProbe(p,ray,rough);
  result+=fres*env*(.11+.89*sky)*tint*(1.-.44*rough);
  if(stone) {
    // Grazing, polished cap over volume colour. Only the high, bright
    // portion of the reflected sky survives through the milky body.
    float polish=smoothstep(.145,.486,ray.y);
    result+=env*(polish*.211+.28*pow(1.-nv,3.));
    result+=vec3(.38,.46,.54)*smoothstep(.61,.76,ray.y)*polish*(.25+.75*sky);
  }
  if(id==3) {
    float h=clamp(.841+.95*marks.r+1.05*file.g+.91*cut,.2,1.);
    result=vec3(1.63,.18*h*h,.023*h*h)*pulse*h*h;
  }
  return max(vec3(0.),result);
}
`;
