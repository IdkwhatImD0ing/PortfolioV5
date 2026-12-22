import { MeshBasicMaterial } from "three";
import { CRAG_PARS, cragShadows } from "./crags";
import { finishScan } from "./finish-maps";
import { ENV_GLSL, getNoiseTexture, patchMaterial, SECT_ENV, SECT_LIVE, SECT_PULL } from "./materials";

const varyings = /* glsl */ `
  varying vec3 vStudyNormal;
  varying vec3 vStudyPosition;
  varying vec4 vStudyDetail;
  varying vec3 vStudyAxis;
`;

const light = /* glsl */ `
  uniform float uStudyDay;
  #ifdef STUDY_SCAN
    uniform sampler2D tFinishScan;
    uniform float uFinishScan;
  #else
    uniform sampler2D tStudyFibre;
  #endif

  float studyType(float id) {
    return 1.-step(.25,abs(vStudyDetail.z-id));
  }
  vec3 studyRay(vec3 world) {
    return normalize(vec3(world.x*vStudyAxis.y-world.z*vStudyAxis.x,
      world.y*vStudyAxis.z,dot(world.xz,vStudyAxis.xy)));
  }
  // Intersection with the horizontal rim of the round roof. At the
  // higher source angle its shadow can reach the far bench. The low
  // sun illuminates the underside of the beams above the near opening.
  float studyClear(vec3 l, float spread) {
    float t = max(0.,1.974-vStudyPosition.y)/max(.04,l.y);
    float r = length(vStudyPosition.xz+l.xz*t);
    float blur = .032+t*spread;
    return 1.-smoothstep(.0,.146,t)*(1.-smoothstep(4.31-blur,4.31+blur,r));
  }
  // Rough dielectric and bronze highlights. Integrate the normal
  // variation across a pixel so that narrow tile rolls do not sparkle.
  float studyGlint(vec3 n, vec3 l, vec3 v, float width) {
    float nl = max(.0,dot(n,l)), nv = max(.017,dot(n,v));
    float nh = clamp(dot(n,normalize(l+v+vec3(0.,.0001,0.))),0.,1.);
    float d = 1.+nh*nh*(width-1.);
    float g = nl*sqrt(width+(1.-width)*nv*nv)+nv*sqrt(width+(1.-width)*nl*nl);
    return .5*width*nl/(d*d*g);
  }
  vec3 studyLight(vec3 base) {
    vec3 n = normalize(vStudyNormal), p = vStudyPosition;
    vec3 eye = normalize(cameraPosition-vSectWorld);
    vec3 sun = uSectEnvSunDir;
    vec3 key = vec3(-.8474,.45399,.27534);
    vec3 moon = normalize(vec3(1839.3,1708.2,-5940.5)-vSectWorld);
    float day = uStudyDay;
    float metal = studyType(2.), roof = studyType(3.), disc = studyType(4.);
    float lamp = studyType(6.), pillar = studyType(11.);
    float glaze = roof+disc+studyType(14.);
    float ao = vStudyDetail.w;
    vec2 st = vStudyDetail.xy;
    vec2 uv = mix(vec2(p.y+.47*p.z,p.x-.36*p.z),p.xz-.29*p.y,glaze+metal);
    uv = mix(uv,uv.yx,pillar) + .18*vStudyAxis.xy;
    float sunlit = 1., grain, stain;
    #ifdef STUDY_SCAN
      vec3 tex = uFinishScan*(texture2D(tFinishScan,uv*vec2(.641,.28)).rgb-.5);
      vec3 fine = uFinishScan*(texture2D(tFinishScan,mat2(.91,1.61,-1.61,.91)*uv).rgb-.5);
      grain = mix(tex.g+.37*fine.g,tex.r+.72*fine.r,glaze+metal);
      stain = tex.b+.61*fine.b;
      sunlit -= .8*cragUmbra(vSectWorld,n);
    #else
      grain = .68*(texture2D(tStudyFibre,uv*vec2(1.48,.75)).r-.5);
      stain = grain*.75;
    #endif
    float lap = abs(fract(st.y)-.093);
    float fw = clamp(fwidth(st.y),.001,1.);
    float seam = mix(1.-smoothstep(.042-.5*fw,.042+.5*fw,lap),.084,smoothstep(.32,.87,fw));
    float aged = smoothstep(.104,.278,stain+.29*grain);
    base = mix(base,vec3(.053,.132,.102),metal*aged*.85);
    base *= exp2(1.62*grain-.658*roof*seam-.29*aged*glaze);
    base *= 1.+roof*vec3(.016,.061,-.092);
    float w = max(.003,length(fwidth(st)));
    float band = abs(length(st-.5)-.35);
    float rim = mix(1.-smoothstep(.061-.5*w,.061+.5*w,band),.23,smoothstep(.17,.63,w));
    base *= 1.-disc*(.32-.43*rim);
    base += (.049*glaze+.016)*clamp(.132+.82*grain,.0,.6);
    vec3 dn = fwidth(n);
    float rough = clamp(.674-.265*metal-.313*glaze-.194*pillar+.31*stain+.13*aged,.227,.87);
    float a = rough*rough, width = min(.97,a*a+.087*dot(dn,dn));
    vec3 f0 = mix(vec3(.024+.024*glaze),.736*base+.173*sqrt(base),metal);
    float nv = clamp(dot(n,eye),.0,1.);
    vec3 film = mix(f0,vec3(.71),pow(1.-nv,5.));

    // These are model-space rays, with the small y/x scale difference
    // of the east study accounted for separately at its crown.
    vec3 localSun = studyRay(sun);
    vec3 localKey = studyRay(key);
    vec3 localMoon = studyRay(moon);
    float clear = studyClear(localSun,.024)*sunlit;
    float fill = studyClear(localKey,.082);
    float silver = studyClear(localMoon,.067);
    // The steep crown hides the low sun from rolls on the far side.
    // A little more light reaches the flatter tiles at the drip line.
    float facing = dot(p.xz,localSun.xz)/max(.1,length(p.xz));
    float lee = roof*(1.-smoothstep(-.61,.41,facing));
    clear *= 1.-.84*lee;
    fill *= 1.-.69*lee*smoothstep(2.01,3.86,p.y);
    float under = 1.-smoothstep(1.85,2.11,p.y);
    float recess = under*(1.-smoothstep(2.47,4.47,length(p.xz)));
    float sky = (.74+.249*n.y)*(1.-.64*recess)*(1.-.237*lee);
    vec3 sunlight = vec3(.748,.465,.268)*clear*max(.0,dot(n,sun))
                  + vec3(.86,.728,.61)*fill*max(.0,dot(n,key));
    vec3 direct = mix(vec3(.382,.584,.939)*silver*max(.0,dot(n,moon)),sunlight,day);
    vec3 indirect = sky*mix(vec3(.161,.291,.593),vec3(.349,.469,.689),day);
    // The closest of four real lamps at the alternating brackets.
    vec2 q = abs(mat2(.9238795,.3826834,-.3826834,.9238795)*p.xz);
    vec3 toLamp = vec3(max(q.x,q.y)-3.653,p.y-1.167,min(q.x,q.y));
    vec3 warmth = vec3(1.,.481,.172)*(.221-.088*day)/(.165+dot(toLamp,toLamp));
    indirect += warmth+vec3(.093,.057,.025)*(.71+recess);
    vec3 reflected = reflect(-eye,n);
    vec3 env = mix(sectEnvSky(reflected,rough),indirect,.266+.245*rough);
    env *= (.13+.87*sky)*(.36+.64*smoothstep(-.57,.16,reflected.y))*(1.+.48*glaze);
    vec3 highlight = f0*mix(
      vec3(.132,.258,.457)*silver*studyGlint(n,moon,eye,width),
      vec3(.932,.658,.406)*(clear*studyGlint(n,sun,eye,width)+.52*fill*studyGlint(n,key,eye,width)),day);
    vec3 c = base*(direct+indirect)*(1.-.51*metal);
    c += film*(env+.39*warmth)+highlight/(1.+2.91*highlight.r);
    vec3 flame = mix(vec3(.59,.198,.038),vec3(1.66,.731,.194),nv*nv);
    return mix(c*ao,flame*(.87+.22*grain),lamp);
  }
`;

