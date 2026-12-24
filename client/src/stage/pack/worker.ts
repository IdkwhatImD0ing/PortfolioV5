/// <reference lib="webworker" />
import { MeshoptDecoder } from "meshoptimizer/decoder";
import { PROBE_BYTES, tighten, unpackProbes, type ProbeGrid } from "../bake/volume";
import { decodePack, meshNames, unsqueeze, type PackBase, type VertexDecoder } from "./pack";

/** Downloads and unpacks away from the page's own thread. */
export type LoadJob = { id: number; kind: "pack"; url: string; base: PackBase } | { id: number; kind: "image"; url: string; size: number } | { id: number; kind: "bytes"; url: string } | { id: number; kind: "probes"; url: string; grids: ProbeGrid[]; all: ProbeGrid[]; /** In half the bytes (rgb9e5ufloat). */ tight?: boolean };

self.onmessage = async (e: MessageEvent<LoadJob>) => {
  const job = e.data;
  try {
    const res = await fetch(job.url);
    if (!res.ok) throw new Error(`${res.status} ${job.url}`);
    const post = (msg: object, move: Transferable[]) => (self as unknown as Worker).postMessage({ id: job.id, ...msg }, move);
    if (job.kind === "pack") {
      const data = await res.arrayBuffer();
      const whole = await unsqueeze(data);
      const out = await decodePack(whole, job.base, MeshoptDecoder as unknown as VertexDecoder);
      post({ bytes: data.byteLength, pack: out, names: meshNames(whole) }, Object.values(out).map((v) => v.buffer));
    } else if (job.kind === "image") {
      const blob = await res.blob();
      const bitmap = await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none", resizeWidth: job.size, resizeHeight: job.size, resizeQuality: "high" });
      post({ bytes: blob.size, bitmap }, [bitmap]);
    } else if (job.kind === "probes") {
      const data = await res.arrayBuffer();
      const count = job.grids.reduce((n, g) => n + g.dim[0] * g.dim[1] * g.dim[2], 0);
      const raw = new Uint8Array(count * PROBE_BYTES);
      await MeshoptDecoder.ready;
      MeshoptDecoder.decodeVertexBuffer(raw, count, PROBE_BYTES, new Uint8Array(await unsqueeze(data)));
      const loose = unpackProbes(raw, job.grids, job.all);
      const probes = job.tight ? { sky: tighten(loose.sky), sun: tighten(loose.sun) } : loose;
      post({ bytes: data.byteLength, probes }, [probes.sky.buffer, probes.sun.buffer]);
    } else {
      const data = await res.arrayBuffer();
      post({ bytes: data.byteLength, data }, [data]);
    }
  } catch (err) {
    (self as unknown as Worker).postMessage({ id: job.id, error: String(err) });
  }
};
