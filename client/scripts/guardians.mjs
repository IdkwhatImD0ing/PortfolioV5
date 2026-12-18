/**
 * Near-field transport on the two existing sculpted guardians. One lookup
 * per vertex in the shipped index order. Rebuild if the gate GLB changes.
 * Node 24+, e.g. node client/scripts/guardians.mjs 256
 */
import { traceRelief } from "./cast-relief.mjs";

await traceRelief({
  samples: Number(process.argv[2] ?? 256),
  model: "gate.glb.gz", name: "hotspotgate-lions",
  size: 55476, faces: 55992, floor: 40,
  file: process.argv[3] || new URL("../public/sect/fx/gate-carving.webp", import.meta.url),
});
