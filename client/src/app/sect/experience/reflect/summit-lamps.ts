/** Only the highest two staircase lamps come within 5.35 m of the
 * stone. The two lights inside the pierced railing contribute weaker
 * indirect light. The same falloff reaches both exposed cliff batches. */
export const SUMMIT_LAMPS = /* glsl */ `
float stairLight(vec3 d, vec3 n) {
  float r2 = dot(d,d);
  float facing = max(0.,dot(n,d)*inversesqrt(.004+r2));
  float fade = 1.-smoothstep(2.28,5.35,sqrt(r2));
  float shade = 1.-smoothstep(.276,1.24,-d.y);
  return 2.9*(.2+.8*facing)*fade*shade/(.35+r2);
}

vec3 summitLamps(vec3 p, vec3 n) {
  if (p.y<313. || abs(p.x-26.)>17. || abs(p.z+1478.)>17.) return vec3(0.);
  float light = stairLight(vec3(30.284,319.999,-1469.291)-p,n);
  light += stairLight(vec3(37.323,318.425,-1470.408)-p,n);
  light += .21*stairLight(vec3(14.393,321.83,-1466.259)-p,n);
  light += .21*stairLight(vec3(35.161,321.83,-1489.544)-p,n);
  return vec3(1.,.341,.069)*light;
}
`;
