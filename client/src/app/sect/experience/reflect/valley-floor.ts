import { Vector3, type Mesh, type Object3D, type IUniform, type Texture } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { woodedValley } from "@/lib/sect/valley";
import { sprig, TAU } from "./garden-leaves";
import { GardenMesh, type Tint } from "./garden-mesh";
import { stem } from "./garden-trees";
import type { Grove, Sapling } from "./mountain-grove";

const fallback = new WeakMap<Object3D, Mesh[]>();
interface Plot extends Sapling {
  first: number;
  card: Mesh;
}

const holly: Tint[] = [[.13,.18,.072],[.072,.129,.069],[.091,.143,.109],[.116,.156,.061]];

/** The forest layer outlives its optional far shells. Work from the
 * three original quads per tree. Cull ornamental and upland plants
 * with their actual height before fitting any new growth. */
function* plots(scenes: readonly Object3D[], id: Grove) {
  const cards: Mesh[] = [];
  for (const scene of scenes) scene.traverse(obj => {
    const m = obj as Mesh;
    if (m.isMesh && !Array.isArray(m.material) && m.material.name==="trees.cards."+id) cards.push(m);
  });
  if (cards.length!==1) return;
  const m = cards[0];
  const p = m.geometry.attributes.position;
  const n = id==="summit" ? 3489 : 5486;
  if (p?.count!==12*n || m.geometry.index?.count!==n*18) return;
  m.updateWorldMatrix(true,false);
  const a = new Vector3(), c = new Vector3();
  for (let i=0; i<n; ++i) {
    if (!(i%256)) yield;
    a.fromBufferAttribute(p,12*i).applyMatrix4(m.matrixWorld);
    c.fromBufferAttribute(p,12*i+2).applyMatrix4(m.matrixWorld);
    const height = c.y-a.y;
    if (height<7 || height>19) continue;
    const x = (c.x+a.x)*.5, z = (c.z+a.z)*.5, y = a.y+.081*height;
    if (x<0 || x>236 || y<183 || z> -1354 || z< -1677) continue;
    if (y>259 && !(y<286 && x>31 && x<94 && z< -1439 && z> -1607)) continue;
    // Bail out of a changed or shared card topology, including
    // a plant another gardener has already removed.
    const index = m.geometry.index;
    const first = 18*i;
    if (index.getX(first)===index.getX(first+1)) continue;
    let valid = true;
    for (let k=first; k<first+18; ++k) {
      if (index.getX(k)<12*i || index.getX(k)>=12*i+12) { valid=false; break; }
    }
    if (valid) yield { x,y,z,height,spread:height*.56,first,card:m };
  }
}

/** The first rank beside the stair catches a little reflected light
 * along the shoulder. Low shoots and vigorous young stems trail down
 * the slope. Steer the longer sprays away from the walk. */
function bank(shoots: GardenMesh, t: Sapling, low: boolean) {
  const { x,y,z,height:h } = t;
  const random = seededRandom(Math.round(x*147+z*39));
  const color = holly[Math.floor(random()*4)];
  const yaw = TAU*random();
  const lean = .053*h+.42*random();
  for (let j=0; j<4; ++j) {
    const a = yaw+j*2.39996;
    const size = h*(.28+.11*random())*(1-j*.132);
    const c = Math.cos(a), s = Math.sin(a);
    const base = {x:x+lean*c, y:y+.74+j*(h*.062)-.26*c, z:z+lean*s};
    const count = low ? 9 : 17;
    const light = (.39+.49*random())*(.81+.13*j);
    for (let i=0; i<count; ++i) {
      const phase = a+.55*random()+2.39996*i;
      const k = (i+random())/count;
      const reach = size*(1-.68*k*k)*(.64+.51*random());
      const rise = size*(.31+1.03*k-.61*Math.cos(phase)-.71*random());
      const tile = j===1 ? 15 : Math.floor(random()*6);
      sprig(shoots,base,phase,reach,rise,tile,color,light*(.69+.49*k),.51,random);
    }
  }
}

