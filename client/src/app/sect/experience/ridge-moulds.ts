import { InstancedBufferAttribute, Matrix4 } from "three";
import { ridgeBeast } from "./ridge-beasts";
import { chiwenPlacements, ridgeChiwen } from "./ridge-chiwen";
import { ridgeEmblem } from "./ridge-emblem";
import { ridgeImmortal } from "./ridge-immortal";
import { prowPlacements, ridgeProw } from "./ridge-prow";
import { ridgeMatrices } from "./ridge-sites";

/** Shared with scripts/ridge-shading.mjs. One row is three casts and
 * each cast has four possible headings. A run of texels per heading
 * records the local self-shadow. A pair per instance records the light
 * left by the other roofs and their supporting members. */
export function ridgeMoulds(low: boolean) {
  let texels = 0;
  const figures = ([0,1,2] as const).map(station=>{
    const g = station ? ridgeBeast(low,station===2) : ridgeImmortal(low);
    const matrices = ridgeMatrices(station);
    const count = g.attributes.position.count, first = texels;
    const exposure = first+count*4;
    if (!low) {
      const addresses = new Float32Array(matrices.length*2);
      matrices.forEach(({ elements:m },i)=>{
        const facing = (m[0]>0 ? 2:0) + (m[2]>0 ? 1:0);
        addresses[i*2] = first+count*facing;
        addresses[i*2+1] = exposure+2*i;
      });
      g.setAttribute("stamp",new InstancedBufferAttribute(addresses,2));
      texels = exposure+2*matrices.length;
    }
    return { g, matrices, first, exposure };
  });
  // Unlike the procession, the ten jaws occupy very different places
  // in the shade of the adjoining upper roofs. Bake those in situ.
  const crests = [
    { name:"chiwen", g:ridgeChiwen(low), matrices:chiwenPlacements() },
    { name:"bells", g:ridgeProw(low), matrices:prowPlacements() },
    { name:"roundels", g:ridgeEmblem(low), matrices:[new Matrix4()] },
  ];
  if (!low) for (const {g,matrices} of crests) {
    const addresses = new Float32Array(matrices.length*2);
    for (let i=0; i<matrices.length; i++) {
      addresses[i*2] = texels;
      addresses[i*2+1] = -1;
      texels += g.attributes.position.count;
    }
    g.setAttribute("stamp",new InstancedBufferAttribute(addresses,2));
  }
  return { figures, crests, texels };
}
