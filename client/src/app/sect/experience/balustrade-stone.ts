import {
  InstancedBufferAttribute, InstancedMesh, Matrix4, type BufferGeometry,
  type Mesh, type MeshBasicMaterial, type Object3D,
} from "three";
import illumination from "@/lib/sect/balustrade-light.json";
import { balustradeCell, balustrades, dressedStones, type CutStone } from "@/lib/sect/balustrade-layout";
import { balustradeMaterial } from "./balustrade-finish";
import { balustradePanel, balustradePost } from "./balustrade-profile";
import { currentSpan, cutJoinery } from "./joinery-cuts";
import type { DetailUniforms } from "./materials";
import { sliceBudget, yieldToBrowser, type SliceOptions } from "./prepare";

// The Mission hill shrine, rails and stair gate share two index streams.
// Check the original rail survey against the cuts already made, then
// record our cuts too, so that the portal can still find its own stones.
function trim(mesh: Mesh, vertices: number, triangles: number, hash: number, spans: number[]) {
  const g = mesh.geometry;
  const src = g.index?.array;
  if (!src || g.attributes.position?.count !== vertices) return;
  let check = 2166136261, edge = 0;
  for (let i = 0; i < spans.length; i+=2) {
    const range = currentSpan(g,3*triangles,3*spans[i],3*spans[i+1]);
    if (!range) return;
    const { first: a, last: b } = range;
    if (!(a >= edge && b > a && b <= src.length)) return;
    for (let j = a; j < b; j++) check = Math.imul(check^src[j],16777619);
    spans[i] = a;
    spans[i+1] = b;
    edge = b;
  }
  if (check !== hash) return;
  return () => {
    for (let i = spans.length-2; i >= 0; i-=2) cutJoinery(g,spans[i],spans[i+1]);
  };
}

function assembly(
  name: string, stones: CutStone[], samples: string, paving: Uint8Array,
  geometry: BufferGeometry, material: MeshBasicMaterial,
) {
  const access = Uint8Array.from(samples, c => c.charCodeAt(0));
  geometry.setAttribute("stoneAccess",new InstancedBufferAttribute(access,4));
  geometry.setAttribute("stonePaving",new InstancedBufferAttribute(paving,1));
  const batch = new InstancedMesh(geometry,material,stones.length);
  batch.name = "sect.balustrade."+name;
  batch.matrixAutoUpdate = false;
  const transform = new Matrix4();
  for (let i = 0; i < stones.length; i++) {
    const { x,y,z,dx,dz,width,scale } = stones[i];
    batch.setMatrixAt(i,transform.set(
      dx*width,0,-dz*scale,x,
      0,scale,0,y,
      dz*width,0,dx*scale,z,
      0,0,0,1,
    ));
  }
  batch.computeBoundingSphere();
  return batch;
}

/** Fit the surveyed lines in two opaque draws in the loaded area's own
 * scene. The existing depth maps and reflected views see the same stone. */
export async function addBalustrades(
  root: Object3D, id: string, rev: Record<string,string>, detail?: DetailUniforms | null, opts: SliceOptions = {},
) {
  const plan = balustrades[id];
  if (!plan || opts.signal?.aborted || (typeof window !== "undefined" && /[?&]balustrade=0\b/.test(window.location.search))) return;
  if (rev[id+".glb.gz"] !== plan.high || rev["low/"+id+".glb.gz"] !== plan.low) return;
  const now = opts.now ?? (() => performance.now());
  const budget = sliceBudget(opts.budgetMs);
  let until = now()+budget();
  const edits = [];
  for (const [cell,vertices,count,hash,...spans] of plan.cuts) {
    const source = root.getObjectByName(balustradeCell(id,cell)) as Mesh | undefined;
    if (!source?.isMesh) return;
    const edit = trim(source,vertices,count,hash,spans);
    if (!edit) return;
    edits.push(edit);
    if (now() >= until) {
      await (opts.pause ?? yieldToBrowser)();
      if (opts.signal?.aborted) return;
      until = now()+budget();
    }
  }
  const { posts, panels } = dressedStones(plan);
  const bake = illumination[id as keyof typeof illumination];
  if (!bake) return;
  const a = atob(bake.posts), b = atob(bake.panels);
  const floor = Uint8Array.from(atob(bake.paving), c => c.charCodeAt(0));
  if (a.length !== posts.length*4 || b.length !== panels.length*4 || floor.length !== posts.length+panels.length) return;
  if (typeof window !== "undefined" && /[?&]railBounce=0\b/.test(window.location.search)) floor.fill(0);
  const surface = balustradeMaterial(detail);
  // The lower rails are visible hundreds of times in the reflected pond
  // and the outer circle. Retain the relief there with a simpler silhouette.
  const compact = id !== "gate";
  const uprights = assembly(id+".posts",posts,a,floor.subarray(0,posts.length),balustradePost(!!detail,compact),surface);
  const bays = assembly(id+".panels",panels,b,floor.subarray(posts.length),balustradePanel(!!detail,compact),surface);
  for (const edit of edits) edit();
  root.add(uprights,bays);
}
