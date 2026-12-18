import { Mesh, MeshBasicMaterial, type Object3D } from "three";
import { patchMaterial, SECT_ENV, SECT_PULL } from "./materials";
import { buildPeak } from "./peak-shrine-geometry";
import { PEAK_SHRINES, shrineCuts } from "./peak-shrine-sites";
import { sliceBudget, type SliceOptions, yieldToBrowser } from "./prepare";

const channels = /* glsl */ `
  varying vec3 vPeakNormal;
  varying vec3 vPeakEye;
  varying vec3 vPeakLocal;
  varying vec4 vPeakFinish;
`;
const finish = /* glsl */ `
  uniform vec3 uPeakSun;
  uniform float uPeakDay;

  float strip(float q,float width,float size) {
    float u = abs(fract(q)-.5);
    float w = max(.001,width);
    return mix(1.-smoothstep(size-.5*w,size+.5*w,u),2.*size,smoothstep(.3,.86,w));
  }

  vec3 peakFinish(vec3 base) {
    vec3 n = normalize(vPeakNormal);
    vec3 v = normalize(vPeakEye);
    vec3 q = vPeakLocal;
    vec2 st = vPeakFinish.xy;
    float tag = vPeakFinish.z;
    float relief = vPeakFinish.w;
    vec2 fw = fwidth(st);
    float day = uPeakDay;
    float sun = max(0.,dot(n,uPeakSun));
    float silver = max(0.,dot(n,vec3(.27,.25,-.93)));
    float skylight = .717+.32*n.y;
    float sight = clamp(dot(n,v),.0,1.);
    float glaze = 1.-step(.25,abs(3.-tag));
    float metal = 1.-step(.25,abs(2.-tag));
    float tile = strip(13.*st.x,13.*fw.x,.173);
    float lap = strip(6.*st.y,6.*fw.y,.062);
    base *= 1.+glaze*(.38*tile-.29*lap);
    float patina = .93+.058*sin(4.1*q.y-2.1*q.z+.79*q.x);
    vec3 shade = mix(vec3(.152,.238,.353),vec3(.37,.416,.484),day)*skylight;
    float occlusion = smoothstep(.32,.971,relief);
    vec3 key = mix(vec3(.401,.611,.871)*silver,vec3(1.19,.756,.424)*sun,day);
    float gloss = pow(max(.0,dot(n,normalize(v+uPeakSun))),18.);
    vec3 glint = (glaze*.056+metal*.273)*gloss*day*vec3(1.,.795,.482);
    glint += vec3(.061,.086,.123)*glaze*pow(1.-sight,3.)*smoothstep(-.21,.21,n.y);
    vec3 amber = vec3(1.,.412,.124);
    vec3 off = vec3(abs(q.x)-1.59,q.y-3.16,q.z-3.47);
    float light = exp(-.72*dot(off,off));
    vec3 c = base*patina*(shade+key*occlusion+amber*.693*light);
    c = (c+glint)*relief;
    if (tag>3.5) {
      // Recessed screens behind the columns and the two eave lanterns.
      float bar = max(strip(5.*st.x,5.*fw.x,.091),strip(3.*st.y,3.*fw.y,.041));
      float warm = .93+.161*sin(q.y*.81-2.7*q.x+.716*q.z);
      if (tag<4.5) c += amber*(1.-.81*bar)*(.415-.277*day)*warm;
      else c = amber*(.697+1.24*sight*sight);
    }
    return c;
  }
`;

function shrineMaterial() {
  const mat = new MeshBasicMaterial({ name:"peak.shrine", vertexColors:true });
  patchMaterial(mat,{lit:false,exposure:1});
  const compile = mat.onBeforeCompile, cache = mat.customProgramCacheKey();
  mat.customProgramCacheKey = ()=>cache+"|peak-shrine";
  mat.onBeforeCompile = (shader,renderer)=>{
    compile.call(mat,shader,renderer);
    Object.assign(shader.uniforms,{uPeakSun:SECT_ENV.uSectEnvSunDir,uPeakDay:SECT_PULL.uSectPullAmount});
    shader.vertexShader = channels+"attribute vec4 inlay;\n"+shader.vertexShader
      .replace("#include <project_vertex>",`
        #include <project_vertex>
        vPeakLocal = position;
        vPeakNormal = mat3(modelMatrix)*normal;
        vPeakEye = cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
        vPeakFinish = inlay*vec4(1./255.,1./255.,1.,1./190.);
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",channels+finish+"\nvoid main() {")
      .replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb = peakFinish(vColor.rgb);");
  };
  return mat;
}

/** Keep the four small shrines in the backdrop, one cullable draw per
 * peak. The same geometry stays up while areas and their proxies trade
 * places. No new fetches, textures or per-frame work. */
export async function addPeakShrines(
  root: Object3D, id: string, low: boolean, rev?: Readonly<Record<string,string>>, opts: SliceOptions = {},
) {
  if (opts.signal?.aborted || root.userData.peakShrines) return;
  const retire = shrineCuts(root,id,rev);
  if (!retire) return;
  if (id==="global") {
    const budget = sliceBudget(opts.budgetMs);
    const now = opts.now ?? (()=>performance.now());
    let until = now()+budget();
    const pieces: Mesh[] = [];
    const mat = shrineMaterial();
    for (const peak of PEAK_SHRINES) {
      const task = buildPeak(peak,low);
      let result = task.next();
      while (!result.done) {
        if (now()>=until) {
          await (opts.pause ?? yieldToBrowser)();
          if (opts.signal?.aborted) return;
          until = now()+budget();
        }
        result = task.next();
      }
      const mesh = new Mesh(result.value,mat);
      mesh.name = "sect.peak."+peak.name;
      mesh.position.set(peak.x,peak.y,peak.z);
      mesh.rotation.y = peak.yaw;
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      pieces.push(mesh);
    }
    root.add(...pieces);
  }
  retire();
  root.userData.peakShrines = true;
}
