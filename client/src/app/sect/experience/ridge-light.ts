import { type IUniform, MeshBasicMaterial } from "three";
import { cragShadows, CRAG_PARS } from "./crags";
import { finishScan } from "./finish-maps";
import { ENV_GLSL, patchMaterial, SECT_ENV, SECT_LIVE, SECT_PULL } from "./materials";

const varying = /* glsl */ `
  varying vec3 vCastNormal;
  varying vec3 vCastLocal;
  varying vec2 vCastDetail;
  varying vec4 vCastLight;
`;
const visibility = /* glsl */ `
  attribute vec2 stamp;
  uniform sampler2D tRidgeScan;
  uniform float uRidgeScan;
  vec3 exposureAt(int i) {
    return texelFetch(tRidgeScan,ivec2(i%256,i/256),0).rgb;
  }
  vec3 ridgeExposure(vec2 address, float h) {
    int index = int(address.x)+gl_VertexID;
    if (uRidgeScan<=.0 || index>=textureSize(tRidgeScan,0).y*256) return vec3(1.);
    vec3 local = exposureAt(index);
    if (address.y<.0) return mix(vec3(.19,.017,.025),vec3(1.),local);
    vec3 sky = mix(exposureAt(int(address.y)),exposureAt(int(address.y)+1),
                   smoothstep(.25,.79,h));
    return mix(vec3(.36,.018,.027),vec3(1.),local)*mix(vec3(.14,.0,.0),vec3(1.),sky);
  }
`;
const finish = /* glsl */ `
  uniform float uCastDay;
  #ifdef CAST_DETAIL
    uniform sampler2D tFinishScan;
    uniform float uFinishScan;
  #endif

  // Impression of the two curved edges of a scale in the unfired clay.
  // The second row overlaps the first by half a pitch. The troughs hold
  // more glaze. Once the marks shrink into a pixel leave only the tone.
  float fishRows(vec2 st) {
    float row = floor(st.y);
    float x = abs(fract(st.x+.5*row)-.5);
    float y = abs(fract(st.y)-.31-1.39*x*x);
    return 1.-smoothstep(.017,.16,y);
  }

  // Smith GGX with a broadening term for curved features smaller than
  // a pixel. Without it a bead on a hat intermittently flashes white.
  float castGlint(vec3 n, vec3 v, vec3 l, float a2) {
    float nl = max(.0,dot(n,l)), nv = max(.012,dot(n,v));
    float nh = clamp(dot(n,normalize(v+l+vec3(.0,.00001,.0))),.0,1.);
    float d = nh*nh*(a2-1.)+1.;
    float q = nl*sqrt(nv*nv*(1.-a2)+a2) + nv*sqrt(nl*nl*(1.-a2)+a2);
    return .5*nl*a2/(d*d*q);
  }

  float castPost(vec3 q, vec3 l, float h) {
    float t = -dot(q.xz,l.xz)/dot(l.xz,l.xz);
    float d = length(q.xz+t*l.xz);
    float penumbra = .036+.017*max(.0,t);
    return (1.-smoothstep(.6-penumbra,.6+penumbra,d)) * smoothstep(.19,.42,t)
      * (1.-smoothstep(h-.2,h+.25,q.y+l.y*t));
  }

  vec3 glaze(vec3 base) {
    vec3 n = normalize(vCastNormal);
    vec3 p = vSectWorld;
    vec3 v = normalize(cameraPosition-p);
    vec3 l = uSectEnvSunDir;
    vec3 key = vec3(-.8474,.45399,.27534);
    float tag = vCastDetail.x;
    float fillet = 1.-step(.25,abs(tag-15.));
    float silver = 1.-step(.25,abs(tag-12.))+fillet;
    float lacquer = 1.-step(.25,abs(tag-13.));
    float gold = 1.-step(.25,abs(tag-1.))+silver;
    float scales = 1.-step(.25,abs(tag-11.));
    float fins = 1.-step(.25,abs(tag-14.));
    float ao = vCastDetail.y;
    float blocked = castPost(p-vec3(sign(p.x)*6.89,0.,12.),l,58.36);
    blocked = max(blocked,castPost(p-vec3(sign(p.x)*11.03,0.,12.),l,55.58));
    float noise = .0, age = .0, stain = .0;
    float carve = .0;
    vec3 dn = fwidth(n);
    #ifdef CAST_DETAIL
      blocked = max(blocked,cragUmbra(p,n));
      vec2 uv = vec2(p.x+.65*p.z,p.y-.37*p.z);
      vec3 wear = (texture2D(tFinishScan,uv*1.61).rgb-.5)*uFinishScan;
      vec3 fleck = (texture2D(tFinishScan,mat2(2.8,2.4,-2.4,2.8)*uv).rgb-.5)*uFinishScan;
      vec3 run = (texture2D(tFinishScan,uv*vec2(2.3,.59)).rgb-.5)*uFinishScan;
      noise = .68*wear.r+.51*fleck.r;
      age = smoothstep(.03,.26,.75*wear.r+.28*run.g+.62*fleck.b);
      stain = smoothstep(.14,.28,-noise-.66*run.r+.12*(1.-ao));
      vec3 q = vCastLocal;
      vec2 front = vec2(q.z+.32*q.x,q.y-.11*q.z)*vec2(17.2,16.4);
      vec2 side = vec2(q.x-.32*q.z,q.y+.13*q.x)*vec2(14.6,16.4);
      side *= 1.-.526*fins;
      front *= 1.-.489*fins;
      float turn = smoothstep(.39,.77,vCastLight.a);
      float small = smoothstep(.21,.74,mix(length(fwidth(front)),length(fwidth(side)),turn));
      float rows = mix(fishRows(front),fishRows(side),turn);
      carve = mix(rows,.173,small)*(scales+.87*fins);
      // Perturb along the local surface gradient, including the slope of
      // a scale. The mapped normal remains fixed to each cast as it turns.
      float h = (.0028*noise + .001*fleck.b)*(1.-.73*lacquer-.52*silver) - .0038*carve;
      vec3 dx = dFdx(p), dy = dFdy(p);
      vec3 e = cross(dy,n), f = cross(n,dx);
      float det = dot(dx,e);
      vec3 g = e*dFdx(h)+f*dFdy(h);
      n = normalize(n-g*sign(det)/max(abs(det),.000016));
    #endif
    // Worn islands at the projecting edges expose the red-brown body.
    // Copper blooms green below the gilt details.
    vec3 body = mix(vec3(.144,.075,.038),vec3(.044,.092,.072),gold);
    base = mix(base,body,stain*(.84-.56*lacquer-.44*silver));
    gold *= 1.-.66*stain;
    base *= exp2(1.22*noise-.79*carve-.23*age);
    float seat = (1.-smoothstep(.006,.185,vCastLocal.y))*smoothstep(-.48,-.17,vCastLocal.y);
    ao *= 1.-.28*seat;
    float day = uCastDay;
    float rear = 1.-smoothstep(10.68,13.22,p.z);
    float enclosed = 1.-smoothstep(6.53,8.41,abs(p.x));
    vec3 sky = vec3(.326,.364,.443)*(.81+.4*n.y);
    sky += vec3(.139,.084,.042)*(.5-.5*n.y);
    sky *= (1.-.14*rear-.13*enclosed)*vCastLight.r;
    sky *= mix(vec3(.255,.318,.407),vec3(1.),day);
    float sun = max(.0,dot(n,l))*(1.-.91*blocked)*vCastLight.g;
    float fill = max(.0,dot(n,key))*(1.-.63*blocked)*vCastLight.b;
    vec3 direct = vec3(1.,.619,.332)*(.942*sun+.28*fill);
    float moon = max(.0,dot(n,normalize(vec3(1839.3,1708.2,-5940.5)-p)));
    direct = mix(vec3(.147,.186,.317)*moon,direct,day);
    vec3 c = base*(sky+direct)*(1.-.53*gold)*ao;

    vec3 r = reflect(-v,n);
    float rough = clamp(.318+.156*age+.192*noise+.274*stain+.073*gold-.057*silver,.235,.872);
    float a2 = clamp(rough*rough*rough*rough+.125*dot(dn,dn),.009,.97);
    float nv = clamp(dot(n,v),.0,1.);
    vec3 f0 = mix(vec3(.045-.021*stain),.74*base+.26*sqrt(base),gold);
    vec3 film = mix(f0,vec3(.77),pow(1.-nv,5.));
    vec3 env = mix(sectEnvSky(r,rough),sky,.19+.43*rough);
    env *= .126+.874*smoothstep(-.61,.077,r.y);
    // Beneath the eaves there is a warm reflection from the red bay
    // and a narrow cold strip where the sky clears the overhang.
    float rebate = (1.-smoothstep(5.7,6.1,abs(p.x)))*(1.-smoothstep(1.,1.44,abs(p.y-57.52)));
    float bay = smoothstep(.13,.49,abs(r.x))*(1.-smoothstep(.73,.9,r.y));
    vec3 spill = vec3(.075,.039,.021)*(.61+.53*bay);
    spill += vec3(.139,.175,.218)*smoothstep(.76,.88,r.z)*(1.-smoothstep(.32,.58,r.y));
    env = mix(env,.36*env+spill*(.21+.79*day),rebate);
    env *= mix(vec3(1.),vec3(.67,.728,.79),silver*(.43+.57*rebate));
    float peak = castGlint(n,v,l,a2)*(1.-.97*blocked)*vCastLight.g;
    peak += .32*castGlint(n,v,key,a2)*(1.-.72*blocked)*vCastLight.b;
    vec3 glint = f0 * vec3(1.,.627,.31)*peak;
    c += ao*(1.-.46*carve)*(1.-.68*stain)*(film*env*vCastLight.r + glint*day/(1.+2.3*glint.r));
    float fine = smoothstep(.006,.026,length(fwidth(p)));
    c = mix(c,vec3(.259,.225,.17)*(.34+.66*day),fillet*.59*fine);
    return max(c,vec3(0.));
  }
`;

