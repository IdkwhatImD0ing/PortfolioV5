import { Matrix4, type Mesh, type Object3D } from "three";
import { FOOTGATE_POSE } from "./footgate-poses";
import { currentSpan, cutJoinery } from "./joinery-cuts";

/** World centres and approach yaw from world._stairway and each area's
 * departure vector. A portal is 2.5 m past the departure. The two exports
 * share these meshopt streams. Each interval is half-open. */
export type FootArea = keyof typeof FOOTGATE_POSE;
type Piece = [material: string, vertices: number, indices: number, firstVertex: number,
  endVertex: number, firstIndex: number, endIndex: number];
interface Site {
  pose: [x: number, y: number, z: number, yaw: number];
  pieces: Piece[];
}

export const FOOTGATES: Record<FootArea,Site> = {
  gate: {
    pose: FOOTGATE_POSE.gate,
    pieces: [
      ["baked.gate_A1", 27136, 63492, 8440, 11407, 22878, 31086],
      ["baked.gate_A1.detail.tiles.surface.glaze", 12417, 29121, 0, 12417, 0, 29121],
      ["baked.gate_A1.detail.tiles.surface.glaze", 14105, 37338, 0, 286, 0, 582],
      ["baked.gate_A1.surface.glaze", 1750, 4860, 0, 1750, 0, 4860],
      ["baked.gate_A1.surface.metal", 1104, 2964, 0, 173, 0, 576],
      ["baked.vc", 27264, 62811, 0, 10356, 0, 24735],
      ["baked.vc.surface.metal", 9015, 23790, 0, 4562, 0, 12156],
    ],
  },
  mirror: {
    pose: FOOTGATE_POSE.mirror,
    pieces: [
      ["baked.mirror_A0", 54066, 135390, 34816, 37405, 89727, 96879],
      ["baked.mirror_A0", 40245, 123156, 39277, 40217, 120480, 123114],
      ["baked.mirror_A0.detail.tiles.surface.glaze", 16959, 42624, 0, 1617, 0, 3879],
      ["baked.mirror_A0.detail.tiles.surface.glaze", 15838, 42993, 2120, 15838, 7437, 42993],
      ["baked.mirror_A0.surface.glaze", 5206, 16644, 2998, 5206, 9108, 16644],
      ["baked.mirror_A0.surface.metal", 13726, 37731, 12545, 12765, 34497, 35262],
      ["baked.vc", 46149, 141066, 855, 13323, 2334, 47559],
      ["baked.vc.surface.metal", 24765, 61527, 0, 4644, 0, 11706],
    ],
  },
  mission: {
    pose: FOOTGATE_POSE.mission,
    pieces: [
      ["baked.mission_A0", 20453, 43914, 16550, 18780, 35901, 40674],
      ["baked.mission_A0.detail.tiles.surface.glaze", 15054, 41565, 0, 2795, 0, 7461],
      ["baked.mission_A0.detail.tiles.surface.glaze", 11300, 24624, 5008, 11300, 10734, 24624],
      ["baked.mission_A0.surface.glaze", 7296, 19011, 6544, 7296, 17127, 19011],
      ["baked.vc", 18752, 43320, 0, 4732, 0, 11256],
      ["baked.vc.surface.metal", 20964, 50433, 0, 2239, 0, 6021],
    ],
  },
  library: {
    pose: FOOTGATE_POSE.library,
    pieces: [
      ["baked.library_A0", 21916, 54603, 20557, 21852, 51753, 54507],
      ["baked.library_A0", 38003, 80031, 24061, 24982, 52980, 54903],
      ["baked.library_A0.detail.tiles.surface.glaze", 16320, 44823, 4568, 16320, 11979, 44823],
      ["baked.library_A0.surface.glaze", 5871, 14877, 4188, 4943, 10719, 12603],
      ["baked.library_A0.surface.metal", 14479, 33624, 14437, 14479, 33528, 33624],
      ["baked.vc", 15269, 37464, 0, 5200, 0, 11256],
      ["baked.vc.surface.metal", 33320, 64719, 0, 2326, 0, 5559],
    ],
  },
  abode: {
    pose: FOOTGATE_POSE.abode,
    pieces: [
      ["baked.abode_A0", 30808, 91536, 29402, 30784, 87504, 91500],
      ["baked.abode_A0", 38918, 95073, 17883, 19890, 50865, 56634],
      ["baked.abode_A0.detail.tiles.surface.glaze", 16238, 41487, 0, 2120, 0, 4935],
      ["baked.abode_A0.detail.tiles.surface.glaze", 17670, 44994, 4119, 17670, 10002, 44994],
      ["baked.abode_A0.surface.glaze", 6617, 21864, 4387, 6617, 14328, 21864],
      ["baked.abode_A0.surface.metal", 20352, 62244, 19923, 20143, 61155, 61914],
      ["baked.vc", 44253, 136701, 0, 11809, 0, 45261],
      ["baked.vc.surface.metal", 41834, 99645, 0, 4919, 0, 10707],
    ],
  },
};

