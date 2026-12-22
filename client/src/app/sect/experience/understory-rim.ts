import type { Mesh, MeshBasicMaterial, Object3D } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { understoryEnabled } from "@/lib/sect/understory-field";
import { getNoiseTexture } from "./materials";
import { jade, sprig, tuft, willow } from "./reflect/garden-leaves";
import type { GardenMesh, Tint } from "./reflect/garden-mesh";

// The west rim is level out to z=-132.5, then drops these amounts in
// metres over its next 2.5 m. The east platform has a diagonal break.
// Both lawns end on a pale band in the baked cliff. Run the broken
// courses over it into the existing talus outside the parapet.
const west = [5.204,3.854,2.767,1.955,1.438,1.224,1.308,1.683,2.342,3.269,4.454,5.885,7.554,9.462];
const east = [3.016,3.028,6.648,10.547];
const shale: Tint = [.141,.134,.117];
const moss: Tint = [.082,.116,.037];

export function* mirrorShoulder(
  root: Object3D, stone: GardenMesh, leaves: GardenMesh, low: boolean,
  search = typeof window === "undefined" ? "" : window.location.search,
) {
  if (!understoryEnabled(search) || /[?&]rim=0\b/.test(search)) return;
  const shelf = root.getObjectByName("mirrorbakedA1detailrockc0") as Mesh | undefined;
  const geometry = shelf?.geometry;
  if (geometry?.index?.count !== 2865 || geometry.getAttribute("position")?.count !== 1337) return;

  if (!/[?&]hollow=0\b/.test(search)) shadeMirrorBank(root,low);
  yield* ledge(stone,leaves,low,false);
  yield* ledge(stone,leaves,low,true);
}

