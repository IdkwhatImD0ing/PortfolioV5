import {
  BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, type Object3D, Vector3,
} from "three";
import { seededRandom } from "@/lib/sect/travel";
import { VEG_FLAG, type VegData } from "@/lib/sect/veg";
import { prepareBakedMaterial } from "./materials";
import { finishScan } from "./finish-maps";
import { needleMaterial, setNeedleUV } from "./needles";
import { bridgeGrove } from "./bridge-grove";
import { mirrorBudget, mirrorGrove, mirrorTrees } from "./mirror-grove";
import { gateBoughs, gatePlumes } from "./gate-boughs";
import { rimFork, rimForkBudget } from "./island-fork";
import { fernBudget, ledgeFerns } from "./ledge-ferns";
import { causewayBudget, causewayPlants } from "./causeway-plants";
import { SCROLL_GROVE } from "./causeway-scroll";
import { hasLibraryTrees, RIM_CORNERS, RIM_FEET } from "./library-trees";
import { cliffBudget, cliffTrees, pineTrees, plantShade, treeBudget } from "./pine-trees";
import { CASCADE_CARDS, CASCADE_PINES } from "./reflect/cascade-pines";
import { hasLedgeTrees, ledgeScrub, ledgeTrees, registerLedgeTrees } from "./ledge-trees";
import { arenaBank, ARENA_CARDS, arenaLip, hasArenaTrees, MISSION_CARDS, MISSION_LIP } from "./span-trees";
export { pruneBridgeGrove } from "./bridge-grove";
import { stairBank } from "./stair-bank";
import { gateSlopes } from "./gate-slopes";
import { slopePines, slopeSprays } from "./gate-slopes-pines";
import { sliceBudget, yieldToBrowser, type SliceOptions } from "./prepare";

// Trunk stations measured in the packed trees.near.library batch. Follow
// its bends rather than drawing a straight line from the root to the crown.
// The third reaches out over the rock and has a second elbow in the lean.
type Point = [number, number, number];
const TERRACE: Point[][] = [
  [[161.65, 164.85, -768.05], [161.72, 166.1, -767.92], [162.48, 167.6, -767.68], [163.24, 169, -767.53], [163.7, 171, -767.36], [164.1, 173.9, -766.81]],
  [[118.59, 164.85, -724.65], [118.38, 166, -724.69], [117.41, 167.38, -724.62], [116.51, 169, -724.8], [115.88, 171, -725.09], [115.46, 173, -725.51]],
  [[106.86, 164.85, -796.16], [107.01, 166.2, -795.94], [107.23, 167.28, -795.33], [107.52, 169, -794.5], [108.3, 171, -793.04], [108.1, 174.3, -793.84]],
  [[158.59, 164.85, -747.28], [158.49, 166.05, -747.39], [157.86, 167.38, -747.88], [157.08, 169, -748.57], [156.73, 171.5, -749.4], [156.19, 175.73, -750.26]],
  [[133.22, 164.85, -806.24], [133.08, 166.1, -806.18], [132.34, 167.55, -805.81], [131.62, 169, -805.55], [131.49, 171.2, -806.04], [130.28, 175, -806.46]],
];

// The old summit pine is three intersecting sprite planes. Its rock at the
// gap in the rail is 9 m in front of the centre of the planes. Set the foot
// into the actual boulder and let the oldest arms grow out above the drop.
const ELDER: Point[] = [
  [-5.05, 320.1, -1535.42], [-4.64, 322.64, -1536.51], [-5.31, 324.18, -1537.49],
  [-5.46, 326.22, -1538.12], [-6.27, 327.88, -1538.76], [-6.06, 329.25, -1539.53],
  [-6.73, 330.77, -1540.35], [-7.98, 332.42, -1541.6], [-8.69, 333.48, -1542.98],
];

// A small outcrop seen side-on crossing the first bridge. Two of its
// four overlapping cards share the same root. Grow a fork there.
const PERCH: Point[][] = [
  [[77.24, 42.01, -35.33], [76.76, 42.81, -35.52], [77.09, 43.57, -36.57], [77.14, 44.57, -36.39],
    [77.52, 45.04, -37.62], [77.46, 46.45, -37.91], [76.72, 46.94, -38.89]],
  [[78.52, 41.94, -33.99], [78.51, 43.14, -33.21], [78.84, 44.03, -33.96], [78.78, 44.49, -34.85],
    [78.28, 45.86, -34.43], [79.1, 46.83, -35.84], [79.06, 47.78, -35.56], [79.78, 49.09, -36.83]],
  [[75.98, 41.53, -27.77], [75.11, 42.45, -27.13], [75.11, 43.41, -27.46], [74.56, 44.05, -28.58],
    [74.83, 45.37, -28.77], [74.44, 45.94, -29.86], [74.29, 47.18, -30.15]],
];

