import { runSteps } from "@/lib/sect/grass";
import { outputTransfers, placeGrass, type GrassInput } from "./grass-placement";

self.onmessage = ({ data }: MessageEvent<GrassInput>) => {
  const placed = runSteps(placeGrass(data));
  self.postMessage(placed, { transfer: outputTransfers(placed) });
};