/** When the higher tier is ready, it supplies both this canopy and
 * its trunks. Keep only the understory until those shells go away.
 * Use exactly the same transition as the original far cards. */
export function showValleyCards(scenes: readonly Object3D[], visible: boolean) {
  for (const s of scenes) {
    const meshes = fallback.get(s);
    if (meshes) for (const m of meshes) m.visible = visible;
  }
}

const bark: Tint = [.065,.046,.033];

/** A tapered stem bearing fixed oblique fans at successively smaller
 * radii. No top plane, so the curve of the walk never reveals a disc.
 * These little trees only need to hold together from at least 68 m. */
function sapling(wood: GardenMesh, foliage: GardenMesh, t: Plot) {
  const { x,y,z,height:h } = t;
  const random = seededRandom(Math.floor(x*98-z*177));
  const pine = random()<.27;
  const color = holly[Math.floor(random()*holly.length)];
  const a = random()*TAU, radius = h*(pine ? .43 : .56)*(.87+.33*random());
  const light = .85+.64*random(), n = random()>.7 ? 28 : 22;
  const lean = h*.167*random();
  const base = new Vector3(x,y-h*.19,z);
  const leader = new Vector3(x+Math.cos(a)*lean,y+h*.85,z+Math.sin(a)*lean);
  stem(wood,[base,leader],[.044*h,.008*h],bark,3,random);
  for (let i=0; i<n; ++i) {
    const k = (i+random())/n;
    const yaw = a+2.39996*i+.59*random();
    const elbow = base.clone().lerp(leader,.48+.51*k);
    const span = radius*(.83+.31*random())*(pine ? 1-.83*k : 1-.72*k*k);
    const rise = h*((pine ? -.11 : -.08)+.29*k+.164*random());
    const exposure = light*(.62+.72*k)*(.81+.52*random());
    sprig(foliage,elbow,yaw,span,rise,pine ? 15 : Math.floor(random()*6),color,exposure,.39,random,.47);
  }
}

function* cardTrees(
  root: Object3D, id: Grove, trees: Plot[], time: IUniform<number>, low: boolean, atlas: Texture,
) {
  // The crown and trunk switch together on quality changes. All
  // generated buffers belong to this set for ordinary disposal.
  if (!trees.length) return;
  const meshes: Mesh[] = [];
  const wood = new GardenMesh();
  let foliage = new GardenMesh(atlas);
  for (let i=0; i<trees.length; ++i) {
    sapling(wood,foliage,trees[i]);
    if (!(i%8)) yield;
    if (foliage.count>64512 || i===trees.length-1) {
      const mesh = yield* foliage.build(id,time,low);
      if (mesh) {
        mesh.name = "sect."+id+".valley.fans";
        root.add(mesh);
        meshes.push(mesh);
      }
      if (i<trees.length-1) foliage = new GardenMesh(atlas);
    }
  }
  const trunks = yield* wood.build(id,time,low);
  if (!trunks) return;
  trunks.name = "sect."+id+".valley.trunks";
  root.add(trunks);
  meshes.push(trunks);
  fallback.set(root,meshes);
  const index = trees[0].card.geometry.index!;
  for (const { first } of trees) index.array.fill(index.getX(first),first,first+18);
  index.needsUpdate = true;
}

export function* valleyFloor(
  root: Object3D, foliage: GardenMesh, id: Grove, scenes: readonly Object3D[],
  low: boolean, time: IUniform<number>, atlas: Texture,
) {
  if (!woodedValley(id,typeof window==="undefined" ? "" : window.location.search)) return;
  const trees: Plot[] = [];
  for (const t of plots(scenes,id)) {
    if (!t) { yield; continue; }
    trees.push(t);
    const { x,y,z } = t;
    const east = y>211 && y<248 && x>76 && x<174 && x-.54*(z+1440)<145 && z< -1399 && z> -1530;
    const west = x>36 && x<76 && y<249 && z< -1369 && z> -1458;
    if (!east && !west) continue;
    bank(foliage,t,low);
    yield;
  }
  yield* cardTrees(root,id,trees,time,low,atlas);
}
