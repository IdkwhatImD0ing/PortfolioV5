import { BufferAttribute, type BufferGeometry } from "three";

interface Cut {
  start: number;
  end: number;
  count: number;
}

// Several disjoint installations share one exported index stream. Keep
// the original coordinates meaningful across earlier, verified cuts.
const cuts = new WeakMap<BufferGeometry,Cut[]>();

export function currentSpan(g: BufferGeometry, count: number, first: number, last: number) {
  for (const cut of cuts.get(g) ?? []) {
    if (cut.count!==count || (first<cut.end && last>cut.start)) return;
    const removed = cut.end-cut.start;
    if (cut.end<=first) {
      first -= removed;
      last -= removed;
    }
    count -= removed;
  }
  if (g.index?.count===count) return {count,first,last};
}

export function cutJoinery(g: BufferGeometry, start: number, end: number) {
  const ix = g.index!.array;
  const record = cuts.get(g) ?? [];
  record.push({start,end,count:ix.length});
  cuts.set(g,record);
  if (start && end<ix.length) ix.copyWithin(start,end);
  const kept=start ? ix.subarray(0,ix.length-(end-start)) : ix.subarray(end);
  g.setIndex(new BufferAttribute(kept,1));
}
