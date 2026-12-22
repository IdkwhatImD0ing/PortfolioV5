/** In the two night-baked sets the long stair looks down through
 * the trees. Use the same closer handoff on crowns, trunks and cards.
 * A zero switch preserves the common range for side-by-side checks. */
export function woodedValley(id: string, search = "") {
  return (id === "abode" || id === "summit") && !/[?&]valley=0(?:&|$)/.test(search);
}

/** Fallout below the saddle, where the source light is blocked by
 * the mountain. Low boughs see cool skylight through a narrow opening.
 * Space is continuous across both sets and all crown batches. */
export const VALLEY_SHADE = /* glsl */ `
uniform float uVegValley;
vec3 valleyLight( vec3 p ) {
  float bank = 1.0 - smoothstep( 247.0, 282.0, p.y );
  float floorD = 1.0 - smoothstep( 217.0, 263.0, p.y );
  float nearRidge = smoothstep( 94.0, 177.0, -p.z - 1200.0 );
  float cover = uVegValley * bank * nearRidge;
  return mix( vec3( 1.0 ), vec3( 0.62, 0.75, 0.96 ) * ( 1.0 - 0.29 * floorD ), cover );
}
`;
