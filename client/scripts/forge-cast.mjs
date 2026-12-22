/**
 * Bake the cauldron's own occlusion, direct incidence and exposure to
 * the flames. Run node client/scripts/forge-cast.mjs 768.
 */
import { traceRelief } from "./cast-relief.mjs";

await traceRelief({
  samples: Number(process.argv[2] ?? 768),
  model: "forge.glb.gz", name: "hotspotforge_5",
  size: 13250, faces: 12340, floor: 96.2,
  fire: [107.6764,102.2,-329.76886],
  file: process.argv[3] || new URL("../public/sect/fx/forge-cast.webp", import.meta.url),
});
