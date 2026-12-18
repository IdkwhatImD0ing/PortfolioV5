import { Vector3, type IUniform, type Object3D, type Texture } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { sprig, TAU, type Random } from "./garden-leaves";
import { GardenMesh, type Tint } from "./garden-mesh";
import { stem } from "./garden-trees";
import { trainedPine } from "./lawn-pines";
import { mountainTrees, type Grove, type Sapling } from "./mountain-grove";
import { valleyFloor } from "./valley-floor";

const bark: Tint = [.107,.067,.046];
const twig: Tint = [.086,.059,.034];
const needle: Tint = [.089,.147,.064];
const leaves: Tint[] = [
  [.128,.194,.071], [.084,.146,.081], [.137,.198,.066],
  [.079,.113,.059], [.135,.174,.089], [.096,.151,.086],
];

/** Slant the lowest shoots down under their own weight. Young growth
 * faces up and out. Vary the length more than the angle, so crowns
 * have a dark core and a broken silhouette against the next slope. */
function whorl(
  mesh: GardenMesh, bud: Vector3, outward: number, size: number, color: Tint,
  pine: boolean, light: number, low: boolean, random: Random,
) {
  const count = low ? 14 : 26;
  const axis = outward+.92*random()-.46;
  for (let i=0; i<count; ++i) {
    const a = axis+2.39996*i+.46*random();
    const k = (i+random())/count;
    const extension = 1+.19*Math.cos(a-axis);
    const spread = (.91+.28*random())*extension*(low ? 1.15 : 1);
    const r = size*spread*(1-.71*k*k);
    const up = size*(pine ? .59 : .93)*(1.39*k-.49)*(.81+.39*random());
    const tile = pine ? 15 : Math.floor(random()*6);
    const rim = .78+.31*Math.max(0.,-.88*Math.cos(a)+.31*Math.sin(a));
    const exposure = (.46+.93*k)*(.69+.86*random())*rim;
    sprig(mesh,bud,a,r,up,tile,color,light*exposure,.56,random,.39);
  }
}

/** Dusk on the wooded slopes below the ascent. Fit each form into its
 * original crown envelope. The lower and upper fans grow from separate
 * junctions on a curved trunk, never from a flat treetop. */
function tree(wood: GardenMesh, foliage: GardenMesh, source: Sapling, low: boolean) {
  const { x, y, z } = source;
  const seed = Math.floor(37*x+51*z+114*y);
  const shape = seededRandom(seed), random = seededRandom(seed+421);
  const pine = shape()<.28;
  const color = pine ? needle : leaves[Math.floor(shape()*leaves.length)];
  const angle = TAU*shape(), c = Math.cos(angle), s = Math.sin(angle);
  const h = source.height*(.82+.31*shape());
  const r = source.spread*(pine ? .84 : 1.);
  const reach = h*(.066+.161*shape());
  const side = (2*shape()-1)*.09*h;
  const trunk = [[0,-.087,0],[.07,.107,-.29],[.16,.278,.36],[.51,.432,.03],[.68,.569,.64],[.63,.71,.89],[.91,.87,1]].map(
    ([a,b,d]) => new Vector3(x+a*c*reach-d*s*side,y+b*h,z+a*s*reach+d*c*side),
  );
  const thickness = (.73+.49*shape())*h;
  stem(wood,trunk,[.066,.043,.034,.024,.019,.013,.0041].map(t=>t*thickness),bark,low ? 5 : 7,shape);
  const solar = (.91+.69*shape())*(pine ? 1.17 : 1.);
  const count = pine ? 12 : 10;
  for (let i=0; i<count; ++i) {
    const k = (i+.5)/count;
    const a = angle+2.39996*i+(.4*shape()-.2);
    const u = Math.cos(a), v = Math.sin(a);
    const t = 1.91+3.89*k;
    const start = trunk[Math.floor(t)].clone().lerp(trunk[Math.ceil(t)], t%1);
    const length = r*(.46+.32*shape())*(pine ? 1.15-.83*k : 1.02-.78*k**3);
    const rise = h*(pine ? .039+.081*shape() : .073+.139*shape())*(1-.46*k);
    const end = new Vector3(start.x+length*u,start.y+rise,start.z+length*v);
    const elbow = start.clone().lerp(end,.43);
    elbow.x += .18*v*length;
    elbow.y -= h*(.018+.038*shape());
    elbow.z -= .18*u*length;
    const w = h*(.022-.013*k);
    stem(wood,[start,elbow,end],[w,w*.63,w*.173],twig,low ? 3 : 5,shape);
    const scale = (pine ? .49 : .51)*r*(1.18-.34*k)*(.81+.32*shape());
    const gain = solar*(.64+.52*k);
    whorl(foliage,end,a,scale,color,pine,gain,low,random);
    if (!(i%2)) {
      const fork = new Vector3(elbow.x+.41*v*length,elbow.y+.48*rise,elbow.z-.41*u*length);
      if (!low) stem(wood,[elbow,fork],[w*.42,w*.11],twig,4,shape);
      whorl(foliage,fork,a-1.19,.79*scale,color,pine,gain*.71,low,random);
    }
  }
  const leader = trunk[trunk.length-1];
  whorl(foliage,leader,angle,r*(pine ? .37 : .54),color,pine,solar*1.29,low,random);
  if (z< -1322 && x>14 && x<162) {
    // Shade-loving shrubs emerge through the leaf litter and hide
    // the feet of the trees as they descend the slope.
    const size = Math.min(2.79,r*.62);
    const base = new Vector3(x+.64*c,y+.44,z+.64*s);
    whorl(foliage,base,angle,size,leaves[3],false,.74,low,random);
  }
}

/** Keep each leaf batch inside the 16-bit index limit. Partition by
 * longitude so the offscreen side of the valley can be culled. */
export function* mountainGrove(
  root: Object3D, id: Grove, scenes: readonly Object3D[], time: IUniform<number>, low: boolean, sprigs: Texture,
) {
  const trees = mountainTrees(scenes).sort((a,b) => a.x-b.x);
  if (!trees.length) return;
  const wood = new GardenMesh();
  let foliage = new GardenMesh(sprigs);
  yield* valleyFloor(root,foliage,id,scenes,low,time,sprigs);
  for (let i=0; i<trees.length; ++i) {
    const t = trees[i];
    if (t.x>132 && t.x<135 && t.y>245 && t.z< -1352 && t.z> -1356) {
      const first = t.x<134;
      yield* trainedPine(wood,foliage,low,t.x,t.y,t.z,t.height*1.37,2.07,first ? 2.59 : -.83,first ? 45 : 119);
    } else tree(wood,foliage,t,low);
    yield;
    if (i===trees.length-1 || foliage.count>60900) {
      const batch = yield* foliage.build(id,time,low);
      if (batch) root.add(batch);
      if (i<trees.length-1) foliage = new GardenMesh(sprigs);
    }
  }
  const trunks = yield* wood.build(id,time,low);
  if (trunks) root.add(trunks);
}
