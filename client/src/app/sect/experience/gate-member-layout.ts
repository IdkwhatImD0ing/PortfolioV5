// Order of the surfaces in the fitted gate export. Corner and collar
// records include a separate lighting measurement for each placement.
export const GATE_MEMBERS = {
  revision: "c5c7f12a689b",
  width: 512,
  bay: 61804,
  foot: 2044,
  neck: 1460,
  shafts: 6,
  brackets: 47446,
  corner: 2492,
  turns: 20,
  screen: 6224,
  lotus: 2942,
  landscape: 17738,
} as const;

const g = GATE_MEMBERS;
const neck = g.bay + g.shafts * g.foot;
const brackets = neck + g.shafts * g.neck;
const corner = brackets + g.brackets;
const screen = corner + g.turns * g.corner;
const lotus = screen + 2 * g.screen;
const landscape = lotus + 2 * g.lotus;
export const GATE_OFFSETS = { foot: g.bay, neck, brackets, corner, screen, lotus, landscape } as const;
export const GATE_SITES = landscape + g.landscape;
export const GATE_ROWS = Math.ceil(GATE_SITES / g.width);