// The right shoulder of the same ridge shows against the haze when
// looking across the path. First vertex, point on card, foot and height.
const SHOULDER: [number, Point, Point, number][] = [
  [34056, [73.9, 39.81, -13.62], [77.29, 40.16, -13.99], 6.43],
  [34092, [89.1, 41.09, -7.66], [86.4, 41.48, -7.66], 5.03],
  [34116, [80.99, 40.72, -9.89], [81.84, 41.03, -11.85], 3.82],
  [34128, [79.84, 40.43, -9.38], [78.47, 40.79, -11.46], 6.44],
  [34152, [85.78, 40.91, -9.32], [82.45, 41.57, -10.3], 6.37],
  [34164, [78.28, 40.63, -10.63], [80.78, 41.25, -10.35], 5.02],
  [34176, [78.14, 40.72, -8.7], [77.09, 41.08, -6.86], 3.71],
  [34188, [80.57, 40.71, -2.02], [79.24, 41.31, -5.34], 6.24],
  [36804, [77.45, 39.41, -14.98], [80.34, 39.65, -14.96], 6.92],
  [36852, [90.43, 40.3, -7.41], [87.72, 41.01, -6.76], 6.03],
  [34068, [78.02, 39.7, -.34], [80.38, 40.22, -.72], 4.71],
  [34080, [86.68, 40.25, .06], [85.02, 40.61, -1.23], 3.93],
  [36816, [77.23, 39.38, -.99], [80.71, 40.07, -.32], 8.09],
  [36828, [87.29, 39.81, -6.33], [87.39, 39.88, -3.01], 8.04],
  [36840, [88.12, 40.04, -6.24], [86.92, 40.43, -3.42], 6.91],
];

const TIP_FACES = [0, 1, 2, 2, 1, 3, 2, 3, 0, 1, 0, 4, 4, 0, 3, 4, 3, 1];

// The card batch and the optional distant crown batch have independent
// lifetimes. Suppress only the records for cards actually replaced on
// this set. The backdrop's proxy is left intact for the unloaded area.
export function markModeledPines(data: VegData, id: string) {
  const feet = id === "summit" ? [[-5.25, 320.6, -1536.12]] : id === "library" ? RIM_FEET :
    id === "abode" ? CASCADE_PINES :
    id === "arena" ? ARENA_CARDS.map(q=>q.slice(4)) : id === "mission" ? MISSION_CARDS.map(q=>q.slice(4)) :
    id === "scroll" ? SCROLL_GROVE.map(q=>q.slice(4,7)) :
    id === "mirror" ? [[-131.28, 70, -189.98]] :
    id === "gate" ? [...PERCH.map(p => p[0]), [77.3, 42.02, -35.42], ...SHOULDER.map(t => t[2])] : [];
  for (const [x, y, z] of feet) {
    for (let i = 0; i < data.count; i++) {
      if (data.flags[i] || Math.abs(data.pos[i * 3] - x) > .1 || Math.abs(data.pos[i * 3 + 1] - y) > .1 ||
          Math.abs(data.pos[i * 3 + 2] - z) > .1) continue;
      data.flags[i] |= VEG_FLAG.mesh;
      break;
    }
  }
}

/** Match both asset tiers by position and topology. Never cut into another
 * tree if a new bake changes the sprite order or replaces it with a mesh. */
function retireSprites(mesh: Mesh, id: string) {
  const { index, attributes: { position } } = mesh.geometry;
  if (!index || !position) return false;
  const p = new Vector3();
  const landmarks = id === "summit" ? [[48, -5.18, 316.35, -1533.77]] :
    id === "abode" ? CASCADE_CARDS :
    id === "arena" ? ARENA_CARDS : id === "mission" ? MISSION_CARDS :
    id === "scroll" ? SCROLL_GROVE :
    id === "gate" ? [[37224, 74.73, 41.67, -33.43], [37236, 79.83, 41.6, -35.53], [37524, 81.74, 41.12, -32.77],
      [37536, 77.74, 42.06, -29.2], ...SHOULDER.map(([i, p]) => [i, ...p])] :
    RIM_CORNERS;
  for (const [i, x, y, z] of landmarks) {
    if (i + 12 > position.count || i * 1.5 + 18 > index.count) return false;
    p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    if (Math.abs(p.x - x) + Math.abs(p.y - y) + Math.abs(p.z - z) > 0.32) return false;
    for (let j = i * 1.5; j < i * 1.5 + 18; j++) if (index.getX(j) < i || index.getX(j) >= i + 12) return false;
  }
  if (id === "arena" || id === "mission") {
    // Sorted, non-overlapping panels. Retain every other triangle in
    // place and submit a shorter index before the first GPU upload.
    for (let j = 0; j<landmarks.length; ++j) {
      const at = landmarks[j][0]*1.5;
      const end = j+1<landmarks.length ? landmarks[j+1][0]*1.5 : index.count;
      index.array.copyWithin(at-j*18,at+18,end);
    }
    mesh.geometry.setIndex(new BufferAttribute(index.array.subarray(0,index.count-landmarks.length*18),1));
  } else for (const [i] of landmarks) index.array.fill(i, i * 1.5, i * 1.5 + 18);
  return true;
}

