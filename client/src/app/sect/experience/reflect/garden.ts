import type { IUniform, Mesh, Object3D, Texture } from "three";
import type { PondReflection } from "../assets";
import type { SliceOptions } from "../prepare";
import { mirrorShoulder } from "../understory-rim";
import { shelterOrchard, type OrchardRange } from "./abode-ambient";
import { abodeBeds } from "./abode-beds";
import { gallery } from "./abode-deck";
import { cliffMaterial, shadeHollows } from "./abode-face";
import { abodeMaterial } from "./abode-finish";
import { AbodeFrame } from "./abode-frame";
import { carveCliff } from "./abode-ledges";
import { musicCourt, musicTable, removeSeats } from "./abode-music";
import { moonGate } from "./abode-portal";
import { orchardHills } from "./abode-rockery";
import { steps } from "./abode-stairs";
import { abodeVerge } from "./abode-verge";
import { assembleGarden } from "./arrival";
import { dressMirrorPondSteps } from "./bank";
import { bridgeLanding } from "./bridge-landing";
import { GardenMesh, type Garden } from "./garden-mesh";
import { pathSides, walks } from "./garden-path";
import { planting } from "./garden-planting";
import { shorelineRocks } from "./garden-stone";
import { dressKoiPoolSteps } from "./koi";
import { lawnPines } from "./lawn-pines";
import { looseWater } from "./loose-water";
import { attachShore, lotus } from "./lotus";
import { departureShelf } from "./mountain-shelf";
import { mountainGrove } from "./mountain-trees";
import { hasOrchard } from "./orchard";
import { floweringTree } from "./peach";
import { preparePondSurface } from "./pond-surface";
import { gardenSprigs } from "./sprigs";
import { carveSummit, summitCornice } from "./summit-crag";
import { condorPerch } from "./summit-perch";
import { highlandShadow } from "./summit-shadow";
import { joinLawn } from "./terrace";

interface WaterSource {
  pond: PondReflection | null;
  hotspots: ReadonlyMap<string, Mesh[]>;
  highlights?: ReadonlyMap<string, { uniform: IUniform<number> }>;
}

function* summitSteps(root: Object3D, time: IUniform<number>, low: boolean, sprigs: Texture) {
  const stone = new GardenMesh(), wood = new GardenMesh(), foliage = new GardenMesh(sprigs);
  yield* carveSummit(stone, wood, foliage, low);
  yield* summitCornice(stone, foliage, low);
  const firstPerch = stone.count;
  yield* condorPerch(root, stone, wood, foliage, low);
  const crag = yield* stone.build("summit", time, low, () => cliffMaterial(low, true, firstPerch));
  if (crag) {
    root.add(crag);
    yield* highlandShadow(crag.geometry);
  }
  for (const batch of [wood, foliage]) {
    const tree = yield* batch.build("summit", time, low);
    if (tree) root.add(tree);
  }
}

