import { glslFloat as f } from "./glsl";

/**
 * The light at the root is baked, but the shape of a patch must survive
 * the transition from a handful of blades per pixel to the ground alone.
 * Read three scales of the existing RGBA ground noise. The worker reads
 * its CPU copy once per point. Only the ground does this in the shader.
 */
export function understoryEnabled(search = typeof window === "undefined" ? "" : window.location.search) {
  return !/[?&]understory=0\b/.test(search);
}

export type Bed = {
  x: number; y: number; z: number; radius: number;
  paths: ReturnType<typeof path>[];
};

/** Blender local X,Y metres to three.js X,Z. Each strip stores its
 * centre, direction, half length and half width in world metres. */
function layout(x: number, y: number, z: number, radius: number, right: number, forward: number) {
  const l = Math.hypot(right, forward);
  const c = forward/l, s = right/l;
  const strip = (x1: number, y1: number, x2: number, y2: number, w: number) => path(
    x + c*x1 + s*y1, z + s*x1 - c*y1,
    x + c*x2 + s*y2, z + s*x2 - c*y2, w,
  );
  return { x, y, z, radius, strip };
}

function path(x: number, z: number, tx: number, tz: number, width: number) {
  const dx = tx-x, dz = tz-z, l = Math.hypot(dx, dz);
  return { cx: (tx+x)*.5, cz: (tz+z)*.5, u: dx/l, v: dz/l, half: l*.5, across: width*.5 };
}

// world.py anchors and local paving runs from gate.py, mirror.py and
// abode.py. The gate terrace is flat at 39.60. The other two lawns dip
// beneath their paths, then overlap a second ground mesh at their rims.
const gate = layout(0, 39.60, 0, 55, 0, 1);
const mirror = layout(-95, 69.8, -185, 54, -95, 185);
const abode = layout(185, 249.8, -1335, 53, 120, 140);
const beds: Record<string, Bed> = {
  gate: { ...gate, paths: [
    gate.strip(0,-34,0,24,40), gate.strip(0,24,0,36,12), gate.strip(0,-46,0,-34,20),
  ] },
  mirror: { ...mirror, paths: [
    mirror.strip(-5,-50.5,-5,-43,7), mirror.strip(-5,-43,-5,-26,3),
    mirror.strip(-5,-29,10,-26,2.4), mirror.strip(10,-26,19.5,-11,2.4),
    mirror.strip(19.5,-11,18,6,2.4), mirror.strip(18,6,6.82,12.42,2.4),
    mirror.strip(18.5,0,30,5,2.4), mirror.strip(30,5,42.9,12.1,2.4),
    mirror.strip(41,13,47,13,6),
  ] },
  abode: { ...abode, paths: [
    abode.strip(-8,-51,-8,-45,8), abode.strip(-8,-45,-8,16,3.4),
    abode.strip(-46,0,-9.7,0,3), abode.strip(-50,0,-44,0,6),
  ] },
};

export function understoryBed(id: string): Bed | undefined {
  return Object.hasOwn(beds, id) ? beds[id] : undefined;
}

/** Signed distance to a paved margin. A short straight bevel on the
 * outside corners is plenty for the broken soil under the coping. */
export function vergeDistance(bed: Bed, x: number, z: number) {
  let distance = 10;
  for (const { cx, cz, u, v, half, across } of bed.paths) {
    const a = x-cx, b = z-cz;
    const along = Math.abs(a*u+b*v)-half, cross = Math.abs(b*u-a*v)-across;
    distance = Math.min(distance, Math.max(along, cross, .7071*(along+cross)));
  }
  return distance;
}

// A large elongated bed, secondary species patches, then small tussocks.
// The R and G channels of the last sample reach the scale of loose grit.
export const BED_FIELDS = [
  [.0181, -.0061, .0088, .0141],
  [.042, .043, -.032, .052],
  [.134, -.091, .084, .151],
] as const;

function bounds(bed: Bed) {
  const check = bed.paths.map(({cx,cz,u,v,half,across}) =>
    `  d = min(d, vergeStrip(p.xz-vec2(${f(cx)},${f(cz)}),vec2(${f(u)},${f(v)}),vec2(${f(half)},${f(across)})));`,
  ).join("\n");
  return `if (abs(p.y-${f(bed.y)})<.58 && distance(p.xz,vec2(${f(bed.x)},${f(bed.z)}))<${f(bed.radius)}) {
${check}
  }`;
}

export function understoryGroundGlsl() {
  return /* glsl */ `
float vergeStrip(vec2 p, vec2 dir, vec2 extent) {
  vec2 q = abs(vec2(dot(p,dir),dot(p,vec2(-dir.y,dir.x)))) - extent;
  return max(max(q.x,q.y),.7071*(q.x+q.y));
}
vec3 understorySoil(vec3 col, vec3 p, float dist) {
  vec2 dx = dFdx(p.xz), dy = dFdy(p.xz);
  if (dist>=245. || uSectGroundLayers<=0.) return col;
  float d = 10.;
  ${Object.values(beds).map(bounds).join(" else ")} else return col;

  ${BED_FIELDS.map((matrix, i) => `const mat2 m${i} = mat2(${matrix.map(f).join(",")});
  vec4 n${i} = textureGrad(tSectGroundNoise, m${i}*p.xz, m${i}*dx, m${i}*dy);`).join("\n  ")}
  // The maintenance strip narrows where roots reach the footing. The
  // strip and growth masks also select the instance species in the worker.
  float edge = 1.-smoothstep(.05, .43+.87*n1.a+.36*n2.a, d);
  float dryness = dot(vec3(n0.b,n1.b,n2.b),vec3(.33,.32,.35));
  float rise = dot(vec3(n0.a,n1.a,n2.a),vec3(.28,.34,.38));
  float crumbs = dot(vec4(n1.rg,n2.rg)-.5,vec4(.18,.13,.16,.11));
  float openSoil = smoothstep(.62,.84,dryness+.36*edge+crumbs);
  float l = dot(col,vec3(.2126,.7152,.0722));
  vec3 moss = mix(col, l*vec3(.72,1.15,.35), .15+.38*rise);
  vec3 grass = mix(moss,l*vec3(1.38,1.06,.38), .56*smoothstep(.43,.84,dryness));
  // Cool grey earth in the drip line, ochre needles collecting on top.
  vec3 humus = mix(vec3(.77,.65,.45),vec3(1.51,1.09,.58),n0.a*.54+n2.b*.46);
  float grit = smoothstep(.61,.88,n1.r*.62+n2.g*.38);
  humus = mix(humus,vec3(1.58,1.42,1.26),grit);
  float contact = .71+.29*smoothstep(.0,.52,d);
  vec3 cover = mix(grass,humus*l,openSoil);
  cover *= contact * (1.03 + .22*(n1.a-.5) + .46*(n2.a-.5) + .62*(n2.r-.5) + .50*(n2.g-.5));
  return mix(col, cover, (1.-smoothstep(176.,245.,dist))*uSectGroundLayers);
}
`;
}
