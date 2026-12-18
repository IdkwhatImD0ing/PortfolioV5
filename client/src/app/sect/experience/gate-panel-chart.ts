import { BufferAttribute, type BufferGeometry } from "three";

export const GATE_PANEL_WIDTH = 1536;
export const GATE_PANEL_HEIGHT = 768;

// Horizontal slots [left, width] mirrored across the five bays.
// Each front and lower surface of the centre beam spans a full row.
// Four wings share a row. All five back faces fit together in one row.
// Eight empty pixels between charts allow three pixels of dilation each.
const slots = [
  { axis: 0,        span: 13.0682, base: 55.36, front: [4, 1528],   back: [420, 696] },
  { axis: 8.95517,  span: 4.16214, base: 51.52, front: [348, 416], back: [188, 224] },
  { axis: 13.05212, span: 3.35176, base: 48.88, front: [4, 336],   back: [4, 176] },
] as const;

// [top, height] for the lower front, underside, upper front and the backs.
const main = [[4, 96], [108, 128], [244, 112]] as const;
const wing = [[364, 80], [452, 104], [564, 88]] as const;
const rear = [[660, 40], [708, 56]] as const;
const columns = 9, points = columns * 6;

/**
 * Secondary UVs for the 25 painted panels of the High gate. The artwork
 * folds across x = 0 and repeats on both sides of the avenue. Each point
 * in the light map instead has one physical location. Coordinates address
 * pixel centres from the top left. (0, 0) marks the rest of the woodwork.
 */
export function gatePanelChart(bay: BufferGeometry): BufferAttribute {
  const { position: p, normal: n, bay: paint } = bay.attributes;
  // Extra cuts on horizontal rails append to the original High vertex bank.
  if (!p || p.count < 49864 || p.count > 65535 ||
      n?.count !== p.count || paint?.count !== p.count || paint.itemSize !== 4) {
    throw new Error("Expected the High gate joinery for the light chart");
  }
  const uv = new Uint16Array(p.count * 2);
  let occupied = 0;
  for (let i = 0; i < p.count; i++) {
    if (paint.getZ(i) !== 4) continue;
    const end = i + points - 1;
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const span = p.getX(end) - x, axis = x + .5 * span;
    const middle = Math.abs(axis) < 1, outside = Math.abs(axis) > 11;
    const back = n.getZ(i) === -1, under = n.getY(i) === -1;
    const rise = under ? z - p.getZ(end) : y - p.getY(end);
    const upper = !under && rise > 1;
    const station = middle ? 0 : outside ? 2 : 1;
    const slot = slots[station];
    const face = under ? 2 : (upper ? 3 : 0) + Number(back);
    // Five distinct faces per bay. A repeated bit means two groups
    // would write to the same rectangle when baked.
    const mask = 1 << ((2 + Math.sign(axis) * station) * 5 + face);
    const top = slot.base + (under ? -.008 : upper ? (middle ? 4.56 : 3.6) : .84);
    const depth = 12 + (back ? -1 : 1) * (upper ? .578968 : .5366);
    if ((occupied & mask) || end >= p.count ||
        Math.abs(Math.abs(axis) - slot.axis) > .001 || Math.abs(span - slot.span) > .001 ||
        Math.abs(y - top) > .001 || Math.abs(z - depth) > .001 ||
        Math.abs(rise - (under ? 1.0732 : upper ? 1.08 : .84)) > .001) {
      throw new Error("Check the painted gate panel placement");
    }
    occupied |= mask;
    const [left, width] = back ? slot.back : slot.front;
    const [row, height] = back ? rear[Number(upper)] : (middle ? main : wing)[under ? 1 : upper ? 2 : 0];
    const col = axis > 1 ? GATE_PANEL_WIDTH - left - width : left;
    for (let j = i; j <= end; j++) {
      const u = (p.getX(j) - x) / span;
      const v = (under ? z - p.getZ(j) : y - p.getY(j)) / rise;
      if (paint.getZ(j) !== 4 || !(u >= 0 && u <= 1 && v >= 0 && v <= 1) ||
          (under ? p.getY(j) !== y || n.getY(j) !== -1 : p.getZ(j) !== z || n.getZ(j) !== (back ? -1 : 1))) {
        throw new Error("Check the painted gate panel grid");
      }
      uv[2*j] = Math.round((col + .5 + u * (width - 1)) * 65535 / GATE_PANEL_WIDTH);
      uv[2*j+1] = Math.round((row + .5 + v * (height - 1)) * 65535 / GATE_PANEL_HEIGHT);
    }
    i = end;
  }
  if (occupied !== (1 << 25) - 1) throw new Error("Missing painted gate panels");
  const pairs = bay.userData.gateSamples;
  if (pairs instanceof Uint16Array) {
    // The display-only vertices have two exact addresses instead of a
    // panel chart. Their first paint component is the mixing fraction.
    uv.set(pairs, uv.length - pairs.length);
  }
  return new BufferAttribute(uv, 2, true);
}