function* gardenSteps(
  root: Object3D, id: Garden | "summit", time: IUniform<number>, low: boolean, scenes: readonly Object3D[], source?: WaterSource,
) {
  if (source?.pond && id === "mirror") yield* dressMirrorPondSteps(root, source.pond, source.hotspots, time, low);
  if (source && id === "abode") yield* dressKoiPoolSteps(root, source.hotspots, time, low);
  if (id === "mirror" && !low) yield* preparePondSurface(root);
  const sprigs = yield* gardenSprigs();
  if (id !== "mirror") yield* mountainGrove(root, id, scenes, time, low, sprigs);
  if (id === "summit") {
    if (source?.hotspots.has("summit")) {
      yield* summitSteps(root, time, low, sprigs);
    }
    return;
  }
  const stone = new GardenMesh();
  const shore = new GardenMesh();
  const leaves = new GardenMesh(sprigs);
  const paths = walks(root, id);
  if (id === "mirror") joinLawn(root);
  yield* pathSides(stone, paths, id, low);
  if (id === "mirror") yield* bridgeLanding(stone, low);
  yield* shorelineRocks(shore, id, low);
  if (id === "mirror") yield* lotus(shore, low);
  yield* planting(stone, leaves, paths, id, low);
  if (id === "mirror") yield* mirrorShoulder(root, stone, leaves, low);
  if (id === "mirror") yield* lawnPines(scenes, stone, leaves, low);
  let orchard: OrchardRange | undefined;
  if (id === "abode" && hasOrchard(scenes)) {
    joinLawn(root);
    const firstIndex = stone.index.length, firstLeaf = leaves.count;
    yield* abodeBeds(stone, leaves, paths, low);
    yield* orchardHills(stone, leaves, paths, low);
    yield* abodeVerge(stone, leaves, low);
    orchard = { firstIndex, firstLeaf, lastIndex: stone.index.length, lastLeaf: leaves.count };
    yield* departureShelf(stone, leaves, low);
    const target = source?.hotspots.get("fact:1");
    const peach = source?.highlights?.get("fact:1")?.uniform;
    if (peach && target?.length === 1 && target[0].geometry.index?.count === 45909) {
      const branches = new GardenMesh(), flowers = new GardenMesh(sprigs);
      yield* floweringTree(branches, flowers, low);
      const wood = yield* branches.build(id, time, low, undefined, peach);
      const petals = yield* flowers.build(id, time, low, undefined, peach);
      if (wood && petals) {
        // Preserve the old click surface as well as the new growth.
        target[0].visible = false;
        root.add(wood, petals);
        target.push(wood, petals);
      }
    }
  }
  if (id === "abode" && paths.edges.length) {
    const frame = new AbodeFrame();
    yield* steps(frame, low);
    yield* gallery(frame, low);
    const qin = source?.hotspots.get("fact:3");
    const glow = source?.highlights?.get("fact:3")?.uniform;
    if (qin && glow && removeSeats(qin)) {
      yield* musicCourt(frame);
      const furniture = new AbodeFrame();
      yield* musicTable(furniture, low);
      const seat = yield* furniture.build(id, time, low, () => abodeMaterial(low, glow));
      if (seat) {
        root.add(seat);
        qin.push(seat);
      }
    }
    const entrance = source?.hotspots.get("abode");
    const light = source?.highlights?.get("abode")?.uniform;
    if (light && entrance?.some(m => m.geometry.index?.count === 21927)) {
      const arch = new AbodeFrame();
      yield* moonGate(arch, low);
      const face = yield* arch.build(id, time, low, () => abodeMaterial(low, light));
      if (face) {
        root.add(face);
        entrance.push(face);
      }
    }
    const craft = yield* frame.build(id, time, low, () => abodeMaterial(low));
    if (craft) root.add(craft);
  }
  const ledges = id === "abode" ? new GardenMesh() : undefined;
  if (ledges) yield* carveCliff(ledges, stone, leaves, low, root);
  const cliff = ledges && (yield* ledges.build(id, time, low, () => cliffMaterial(low)));
  const masonry = yield* stone.build(id, time, low);
  const bank = yield* shore.build(id, time, low);
  const plants = yield* leaves.build(id, time, low);
  if (orchard && masonry && plants) yield* shelterOrchard(root, masonry, plants, orchard);
  if (cliff) {
    shadeHollows(root);
    root.add(cliff);
    if (scenes.some(r => r.getObjectByName("abode.waterfall.sheet.pour"))) root.add(looseWater(time, low));
  }
  if (masonry) root.add(masonry);
  if (bank) attachShore(root, bank);
  if (plants) root.add(plants);
}

/** Build the garden under the same budget as the rest of the arrival.
 * Completed meshes stay with their root for disposal on cancellation. */
export async function addGardenSliced(
  root: Object3D, id: Garden | "summit", time: IUniform<number>, low: boolean, slice: SliceOptions = {},
  scenes: readonly Object3D[] = [root], source?: WaterSource,
) {
  await assembleGarden(gardenSteps(root, id, time, low, scenes, source), slice);
}