/** Keep the streamer's longer covered budget, and share a visible frame's
 * allowance with the preceding idle plan. Nothing is uploaded or attached
 * until the last step. The caller disposes the source set on cancellation. */
export async function addPineBoughsSliced(
  scenes: readonly Object3D[], id: string, time: { value: number }, low: boolean, slice: SliceOptions = {},
) {
  if (slice.signal?.aborted) return;
  const now = slice.now ?? (() => performance.now());
  const budget = sliceBudget(slice.budgetMs);
  const pause = slice.pause ?? yieldToBrowser;
  const steps = pineSteps(scenes, id, time, low);
  for (;;) {
    const ms = budget();
    const deadline = now() + (ms > 5 ? ms : Math.min(ms, 2));
    do {
      const step = steps.next();
      if (step.done) return step.value;
    } while (now() < deadline);
    await pause();
    if (slice.signal?.aborted) {
      steps.return(undefined);
      return;
    }
  }
}

/** One solid batch and one wind-driven alpha-tested batch. Upper shoots
 * bend towards the sky. Old bare forks and branch collars remain still. */
function* pineSteps(scenes: readonly Object3D[], id: string, time: { value: number }, low: boolean) {
  const backdrop = id === "global";
  if (backdrop && (hasLedgeTrees(scenes) ||
      (typeof window !== "undefined" && /[?&]islets=0\b/.test(window.location.search)))) return;
  const trees: Mesh[] = [];
  const shelves: Mesh[] = [];
  const undergrowth: Mesh[] = [];
  const bridge = id === "gate" && scenes.some(scene => scene.userData.bridgeGrove);
  const banks = id === "mirror" ? mirrorTrees(scenes) : [];
  const courtyard = id === "library" && scenes.some(hasLibraryTrees);
  const bank = id === "arena" && scenes.some(hasArenaTrees);
  let crossing = false;
  let cascade = false;
  let elder = false;
  let rimTrees = false;
  let scrollTrees = false;
  let perch = false;
  let root: Object3D | undefined;
  for (const scene of scenes) scene.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || Array.isArray(m.material) || (m as Mesh & { isInstancedMesh?: boolean }).isInstancedMesh) return;
    if (backdrop) {
      if (m.name === "treescardsfar" && m.material.name === "trees.cards.backdrop" &&
          (m.material as MeshBasicMaterial).map) root = scene;
    } else if (m.material.name === "trees.needle." + id) {
      trees.push(m);
      root = scene;
    } else if (m.material.name === "baked.craft." + id + ".rock") {
      shelves.push(m);
    } else if (id === "gate" && m.material.name === "baked.craft.gate") {
      undergrowth.push(m);
    } else if ((id === "summit" || id === "abode" || id === "library" || id === "gate" || id === "scroll" ||
                id === "arena" || id === "mission") && m.material.name === "trees.cards." + id && retireSprites(m, id)) {
      root = scene;
      crossing = id === "arena" || id === "mission";
      cascade = id === "abode";
      elder = id === "summit";
      rimTrees = id === "library";
      scrollTrees = id === "scroll";
      perch = id === "gate";
    }
  });
  if (!root && banks.length) root = scenes[0];
  if (!root && bank) root = scenes.find(hasArenaTrees);
  if (!root) return;
  const cliffs = backdrop ? ledgeTrees(low) : [
    ...cascade ? CASCADE_PINES : [],
    ...bank ? arenaBank(low) : [],
    ...crossing ? (id === "arena" ? arenaLip(low) : MISSION_LIP) : [],
  ];
  const scrub = backdrop ? ledgeScrub(low) : [];
  const rng = seededRandom(9203 + id.charCodeAt(0));
  const rand = (lo: number, hi: number) => lo + rng() * (hi - lo);
  const night = id === "summit" || id === "abode";
  const oldLight = elder ? 1 : 0;
  const wood: number[] = [], bark: number[] = [], faces: number[] = [];
  const groveBudget = bridge ? (low ? 1260 : 4200) : mirrorBudget(banks, low);
  const plumes = undergrowth.length === 1 ? gatePlumes(undergrowth[0]) : undefined;
  const plumeBudget = plumes ? plumes.starts.length * 8 * (low ? 3 : 9) + (low ? 56 : 140) : 0;
  const shoulderBudget = perch ? (low ? 200 : 600) : 0;
  const ferns = shelves.length ? fernBudget(id, low) + causewayBudget(id, low) : 0;
  const max = backdrop ? 0 : ferns + plumeBudget + groveBudget + shoulderBudget + (shelves.length ? (low ? 6400 : 16000) : (low ? 1950 : 6600));
  // Keep a small reserve for the exposed bushes below the lookout.
  let limit = max - ferns - plumeBudget - (groveBudget || (perch ? (low ? 134 : 390) : 0));
  const forkEnd = max + (id === "gate" ? rimForkBudget(shelves, low) : 0);
  const slopes = id === "gate" && shelves.length && gateSlopes(scenes);
  const capacity = forkEnd + (id === "library" ? treeBudget(courtyard,rimTrees,low) : cliffBudget(cliffs,scrub,low))
    + (slopes ? slopeSprays(low) : 0);
  const pos = new Float32Array(capacity * 12), uv = new Uint8Array(capacity * 8);
  const green = new Uint8Array(capacity * 12), index = capacity > 16384 ? new Uint32Array(capacity * 6) : new Uint16Array(capacity * 6);
  const dir = new Vector3(), lateral = new Vector3(), up = new Vector3(0, 1, 0);
  let count = 0;

  // A spray grows out of a particular branch, at its own azimuth and
  // elevation. It never turns towards the camera. The brightest needles
  // are at the outer edge, backed by a dark mass of last year's growth.
  function shoot(p: Vector3, a: number, rise: number, size: number, sun: number, direct?: number, tone = 1) {
    if (count === limit) return;
    const s = Math.sin(a), c = Math.cos(a), twist = rand(-1.15, 1.15);
    // Rotate the perpendicular (-s,0,c) directly around the shoot axis.
    // No quaternion is needed for each of the many thousands of shoots.
    const inv = 1 / Math.sqrt(1 + rise * rise);
    const ct = Math.cos(twist), st = Math.sin(twist) * inv;
    dir.set(c, rise, s).multiplyScalar(size * inv);
    lateral.set(c * rise * st - s * ct, -st, s * rise * st + c * ct).multiplyScalar(size * rand(.31, .55));
    const first = count * 4, shade = rand(.56, 1.24) * sun;
    // Open sky and sunrise pick out the upward, south-facing shoots.
    // Keep the older growth underneath in diffuse green shade.
    const sky = Math.max(0, .67 * dir.y + .58 * dir.z + .31 * dir.x) / size;
    const tips = night ? 0 : (id === "gate" ? .91 : .48) * sky * sky * shade;
    for (let i = 0; i < 4; i++) {
      const v = first + i, tip = i >> 1, across = (i & 1) ? 1 : -1, h = tip ? 1.13 : -.11;
      pos[3 * v] = p.x + h * dir.x + across * lateral.x;
      pos[3 * v + 1] = p.y + h * dir.y + across * lateral.y;
      pos[3 * v + 2] = p.z + h * dir.z + across * lateral.z;
      if (direct !== undefined) {
        // The cliff receives a cooler fill from the open valley. Keep
        // some of the needle's olive pigment even in that blue light.
        const ambient = shade * (tip ? 1.16 : .32);
        const key = direct * (tip ? .83 + .28 * across * lateral.x / size : .037);
        const tint = cliffs.length ? 1.07*tone+.13 : tone;
        green[3*v] = (2 + 8 * ambient + 41 * key) * tint;
        green[3*v+1] = 3 + 17 * ambient + 44 * key;
        green[3*v+2] = (2 + (cliffs.length ? 6.1 : 8) * ambient + 8 * key) / tint;
        continue;
      }
      const lit = shade * (tip ? 1.32 : .36);
      const rim = elder && p.z < -1534 && tip ? Math.min(3, Math.max(0, dir.y - .27) * (.86 + .31 * c) * shade) : 0;
      green[3 * v] = night ? 1 + 7 * lit + 33 * rim : 3 + 13 * lit + tip * 76 * tips;
      green[3 * v + 1] = night ? 2 + 12 * lit + 43 * rim : 6 + 21 * lit + tip * 91 * tips;
      green[3 * v + 2] = night ? 2 + 12 * lit + 46 * rim : 4 + 7 * lit + tip * 28 * tips;
    }
    setNeedleUV(uv, count);
    const j = 6 * count++;
    index[j] = first; index[j + 1] = index[j + 4] = first + 1;
    index[j + 2] = index[j + 3] = first + 2; index[j + 5] = first + 3;
  }

  // Fluted bark. Taper the wood along the curved branch with a shared
  // cross-section, keeping the dark grooves continuous around each elbow.
  function limb(path: Vector3[], radius: number, end: number, sides = 5) {
    const forward = path[path.length - 1].clone().sub(path[0]).normalize();
    const axis = new Vector3().crossVectors(forward, Math.abs(forward.y) > .89 ? lateral.set(1, 0, 0) : up).normalize();
    const side = new Vector3().crossVectors(axis, forward);
    const radial = new Vector3();
    const phi = rand(0, 3);
    for (let j = 0; j < path.length; j++) {
      const t = j / (path.length - 1), r = radius * (1 - t) + end * t;
      const start = wood.length / 3;
      for (let k = 0; k < sides; k++) {
        const angle = phi + .24 * t + 6.283185 * k / sides;
        radial.copy(axis).multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle));
        const groove = (k % 3 === 1 && sides > 6);
        const v = r * (groove ? .93 : rand(.97, 1.1));
        wood.push(path[j].x + v * radial.x, path[j].y + v * radial.y, path[j].z + v * radial.z);
        const sun = Math.max(0, radial.x * .53 + radial.z * .72 + radial.y * .46);
        const key = (groove ? .22 : .69 + sun) * rand(.7, 1.16);
        const bounce = oldLight * Math.max(0, radial.x + radial.z * .3) * key;
        bark.push(2 + (night ? 7 : 15) * key + 16 * bounce, 2 + (night ? 6 : 11) * key + 7 * bounce, 2 + (night ? 6 : 8) * key);
        if (j) {
          const a = start + k, b = start + (k + 1) % sides;
          faces.push(a - sides, b - sides, a, a, b - sides, b);
        }
      }
    }
  }

  function pad(p: Vector3, a: number, size: number, sparse = false) {
    const n = sparse ? (low ? 2 : 4) : low ? 6 : elder ? 14 : 11;
    for (let j = 0; j < n; j++) {
      const angle = a + 2.4 * j + rand(-.32, .32), radius = size * rand(.18, .83);
      const end = p.clone().add(new Vector3(Math.cos(angle) * radius, size * rand(-.07, .32), Math.sin(angle) * radius));
      limb([p, end], size * .043, size * .012, 3);
      const sun = rand(.49, 1.16);
      for (let k = 0; k < (sparse ? (low ? 2 : 3) : low ? 3 : 6); k++) {
        shoot(end, angle + rand(-1.91, 1.91), rand(-.21, 1.64), size * rand(.44, 1.06), sun);
      }
    }
  }

  function* pine(stations: Point[], old: boolean, young = false) {
    const trunk = stations.map((p) => new Vector3(...p));
    limb(trunk, old ? .89 : young ? .26 : .475, old ? .24 : .106, low ? 10 : 23);
    const phase = old ? -2.55 : rand(-3, 3);
    const scale = old ? 1.77 : young ? (perch ? .94 : .81) : .9;
    for (let i = 2; i < trunk.length; i++) {
      yield;
      const a = perch && i === 2 ? -1.47 : phase + (i - 2) * 2.39 + rand(-.35, .35);
      const crown = i === trunk.length - 1;
      const reach = (old && i === 2 ? 7.65 : perch && i === 2 ? 2.9 : rand(1.35, 2.43) * scale) * (crown ? (old ? 1.31 : .64) : 1);
      const branch = (along: number, cross: number, y: number) => trunk[i].clone().add(new Vector3(
        Math.cos(a) * reach * along - Math.sin(a) * scale * cross, y * scale,
        Math.sin(a) * reach * along + Math.cos(a) * scale * cross,
      ));
      const elbow = branch(.48, -.14, rand(-.24, .16));
      const tip = branch(1, .19, rand(.03, .47));
      const fork = branch(.69, -.84, rand(.24, .55));
      limb([trunk[i], branch(.2, .06, .14), elbow, tip], scale * .126, .038, 7);
      limb([elbow, branch(.52, -.48, .1), fork], scale * .065, .024);
      pad(tip, a, scale * rand(.71, 1.17));
      pad(fork, a - 1.03, scale * rand(.62, .92));
      if (old || crown) {
        pad(trunk[i], a, scale * rand(.64, 1.18));
        pad(elbow, a, scale * .91);
      }
      if (old && i === 2) pad(branch(.82, .08, .13), a, scale);
    }
  }
  if (elder) yield* pine(ELDER, true);
  if (id === "library" && !courtyard && trees.length) for (const stations of TERRACE) yield* pine(stations, false);
  if (perch) for (const stations of PERCH) yield* pine(stations, false, true);

  // Wind-pruned saplings on the shoulder, with a low lateral leader and
  // uneven secondary forks. Use fewer twigs per pad at this distance.
  if (perch) for (const [,, [x, y, z], height] of SHOULDER) {
    yield;
    const stem = [new Vector3(x, y - .25, z)];
    const lean = rand(-.38, .14), phase = rand(-3, 3);
    for (let i = 1; i <= 5; i++) {
      const t = i / 5;
      stem.push(new Vector3(x + rand(-.48, .36) - .52 * t, y + height * t, z + height * t * lean + rand(-.42, .42)));
    }
    limb(stem, height * .044, .067, 7);
    for (let j = 0; j < 5; j++) {
      const base = stem[2 + (j % 4)], a = phase + j * 2.4;
      const size = rand(.73, 1.12), length = size * (j === 3 ? .85 : rand(1.45, 2.79));
      const end = base.clone().add(new Vector3(Math.cos(a) * length, rand(.09, .67), Math.sin(a) * length));
      const knot = base.clone().lerp(end, .49);
      knot.y -= rand(.14, .45);
      const tip = knot.clone().add(new Vector3(Math.sin(a), rand(.27, .78), -Math.cos(a)));
      limb([base, knot, end], .11, .033, 4);
      limb([knot, tip], .066, .018, 3);
      pad(end, a, size * 1.09, true);
      pad(tip, a - 1.12, size * .86, true);
    }
  }

  // The first stair pine bends abruptly over the bank. Branch collars
  // and splintered deadwood grow from measured centres of its baked stem.
  if (undergrowth.length) {
    yield;
    // Follow the centres of the old trunk rings from inside the soil
    // to the first crown. The fluted sleeve narrows into the old wood.
    if (!plumes) limb([
      new Vector3(-16.9, 10.04, 77.99), new Vector3(-17.52, 10.57, 78.05),
      new Vector3(-18.19, 11.09, 78.14), new Vector3(-18.79, 11.53, 78.16),
      new Vector3(-19.37, 11.9, 78.3), new Vector3(-20.01, 12.27, 78.51),
      new Vector3(-20.41, 12.68, 78.66), new Vector3(-20.68, 13.06, 78.82),
      new Vector3(-20.88, 13.5, 79.04), new Vector3(-20.96, 13.94, 79.17),
      new Vector3(-20.82, 14.2, 79.29), new Vector3(-20.61, 14.57, 79.47),
      new Vector3(-20.49, 15.39, 79.52),
    ], .695, .36, low ? 14 : 27);
    // Split ridges stand proud of the smooth bend, visible in silhouette
    // on its lower edge. Their widths die away before the next collar.
    const bend = [
      new Vector3(-18.27, 11.12, 78.57), new Vector3(-18.96, 11.24, 78.48),
      new Vector3(-19.33, 11.79, 78.74), new Vector3(-20.03, 12.07, 78.84),
      new Vector3(-20.58, 12.42, 78.88), new Vector3(-20.85, 12.86, 79.09),
      new Vector3(-21.01, 13.35, 79.28), new Vector3(-21.04, 13.78, 79.41),
    ];
    for (let k = 0; k < 5; k++) {
      const ridge = bend.map((p, i) => p.clone().add(new Vector3(
        k * (i < 4 ? .044 : .093), k * (i < 4 ? .099 : .046) + rand(-.04, .04), .015 - .022 * (k - 2) ** 2,
      )));
      limb(ridge.slice(k % 2, 8 - k % 3), .048 + .009 * k, .013, 4);
    }
    const scars: [Point, Point][] = [
      [[-18.84, 11.53, 78.17], [-.79, -.53, .76]], [[-19.36, 11.9, 78.3], [.85, 1.16, 1.04]],
      [[-20.41, 12.68, 78.66], [-1.82, -.59, .87]], [[-20.88, 13.5, 79.04], [-.57, .97, .31]],
      [[-20.96, 13.94, 79.17], [1.36, -.56, .48]],
      [[-20.67, 14.89, 79.46], [.53, .46, .57]], [[-20.47, 15.39, 79.52], [-1.49, .66, .49]],
    ];
    for (const [foot, offset] of scars) {
      const base = new Vector3(...foot), end = new Vector3(...offset).add(base);
      const joint = base.clone().lerp(end, .6);
      joint.y -= .13;
      limb([base, joint, end], .21, .038, 8);
      const fork = joint.clone().add(new Vector3(rand(-.38, .3), rand(.32, .62), .24));
      limb([joint, fork], .061, .011, 4);
      if (Math.abs(offset[0]) > 1) {
        const twig = end.clone().add(new Vector3(.62 * offset[0], rand(.02, .49), .15));
        limb([end, twig], .044, .013, 4);
        pad(twig, Math.atan2(offset[2], offset[0]), rand(.34, .6), true);
      }
    }
  }

  // Shorter bushes on the opposite bank belong to the older gate mesh,
  // not the cliff atlas. Anchor a spray to each exposed green tuft.
  const p = new Vector3();
  for (const m of undergrowth) {
    const { position: v, color: c } = m.geometry.attributes;
    if (!v || !c) continue;
    for (let j = 0, i = 0; j < v.count; j += low ? 27 : 9, i++) {
      if ((i & 1023) === 0) yield;
      if (c.getY(j) <= c.getX(j) * 1.09 || c.getY(j) <= c.getZ(j) * 1.16) continue;
      p.fromBufferAttribute(v, j).applyMatrix4(m.matrixWorld);
      if (p.z > -9 || p.z < -63 || p.y < 25 || Math.abs(p.x) < 31) continue;
      const angle = rand(-3.14, 3.14);
      shoot(p, angle, rand(.21, 1.66), rand(.42, .91), rand(.55, 1.2));
      if (!low) shoot(p, angle + 1.66, rand(.25, 1.12), rand(.35, .79), rand(.38, .95));
    }
  }

  // The cliff bake includes the trees rooted into each ledge. Their tips
  // are triangular bipyramids, six faces apiece, in the rock material.
  // Draw the middle three vertices towards the twig axis and grow a
  // spray from it. Match the entire topology and foliage tint, so no
  // rock face or woody branch is affected by the operation.
  const socket = new Vector3(), tip = new Vector3(), local = new Vector3(), from = new Vector3();
  for (const shelf of shelves) {
    const { index: indices, attributes: { position: v, color } } = shelf.geometry;
    if (!indices || !v || !color) continue;
    const ix = indices.array;
    const forks = low ? 1 : id === "mirror" ? 2 : 3;
    let next = 0;
    for (let t = 0; t + TIP_FACES.length <= ix.length && count + forks <= limit; t += 3) {
      if (t >= next) {
        yield;
        next = t + 1536;
      }
      const k = ix[t];
      let match = 1;
      while (match < TIP_FACES.length && ix[t + match] === k + TIP_FACES[match]) match++;
      if (match !== TIP_FACES.length) continue;
      t += TIP_FACES.length - 3;
      const light = color.getY(k + 2) + color.getY(k + 4);
      if (light <= color.getX(k + 2) + color.getX(k + 4) || light <= color.getZ(k + 2) + color.getZ(k + 4)) continue;
      from.fromBufferAttribute(v, k);
      local.copy(from).lerp(tip.fromBufferAttribute(v, k + 4), .54);
      socket.copy(from).applyMatrix4(shelf.matrixWorld);
      tip.applyMatrix4(shelf.matrixWorld).sub(socket);
      const length = tip.length();
      if (length < .075 || length > 3) continue;
      const extent = low ? .57 : .22;
      for (let j = k + 1; j <= k + 3; j++) {
        from.fromBufferAttribute(v, j).lerp(local, 1 - extent);
        v.setXYZ(j, from.x, from.y, from.z);
      }
      const az = Math.atan2(tip.z, tip.x), scale = Math.min(1.55, length * 1.14);
      const gain = Math.min(1.25, .51 + 1.65 * light);
      shoot(socket, az, .29, scale, gain);
      if (forks > 1) {
        socket.addScaledVector(tip, .38);
        shoot(socket, az + rand(.48, 1.19), rand(.46, 1.34), scale * .87, gain);
        if (forks > 2) shoot(socket, az - rand(.53, 1.15), rand(.08, .84), scale * .77, gain * .79);
      }
    }
  }

  if (undergrowth.length) yield* stairBank(low, wood, bark, faces, limb, shoot);

  // The old merged batches already carry the real pine needle fans. Use
  // them as sockets, excluding shrub and broadleaf cards. Sample the
  // geometry only during set preparation, never during a camera frame.
  for (const m of trees) {
    const attr = m.geometry.getAttribute("position");
    if (!attr) continue;
    const step = low ? 91 : 29;
    for (let i = 0, j = 0; i < attr.count && count < limit; i += step, j++) {
      if ((j & 127) === 0) yield;
      p.fromBufferAttribute(attr, i).applyMatrix4(m.matrixWorld);
      const a = rand(-3.14, 3.14), scale = rand(.43, 1.02);
      shoot(p, a, rand(.24, 2.46), scale, rand(.5, 1.32));
      shoot(p, a + 1.64, rand(-.31, 1.35), scale * .84, rand(.31, .88));
      if (!low) shoot(p, a - 1.73, rand(.1, 1.7), scale * .72, rand(.54, 1.29));
    }
  }
  if (banks.length) {
    limit = max - ferns - plumeBudget;
    yield* mirrorGrove(banks, low, limb, shoot);
  } else if (bridge) {
    limit = max - ferns - plumeBudget;
    yield* bridgeGrove(low, limb, shoot);
  } else if (perch) {
    // The shrubs rooted at the foot of the lookout have level, clipped
    // tops. Bring individual leaders through them at different heights.
    // Root and elbow positions were sampled from the packed gate shelf.
    limit = max - ferns - plumeBudget;
    const scrub: [Point, Point, number][] = [
      [[45.3,39.45,-23.7], [46.6,42.65,-24.6], .91],
      [[45.5,39.43,-23.6], [46.8,41.43,-22.9], .68],
      [[45.2,39.43,-20.6], [46.7,43.19,-20.1], 1.03],
      [[45.2,39.51,-20.6], [47.1,41.46,-18.15], .8],
      [[44.6,39.41,-26.7], [44.1,40.02,-27.8], .71],
      [[45.6,39.43,-19.4], [45.1,40.49,-18.3], .55],
      [[45.3,39.35,-23.6], [44.6,40.32,-24.6], .52],
      [[45.3,39.4,-20.66], [44.7,39.98,-21.1], .68],
    ];
    for (const [base, tip, size] of scrub) {
      const start = new Vector3(...base), end = new Vector3(...tip);
      const fork = start.clone().lerp(end,.43).add(new Vector3(-.29,.22,.14));
      const elbow = fork.clone().lerp(end,.6).add(new Vector3(.07,-.18,-.34));
      limb([start,fork,elbow,end],.14*size,.024,7);
      for (const [pt,scale] of [[end,1],[elbow,.79],[fork,.51]] as const) {
        const a = rand(-3.14,3.14);
        const shootEnd = pt.clone().add(new Vector3(Math.cos(a)*size,.19,Math.sin(a)*size));
        limb([pt,shootEnd],.042,.014,4);
        pad(shootEnd,a,size*scale,true);
      }
    }
    yield;
  }
  if (plumes) {
    limit = max - ferns;
    yield* gateBoughs(undergrowth[0], plumes, low, wood, bark, faces, limb, shoot);
  }
  if (ferns) {
    limit = max;
    yield* ledgeFerns(id, low, limb, shoot);
    if (causewayBudget(id, low)) yield* causewayPlants(low, limb, shoot, id);
  }
  if (forkEnd > max) {
    limit = forkEnd;
    const start = bark.length;
    yield* rimFork(low, limb, shoot);
    // These branches grow on the shaded side of the sunset pine.
    for (let i = start; i < bark.length; i++) bark[i] *= .54;
  }
  limit = capacity;
  const shade = courtyard || rimTrees
    ? yield* pineTrees(courtyard,rimTrees,low,wood,bark,faces,shoot) : undefined;
  if (cliffs.length) yield* cliffTrees(cliffs,scrub,low,wood,bark,faces,shoot);
  if (slopes) yield* slopePines(low,limb,shoot);
  if (!count) return;
  yield;
  if (wood.length) {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(wood), 3));
    g.setAttribute("color", new BufferAttribute(new Uint8Array(bark), 3, true));
    g.setIndex(faces);
    const mat = new MeshBasicMaterial({ name: "pine.bark", vertexColors: true, side: DoubleSide });
    prepareBakedMaterial(mat);
    if (courtyard || (!low && (id === "gate" || id === "mirror"))) weatherBark(mat,low);
    const branches = new Mesh(g, mat);
    branches.name = id + ".boughs";
    root.add(branches);
  }
  const g = new BufferGeometry();
  // The streamer drops these arrays on upload. View only the populated
  // range instead of copying up to another 1.2 MB in the last slice.
  g.setAttribute("position", new BufferAttribute(pos.subarray(0, count * 12), 3));
  g.setAttribute("color", new BufferAttribute(green.subarray(0, count * 12), 3, true));
  g.setAttribute("uv", new BufferAttribute(uv.subarray(0, count * 8), 2, true));
  g.setIndex(new BufferAttribute(index.subarray(0, count * 6), 1));
  const mesh = new Mesh(g, needleMaterial(time));
  mesh.name = id + ".shoots";
  root.add(mesh);
  if (shade) plantShade(scenes,shade);
  if (backdrop) registerLedgeTrees(root);
  if (elder || rimTrees || perch || scrollTrees || crossing || cascade) root.userData.replacedPines = id;
  return mesh;
}

