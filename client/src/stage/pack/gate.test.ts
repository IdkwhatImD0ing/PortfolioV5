import { describe, expect, it } from "vitest";
import { Gate } from "./gate";

describe("Gate", () => {
  it("lets so many run at once, and all of them in the end, also after one that failed", async () => {
    const gate = new Gate(2);
    let now = 0;
    let most = 0;
    const load = (fails: boolean) => async () => {
      most = Math.max(most, ++now);
      await new Promise((r) => setTimeout(r, 1));
      now--;
      if (fails) throw new Error("no");
    };
    const all = await Promise.allSettled([false, true, false, false, true, false].map((f) => gate.run(load(f))));
    expect(most).toBe(2);
    expect(all.map((a) => a.status === "fulfilled")).toEqual([true, false, true, true, false, true]);
  });

  it("is open again when all are through", async () => {
    const gate = new Gate(1);
    await Promise.all([gate.run(async () => {}), gate.run(async () => {})]);
    let ran = false;
    void gate.run(async () => void (ran = true));
    expect(ran).toBe(true);
  });
});
