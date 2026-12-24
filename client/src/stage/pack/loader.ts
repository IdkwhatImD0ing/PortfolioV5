/// <reference types="@webgpu/types" />
import { joinUp } from "../scene/joins";
import { showsFrom } from "../scene/layout";
import { atlasOf } from "../bake/volume";
import type { Gpu } from "../gpu/device";
import type { Geometry } from "../geo/geometry";
import type { MaterialDef, SceneIndex, TextureEntry } from "../scene/types";
import { MATERIAL_BYTES } from "../wgsl/surface";
import { Gate } from "./gate";
import type { DecodedPack, PackBase } from "./pack";
import { unpackPicture } from "./picture";
import { TextureEncoder as Encoder, TextureSet, textureSide } from "./textures";

type Answer = { id: number; bytes?: number; pack?: DecodedPack; names?: string[]; bitmap?: ImageBitmap | null; data?: ArrayBuffer; probes?: Record<"sky" | "sun", Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>>; error?: string };

/** Pictures the page unpacks at one time when it has to do that itself. A large one takes 16 MB until the card has it. */
const HERE = 4;

/** Brings files in off the page's thread and feeds them to the card in small steps. */
export class Loader {
  readonly sets: Record<"tile" | "scan" | "leaf", { color: TextureSet; normal: TextureSet }>;
  volumeSky?: GPUTexture;
  volumeSun?: GPUTexture;
  /** The grids of the baked light that have arrived. */
  readonly lit = new Set<number>();
  onVolume?: () => void;
  /** Just before a pack goes to the card, with where it will lie there. */
  onPack?: (pack: DecodedPack, base: PackBase) => void;
  bytes = 0;
  /** Packs that are up. */
  loaded = 0;
  /** All that went wrong, whoever asked. A load tells its own asker by what it gives back: many are under way at once. */
  errors: string[] = [];
  /**
   * Pictures lost between a worker and the page: the answer comes with no error and null in the picture's place, which WebKit
   * allows. Safari on a virtual Mac loses every one. After the first loss the page unpacks them itself. docs/scene/phone-memory.md
   */
  lost = 0;
  private encoder: Encoder;
  private workers: Worker[] = [];
  private waiting = new Map<number, (a: Answer) => void>();
  private nextId = 1;
  private turn = 0;
  /** Work for the card, oldest first. */
  private queue: (() => void)[] = [];
  private bases = new Map<string, PackBase>();
  /** Files being unpacked or waiting for the card (quality.ts Thrift.loads). */
  private readonly gate: Gate;
  private readonly here = new Gate(HERE);

  constructor(private gpu: Gpu, private index: SceneIndex, private base: string, private geometry: Geometry, private materials: GPUBuffer, /** Side of the relief as a part of the colours' side (quality.ts). */ bumps = 1) {
    this.encoder = new Encoder(gpu);
    this.gate = new Gate(gpu.thrift?.loads ?? Infinity);
    const count = (set: string) => Math.max(1, index.textures.filter((t) => t.set === set).length);
    const make = (set: "tile" | "scan" | "leaf") => ({
      color: new TextureSet(gpu, `${set} colour`, "color", textureSide(gpu.has, index.sizes[set]), count(set)),
      normal: new TextureSet(gpu, `${set} normal`, "normal", Math.max(64, textureSide(gpu.has, index.sizes[set]) * bumps), count(set)),
    });
    this.sets = { tile: make("tile"), scan: make("scan"), leaf: make("leaf") };
  }

