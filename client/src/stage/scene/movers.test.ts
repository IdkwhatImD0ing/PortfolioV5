import { describe, expect, it } from "vitest";
import { fillMovers, MAX_MOVERS, MOVERS, moverRows, type Mover } from "./movers";

const at = (rows: number[], p: number[]) => [0, 1, 2].map((r) => rows[r * 4] * p[0] + rows[r * 4 + 1] * p[1] + rows[r * 4 + 2] * p[2] + rows[r * 4 + 3]);

describe("things that move by themselves", () => {
  it("turns round its own axis and leaves the axis where it is", () => {
    const m: Mover = { name: "a", moves: [{ kind: "spin", at: [10, 5, -3], axis: [0, 1, 0], period: 8 }] };
    at(moverRows(m, 3.3), [10, 99, -3]).forEach((v, i) => expect(v).toBeCloseTo([10, 99, -3][i], 6));
    at(moverRows(m, 2), [11, 5, -3]).forEach((v, i) => expect(v).toBeCloseTo([10, 5, -4][i], 6));
    at(moverRows(m, 8), [11, 5, -3]).forEach((v, i) => expect(v).toBeCloseTo([11, 5, -3][i], 6));
  });
  it("swings no further than its angle, and does its moves in order", () => {
    const m: Mover = { name: "a", moves: [{ kind: "swing", at: [0, 0, 0], axis: [0, 0, 1], angle: 90, period: 4 }, { kind: "drift", by: [0, 2, 0], period: 4 }] };
    at(moverRows(m, 1), [1, 0, 0]).forEach((v, i) => expect(v).toBeCloseTo([0, 3, 0][i], 6));
    at(moverRows(m, 0), [1, 0, 0]).forEach((v, i) => expect(v).toBeCloseTo([1, 0, 0][i], 6));
  });
  it("fits the card's table, with the last frame behind this one", () => {
    expect(MOVERS.length).toBeLessThanOrEqual(MAX_MOVERS);
    expect(new Set(MOVERS.map((m) => m.name)).size).toBe(MOVERS.length);
    const table = new Float32Array(MAX_MOVERS * 24);
    const list: Mover[] = [{ name: "a", moves: [{ kind: "drift", by: [0, 1, 0], period: 4 }] }];
    fillMovers(table, 1, 0, list);
    expect(table[7]).toBeCloseTo(1, 6);
    expect(table[MAX_MOVERS * 12 + 7]).toBeCloseTo(0, 6);
  });
});