export function ridgeMaterial(low: boolean, highlight?: IUniform<number>) {
  const mat = new MeshBasicMaterial({ name:"gate.imperial.glaze", vertexColors:true });
  patchMaterial(mat,{ lit:false,exposure:1,highlight:highlight ?? { value:0 } });
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + (low ? "|ridgeLow":"|ridge");
  mat.onBeforeCompile = (shader,renderer) => {
    patch.call(mat,shader,renderer);
    Object.assign(shader.uniforms,SECT_ENV);
    shader.uniforms.uCastDay = SECT_PULL.uSectPullAmount;
    if (!low) {
      const light = finishScan("ridge");
      Object.assign(shader.uniforms,finishScan("joinery"),cragShadows(SECT_LIVE),
        { tRidgeScan:light.tFinishScan,uRidgeScan:light.uFinishScan });
    }
    const vert = low ? "" : visibility;
    shader.vertexShader = "attribute vec2 clay;\n" + varying + vert + shader.vertexShader.replace(
      "#include <project_vertex>", `
        #include <project_vertex>
        vCastLocal=position;
        vCastDetail=vec2(clay.x,clay.y/255.);
        vCastLight=vec4(${low ? "vec3(.752,.514,.43)":"ridgeExposure(stamp,position.y)"},abs(normal.z));
        vec3 castNormal=normal;
        #ifdef USE_INSTANCING
          castNormal=mat3(instanceMatrix)*castNormal;
        #endif
        vCastNormal=mat3(modelMatrix)*castNormal;
      `);
    const pars = low ? "" : "#define CAST_DETAIL\n#define CRAG_SHADOW\n"+CRAG_PARS;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",varying+pars+ENV_GLSL+finish+"\nvoid main() {")
      .replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb = glaze(vColor.rgb);");
  };
  return mat;
}
