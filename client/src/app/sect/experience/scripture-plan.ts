import { Matrix4, Vector3 } from "three";
import type { Pigment } from "./footgate-shop";

/** Dimensions of the original seven-storey library, in metres.
 * Origin at the surface of the octagonal dais. +Z faces the entrance.
 * One sector includes the column on its right and shares its left one. */
export const yaw = Math.atan2(-275,140);
export const centre = new Vector3(125-8*Math.sin(yaw),166.75,-765-8*Math.cos(yaw));
export const step = Math.PI/4, shoulder = Math.tan(step/2);

export function sector(i: number) {
  return new Matrix4().makeRotationY(yaw+i*step).setPosition(centre);
}

export const storeys = [3.24,2.69,2.74,2.8,2.85,2.91,2.84].map((head,k)=>{
  const radius = 7*(1-.065*k);
  const z = radius*Math.cos(step/2);
  const apse = z*shoulder;
  const floor = k*5.5+(k ? .6:0);
  const wall = head-.15;
  const width = 1.426-.087*k;
  const top = k===6;
  const eave = z+.8+.18*radius;
  const low = [4.421,3.824,3.878,3.93,3.979,4.023,3.793][k];
  return {
    k,floor,head,top,z,apse,width,wall,eave,low,
    open:k%2===1,
    crown:top ? 8.68:k ? 5.114:5.714,
    window:wall*.84,
    sill:wall*.214,
    post:.036*radius+.073,
    edge:z+1.145,
  };
});

export type Storey = typeof storeys[number];

// Linear material swatches. An arm's end grain and its long surface
// have different cuts. Ceramic, leaf and silk use different lobes.
export const bark: Pigment = [24,8,4,0];
export const walnut: Pigment = [49,17,7,0];
export const cedar: Pigment = [77,33,13,0];
export const cinnabar: Pigment = [98,17,7,1];
export const earth: Pigment = [68,9,4,1];
export const enamel: Pigment = [7,30,27,1];
export const gilt: Pigment = [172,94,29,2];
export const patina: Pigment = [46,31,12,2];
export const bronze: Pigment = [98,46,12,2];
export const cover: Pigment = [11,31,28,3];
export const lip: Pigment = [18,47,38,4];
export const silk: Pigment = [196,118,45,5];
export const shade: Pigment = [241,148,47,6];
export const lime: Pigment = [93,33,17,7];
export const darkStone: Pigment = [61,56,45,8];
export const pages: Pigment = [143,93,46,9];
export const recess: Pigment = [98,41,16,10];
export const upright: Pigment = [93,17,7,11];
export const key: Pigment = [8,24,20,12];
export const gauze: Pigment = [121,65,24,13];
export const jade: Pigment = [19,64,47,14];
export const pen: Pigment = [24,11,7,15];
