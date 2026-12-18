import { InstancedMesh, type Mesh, type Object3D } from "three";
import { finishScan } from "./finish-maps";
import { preparePaifang } from "./paifang";
import { type HotspotEntry, type SliceOptions, sliceBudget, yieldToBrowser } from "./prepare";
import { prepareCourtyard } from "./scripture-courtyard";
import { pavilionGeometry } from "./scripture-geometry";
import { scriptureMaterial } from "./scripture-light";
import { prepareRolls } from "./scripture-rolls";
import { scrollPlanes, scrollProjection } from "./scripture-shadow";
import { libraryPanels, retainLibraryTargets } from "./scripture-sites";

function* construct(root: Object3D, meshes: Map<string,Mesh[]>, low: boolean) {
  const targets = yield* libraryPanels(meshes);
  if (!targets) return;
  const query = typeof window==="undefined" ? "":window.location.search;
  const cast = !low && !/[?&]scriptureShadow=0\b/.test(query);
  const ink = !/[?&]scriptureInk=0\b/.test(query);
  // Decode while the library is being built in slices. Compilation
  // alone can be too late for the first page to have its inscription.
  finishScan(low ? "scriptureLow":"scripture");
  if (ink) finishScan("scriptureInk");
  const { pieces } = yield* pavilionGeometry(low);
  yield;
  const installGate = yield* preparePaifang(root,low);
  const installCourt = yield* prepareCourtyard(root,low);
  const sheets = cast || ink ? yield* scrollPlanes(root) : undefined;
  const installRolls = ink && sheets ? yield* prepareRolls(root,sheets.planes,low) : undefined;
  return { ...targets,pieces,installGate,installCourt,installRolls,sheets:cast ? sheets:undefined };
}

/** Build in slices while the set remains hidden. Do not change any
 * original mesh until the source check and all three draws are ready. */
export async function addScripturePavilion(
  root: Object3D,
  low: boolean,
  meshes: Map<string,Mesh[]>,
  hotspots: ReadonlyMap<string,Pick<HotspotEntry,"uniform">>,
  opts: SliceOptions = {},
) {
  const picks = meshes.get("library");
  if (!picks || root.userData.scripture || opts.signal?.aborted) return;
  const plan = construct(root,meshes,low);
  const budget = sliceBudget(opts.budgetMs);
  const now = opts.now ?? (()=>performance.now());
  let until = now()+budget();
  let result = plan.next();
  while (!result.done) {
    if (now()>=until) {
      await (opts.pause ?? yieldToBrowser)();
      if (opts.signal?.aborted) return;
      until = now()+budget();
    }
    result = plan.next();
  }
  if (!result.value || opts.signal?.aborted) return;
  const {pieces,panels,lamps} = result.value;
  const mat = scriptureMaterial(low,lamps,hotspots,scrollProjection(result.value.sheets));
  const assembly = pieces.map(({name,geometry,matrices})=>{
    const mesh = new InstancedMesh(geometry,mat,matrices.length);
    mesh.name = "library."+name;
    mesh.matrixAutoUpdate = false;
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
    geometry.addEventListener("dispose",()=>mesh.dispose());
    return mesh;
  });
  retainLibraryTargets(root,panels,picks);
  root.add(...assembly);
  result.value.installCourt?.();
  result.value.installGate?.();
  result.value.installRolls?.();
  root.userData.scripture = true;
}
