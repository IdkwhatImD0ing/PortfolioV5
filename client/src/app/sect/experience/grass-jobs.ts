import { inputTransfers, type GrassInput, type Placement } from "./grass-placement";

/** Grass already serializes its builds, so one worker can serve the canvas with no message queue. */
export class GrassJobs {
  private worker?: Worker;
  private blocked = false;
  private finish?: (result: Placement | null) => void;

  /** A dropped set no longer needs the CPU work. A later job can start a fresh worker. */
  cancel(): void {
    this.worker?.terminate();
    this.worker = undefined;
    this.finish?.(null);
  }

  async place(input: GrassInput): Promise<Placement | null> {
    if (this.blocked || typeof Worker === "undefined") return null;
    if (this.finish) throw new Error("Grass placement already in progress");
    try {
      const worker = this.worker ??= new Worker(new URL("./grass.worker.ts", import.meta.url), { type: "module" });
      return await new Promise<Placement | null>((resolve, reject) => {
        // A blocked worker can fail without dispatching an error. Never strand the ink transition.
        const timeout = setTimeout(() => reject(new Error("grass worker timed out")), 8000);
        const finish = (result: Placement | null) => {
          clearTimeout(timeout);
          worker.onmessage = worker.onmessageerror = worker.onerror = null;
          this.finish = undefined;
          resolve(result);
        };
        this.finish = finish;
        worker.onmessage = ({ data }: MessageEvent<Placement>) => finish(data);
        const fail = (event: Event) => {
          event.preventDefault();
          reject(new Error("grass worker failed"));
        };
        worker.onerror = fail;
        worker.onmessageerror = fail;
        worker.postMessage(input, inputTransfers(input));
      });
    } catch (error) {
      this.blocked = true;
      this.cancel();
      console.warn("[sect] placing grass on the main thread", error);
      return null;
    }
  }
}
