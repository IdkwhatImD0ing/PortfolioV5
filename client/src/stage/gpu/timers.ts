import type { Gpu } from "./device";

/** GPU time per pass, for the lab. Reads back a few frames late and never waits. */
export class Timers {
  private set?: GPUQuerySet;
  private resolve?: GPUBuffer;
  private pool: GPUBuffer[] = [];
  private names: string[] = [];
  private static readonly MAX = 128;
  /** Newest finished reading, in milliseconds, by pass name. */
  readonly ms = new Map<string, number>();
  readonly history: number[] = [];

  constructor(private gpu: Gpu) {
    if (!gpu.has.timestamps) return;
    this.set = gpu.device.createQuerySet({ type: "timestamp", count: Timers.MAX });
    this.resolve = gpu.device.createBuffer({ size: Timers.MAX * 8, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
  }

  begin() {
    this.names = [];
  }

  /** The `timestampWrites` for a pass, or undefined when timing is off. */
  pass(name: string): GPURenderPassTimestampWrites | undefined {
    if (!this.set || this.names.length * 2 + 2 > Timers.MAX) return undefined;
    const i = this.names.push(name) - 1;
    return { querySet: this.set, beginningOfPassWriteIndex: i * 2, endOfPassWriteIndex: i * 2 + 1 };
  }

  end(enc: GPUCommandEncoder): (() => void) | undefined {
    if (!this.set || !this.resolve || !this.names.length) return undefined;
    const n = this.names.length * 2;
    const names = this.names;
    const buf =
      this.pool.pop() ?? this.gpu.device.createBuffer({ size: Timers.MAX * 8, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    enc.resolveQuerySet(this.set, 0, n, this.resolve, 0);
    enc.copyBufferToBuffer(this.resolve, 0, buf, 0, n * 8);
    return () => {
      buf
        .mapAsync(GPUMapMode.READ, 0, n * 8)
        .then(() => {
          const t = new BigUint64Array(buf.getMappedRange(0, n * 8));
          this.ms.clear();
          let first = t[0];
          let last = t[0];
          for (let i = 0; i < names.length; i++) {
            const a = t[i * 2];
            const b = t[i * 2 + 1];
            if (a < first) first = a;
            if (b > last) last = b;
            this.ms.set(names[i], (this.ms.get(names[i]) ?? 0) + Number(b - a) / 1e6);
          }
          this.history.push(Number(last - first) / 1e6);
          if (this.history.length > 600) this.history.shift();
          buf.unmap();
          this.pool.push(buf);
        })
        .catch(() => {});
    };
  }
}
