// Three 64 px views per plant in backdrop_trees.glb. Blender numbers
// the cells left to right from the bottom, glTF UVs start at the top.
// Move across the row boundary *before* reversing the row order.
const variants = {
  // first plant, count, former flat cell offset (comparison mode)
  pine: [88,24,321],
  tree: [56,26,420],
  shrub: [146,26,129],
  flower: [138,4,225],
  crown: [84,27,320],
} as const;

export function packedAtlasEnabled() {
  return typeof window === "undefined" || !/[?&]karstAtlas=0\b/.test(window.location.search);
}

export function backdropTile(kind: keyof typeof variants, sample: number, side: number, packed: boolean) {
  const [first,count,legacy] = variants[kind];
  const variant = Math.floor(count*sample);
  if (!packed) return legacy + 3*variant + side;
  const slot = 3*(first+variant) + (kind==="crown" ? 2 : side);
  return (20-Math.floor(slot/32))*32 + slot%32;
}