export function hasFootgate(id: string): id is FootArea {
  return Object.hasOwn(FOOTGATES,id);
}

// Evaluate the quantised coordinates against the portal's local volume
// while they are still in the CPU buffer. The 16-bit source has a pad
// after z. Convert the scale once per mesh, outside the vertex loop.
function fitted(mesh: Mesh, local: Matrix4, piece: Piece) {
  const g = mesh.geometry, attr = g.attributes.position, ix = g.index!.array;
  if (!("isInterleavedBufferAttribute" in attr) || attr.offset !== 0 || attr.data.stride !== 4 ||
      !attr.normalized || !(attr.array instanceof Int16Array)) return false;
  const [, , , lo, hi, from, end] = piece;
  for (let i=from; i<end; i++) if (ix[i]<lo || ix[i]>=hi) return false;
  mesh.updateWorldMatrix(true,false);
  const m = new Matrix4().multiplyMatrices(local,mesh.matrixWorld).elements;
  for (let i=0; i<12; i++) m[i] /= 32767;
  const vertices = attr.array;
  for (let i=lo*4; i<hi*4; i+=4) {
    const a = vertices[i], b = vertices[i+1], c = vertices[i+2];
    const x = Math.abs(m[0]*a + m[4]*b + m[8]*c + m[12]);
    const y = m[1]*a + m[5]*b + m[9]*c + m[13];
    const z = Math.abs(m[2]*a + m[6]*b + m[10]*c + m[14]);
    if (!(x<6.08 && z<1.88 && y>-.32 && y<9.55)) return false;
    if (y<1.28 && (Math.abs(x-4.17)>.49 || z>1.02)) return false;
  }
  return true;
}

/** Check the entire installation before changing any index. A revised
 * export gets its original structure intact, including the old roof. */
export function retireFootgate(root: Object3D, id: FootArea = "gate") {
  const { pieces: original, pose: [x,y,z,angle] } = FOOTGATES[id];
  const pieces = original.slice();
  const selected = new Map<number,Mesh>();
  root.traverse(o => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const g = mesh.geometry, name = mesh.material.name;
    const i = original.findIndex(p => p[0]===name && p[1]===g.attributes.position?.count);
    if (i<0) return;
    const [,v,n,from,to,first,end] = original[i];
    const span = currentSpan(g,n,first,end);
    if (!span) return;
    pieces[i] = [name,v,span.count,from,to,span.first,span.last];
    selected.set(i,mesh);
  });
  if (selected.size !== pieces.length) return false;
  const local = new Matrix4().makeRotationY(angle).setPosition(x,y,z).invert();
  for (const [i,mesh] of selected) if (!fitted(mesh,local,pieces[i])) return false;
  for (const [i,mesh] of selected) {
    const from = pieces[i][5], end = pieces[i][6];
    cutJoinery(mesh.geometry,from,end);
    if (!mesh.geometry.index!.count) mesh.visible = false;
  }
  return true;
}
