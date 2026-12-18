import { Box3, Matrix4, Vector3, type InstancedMesh, type Mesh, type Object3D } from "three";
import type { SliceOptions } from "../prepare";
import { assembleGarden } from "./arrival";

export interface Shrub {
  x: number;
  y: number;
  z: number;
  spread: number;
}

const shrubs = new WeakMap<Object3D, Shrub[]>();
const banks = new WeakSet<Object3D>();

export function arenaShrubs(root: Object3D) { return shrubs.get(root); }
export function hasArenaBank(root: Object3D) { return banks.has(root); }

// Surveyed post centres along the curved approaches. The parapet wanders
// by over three metres, so a single circular clearance would expose holes.
export const ARENA_RAILS = [
  { start:11.43, radii:[43.4,43.39,43.4,43.19,43,42.49,42,42.39,42.8,42.89,43,
    43.19,43.4,43.99,44.6,44.99,45.4,44.89,44.4,44.89,45.4,45.1] },
  { start:53.10, radii:[44.6,44.59,44.6,44.59,44.6,44.89,45.2,45.19,45.2,45.19,
    45.2,45.29,45.4,45.09,44.8,44.49,44.2,44.09,44,43.69,43.4] },
  // The return to the Mission Hall crosses +180°. Keep these two
  // arrays increasing either side of the landing's 208° centre line.
  { start:177.327, radii:[47,46.89,46.8,46.79,46.8,46.39,46,46.39,46.8,46.29,
    45.8,45.79,45.8,45.19,44.6,43.49,42.4,41.49,40.6,40.95,41.4] },
  { start:213.209, radii:[45.4,45.49,45.6,45.89,46.2,46.19,46.2,46.69,47.2,46.79,
    46.4,45.99,45.6,45.49,45.4,45.49,45.6,45.79,46,45.89,45.8] },
];
export const RAIL_STEP = 1.27324;

export function railRadius(a: number) {
  if (a< -100) a+=360;
  const { start, radii } = ARENA_RAILS[a>208 ? 3 : a>170 ? 2 : +(a>45)];
  const f = Math.max(0,Math.min(radii.length-1,(a-start)/RAIL_STEP));
  const i = Math.min(radii.length-2,Math.floor(f));
  return radii[i]+(radii[i+1]-radii[i])*(f-i);
}

/** A single upturned fold in the rim pierced the right edge of the
 * planks under the chain. Move its four linked vertices to the same
 * side of the 1.90 m hanger line and under the 118.70 m deck. The
 * neighbouring 54 m spur, shared by the face below it, keeps its shape. */
export function clearArenaBridge(rock: Mesh) {
  const p = rock.geometry.getAttribute("position");
  const m = rock.matrixWorld.elements;
  const fold = [
    [503,1.712,47.528,118.986,118.26],
    [820,1.691,49.078,119.01,118.14],
    [1105,1.678,49.259,118.963,118.08],
    [1390,1.611,48.563,117.912,117.82],
  ];
  if (!p || p.count!==21501 || !p.normalized || m[5]<=0) return false;
  for (const [i,u,r,h] of fold) {
    const x = p.getX(i)*m[0]+m[12]+35, z = p.getZ(i)*m[10]+m[14]+485;
    if (Math.abs((x-z)*Math.SQRT1_2-u)>.007 || Math.abs((x+z)*Math.SQRT1_2-r)>.007 ||
        Math.abs(p.getY(i)*m[5]+m[13]-h)>.007) return false;
  }
  for (const [i,u,r,,y] of fold) {
    const x = (r+u+.434)*Math.SQRT1_2-35, z = (r-u-.434)*Math.SQRT1_2-485;
    p.setXYZ(i,(x-m[12])/m[0],(y-m[13])/m[5],(z-m[14])/m[10]);
  }
  p.needsUpdate = true;
  return true;
}

/** Set back the original cliff where its weathered lip had grown
 * across the rails. Move only the innermost ring and the bridge fold.
 * The tower, flags, seat plaques and walking surface stay intact. */