// Two different slices of the same ground atlases. The narrow exposed
// band under the rail is at 69.6 m. The clearing beneath the approach
// bridge is some 37 metres lower, baked yellow under the overhanging
// crowns. Soften only those lawns, leaving the adjoining rock untouched.
function shadeMirrorBank(root: Object3D, low: boolean) {
  const ground = new Set<MeshBasicMaterial>();
  root.traverse(o => {
    const m = (o as Mesh).material as MeshBasicMaterial | undefined;
    if (m?.userData?.detail === "ground" && /^baked\.mirror_A[01]\.detail\.ground$/.test(m.name)) ground.add(m);
  });
  for (const mat of ground) {
    const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey;
    mat.customProgramCacheKey = () => key.call(mat)+"|mirror-bank";
    mat.onBeforeCompile = (shader,renderer) => {
      patch.call(mat,shader,renderer);
      const shared = !low && !!shader.uniforms.tSectGroundNoise;
      if (!shared) shader.uniforms.tBankMoss = { value:getNoiseTexture() };
      const field = shared ? "tSectGroundNoise" : "tBankMoss";
      const source = /* glsl */ `
${shared ? "" : "uniform sampler2D tBankMoss;"}
vec3 mirrorBank(vec3 col, vec3 p) {
  vec2 dx = dFdx(p.xz), dy = dFdy(p.xz);
  if (abs(p.y-69.6)<.59 && p.z>-147.) {
    vec2 q = p.xz+vec2(95.,185.);
    float verge = smoothstep(51.,52.,length(q))*(1.-smoothstep(53.1,55.1,length(q)));
    col *= 1.-vec3(.61,.54,.41)*verge*smoothstep(38.,47.,q.y);
  }
  if (p.y<24. || p.y>44.) return col;
  vec2 q = (p.xz+vec2(67.,109.))*vec2(.78,1.18);
  float hollow = (1.-smoothstep(23.,39.,length(q)))*smoothstep(24.,30.,p.y)*(1.-smoothstep(36.,44.,p.y));
  if (hollow<=0.) return col;
  const mat2 m = mat2(.167,.058,-.062,.203);
  float f = textureGrad(${field},p.xz*.056,dx*.056,dy*.056).${shared ? "b" : "r"};
  vec4 n = textureGrad(${field},m*p.xz+.37*f,m*dx,m*dy);
  float growth = .47*f+.53*n.${shared ? "a" : "r"};
  float l = dot(col,vec3(.2126,.7152,.0722));
  float gap = smoothstep(.48,.78,growth);
  vec3 grass = mix(vec3(.50,.68,.31),vec3(.88,.90,.57),gap);
  float litter = clamp(.96+.94*(growth-.5)+.38*(n.r-.5),.47,1.33);
  vec3 shade = mix(col*.76,l*grass,.84)*litter + vec3(.003,.004,.001);
  return mix(col,shade,hollow);
}
`;
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {",source+"\nvoid main() {")
        .replace("#include <opaque_fragment>","outgoingLight=mirrorBank(outgoingLight,vSectWorld);\n#include <opaque_fragment>");
    };
  }
}

function* ledge(stone: GardenMesh, leaves: GardenMesh, low: boolean, right: boolean) {
  const shape = seededRandom(45535), grow = seededRandom(7313);
  const n = right ? (low ? 10 : 19) : (low ? 47 : 99);
  const falls = right ? east : west;
  for (let i=0; i<=n; ++i) {
    const t = (i===0 || i===n ? i : i+.54*(shape()-.5))/n;
    const u = right ? .14+1.98*t : 13*t;
    const k = Math.min(falls.length-2,Math.floor(u));
    const x = (right ? -72.5 : -112.5)+u*2.5;
    const edge = right ? -137.5+Math.max(0,-70-x) : -132.5;
    const drop = falls[k]+(falls[k+1]-falls[k])*(u-k);
    const wall = Math.sqrt(52.29**2-(x+95)**2)-185;
    const rise = .13+.09*Math.cos(x*2.4)+.19*shape();
    const crack = shape()<.17;
    const relief = crack ? .04 : rise;
    const light = crack ? .46 : .84+.23*shape();
    const start = stone.count;
    const rows = [
      [wall,69.535,.37], [edge-.06,69.66+.35*relief,.85],
      [edge+.14+.2*shape(),69.61+relief,1.17],
      [edge+.59+.28*shape(),69.52-.13*drop+relief,1],
      [edge+1.05+.35*shape()+.84*Math.max(0,1.82-drop),69.43-.31*drop+relief,.72],
      [edge+2.46,69.31-drop,.43],
    ];
    for (const [j,[z,y,gain]] of rows.entries()) {
      const tip = j===0 || i===0 || i===n;
      const nx = (shape()-.5)*.79;
      const ny = j<3 ? .93 : .46+.3*shape();
      const nz = j<2 ? -.24 : j===2 ? .2 : .89;
      stone.vertex(x+(tip ? 0 : nx*.24), y-(i===0 || i===n ? .66 : 0), z,
        j<2 || (j===2 && !crack) ? moss : shale, gain*light, nx,ny,nz,.65);
    }
    const side = rows.length;
    if (i) for (let j=0; j<side-1; ++j) {
      const a = start+j, b = a-side;
      stone.index.push(a,b,b+1, a,b+1,a+1);
    }
    if (i===0 || i===n || (x>-80.74 && x<-71.21)) continue;
    // Short tufts catch on the top of the lip. Longer fronds and vines
    // turn down over the rock, leaving the carved rail visible above.
    const p = { x,y:69.58+relief,z:edge+.19 };
    if (grow()>.32) tuft(leaves,p,.39+.54*grow(),low ? 3 : 6,grow()<.5 ? jade : willow,grow,true);
    if (crack || grow()>.42) {
      for (let j=0; j<(low ? 3 : 6); j++) {
        const angle = Math.PI*.5+.97*(grow()-.5);
        sprig(leaves,p,angle,.36+.75*grow(),-.08-.67*grow(),j%3 ? 14 : 7,j%2 ? willow : jade,.82+.27*grow(),.53,grow);
      }
    }
    if (i%8===0) yield;
  }
}
