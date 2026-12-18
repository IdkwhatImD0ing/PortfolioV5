/** The low beds on the two sides of the Scroll walk. Both tiers share the
 * same joints and measured sky, allowing identical positions for the roots. */
import { writeFileSync } from "node:fs";
import { cutBeds } from "../src/lib/sect/causeway-beds.ts";
import { GARDEN } from "../src/lib/sect/causeway-garden.ts";
import { occluders, rev, vertexLight } from "./causeway-rays.mjs";

const shape = cutBeds(GARDEN,true);
const scene = occluders([shape]);
const data = { revision:rev["scroll.glb.gz"], light:vertexLight(shape,scene,18,5.4,244) };
const url = new URL("../src/lib/sect/causeway-garden-light.json",import.meta.url);
writeFileSync(process.argv[2] ?? url,JSON.stringify(data)+"\n");