function dig(rock: Mesh) {
  const { attributes:{position:p},index } = rock.geometry;
  const m = rock.matrixWorld.elements;
  if (index?.count!==98568 || p?.count!==21501 || !p.normalized ||
      Math.abs(m[12]+33.679)>.01 || Math.abs(m[14]+486.986)>.01 ||
      Math.abs(m[0]-56.49)>.01 || Math.abs(m[10]-59.021)>.01) return false;
  const ring = [];
  for (let i=0; i<568; ++i) {
    const x = p.getX(i)*m[0]+m[12]+35, z = p.getZ(i)*m[10]+m[14]+485;
    const r = Math.hypot(x,z), y = p.getY(i)*m[5]+m[13];
    if (Math.abs(r-40.557)>.01 || Math.abs(y-117.9)>.008) continue;
    const a = Math.atan2(z,x)*180/Math.PI;
    const bearing = a<0 ? a+360 : a;
    const departure = Math.abs(bearing-208);
    const t = departure<36
      ? Math.min(1,(departure-2.2)/2.5,(35.7-departure)/4,Math.max((212-bearing)*.64,(bearing-222)*.49))
      : Math.min(1,(a-5.8)/4.7,(Math.abs(a-45)-3)/3.4,(84-a)/4.1);
    ring.push({ i,x,z,k:t<=0 ? 1 : 1+(railRadius(a)+.69-r)*t/r });
  }
  if (ring.length!==281) return false;
  clearArenaBridge(rock);
  for (const {i,x,z,k} of ring) if (k>1) {
    p.setX(i,(x*k-35-m[12])/m[0]);
    p.setZ(i,(z*k-485-m[14])/m[10]);
  }
  // East of the rear pier the crest is already INSIDE the railing.
  // Moving the inner ring across it would fold the slope back over the
  // posts. Lower that short stretch to its apron, feathering into the
  // first four rows of the adjoining rock. Leave the launch clear.
  for (let i=0; i<1420; ++i) {
    const x = p.getX(i)*m[0]+m[12]+35, z = p.getZ(i)*m[10]+m[14]+485;
    if (x>=0 || z>=0) continue;
    const a = Math.atan2(z,x)*180/Math.PI+360;
    if (a<210 || a>231) continue;
    const y = p.getY(i)*m[5]+m[13], r = Math.hypot(x,z);
    if (y<117.9 || r<41) continue;
    const t = Math.min(1,(railRadius(a)+2.4-r)/1.45,(a-210)*.65,(231-a)*.4);
    if (t>0) p.setY(i,(y+(117.9-y)*t-m[13])/m[5]);
  }
  p.needsUpdate = true;
  // Sand and ochre where the old green ledge has been exposed. Only
  // the two rows along the worn edge change, retaining their baked light.
  const color = rock.geometry.getAttribute("color");
  if (color?.count===p.count && color.itemSize===4) {
    for (let i=0; i<568; ++i) {
      const x = p.getX(i)*m[0]+m[12]+35, z = p.getZ(i)*m[10]+m[14]+485;
      const a = Math.atan2(z,x)*180/Math.PI;
      const departure = Math.abs(a+(a<0 ? 152 : -208));
      if ((a<1 || a>88 || Math.abs(a-45)<5) && (departure>36 || departure<4.3)) continue;
      const r = color.getX(i), g = color.getY(i), b = color.getZ(i);
      const y = (.26*r+.62*g+.12*b)*(.86+.28*Math.sin(2.27*x-1.32*z));
      const exposure = .77+.16*Math.cos(1.12*x+.41*z);
      color.setXYZ(i,r+(1.23*y-r)*exposure,g+(.91*y-g)*exposure,b+(.72*y-b)*exposure);
    }
    color.needsUpdate = true;
  }
  return true;
}

/** Keep the planted sites and the baked occlusion of each plant,
 * replacing both the solid centre and the ring of leaf cards as a pair. */
function* transplant(wood: InstancedMesh, plants: Shrub[]) {
  const tips = wood.parent?.children.find(obj => {
    const m = obj as InstancedMesh;
    return m.isInstancedMesh && !Array.isArray(m.material) && m.material.name==="trees.needle.leaf.arena";
  }) as InstancedMesh | undefined;
  if (!tips || tips.count!==wood.count || wood.instanceColor || tips.instanceColor ||
      !tips.matrixWorld.equals(wood.matrixWorld)) return;
  const a = new Matrix4(), b = new Matrix4(), box = new Box3(), p = new Vector3();
  if (!wood.geometry.boundingBox) wood.geometry.computeBoundingBox();
  if (!wood.geometry.boundingBox) return;
  const keep: number[] = [], seeds: Shrub[] = [];
  for (let i=0; i<wood.count; ++i) {
    wood.getMatrixAt(i,a);
    tips.getMatrixAt(i,b);
    if (!a.equals(b)) return;
    box.copy(wood.geometry.boundingBox).applyMatrix4(a.premultiply(wood.matrixWorld));
    box.getCenter(p);
    const radius = Math.hypot(p.x+35,p.z+485);
    if (radius<28 || radius>48.4 || p.y<117.7 || p.y>120.1) {
      keep.push(i);
    } else if (radius>34.25) {
      seeds.push({ x:p.x,y:box.min.y-.015,z:p.z,spread:Math.min(1.26,(box.max.z-box.min.z+box.max.x-box.min.x)*.21) });
    }
    if ((i&63)===63) yield;
  }
  if (keep.length===wood.count) return;
  for (const m of [wood,tips]) {
    for (let i=0; i<keep.length; ++i) {
      if (i===keep[i]) continue;
      m.getMatrixAt(keep[i],a);
      m.setMatrixAt(i,a);
    }
    m.count = keep.length;
    m.instanceMatrix.needsUpdate = true;
  }
  plants.push(...seeds);
}

function* plan(root: Object3D) {
  if (shrubs.has(root) || banks.has(root)) return;
  const source: InstancedMesh[] = [];
  root.updateMatrixWorld(true);
  root.traverse(obj => {
    const m = obj as InstancedMesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    if (m.isInstancedMesh && m.material.name==="trees.mesh.arena" &&
        m.parent?.userData.name?.startsWith("trees.arena.shrub.green.")) source.push(m);
    if (m.material.name==="baked.craft.arena.rock" && dig(m)) banks.add(root);
  });
  if (!source.length) return;
  const seeds: Shrub[] = [];
  for (const m of source) yield* transplant(m,seeds);
  shrubs.set(root,seeds);
}

export function prepareArenaBeds(root: Object3D, slice: SliceOptions) {
  return assembleGarden(plan(root),slice);
}
