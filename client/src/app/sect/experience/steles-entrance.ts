import { Mesh, MeshBasicMaterial, type Object3D } from "three";
import { CRAG_PARS, cragShadows } from "./crags";
import { finishScan } from "./finish-maps";
import { ENV_GLSL, prepareBakedMaterial, SECT_ENV, SECT_LIVE, SECT_PULL } from "./materials";
import type { SliceOptions } from "./prepare";
import { assembleGarden } from "./reflect/arrival";
import { carveEntrance } from "./steles-beams";
import { SteleCarver } from "./steles-carving";

const varying = /* glsl */ `
  varying vec3 vSteleLocal;
  varying vec3 vSteleNormal;
  varying vec4 vSteleFinish;
`;

const finish = /* glsl */ `
  uniform float uSteleDay;
  #ifdef STELE_DETAIL
    uniform sampler2D tFinishScan;
    uniform float uFinishScan;
  #endif

  vec3 stelePaint(vec3 base, vec3 p) {
    vec3 q = vSteleLocal;
    vec3 eye = normalize(cameraPosition-p);
    vec3 original = normalize(vSteleNormal);
    vec3 n = original;
    float rough = vSteleFinish.x, ao = vSteleFinish.y;
    float metal = vSteleFinish.z, shell = vSteleFinish.w;
    float front = step(.0,q.z);
    float wing = smoothstep(7.36,7.54,abs(q.x));
    float axis = mix(17.52,13.2,wing);
    float panel = mix(1.32,.84,wing);
    float under = 1.-smoothstep(axis-panel-.92,axis-panel-.42,q.y);
    float recess = (1.-smoothstep(.327,.535,abs(q.z)))*(1.-under);
    float jamb = min(abs(abs(q.x)-7.449),abs(abs(q.x)-14.898));
    float post = 1.-smoothstep(.56,1.91,jamb);
    float eave = smoothstep(axis+panel-1.52,axis+panel+1.1,q.y);
    float rise = q.y-axis;
    float lip = 1.-smoothstep(.0,.43,panel-abs(rise));
    float shade = clamp(.29*recess+.26*eave+.34*recess*lip+.17*post,.0,.87);
    ao *= 1.-.18*post-.21*recess*lip;
    #ifdef STELE_DETAIL
      // Horizontal timber fibres below a much shorter, oblique grain of
      // peened metal. As the leaf wears through, red bole shows beneath.
      vec2 uv = q.xy+vec2(.21,-.53)*q.z;
      vec3 grain = texture2D(tFinishScan,uv*vec2(.206,.651)).rgb-.5;
      vec3 tool = texture2D(tFinishScan,mat2(1.37,.81,-.81,1.37)*uv).rgb-.5;
      float loss = (1.-ao)*.21+.056*post;
      float wear = smoothstep(.133,.326,-grain.r-.61*tool.r+.28*tool.b+loss)*uFinishScan;
      float pores = uFinishScan*(grain.r+.56*tool.r+.41*grain.g);
      base *= exp2((1.58-.95*shell)*pores);
      base = mix(base,vec3(.174,.036,.012),metal*.86*wear);
      base *= 1.-.25*wear;
      rough = clamp(rough+.27*pores+.18*wear,.27,.74);
      metal *= 1.-.88*wear;
      n = normalize(n + uFinishScan*(.099+.113*metal)*(tool+.67*grain));
    #endif

    // The arch faces away from the low sun. Most of the carving sees
    // blue sky and the return off the terrace. The upper recess looks
    // into the eaves and the ends pick up the neighbouring red shafts.
    vec3 sky = vec3(.185,.222,.283)*(.83+.32*n.y)*(1.-.69*shade);
    sky += vec3(.069,.042,.025)*(.67-.36*n.y)*(1.-.54*shade);
    sky += vec3(.056,.009,.003)*post*(1.-under);
    vec3 light = uSectEnvSunDir;
    float vis = (1.-.934*front*(1.-under))*(1.-.68*eave);
    #ifdef STELE_DETAIL
      vis *= 1.-.978*cragUmbra(p,original);
    #endif
    float nl = max(.0,dot(n,light));
    vec3 direct = uSteleDay*vis*vec3(.95,.55,.27)*nl;
    sky *= mix(vec3(.27,.34,.48),vec3(1.),uSteleDay);

    float nv = clamp(dot(n,eye),.0,1.);
    vec3 reflected = reflect(-eye,n);
    // Rotate the reflected ray back into the frame of the paifang.
    float outward = (.650791*reflected.x+.759257*reflected.z)*sign(q.z);
    float open = smoothstep(-.15,.41,outward)*smoothstep(-.58,.09,reflected.y);
    float soffit = smoothstep(.32,.88,reflected.y)*(.37+.42*eave);
    vec3 field = mix(sectEnvSky(reflected,rough),sky,.34+.36*rough);
    field = mix(.51*sky,field,open*(1.-soffit)*(1.-.68*shade));
    field += vec3(.067,.014,.005)*post*(1.-open);
    base *= mix(vec3(1.),mix(vec3(.83,.94,1.09),vec3(1.08,.93,.84),nv),shell);
    vec3 f0 = mix(vec3(.034)+shell*vec3(.039,.065,.059),mix(base,sqrt(base),.34),metal);
    vec3 film = mix(f0,vec3(.79-.41*rough),pow(1.-nv,5.));
    vec3 c = base*(sky+direct)*(1.-.71*metal);
    c += field*film*(.92-.51*rough);
    vec3 glint = sectEnvSun(reflected,rough)*film*vis*nl*uSteleDay;
    c += glint/(1.+2.86*glint.r);
    return c*ao;
  }
`;

