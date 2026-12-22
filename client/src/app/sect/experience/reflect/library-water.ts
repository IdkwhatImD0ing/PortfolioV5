import {
  BufferAttribute, BufferGeometry, DataTexture, DoubleSide, LinearFilter, Mesh, MeshBasicMaterial,
  RedFormat, type IUniform, type Object3D,
} from "three";
import { getNoiseTexture, patchMaterial } from "../materials";
import { registerPool } from "./koi-mirror";

export const LOTUS = { x:102.33, z:-776.87, level:164.82 };

/** A fit through the original water boundary. Preserve the two small
 * coves nearest the walk, but let the planted bank feather the edge. */
export function lotusRim(a: number) {
  return 6.916-.094*Math.cos(a)+.037*Math.sin(a)-.455*Math.cos(2*a)
    +.489*Math.sin(2*a)-.133*Math.sin(3*a)+.077*Math.sin(4*a);
}

export function libraryWalk(x: number, z: number) {
  return .69*(x-LOTUS.x)-.724*(z-LOTUS.z)>8.03;
}

const width = 192, span = 18;

/** One byte per cell. Each shoot occludes diffuse light immediately
 * beneath its leaves, plus a longer, softer shadow towards the walk. */
export class LotusShade {
  readonly light = new Uint8Array(width*width).fill(255);

  touch(x: number, z: number, radius: number, strength: number) {
    const scale = width/span;
    const u = (x-LOTUS.x)*scale+(width-1)/2, v = (z-LOTUS.z)*scale+(width-1)/2;
    const r = radius*scale;
    for (let j=Math.max(0,Math.floor(v-r)); j<=Math.min(width-1,v+r); ++j) {
      for (let i=Math.max(0,Math.floor(u-r)); i<=Math.min(width-1,u+r); ++i) {
        const t = Math.max(0,1-((i-u)**2+(j-v)**2)/(r*r));
        this.light[i+j*width] *= 1-strength*t*t*(3-2*t);
      }
    }
  }

  texture() {
    const map = new DataTexture(this.light,width,width,RedFormat);
    map.magFilter = map.minFilter = LinearFilter;
    map.name = "sect.lotus.shade";
    map.needsUpdate = true;
    return map;
  }
}

const waves = /* glsl */ `
varying vec3 vLotus;
varying float vBank;
uniform sampler2D tLotusNoise;
uniform float uLotusTime;
#ifdef LOTUS_PLANE
  uniform sampler2D tKoiPlane;
  uniform mat4 uKoiVP;
  uniform vec4 uKoiClamp;
  uniform vec2 uKoiTexel;
  uniform float uKoiReflect;
#endif

float ringSlope(vec2 x, float clock) {
  float d = length(x);
  float phase = mod(clock,7.3)-.24;
  float r = d-1.24*phase;
  return sin(r*17.)*exp(-1.85*r*r-.47*phase)*smoothstep(0.,.32,phase)
    *(1.-smoothstep(4.5,6.9,phase));
}

vec3 lotusWater(float open) {
  vec2 q = vLotus.xz - vec2(102.33,-776.87);
  float t = uLotusTime;
  vec2 p = mat2(.852,-.523,.523,.852)*q;
  vec2 front = p*vec2(.16,.31)+vec2(.014,-.034)*t;
  vec2 swell = vec2(texture2D(tLotusNoise,front).r,texture2D(tLotusNoise,front.yx+.23).r)-.5;
  vec2 detail = q*vec2(.61,.42)+swell*.09+vec2(-.012,.056)*t;
  vec2 crease = vec2(texture2D(tLotusNoise,detail).r,texture2D(tLotusNoise,detail.yx+.54).r)-.5;
  float r = texture2D(tLotusNoise,p*vec2(.072,.093)+vec2(.011,.02)*t).r;
  float margin = smoothstep(.0,.16,1.-vBank+.094*swell.x);
  vec2 a = q-vec2(-1.39,-.43), b = q-vec2(2.19,1.89);
  vec2 ripple = a*ringSlope(a,t)/max(.23,length(a)) + b*ringSlope(b,t+4.)/max(.23,length(b));
  vec2 slope = (.13*swell+.047*crease)*(.52+r)+.044*ripple;
  vec3 n = normalize(vec3(slope.x,1.,slope.y));
  vec3 v = normalize(cameraPosition-vLotus);
  vec3 ray = reflect(-v,n);
  float fresnel = .021+.79*pow(1.-max(0.,dot(v,n)),5.);
  float stripe = pow(max(0.,dot(ray,normalize(vec3(-.944,.19,.307)))),96.);
  vec3 sky = mix(vec3(.17,.287,.359),vec3(.58,.63,.68),pow(1.-clamp(ray.y,0.,1.),2.));
  sky *= .81+.48*r;
  vec3 reflection = sky;
  #ifdef LOTUS_PLANE
    if (uKoiReflect>.001) {
      vec4 h = uKoiVP*vec4(vLotus,1.);
      vec2 uv = h.xy/h.w + slope*(.063+.041*margin);
      vec2 d = min(uv-uKoiClamp.xy,uKoiClamp.zw-uv)/uKoiTexel;
      vec3 scene = texture2D(tKoiPlane,clamp(uv,uKoiClamp.xy,uKoiClamp.zw)).rgb;
      float edge = smoothstep(.0,1.5,min(d.x,d.y));
      float object = 1.-smoothstep(.20,.37,scene.b);
      reflection = mix(sky,scene,uKoiReflect*edge*object);
    }
  #endif
  // Rippled light contracts into bright, broken arcs over the lighter
  // sand. The middle of the pond is too deep to see individual stones.
  float foc = .5+.5*sin(5.1*q.x+4.4*q.y+14.*swell.y+8.*crease.y);
  float glint = .5+.5*sin(3.7*p.x-8.4*p.y-18.*swell.x+12.*crease.x);
  float caustic = pow(max(foc,glint),7.);
  float depth = smoothstep(.076,.51,1.-vBank+.17*swell.x-.12*crease.y);
  float grain = texture2D(tLotusNoise,p*.91+slope*.66).r;
  vec3 sand = mix(vec3(.185,.161,.078),vec3(.032,.072,.033),r);
  sand *= .36+.69*grain+.23*caustic;
  vec3 pool = mix(sand,vec3(.009,.044,.036)*(.18+1.11*r),depth);
  float surface = (.27+.73*open);
  vec3 water = pool*(.43+.57*open)+reflection*(.174+fresnel)*surface;
  water += stripe*open*vec3(1.49,1.,.62);
  return water*(.4+.6*margin);
}
`;

