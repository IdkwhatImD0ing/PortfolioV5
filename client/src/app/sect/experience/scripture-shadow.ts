import { Matrix4, Mesh, type Object3D, Vector3 } from "three";
import { centre } from "./scripture-plan";

// Four jade end caps per open scroll. The intervening pairs belong to
// the little tied scrolls. All of these fittings ride one idle transform.
const starts = [0,864,1440,2304,3168,3744,4608,5472,6048,6912,7776,8352,9216];
const capacity = 7;
const stride = 16;

export interface ScrollPlane {
  centre: Vector3;
  across: Vector3;
  up: Vector3;
}

/** One coordinate frame for the page, the inscription and the rollers.
 * Positive Z is the outward-facing, inscribed side. */
export function scrollFrame(sheet: ScrollPlane) {
  const x = sheet.across.clone().normalize(), y = sheet.up.clone().normalize();
  const z = x.clone().cross(y).normalize();
  return new Matrix4().makeBasis(x,y,z).setPosition(sheet.centre);
}

/** Fit the paper from its two actual rollers. The caps define the
 * pitch and roll of each scroll as well as the centre of the sheet. */
export function* scrollPlanes(root: Object3D) {
  const source = root.getObjectByProperty("name","librarybakedA0glowjade_glow.idle");
  if (!(source instanceof Mesh)) return;
  const g = source.geometry, p = g.attributes.position;
  if (p?.count!==3696 || g.index?.count!==10080 || !p.isInterleavedBufferAttribute ||
      p.offset || p.data.stride!==4 || !p.normalized || !(p.array instanceof Int16Array)) return;
  const ix = g.index.array;
  let hash = 0x811c9dc5;
  for (const i of ix) {
    hash = Math.imul(hash^i,0x1000193);
    for (let k=0; k<3; ++k) hash = Math.imul(hash^p.array[4*i+k],0x1000193);
  }
  if ((hash>>>0)!==2873539622) return;
  yield;
  const v = new Vector3();
  const planes: ScrollPlane[] = [];
  const base = source.matrixWorld.clone();
  for (const start of starts) {
    const caps: {first:Vector3;min:Vector3;max:Vector3}[] = [];
    for (let j=start; j<start+576; ++j) {
      v.fromBufferAttribute(p,ix[j]).applyMatrix4(base);
      let slot = 0;
      while (slot<caps.length && caps[slot].first.distanceToSquared(v)>.25) ++slot;
      if (slot===caps.length) caps.push({first:v.clone(),min:v.clone(),max:v.clone()});
      else {
        caps[slot].min.min(v);
        caps[slot].max.max(v);
      }
    }
    if (caps.length!==4) return;
    const [a,b,c,d] = caps.map(c=>c.min.lerp(c.max,.5));
    const mid = a.clone().add(b).add(c).add(d).multiplyScalar(.25);
    const across = c.clone().add(d).sub(a).sub(b).multiplyScalar(.25);
    const up = b.clone().add(d).sub(a).sub(c).multiplyScalar(.25);
    if (Math.abs(across.length()-1.9)>.03 || Math.abs(up.length()-.81)>.03) return;
    planes.push({centre:mid,across,up});
    yield;
  }
  return { source, inverse:base.invert(), planes };
}

// Orthographic projections onto a vertical plane facing the western
// lights. Both sources have the same azimuth. Each pair of unit normals
// measures the perpendicular distance to the two opposite edges in m.
function project(data: Float32Array, i: number, ax: number, ay: number, bx: number, by: number) {
  const a = 1/Math.max(.00001,Math.hypot(ax,ay)), b = 1/Math.max(.00001,Math.hypot(bx,by));
  data[i] = by*b; data[i+1] = -bx*b;
  data[i+2] = ay*a; data[i+3] = -ax*a;
}

const toward = new Vector3(-.94397,0,.30671).normalize();
const right = new Vector3(toward.z,0,-toward.x);
const sunRise = .12187/Math.hypot(.94397,.30671), keyRise = .45399/Math.hypot(.8474,.27534);