function entranceMaterial(low:boolean) {
  const mat=new MeshBasicMaterial({ name:"steles.entrance", vertexColors:true });
  prepareBakedMaterial(mat);
  const patch=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+(low ? "|stelesEntranceLow" : "|stelesEntrance");
  mat.onBeforeCompile=(shader,renderer)=>{
    patch.call(mat,shader,renderer);
    Object.assign(shader.uniforms,SECT_ENV);
    shader.uniforms.uSteleDay=SECT_PULL.uSectPullAmount;
    if(!low) Object.assign(shader.uniforms,finishScan("joinery"),cragShadows(SECT_LIVE));
    const detail=low ? "" : "\n#define STELE_DETAIL\n#define CRAG_SHADOW\n"+CRAG_PARS;
    shader.vertexShader="attribute vec4 bay;\n"+varying+shader.vertexShader.replace(
      "#include <project_vertex>", "#include <project_vertex>\nvSteleLocal=position; vSteleNormal=mat3(modelMatrix)*normal; vSteleFinish=vec4(bay.xy/255.,bay.zw);");
    shader.fragmentShader=shader.fragmentShader
      .replace("void main() {",varying+ENV_GLSL+detail+finish+"\nvoid main() {")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb=stelePaint(vColor.rgb,vSectWorld);");
  };
  return mat;
}

export async function addStelesEntrance(root:Object3D,low:boolean,rev:string|undefined,slice:SliceOptions) {
  if(slice.signal?.aborted || root.getObjectByName("steles.entrance")) return;
  if(typeof window!=="undefined" && /[?&]stelesGate=0\b/.test(window.location.search)) return;
  // Both shipped tiers share this exact bay spacing and board thickness.
  if(rev!=="7d78e4eb369a92fa" && rev!=="142204e0067d4cf8") return;
  const w=new SteleCarver(low,low ? 14100 : 34900);
  await assembleGarden(carveEntrance(w),slice);
  if(slice.signal?.aborted) return;
  const mesh=new Mesh(w.finishWork(),entranceMaterial(low));
  mesh.name="steles.entrance";
  const yaw=Math.atan2(120,140);
  mesh.position.set(5+50*Math.sin(yaw),184.66,-905+50*Math.cos(yaw));
  mesh.rotation.y=yaw;
  mesh.updateMatrix();
  mesh.matrixAutoUpdate=false;
  root.add(mesh);
}