export function lotusSurface(
  root: Object3D, time: IUniform<number>, low: boolean, shade: LotusShade, highlight: IUniform<number>,
  reflected: Mesh[],
) {
  const { x,z,level } = LOTUS;
  const pos = [x,level,z], uv = [.5,.5], coast = [0], ids = [];
  const count = low ? 64 : 112;
  for (let i=0; i<count; ++i) {
    const a = i*Math.PI*2/count, r = lotusRim(a)+.63;
    const dx = Math.cos(a)*r, dz = Math.sin(a)*r;
    pos.push(x+dx,level,z+dz);
    uv.push(.5+dx/span,.5+dz/span);
    coast.push(r/(r-.63));
    ids.push(0,(i+1)%count+1,i+1);
  }
  const g = new BufferGeometry().setIndex(ids);
  g.setAttribute("position",new BufferAttribute(new Float32Array(pos),3));
  g.setAttribute("uv",new BufferAttribute(new Float32Array(uv),2));
  g.setAttribute("coast",new BufferAttribute(new Float32Array(coast),1));
  g.computeBoundingSphere();
  const mat = new MeshBasicMaterial({
    name:"sect.lotus.water",map:shade.texture(),side:DoubleSide,toneMapped:false,
  });
  patchMaterial(mat,{ lit:false,exposure:1,highlight });
  const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  const reflection = low ? undefined : registerPool(root,reflected);
  mat.customProgramCacheKey = () => key+(reflection ? "|lotus-plane" : "|lotus");
  mat.onBeforeCompile = (shader,renderer) => {
    compile.call(mat,shader,renderer);
    if (reflection) Object.assign(shader.uniforms,reflection);
    shader.uniforms.tLotusNoise = { value:getNoiseTexture() };
    shader.uniforms.uLotusTime = time;
    shader.vertexShader = "attribute float coast;\nvarying vec3 vLotus;\nvarying float vBank;\n" +
      shader.vertexShader.replace("#include <project_vertex>",
        "vLotus=position; vBank=coast;\n#include <project_vertex>");
    shader.fragmentShader = (reflection ? "#define LOTUS_PLANE\n" : "")+waves+shader.fragmentShader.replace(
      "vec3 sectGraded = sectGrade( sectTexel );",
      "vec3 sectGraded = sectGrade( lotusWater(sectTexel.r) );",
    );
  };
  const mesh = new Mesh(g,mat);
  mesh.name = mat.name;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
