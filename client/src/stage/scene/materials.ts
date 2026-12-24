import type { MaterialDef } from "./types";

/**
 * Every surface in the sect. A vertex names its material by its place in this list, so add at the end and
 * never reorder. `base`, `worn` and `top` name texture layers made by scripts/stage/textures.py.
 */
export const MATERIALS: MaterialDef[] = [
  { name: "cliff", base: "granite_wall", projected: true, crisp: true, scale: 0.185, bump: 1.6, worn: "granite_fresh", wornScale: 0.5, wornAmount: 0.75, top: "turf", topScale: 0.45, topAmount: 0.95, rough: 0.05, wet: 0.25 },
  { name: "boulder", base: "granite_lichen", projected: true, crisp: true, scale: 0.25, bump: 1.4, worn: "granite_fresh", wornScale: 0.5, wornAmount: 0.6, top: "moss", topScale: 0.6, topAmount: 0.8, wet: 0.4 },
  { name: "ashlar", base: "ashlar", projected: true, scale: 0.4, bump: 1.1, worn: "granite_fresh", wornScale: 0.6, wornAmount: 0.8, top: "moss", topScale: 0.7, topAmount: 0.45, wet: 1 },
  { name: "paving", base: "paving", projected: true, scale: 0.36, bump: 0.9, worn: "granite_fresh", wornScale: 0.6, wornAmount: 0.4, top: "moss", topScale: 0.8, topAmount: 0.12, wet: 1, pools: true },
  { name: "step", base: "step_stone", projected: true, scale: 0.42, bump: 1.0, worn: "granite_fresh", wornScale: 0.6, wornAmount: 1.0, top: "moss", topScale: 0.8, topAmount: 0.3, wet: 1 },
  { name: "carved", base: "step_stone", projected: true, scale: 0.7, bump: 0.7, tint: [1.08, 1.06, 1.0], worn: "granite_fresh", wornScale: 0.9, wornAmount: 0.9, top: "granite_lichen", topScale: 0.8, topAmount: 0.6, wet: 0.9 },
  { name: "timber_red", base: "lacquer_red", scale: 1, bump: 0.8, worn: "wood_grey", wornScale: 0.8, wornAmount: 0.9, wet: 0.3 },
  { name: "timber_dark", base: "wood_dark", scale: 1, bump: 1, worn: "wood_grey", wornScale: 0.8, wornAmount: 0.8, wet: 0.4 },
  { name: "timber_paint", base: "paint_teal", projected: true, scale: 0.9, bump: 0.8, worn: "wood_grey", wornScale: 0.9, wornAmount: 0.9, wet: 0.2 },
  { name: "tile_glaze", base: "tile_glaze", projected: true, scale: 1.2, bump: 0.5, worn: "tile_clay", wornScale: 1, wornAmount: 0.7, top: "moss", topScale: 0.8, topAmount: 0.42, wet: 0.6 },
  { name: "tile_grey", base: "tile_clay", projected: true, scale: 1.1, bump: 0.8, top: "moss", topScale: 0.8, topAmount: 0.5, wet: 0.8 },
  { name: "gilt", base: "gilt", projected: true, scale: 1.4, bump: 0.4, metal: 1, worn: "wood_dark", wornScale: 1, wornAmount: 0.5, wet: 0 },
  { name: "bronze", base: "bronze", projected: true, scale: 0.9, bump: 0.6, metal: 0.85, worn: "bronze_bright", wornScale: 1, wornAmount: 0.6, wet: 0.2 },
  { name: "iron", base: "iron", projected: true, scale: 1, bump: 0.7, metal: 0.8, wet: 0.3 },
  { name: "plaster_red", base: "plaster_red", projected: true, scale: 0.35, bump: 0.8, worn: "ashlar", wornScale: 0.4, wornAmount: 0.5, wet: 0.8 },
  { name: "plaster_white", base: "plaster_white", projected: true, scale: 0.35, bump: 0.8, wet: 0.8 },
  { name: "cloth_red", base: "cloth", scale: 6, tint: [0.42, 0.045, 0.035], through: 0.5, wet: 0.2 },
  { name: "cloth_dark", base: "cloth", scale: 6, tint: [0.05, 0.12, 0.13], through: 0.4, wet: 0.2 },
  { name: "rope", base: "rope", scale: 1, wet: 0.3 },
  { name: "paper_lit", base: "cloth", scale: 3, tint: [1.0, 0.42, 0.14], glow: 0.42, wet: 0 },
  { name: "ember", base: null, tint: [1.0, 0.36, 0.08], glow: 0.62, wet: 0 },
  { name: "soil", base: "forest_floor", projected: true, scale: 0.4, bump: 1.1, top: "turf", topScale: 0.5, topAmount: 0.8, wet: 0.6 },
  { name: "turf", base: "turf", projected: true, scale: 0.4, bump: 1.1, wet: 0.4 },
  { name: "gravel", base: "gravel", projected: true, scale: 0.45, bump: 1.1, wet: 0.8 },
  { name: "bark_pine", base: "bark_pine", scale: 1, bump: 1.3, top: "moss", topScale: 1, topAmount: 0.3, wet: 0.5 },
  { name: "bark_old", base: "bark_old", scale: 1, bump: 1.3, top: "moss", topScale: 1, topAmount: 0.4, wet: 0.5 },
  // Matt: with the low sun behind them, shine on the tips of needles and blades reads as snow and flickers.
  { name: "needles", set: "leaf", base: "needles", rough: 0.27, through: 0.55 },
  { name: "leaves", set: "leaf", base: "leaves", rough: 0.15, through: 0.75 },
  { name: "blossom", set: "leaf", base: "blossom", through: 0.7 },
  { name: "fern", set: "leaf", base: "fern", rough: 0.27, through: 0.75 },
  { name: "shrub", set: "leaf", base: "shrub", rough: 0.20, through: 0.7 },
  { name: "grass", set: "leaf", base: "grass", rough: 0.33, through: 0.7 },
  { name: "mirror_bronze", base: null, tint: [0.86, 0.66, 0.42], rough: -0.44, metal: 1, wet: 0 },
  { name: "jade_glow", base: null, tint: [0.35, 1.0, 0.8], glow: 0.4, wet: 0 },
  { name: "lacquer_black", base: "lacquer_black", projected: true, scale: 0.8, bump: 0.5, worn: "wood_dark", wornScale: 1, wornAmount: 0.6, wet: 0.2 },
  { name: "ivy", set: "leaf", base: "ivy", through: 0.6 },
  { name: "water", base: null, tint: [0.012, 0.02, 0.016], water: true },
  // Forged blades of the two sword monuments: growth paints rust on them, no layer of its own.
  { name: "steel", base: "iron", projected: true, scale: 0.8, bump: 0.6, tint: [2.1, 3.1, 4.0], rough: -0.22, metal: 0.92, top: null, topTint: [0.075, 0.029, 0.014], topAmount: 0.95, wet: 0.25 },
  { name: "cloth_gold", base: "cloth", scale: 6, tint: [0.5, 0.31, 0.1], through: 0.4, wet: 0.2 },
  // Gold leaf on wood: matt enough to be read in the shade, where polished gilt only mirrors the dark.
  { name: "gold_leaf", base: "gilt", projected: true, scale: 1.4, bump: 0.3, metal: 0.45, rough: 0.08, tint: [1.35, 1.2, 0.95], worn: "wood_dark", wornScale: 1, wornAmount: 0.35, wet: 0 },
  { name: "cliff_far", base: "granite_wall", projected: true, scale: 0.04, bump: 1.3, top: "turf", topScale: 0.12, topAmount: 0.95, rough: 0.05, wet: 0.2 },
  // For the nine later stops.
  { name: "marble", base: "marble", projected: true, scale: 0.4, bump: 0.9, worn: "marble", wornTint: [1.14, 1.14, 1.13], wornScale: 0.9, wornAmount: 0.7, top: "moss", topScale: 0.8, topAmount: 0.3, wet: 0.9 },
  { name: "jade", base: "jade", projected: true, scale: 0.714, bump: 0.25, tint: [1.3, 1.4, 1.15], worn: "jade", wornTint: [1.5, 1.45, 1.35], wornScale: 1.3, wornAmount: 0.5, through: 1, wet: 0.3 },
  { name: "bamboo", base: "bamboo", scale: 1.43, bump: 0.8, worn: "wood_grey", wornScale: 0.9, wornAmount: 0.35, through: 0.15, wet: 0.3 },
  { name: "verdigris", base: "verdigris", projected: true, scale: 0.8, bump: 0.9, metal: 0.45, worn: "bronze_bright", wornScale: 1, wornAmount: 0.6, wet: 0.3 },
  { name: "basalt", base: "basalt", projected: true, scale: 0.278, bump: 1.3, worn: "basalt", wornTint: [1.5, 1.32, 1.2], wornScale: 0.6, wornAmount: 0.6, wet: 0.3 },
  // The glacier's ice, cloudy veins read large. All its blue and white is on its corners (scripts/stage/isles/body.c);
  // the glacier's own picture has level bands, which knit the icicles across.
  { name: "ice", base: "marble", projected: true, scale: 0.06, bump: 0.6, tint: [0.55, 0.85, 1.12], rough: -0.12, through: 0.7, wet: 0 },
  { name: "molten", base: null, tint: [1.0, 0.3, 0.05], glow: 1, wet: 0 },
  { name: "old_paper", base: "old_paper", scale: 1.667, bump: 0.8, through: 0.45, wet: 0.1 },
  { name: "cloth_white", base: "cloth", scale: 6, tint: [0.62, 0.6, 0.56], through: 0.5, wet: 0.2 },
  { name: "cloth_blue", base: "cloth", scale: 6, tint: [0.045, 0.085, 0.2], through: 0.45, wet: 0.2 },
  { name: "carved_red", base: "step_stone", projected: true, scale: 0.7, bump: 0.7, tint: [0.62, 0.07, 0.05], worn: "granite_fresh", wornScale: 0.9, wornAmount: 0.8, wet: 0.9 },
  // Cut letters and lines that carry light of their own. The page makes the light breathe and run (materials marked runs).
  { name: "glyph_gold", base: null, tint: [1.0, 0.66, 0.24], glow: 0.5, wet: 0 },
  { name: "glyph_jade", base: null, tint: [0.25, 1.0, 0.72], glow: 0.5, wet: 0 },
  { name: "glyph_cyan", base: null, tint: [0.25, 0.85, 1.0], glow: 0.5, wet: 0 },
  { name: "glyph_blue", base: null, tint: [0.22, 0.42, 1.0], glow: 0.5, wet: 0 },
  { name: "glyph_violet", base: null, tint: [0.62, 0.32, 1.0], glow: 0.5, wet: 0 },
  { name: "glyph_crimson", base: null, tint: [1.0, 0.16, 0.12], glow: 0.5, wet: 0 },
  { name: "glyph_amber", base: null, tint: [1.0, 0.5, 0.12], glow: 0.5, wet: 0 },
  // Jade that swings: its picture has to move with it, so it lies on its own uv and not on the world.
  { name: "jade_slip", base: "jade", scale: 0.55, bump: 0.35, tint: [1.4, 1.3, 1.3], rough: -0.12, through: 1, glow: 0.21, wet: 0.1 },
  // The Ice-Fire Island, painted whole: two pictures that lie on it once (scene/island.ts), the burning half and the ice.
  { name: "island_left", base: "island_left", scale: 1, bump: 1, through: 0.5, wet: 0 },
  { name: "island_right", base: "island_right", scale: 1, bump: 1, through: 0.25, wet: 0 },
  // What `cliff` becomes on the mountains of the nine later stops (their vertices say so, see wgsl/surface.ts): stone
  // broken by joints, that stays sharp from seven to forty metres.
  { name: "crag", base: "crag_wall", projected: true, crisp: true, scale: 0.156, bump: 1.5, worn: "granite_fresh", wornScale: 0.5, wornAmount: 0.7, top: "turf", topTint: [0.78, 1.06, 0.55], topScale: 0.45, topAmount: 1.3, rough: 0.05, wet: 0.25 },
];
export const materialId = (name: string) => {
  const i = MATERIALS.findIndex((m) => m.name === name);
  if (i < 0) throw new Error(`no material called ${name}`);
  return i;
};
