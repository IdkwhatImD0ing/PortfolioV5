/** Positions along the winding stair undercroft, measured against the
 * original soffits. Each brace starts at a ledge on the battered shaft and
 * carries a crossbeam up to the deck. Leave a free side on the smaller
 * spans and at the turn where the two stairways meet. */
export type Support = [
  depth: number,
  left: number, leftSeat: number,
  right: number, rightSeat: number,
];

const library: Support[] = [
  [6.58, 6.52,2.21, 6.63,4.81],
  [8.41, 7.28,2.20, 5.96,3.97],
  [6.58, 6.62,2.18, 0,0],
  [7.56, 0,0, 6.31,3.23],
  [6.28, 6.22,2.13, 0,0],
  [9.31, 7.26,2.18, 6.85,2.31],
  [7.51, 0,0, 6.48,2.39],
  [6.22, 0,0, 5.71,4.35],
  [0, 0,0, 0,0],
  [10.66, 7.18,2.21, 6.39,2.33],
  [7.55, 6.38,2.22, 6.97,3.19],
];
const scroll: Support[] = [
  [6.44, 5.88,2.21, 6.32,2.31],
  [9.56, 0,0, 6.16,2.69],
  [7.18, 6.21,2.21, 5.99,4.89],
  [7.18, 5.73,2.21, 6.22,2.31],
  [9.56, 0,0, 6.81,4.04],
  [6.44, 0,0, 6.17,2.28],
];
const abode: Support[] = [
  [6.33, 0,0, 4.96,5.59],
  [7.68, 0,0, 5.68,6.53],
  [6.33, 0,0, 6.01,6.62],
  [7.68, 0,0, 5.32,6.17],
  [9.87, 0,0, 0,0],
  [6.32, 0,0, 5.76,5.86],
  [7.68, 0,0, 6.01,6.61],
  [6.33, 0,0, 5.75,6.30],
  [7.68, 0,0, 5.32,5.51],
  [6.33, 0,0, 4.77,5.02],
  [9.87, 0,0, 6.21,6.04],
  [7.68, 0,0, 4.83,5.16],
];

export function braces(id: string): readonly Support[] | undefined {
  return id === "library" ? library : id === "scroll" ? scroll : id === "abode" ? abode : undefined;
}
