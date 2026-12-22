/** The granite walk crosses the water in the garden's own frame.
 * Its corners land on clipped stone piers, one long axis along each
 * mitre. Dimensions below are half spans at the waterline in metres. */
export const WALK_C = .889566;
export const WALK_S = .456807;

export interface WalkPier {
  u: number;
  v: number;
  c: number;
  s: number;
  length: number;
  depth: number;
  clip: number;
  span: number;
}

function pier(u: number, v: number, end: boolean): WalkPier {
  const c = end ? Math.cos(Math.PI/8) : 1;
  return {
    u, v, c, s: end ? Math.sin(Math.PI/8) : 0,
    length: end ? 1.22 : 1.54,
    depth: end ? .80 : .91,
    clip: end ? .29 : .38,
    span: 1.1 / (end ? c : Math.SQRT1_2),
  };
}

export const WALK_PIERS: readonly WalkPier[] = [
  pier(-5,-21,true), pier(-9,-17,false),
  pier(-5,-13,false), pier(-9,-9,true),
];

export function walkPoint(u: number, v: number): [number, number] {
  return [-95+WALK_C*u-WALK_S*v,-185-WALK_S*u-WALK_C*v];
}

/** Distance to the submerged face. Outside a sharp corner the nearest
 * plane is a close approximation. The zero contour is exact. */
export function walkClearance(u: number, v: number) {
  let distance = 40;
  for (const p of WALK_PIERS) {
    const a = Math.abs((u-p.u)*p.c+(v-p.v)*p.s)-p.length;
    const b = Math.abs((v-p.v)*p.c-(u-p.u)*p.s)-p.depth;
    distance = Math.min(distance,Math.max(a,b,(a+b+p.clip)*Math.SQRT1_2));
  }
  return distance;
}