  async prepare() {
    await this.encoder.prepare();
    const n = this.gpu.thrift?.workers ?? Math.min(4, Math.max(2, (navigator.hardwareConcurrency ?? 4) - 2));
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (e: MessageEvent<Answer>) => {
        this.waiting.get(e.data.id)?.(e.data);
        this.waiting.delete(e.data.id);
      };
      this.workers.push(w);
    }
    this.writeMaterials();
  }

  /** Asks a worker. What came to grief there is asked for once more, of the next one: a rock missing for a whole visit is dear. */
  private async ask(job: object): Promise<Answer> {
    const once = () => {
      const id = this.nextId++;
      return new Promise<Answer>((resolve) => {
        this.waiting.set(id, resolve);
        this.workers[this.turn++ % this.workers.length].postMessage({ id, ...job });
      });
    };
    const first = await once();
    return first.error ? once() : first;
  }

  private url = (file: string) => new URL(file, new URL(this.base, location.href)).href;

  /** Runs a few steps of waiting work. `budget` is milliseconds of this thread. */
  pump(budget: number): number {
    const until = performance.now() + budget;
    let done = 0;
    while (this.queue.length && (done === 0 || performance.now() < until)) {
      this.queue.shift()!();
      done++;
    }
    return this.queue.length;
  }
  get pending() {
    return this.queue.length + this.waiting.size;
  }

  private failed(why: string): string {
    this.errors.push(why);
    return why;
  }

  /** Gives back what went wrong with this one, or null. */
  async loadPack(id: string): Promise<string | null> {
    const entry = this.index.packs.find((p) => p.id === id);
    if (!entry || this.bases.has(id)) return null;
    const { light } = entry;
    if (light) return this.gate.run(() => this.loadLight(entry.file, light));
    const g = this.geometry;
    const c = entry.counts;
    const base: PackBase = {
      vertices: g.vertices.take(c.vertices),
      tris: g.tris.take(c.tris),
      clusters: g.clusters.take(c.clusters),
      lights: g.lights.take(c.lights),
      meshes: g.meshes.take(c.meshes),
      instances: g.instances.take(c.instances),
    };
    this.bases.set(id, base);
    return this.gate.run(() => this.bringPack(id, entry.file, base));
  }

  private async bringPack(id: string, file: string, base: PackBase): Promise<string | null> {
    const g = this.geometry;
    const a = await this.ask({ kind: "pack", url: this.url(file), base });
    if (a.error || !a.pack) return this.failed(a.error ?? `no data for ${id}`);
    this.bytes += a.bytes ?? 0;
    const pack = a.pack;
    // What belongs to a later stop is not there before its time.
    const from = showsFrom(id);
    if (from) {
      const words = new Uint32Array(pack.instances.buffer, pack.instances.byteOffset, pack.instances.byteLength >> 2);
      for (let i = 15; i < words.length; i += 20) words[i] = ((words[i] & 0xffff0000) | Math.max(words[i] & 0xffff, from)) >>> 0;
    }
    joinUp(id, a.names ?? [], pack, base.meshes);
    this.onPack?.(pack, base);
    await new Promise<void>((resolve) => {
      const SLICE = 2 << 20;
      const put = (buffer: GPUBuffer, at: number, data: Uint8Array<ArrayBuffer>) => {
        for (let o = 0; o < data.byteLength; o += SLICE) {
          const n = Math.min(SLICE, data.byteLength - o);
          this.queue.push(() => this.gpu.queue.writeBuffer(buffer, at + o, data, o, n));
        }
      };
      put(g.vertices.buffer, base.vertices * g.vertices.stride, pack.vertices);
      put(g.tris.buffer, base.tris * g.tris.stride, pack.tris);
      put(g.clusters.buffer, base.clusters * g.clusters.stride, pack.clusters);
      put(g.lights.buffer, base.lights * g.lights.stride, pack.light);
      put(g.meshes.buffer, base.meshes * g.meshes.stride, pack.meshes);
      // The instances go last: until they are there, nothing refers to the rest.
      put(g.instances.buffer, base.instances * g.instances.stride, pack.instances);
      this.queue.push(() => {
        this.loaded++;
        resolve();
      });
    });
    return null;
  }

  /** Gives back what went wrong with this one, or null. */
  async loadTexture(t: TextureEntry): Promise<string | null> {
    const set = this.sets[t.set];
    const all = await Promise.all(
      (["color", "normal"] as const).filter((kind) => t[kind]).map((kind) => this.gate.run(async () => {
        const url = this.url(t[kind]);
        const size = set[kind].size;
        const put = async (a: Answer) => {
          const { bitmap } = a;
          if (!bitmap) return this.failed(a.error ?? `no picture for ${t.name}`);
          this.bytes += a.bytes ?? 0;
          await new Promise<void>((resolve) => this.queue.push(...this.encoder.steps(bitmap, set[kind], t.layer), resolve));
          return null;
        };
        if (this.lost === 0) {
          const a = await this.ask({ kind: "image", url, size });
          if (a.bitmap) return put(a);
          if (!a.error) this.lost++;
        }
        return this.here.run(async () => put(await this.pictureHere(url, size)));
      })),
    );
    return all.find((why) => why) ?? null;
  }

  /** Unpacks a picture on the page's own thread. */
  private async pictureHere(url: string, size: number): Promise<Answer> {
    try {
      const blob = await (await fetch(url)).blob();
      return { id: 0, bytes: blob.size, bitmap: await unpackPicture(blob, size) };
    } catch (e) {
      return { id: 0, error: String(e) };
    }
  }

  /** Probe light: one volume for the sky's part and one for the sun's bounce, all grids in each. It comes stop by stop. */
  private async loadLight(file: string, which: number[]): Promise<string | null> {
    const all = this.index.volume?.grids ?? [];
    const tight = !!this.gpu.thrift;
    const a = await this.ask({ kind: "probes", url: this.url(file), grids: which.map((i) => all[i]), all, tight });
    if (a.error || !a.probes) return this.failed(a.error ?? `no light in ${file}`);
    this.bytes += a.bytes ?? 0;
    const { width, height, depth, z } = atlasOf(all);
    if (!this.volumeSky) {
      const make = (label: string) =>
        this.gpu.device.createTexture({ label, size: [width, height, depth], dimension: "3d", format: tight ? "rgb9e5ufloat" : "rgba16float", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
      this.volumeSky = make("probe sky");
      this.volumeSun = make("probe bounce");
      this.onVolume?.();
    }
    const { sky, sun } = a.probes;
    const cell = tight ? 4 : 8;
    await new Promise<void>((resolve) => {
      let from = 0;
      for (const i of which) {
        const layers = all[i].dim[2];
        const offset = from * width * height * cell;
        for (const [texture, data] of [[this.volumeSky!, sky], [this.volumeSun!, sun]] as const)
          this.queue.push(() => this.gpu.queue.writeTexture({ texture, origin: [0, 0, z[i]] }, data, { offset, bytesPerRow: width * cell, rowsPerImage: height }, [width, height, layers]));
        from += layers;
      }
      this.queue.push(() => {
        for (const i of which) this.lit.add(i);
        resolve();
      });
    });
    return null;
  }

  /** Lets go of the working textures. */
  rest() {
    this.encoder.rest();
  }

  writeMaterials(list: MaterialDef[] = this.index.materials) {
    const layerOf = (name: string | null | undefined, set = "tile") => {
      if (!name) return 255;
      const t = this.index.textures.find((x) => x.name === name && x.set === set);
      return t ? t.layer : 255;
    };
    const data = new ArrayBuffer(MATERIAL_BYTES * 256);
    const f = new Float32Array(data);
    const u = new Uint32Array(data);
    list.forEach((m, i) => {
      const o = (i * MATERIAL_BYTES) / 4;
      f.set([...(m.tint ?? [1, 1, 1]), m.rough ?? 0], o);
      f.set([...(m.wornTint ?? [1, 1, 1]), m.wornAmount ?? 0], o + 4);
      f.set([...(m.topTint ?? [1, 1, 1]), m.topAmount ?? 0], o + 8);
      u[o + 12] = layerOf(m.base, m.set ?? "tile");
      u[o + 13] = layerOf(m.worn);
      u[o + 14] = layerOf(m.top);
      u[o + 15] = (m.projected ? 1 : 0) | (m.set === "scan" ? 4 : 0) | (m.pools ? 8 : 0) | (m.water ? 16 : 0) | (m.crisp ? 32 : 0);
      f.set([m.scale ?? 1, m.wornScale ?? 1, m.topScale ?? 1, m.bump ?? 1], o + 16);
      f.set([m.metal ?? 0, m.glow ?? 0, m.through ?? 0, m.wet ?? 1], o + 20);
    });
    this.gpu.queue.writeBuffer(this.materials, 0, data);
  }

  dispose() {
    for (const w of this.workers) w.terminate();
    this.encoder.rest();
    for (const s of Object.values(this.sets)) {
      s.color.dispose();
      s.normal.dispose();
    }
    this.volumeSky?.destroy();
    this.volumeSun?.destroy();
  }
}