export function studyMaterial(low: boolean) {
  const m = new MeshBasicMaterial({name:"library.study",vertexColors:true});
  patchMaterial(m,{lit:false,exposure:1});
  const compile = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.customProgramCacheKey = ()=>key+(low ? "|studyLow":"|study");
  m.onBeforeCompile = (shader,renderer)=>{
    compile.call(m,shader,renderer);
    Object.assign(shader.uniforms,SECT_ENV,{uStudyDay:SECT_PULL.uSectPullAmount});
    if (low) shader.uniforms.tStudyFibre = {value:getNoiseTexture()};
    else Object.assign(shader.uniforms,finishScan("joinery"),cragShadows(SECT_LIVE));
    shader.vertexShader = "attribute vec4 inlay;\n"+varyings+shader.vertexShader
      .replace("#include <project_vertex>",`
        #include <project_vertex>
        mat3 axes = mat3(modelMatrix);
        vStudyPosition = position;
        vStudyAxis = vec3(normalize(axes[2].xz),length(axes[2])/axes[1].y);
        vStudyNormal = normalize(axes*(normal / vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]))));
        vStudyDetail = inlay;
      `);
    const pars = low ? "":"#define STUDY_SCAN\n#define CRAG_SHADOW\n"+CRAG_PARS;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",varyings+pars+ENV_GLSL+light+"\nvoid main() {")
      .replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb=studyLight(vColor.rgb);");
  };
  return m;
}