// Break up the smooth trunk at arm's length. The grain runs up the tree,
// with islands of the same lichen as the ledge it grows from. Both maps
// are shared with the cliff and already resident for this set.
function weatherBark(mat: MeshBasicMaterial, low: boolean) {
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + (low ? "|pineGrain" : "|pineBark");
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    if (low) {
      // The lighter tier skips the two rock scans. Stretch the existing
      // weather pattern along the bole and break it up with shorter scars.
      shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", /* glsl */ `
        vec2 grainUV = vec2(dot(vSectWorld.xz,vec2(1.08,-.79)), vSectWorld.y*.21);
        float fissure = texture2D(tWetNoise,grainUV).r-.5;
        vec2 scars = vec2(vSectWorld.z+.73*vSectWorld.x,vSectWorld.y);
        float split = texture2D(tWetNoise,scars*.94).r-.5;
        float relief = 3.2*fissure+2.3*split;
        outgoingLight *= exp2(clamp(relief,-1.35,1.13));
        #include <opaque_fragment>
      `);
      return;
    }
    const split = finishScan("split"), scale = finishScan("lichen");
    shader.uniforms.tBark = split.tFinishScan;
    shader.uniforms.uBark = split.uFinishScan;
    shader.uniforms.tScale = scale.tFinishScan;
    shader.uniforms.uScale = scale.uFinishScan;
    shader.vertexShader = "varying vec3 vBark;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\n vBark = position;",
    );
    shader.fragmentShader = `varying vec3 vBark;
      uniform sampler2D tBark, tScale;
      uniform float uBark, uScale;
    ` + shader.fragmentShader.replace("#include <opaque_fragment>", /* glsl */ `
      vec2 barkUV = vec2(dot(vBark.xz,vec2(.51,-.32)), .16*vBark.y);
      vec3 plate = texture2D(tBark, barkUV).rgb - .5;
      vec2 colony = texture2D(tScale, vec2(vBark.x+.57*vBark.z,vBark.y)*.42).rg;
      float pale = smoothstep(.46,.73,colony.r+.47*(colony.g-.5)-.25*plate.g)*uScale;
      float relief = uBark*dot(vec3(-1.3,5.2,.93),plate) + uScale*3.1*(colony.g-.5);
      outgoingLight *= exp2(clamp(relief,-1.7,1.21))*mix(vec3(1.),vec3(1.18,1.65,1.43),pale);
      #include <opaque_fragment>
    `);
  };
}
