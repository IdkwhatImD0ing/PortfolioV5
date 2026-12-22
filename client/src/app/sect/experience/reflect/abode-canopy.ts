import { BufferAttribute, Vector3, type IUniform, type Mesh } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { sprig, TAU } from "./garden-leaves";
import { GardenMesh, type Tint } from "./garden-mesh";
import { stem } from "./garden-trees";
import { gardenSprigs } from "./sprigs";

const bark: Tint = [.037,.031,.025];
const thicket: Tint[] = [[.131,.176,.068],[.074,.133,.079],[.083,.141,.111],[.122,.167,.066]];

/** The upper crowns beside Formation are seen from above while the
 * Abode is still a stand-in. The regular shell bank lives in the
 * resident set. Give this stretch its own little forest, planted
 * according to the three orthogonal quads of each original tree. */
export function* approachCanopy(
  proxies: readonly Mesh[], wood: GardenMesh, low: boolean, time: IUniform<number>,
) {
  const cards = proxies.filter(m => m.name === "treescardsproxyabode");
  if (cards.length !== 1) return;
  const m = cards[0], g = m.geometry, index = g.index, pos = g.attributes.position;
  const count = 5225;
  if (pos?.count !== count*12 || index?.count !== count*18 || g.groups.length ||
      g.drawRange.start !== 0 || g.drawRange.count < index.count) return;
  m.updateWorldMatrix(true,false);
  const a = new Vector3(), c = new Vector3(), trees = [];
  for (let i=0; i<count; ++i) {
    if (!(i%256)) yield;
    a.fromBufferAttribute(pos,12*i).applyMatrix4(m.matrixWorld);
    c.fromBufferAttribute(pos,12*i+2).applyMatrix4(m.matrixWorld);
    const height = c.y-a.y;
    const x = (a.x+c.x)*.5, z = (a.z+c.z)*.5, y = a.y+.081*height;
    // Leave the rock gardens, bamboo groves and lower understory intact.
    if (!(height>4.6 && height<19 && y>161 && y<239 && z> -1405 && z< -1106 && x> -29 && x<274)) continue;
    const first = 18*i;
    if (index.getX(first) === index.getX(first+1)) continue;
    for (let k=0; k<18; ++k) {
      const v = index.getX(first+k);
      if (v<12*i || v>=12*i+12) return;
    }
    trees.push({x,y,z,height,first});
  }
  if (!trees.length) return;

  const foliage = new GardenMesh(yield* gardenSprigs());
  const kept = new Uint16Array(index.count-18*trees.length);
  let start = 0, target = 0;
  for (const [i,tree] of trees.entries()) {
    if (!(i%12)) yield;
    const {x,y,z,height:h,first} = tree;
    kept.set(index.array.subarray(start,first),target);
    target += first-start;
    start = first+18;

    // A broad spreading crown, broken into inclined tiers. The shaded
    // lower branches are long and the upper whorl closes around a single
    // leaning leader. Keep the same site, colour and lean at both tiers.
    const random = seededRandom(Math.floor(x*98-z*177));
    const color = thicket[Math.floor(random()*thicket.length)];
    const a = random()*TAU, radius = h*(.47+.19*random());
    const light = .97+.79*random(), lean = h*.154*random();
    const root = new Vector3(x,y-h*.16,z);
    const leader = new Vector3(x+Math.cos(a)*lean,y+h*.81,z+Math.sin(a)*lean);
    stem(wood,[root,leader],[.039*h,.008*h],bark,3,random);
    const n = h>10 ? (low ? 10 : 13) : h>7 ? (low ? 8 : 10) : low ? 6 : 7;
    for (let j=0; j<n; ++j) {
      const t = (j+random())/n;
      const yaw = a+2.39996*j+.39*random();
      const fork = root.clone().lerp(leader,.47+.53*t);
      const span = radius*(.78+.46*random())*(1-.64*t*t);
      const rise = h*(-.105+.28*t+.162*random());
      const lift = light*(.54+.77*t)*(.82+.42*random());
      sprig(foliage,fork,yaw,span,rise,Math.floor(random()*6),color,lift,.31,random,.44);
    }
  }
  kept.set(index.array.subarray(start),target);
  const mesh = yield* foliage.build("abode",time,low);
  if (!mesh) return;
  mesh.name = "sect.abode.distant.canopy";
  // Commit alongside the rest of the stand-in, after the abort check.
  return { mesh, cut: () => g.setIndex(new BufferAttribute(kept,1)) };
}
