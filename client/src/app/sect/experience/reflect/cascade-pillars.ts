import { Vector3, type Mesh, type Object3D } from "three";

// The two towers flanking the spring share the packed terrain with the
// rest of the mountain. Match the three source tiles and one sounding
// inside each before reshaping their rock. A changed terrain keeps its
// own relief. The surveyed range in each tile contains both UV copies
// of every joint. There is no extra mesh, index or per-frame work.
const faces = [
  // vertices, indices, sample, x, y, z, last possible vertex (exclusive)
  [40745, 133071, 5155, 221.59, 327.82, -1340.35, 10120],
  [39399, 123537, 17574, 187.74, 327.86, -1369.45, 25552],
  [41950, 123840, 6631, 227.11, 327.82, -1334.01, 8645],
] as const;
const sculpted = new WeakMap<Object3D, "low" | "high">();
export const cascadePillarTier = (root: Object3D) => sculpted.get(root);
const C = .75939988, S = .65062418;

function ease(x: number) {
  const t = Math.min(1, Math.max(0, x));
  return t*t*(3-2*t);
}

/** The two shoulders have different axes and bedding planes. Anchor the
 * upper course beneath the tree roots, keep the lower ledge undisturbed
 * and break the intervening shafts along two crossing sets of joints. */
function offset(p: Vector3) {
  const h = p.y-296.005;
  if (h<=12 || h>=43.91) return false;
  const au = (p.x-214.082)*C+(p.z+1346.046)*S;
  const east = au>0;
  const top = east ? 32.9 : 43.91;
  if (h>=top) return false;
  const a = au-(east ? 14.19 : -35.94);
  const o = -(p.x-214.082)*S+(p.z+1346.046)*C+(east ? 6.57 : 10.43);
  const r = Math.sqrt(a*a+o*o);
  const radius = east ? 8.35 : 10.72;
  const reach = Math.abs(r-radius);
  if (reach>=3.79) return false;
  const weight = ease((h-12)/5.7)*ease((top-h)/2.81)*ease((3.79-reach)/2.43);
  const t = Math.atan2(o,a);
  const twist = .32*Math.sin(h*.21+3*t) + (east ? .053 : -.038)*h;
  const tread = Math.sin(.62*h+3*t+.82*Math.cos(2*t));
  const crack = Math.abs(Math.sin(9*t+.082*h+twist+.71*Math.cos(4*t)));
  const cut = 1-ease(crack/.69);
  const ridge = .51*Math.sin(5*t+twist) + .32*Math.cos(11*t-twist) + .37*tread;
  const relief = .75*weight*Math.max(-1,Math.min(1,.11+ridge-.43*cut));
  const rise = weight*(.62*Math.sin(4*t+twist)+.14*Math.cos(13*t-.09*h));
  p.x += (a*C-o*S)*relief/r;
  p.y += rise;
  p.z += (a*S+o*C)*relief/r;
  return true;
}

export function* sculptCascadePillars(root: Object3D, low: boolean) {
  if (sculpted.has(root)) return;
  const p = new Vector3();
  const found = new Map<number, Mesh>();
  root.traverse(node => {
    const mesh = node as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || mesh.material.name!=="baked.abode_A0.detail.rock") return;
    const pos = mesh.geometry.attributes.position;
    const face = faces.find(row => row[0]===pos?.count && row[1]===mesh.geometry.index?.count);
    if (!face || !pos.normalized || !(pos.array instanceof Int16Array)) return;
    mesh.updateWorldMatrix(true,false);
    const m = mesh.matrixWorld.elements;
    if (!m[0] || m[0]!==m[5] || m[0]!==m[10] || m[1] || m[2] || m[4] || m[6] || m[8] || m[9]) return;
    p.fromBufferAttribute(pos,face[2]).applyMatrix4(mesh.matrixWorld);
    if (Math.abs(p.x-face[3])+Math.abs(p.y-face[4])+Math.abs(p.z-face[5])>.035) return;
    found.set(face[0],mesh);
  });
  if (found.size!==faces.length) return;
  sculpted.set(root,low ? "low" : "high");
  for (const [key,mesh] of found) {
    const pos = mesh.geometry.attributes.position;
    const end = faces.find(face => face[0]===key)![6];
    const m = mesh.matrixWorld.elements;
    for (let i=0; i<end; ++i) {
      if (i%1024===0) yield;
      p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      if (!offset(p)) continue;
      pos.setXYZ(i,(p.x-m[12])/m[0],(p.y-m[13])/m[5],(p.z-m[14])/m[10]);
    }
    pos.needsUpdate = true;
  }
}

// These are the continuation of the lower outcrops into drier, more
// exposed strata. Weather them with the same measured split and lichen
// slopes. Use the actual sculpted normal to estimate how much sky a
// face sees inside a joint. The original light remains in the hollows.
export const PILLAR_SURFACE = /* glsl */ `
uniform float uPillarDay;
vec3 pillarSurface(vec3 p, vec3 baked, vec2 micro) {
  bool east = p.x>0.;
  vec2 radial = p.xz-(east ? vec2(14.19,-6.57) : vec2(-35.94,-10.43));
  float r = length(radial);
  float depth = r-(east ? 8.35 : 10.72);
  float top = east ? 33. : 44.;
  float mask = (1.-smoothstep(2.31,4.42,abs(depth))) * smoothstep(6.,14.1,p.y)
    * (1.-smoothstep(top+.05,top+1.61,p.y));
  vec3 dx = dFdx(p), dy = dFdy(p);
  if (mask<.001) return baked;
  vec3 V = normalize(faceSpace(cameraPosition-vSectWorld));
  vec3 outward = vec3(radial.x,0.,radial.y)/max(.03,r);
  vec3 f = normalize(cross(dx,dy)+vec3(0.,1.e-8,0.));
  if (dot(f,V)<0.) f = -f;
  float recess = 1.-smoothstep(-1.76,.49,depth);
  float access = (.44+.56*smoothstep(.02,.79,dot(f,outward))) * (1.-.48*recess);
  vec3 n = normalize(mix(f,outward,.23));
  float seep = .14+.49*recess+.13*micro.y;
  vec3 mineral = faceMineral(p*.83,dx*.83,dy*.83,n,micro,seep,.52);
  vec3 slate = mix(vec3(.136,.143,.154),vec3(.212,.198,.181),micro.y);
  vec3 sky = vec3(.294,.338,.382)*(.77+.36*n.y);
  vec3 key = normalize(vec3(-.85,.71,.37));
  vec3 moon = faceSpace(normalize(vec3(1839.3,1708.2,-5940.5)-vSectWorld));
  vec3 ambient = sky + vec3(.38,.409,.423)*max(0.,dot(n,key));
  float crown = smoothstep(12.,top,p.y);
  ambient += vec3(.43,.55,.78)*max(0.,dot(n,moon))*(.26+.74*crown);
  ambient *= (1.+.43*uPillarDay)*(.72+.43*crown);
  vec3 lit = sectGrade(mineral*slate*ambient*(.13+.87*access));
  return mix(baked,lit,mask*(.88+.08*access));
}
`;
