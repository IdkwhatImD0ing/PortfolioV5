import type { IUniform, Mesh, Object3D, Texture } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { pondBankSteps } from "./bank";
import { crown, ginkgo, jade, TAU, tuft, willow } from "./garden-leaves";
import { GardenMesh } from "./garden-mesh";
import { limestone } from "./garden-stone";
import { trainedPine } from "./lawn-pines";
import { libraryWalk, LOTUS, lotusRim, LotusShade, lotusSurface } from "./library-water";
import { lotusFlowers } from "./lotus-flower";

function* edge(stone: GardenMesh, leaves: GardenMesh, shade: LotusShade, low: boolean) {
  const form = seededRandom(309), plant = seededRandom(35);
  const base = LOTUS.level;
  // Stepped ledges collect in the coves and fade into plumes of reeds
  // and young ferns. Avoid an even necklace of similarly sized rocks.
  for (const [a,r,span,top] of [
    [1.24,.02,1.68,1.33], [1.72,.31,.88,.52], [1.85,-.28,.93,.43],
    [2.88,.24,1.06,1.82], [3.07,.17,.93,1.18], [3.41,.19,.72,.43],
    [4.02,-.06,.97,.62], [4.38,.07,1.02,.97], [4.57,.26,1.08,.74],
    [5.77,.04,.78,1.13], [6.13,-.47,1.22,.56],
  ]) {
    const axis = lotusRim(a)+r;
    const x = LOTUS.x+axis*Math.cos(a), z = LOTUS.z+axis*Math.sin(a);
    if (libraryWalk(x,z)) continue;
    limestone(stone,{ x,z,long:span,short:span*.58,yaw:a+1.29,top },base,low,form,.91);
    shade.touch(x,z,1.59*span,.96);
    const u = x+.33*Math.cos(a), v = z+.33*Math.sin(a);
    crown(leaves,{x:u,y:base+.06,z:v},span*1.01,top*1.23,jade,low,plant,undefined,true);
    yield;
  }
  // Split flags and pebbles follow the inward slope. Group them into
  // short shelves with wider gaps where sedges grow on the near side.
  const fragments = seededRandom(2276);
  for (const a of [.13,.46,.6,.94,1.07,1.52,1.83,2.1,2.42,2.91,3.27,3.72,4.29,4.44,4.97,5.69,6.23]) {
    const scale = .24+.39*fragments();
    for (let k=0; k<(low ? 3 : 6); ++k) {
      const t = a+(.5-fragments())*.29;
      const inset = -.84+2.97*fragments();
      const r = lotusRim(t)+inset;
      const x = LOTUS.x+r*Math.cos(t), z = LOTUS.z+r*Math.sin(t);
      if (libraryWalk(x,z)) continue;
      const long = scale*(k===0 ? 1.32 : .26+.55*fragments());
      const y = base+Math.max(-.18,Math.min(.21,.14+inset*.34));
      limestone(stone,{x,z,yaw:t+1.72,long,short:long*.56,top:long*(.48+.44*fragments())},
        y,true,fragments,.94);
      shade.touch(x,z,long*1.46,.72);
    }
    yield;
  }
  for (let i=0; i<75; ++i) {
    const a = form()*TAU, r = lotusRim(a)+form()*2.56-.26;
    const x = LOTUS.x+r*Math.cos(a), z = LOTUS.z+r*Math.sin(a);
    if (libraryWalk(x,z)) continue;
    const scale = .28+.87*form();
    tuft(leaves,{x,y:base-.027,z},scale,low ? 7 : 13,i%4 ? willow : ginkgo,plant,i%5<2);
    shade.touch(x,z,scale,.73);
    if (i%8===0) yield;
  }
  shade.touch(101.87,-783.37,2.65,.81);
  yield* trainedPine(stone,leaves,low,101.65,164.958,-784.94,5.61,3.7,1.42,873);
}

/** Keep all original picker meshes. The real water, stems and bank
 * stones also pick the same Lotus Pond detail and share its highlight. */
export function* libraryPond(
  root: Object3D, time: IUniform<number>, low: boolean, atlas: Texture,
  targets: Mesh[] | undefined, highlight: IUniform<number> | undefined,
) {
  if (!highlight || !targets) return;
  const original = [38394,750,28398].map(n=>targets.find(m=>m.geometry.index?.count===n));
  if (original.some(m=>!m)) return;
  const bank = yield* pondBankSteps(LOTUS.level,low,"lotus");
  root.add(bank);
  const stone = new GardenMesh(), reeds = new GardenMesh(atlas), flowers = new GardenMesh();
  const shade = new LotusShade();
  yield* edge(stone,reeds,shade,low);
  yield* lotusFlowers(flowers,shade,low);
  const rocks = yield* stone.build("lotus",time,low);
  const growth = yield* reeds.build("lotus",time,low);
  const pads = yield* flowers.build("lotus",time,low,undefined,highlight);
  if (!rocks || !growth || !pads) return;
  const water = lotusSurface(root,time,low,shade,highlight,[rocks,growth,pads,bank]);
  for (const m of original) m!.visible = false;
  root.add(rocks,growth,pads,water);
  targets.push(rocks,pads,water);
}