function footprint(data: Float32Array, i: number, a: Vector3, b: Vector3, slope: number, axis: number) {
  const ax = a.dot(right), ay = a.y-slope*a.dot(toward);
  const bx = b.dot(right), by = b.y-slope*b.dot(toward);
  project(data,axis,ax,ay,bx,by);
  // Add the thickness of the wood spools. The jade knobs extend past
  // both ends of the paper by a few centimetres.
  data[i] = Math.abs(ax*data[axis]+ay*data[axis+1])+.103;
  data[i+1] = Math.abs(bx*data[axis+2]+by*data[axis+3])*.92;
}

/** Only the near half of the spiral can shadow this convex tower.
 * Follow the actual mesh transform, including reduced motion and
 * pauses. No additional caster render or independent clock. */
export function scrollProjection(rig?: {source:Object3D;inverse:Matrix4;planes:ScrollPlane[]}) {
  const data = new Float32Array(capacity*stride);
  const previous = new Matrix4().makeScale(0,0,0), rotation = new Matrix4();
  const p = new Vector3(), a = new Vector3(), b = new Vector3();
  const delta = new Vector3();
  return {
    get value() {
      if (!rig || previous.equals(rig.source.matrixWorld)) return data;
      previous.copy(rig.source.matrixWorld);
      rotation.multiplyMatrices(previous,rig.inverse);
      delta.setFromMatrixPosition(rotation);
      rotation.setPosition(0,0,0);
      let i = 0;
      data.fill(0);
      for (const sheet of rig.planes) {
        p.copy(sheet.centre).applyMatrix4(rotation).add(delta).sub(centre);
        const depth = p.dot(toward);
        if (depth<=0 || i>=data.length) continue;
        a.copy(sheet.across).applyMatrix4(rotation);
        b.copy(sheet.up).applyMatrix4(rotation);
        data[i] = p.dot(right); data[i+1] = p.y; data[i+2] = depth; data[i+3] = 1;
        footprint(data,i+4,a,b,sunRise,i+8);
        footprint(data,i+6,a,b,keyRise,i+12);
        i += stride;
      }
      return data;
    },
  };
}

export const SCROLL_SHADOW = /* glsl */ `
  uniform vec4 uScrollPlane[${capacity*4}];
  float scrollCover(vec2 at, vec2 size, vec4 axes, float blur) {
    vec2 d = size-abs(vec2(dot(at,axes.xy),dot(at,axes.zw)));
    vec2 falloff = smoothstep(vec2(-blur),vec2(blur),d);
    return falloff.x*falloff.y;
  }
  vec2 scrollShadow(vec3 world, float pixel) {
    vec3 local = world-vec3(${centre.x},${centre.y},${centre.z});
    vec3 p = vec3(dot(local.xz,vec2(${right.x},${right.z})),local.y,
                  dot(local.xz,vec2(${toward.x},${toward.z})));
    vec2 through = vec2(1.);
    for (int i=0; i<${capacity*4}; i+=4) {
      vec4 sheet = uScrollPlane[i];
      vec3 d = sheet.xyz-p;
      if (sheet.w<.5 || d.z<=.0 || abs(d.x)>3.81) continue;
      vec2 h = d.y-d.z*vec2(${sunRise},${keyRise});
      if (min(abs(h.x),abs(h.y))>3.24) continue;
      vec4 span = uScrollPlane[i+1];
      vec2 edge = max(vec2(pixel),vec2(.014,.064)*d.z);
      float sun = scrollCover(vec2(d.x,h.x),span.xy,uScrollPlane[i+2],edge.x);
      float key = scrollCover(vec2(d.x,h.y),span.zw,uScrollPlane[i+3],edge.y);
      through *= 1.-vec2(.83,.74)*vec2(sun,key);
    }
    return through;
  }
`;
