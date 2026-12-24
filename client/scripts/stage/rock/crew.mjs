// A few threads that take jobs in turn, below normal priority so the machine stays usable.
import { Worker } from "node:worker_threads";

export function hire(file, count = 5) {
  const waiting = new Map();
  const queue = [];
  let next = 1;
  const free = [];
  const feed = () => {
    while (free.length && queue.length) {
      const w = free.pop();
      const j = queue.shift();
      w.busy = j.id;
      w.postMessage(j);
    }
  };
  const all = Array.from({ length: count }, () => {
    const w = new Worker(file);
    w.on("message", ({ id, out, error }) => {
      const { ok, no } = waiting.get(id);
      waiting.delete(id);
      free.push(w);
      if (error) no(new Error(error));
      else ok(out);
      feed();
    });
    w.on("error", (e) => {
      console.error(e);
      process.exit(1);
    });
    free.push(w);
    return w;
  });
  return {
    do: (job, arg) =>
      new Promise((ok, no) => {
        const id = next++;
        waiting.set(id, { ok, no });
        queue.push({ id, job, arg });
        feed();
      }),
    leave: () => Promise.all(all.map((w) => w.terminate())),
  };
}
