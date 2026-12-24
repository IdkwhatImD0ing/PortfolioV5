import { MAX_GRIDS, PROBE_LOOKUP } from "../bake/volume";
import { FADED, GEO_STRUCTS, POSED } from "../geo/layout";
import { materialId, MATERIALS } from "../scene/materials";
import { FORGE_FIRE, RUNS, WETTING } from "../scene/fx";
import { ISLAND_MID, islandPlanes } from "../scene/island";
import { HUNG } from "./cloth";
import { COMMON } from "./common";
import { FORMATION_CLOCK } from "./fx";
import { DIP, DRIPS, GROUND, HERO, KOI_UP, RING_S, RINGS, STIR_S, STIRS, WATER_EVENTS } from "./water-events";
import { SHIVER, SURFACE_ANSWERS } from "./answers";
import { breathWgsl } from "./breath";
import { TOUCH_FIELDS, touchWgsl } from "./touch";
import { WIND } from "./wind";
import { WHEEL_CLOCK } from "./qi";

/**
 * The one surface shader. Every solid thing in the sect is drawn by it, so a new stop adds rows to the
 * material table and never a new program: nothing is left to compile once the visitor has entered.
 */
export const MATERIAL_BYTES = 96;
export const MATERIAL_STRUCT = /* wgsl */ `
struct Material {
  /** Tint of the base layer; w lifts or lowers its roughness. */
  tint: vec4f,
  /** Colour of what shows where edges are worn; w is how readily it shows. */
  wornTint: vec4f,
  /** Colour of what grows or settles on top; w is how readily. */
  topTint: vec4f,
  /** Texture layers: base, worn, top. 255 is a plain colour. */
  base: u32, worn: u32, top: u32,
  /** bit 0-1: 0 own uv, 1 world-projected; bit 2: scan atlas set; bit 3: puddles gather here; bit 4: still water */
  mode: u32,
  /** Texture repeats per metre (projected) or per uv unit. */
  scale: f32, wornScale: f32, topScale: f32, bump: f32,
  metal: f32, glow: f32, through: f32, wet: f32,
}
`;

export const GEO_BINDINGS = /* wgsl */ `
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read> meshes: array<Mesh>;
@group(0) @binding(2) var<storage, read> instances: array<Instance>;
@group(0) @binding(3) var<storage, read> clusters: array<Cluster>;
@group(0) @binding(4) var<storage, read> vertices: array<Vertex>;
@group(0) @binding(5) var<storage, read> light: array<vec2u>;
@group(0) @binding(6) var<storage, read> visible: array<Visible>;
@group(0) @binding(7) var<uniform> air: Air;
@group(0) @binding(11) var<uniform> movers: Movers;
/** The points of all cloth (wgsl/cloth.ts), for the vertex stage alone. */
@group(0) @binding(12) var<storage, read> cloths: array<vec4f>;
/** The pointer's breath (wgsl/breath.ts): how far it bends what is rooted, now and a picture ago. */
@group(0) @binding(13) var breathNow: texture_2d<f32>;
@group(0) @binding(14) var breathBefore: texture_2d<f32>;
@group(0) @binding(15) var breathSmooth: sampler;
${POSED}
${FADED}
`;

/** What the vertex stage needs of the weather and the light. Written once a frame. */
export const AIR_STRUCT = /* wgsl */ `
struct Air {
  wind: vec4f,          // direction xz, strength, time
  before: vec4f,        // the same for the last frame
  skyLight: vec4f,      // multiplies the baked skylight; w = frame number
  sunBounce: vec4f,     // multiplies the baked bounce of the sun; w = the forge's qi wheel's own clock
  probeMin: array<vec4f, ${MAX_GRIDS}>,    // the probe grids (bake/volume.ts)
  probeScale: array<vec4f, ${MAX_GRIDS}>,
  probeDim: array<vec4f, ${MAX_GRIDS}>,
  wet: vec4f,           // overall wetness, puddle level, height below which cloud soaks the stone, spare
  touch: vec4f,         // where the pond was touched (x, z), when, how hard
  water: vec4f,         // x: things may ring the water (not with reduced motion), y: how many stirs, z: how many rings
  stirs: array<vec4f, ${STIRS}>,  // where a finger went through the water (x, z), when, how hard
  rings: array<vec4f, ${RINGS}>,  // what touched it: x, z, seconds since, kind of event
  // where the pointer has been and what was tapped (wgsl/touch.ts)
${Object.entries(TOUCH_FIELDS).map(([k, t]) => `  ${k}: ${t},`).join("\n")}
}
`;

export const VERTEX_STAGE = /* wgsl */ `
struct Found { pos: vec3f, was: vec3f, normal: vec3f, mesh: Mesh, v: Vertex, inst: Instance, light: vec2u, fade: u32 }
${WIND}
${touchWgsl("air")}
${breathWgsl("air")}
/** The visitor's wind on something rooted at p, metres a second. late: how far behind the others this one swings, radians. */
fn swingAt(p: vec3f, t: f32, late: f32, before: bool) -> vec3f {
  var v = vec3f(0.0);
  if (air.touched.x > 0.0) {
    var s = vec4f(0.0); let on = mapOn(p, before);
    if (before) { s = textureSampleLevel(breathBefore, breathSmooth, on.xy, 0.0); } else { s = textureSampleLevel(breathNow, breathSmooth, on.xy, 0.0); }
    v = handWay(s.xy * cos(late) + s.zw * sin(late)) * on.z;
  }
  if (air.touched.y > 0.0) { v += waveSwing(p, t, late); }
  return v;
}
fn mapOn(p: vec3f, before: bool) -> vec3f { if (before) { return handOn(p, air.handBefore); } return handOn(p, air.handMap); }
/** How far the visitor's wind has turned a plant about its foot just now, radians, and which way it leans. */
var<private> swung: vec3f = vec3f(0.0);
/** Layered sway: the whole crown leans, boughs swing, needles shiver. Same in every pass, so shadows follow. \`foot\`: where it is rooted; plant: it is one. */
fn sway(p: vec3f, bend: f32, phase: f32, height: f32, foot: vec3f, plant: bool, wind: vec4f, before: bool) -> vec3f {
  let t = wind.w;
  // The same gust that lifts the flags, a little under half as strong where it only stirs.
  let gust = 0.62 * gustAt(p.xz, t, windWay(wind));
  let k = wind.z * gust * bend;
  let lean = sin(t * 0.9 + phase) * 0.5 + 0.8;
  let bough = vec3f(sin(t * 1.7 + phase * 3.1 + p.y * 0.7), sin(t * 2.3 + p.x * 0.9 + p.z * 0.8) * 0.6, cos(t * 1.9 + phase * 2.3 + p.y * 0.6));
  // Slow enough across space that a whole spray moves as one: a leaf whose corners go different ways only trembles.
  let shiver = vec3f(sin(t * 5.1 + p.x * 2.6), sin(t * 4.3 + p.z * 3.1), sin(t * 5.7 + p.y * 2.2)) * 0.12;
  // Light things flutter: the orders on the mission hall's notice wall and the tassels of the jade slips. They are told by
  // their place and their lever: every order is built 7 m over its origin (mission/slips.py), a tassel hangs under its own.
  let wall = p.xz - vec2f(-131.0, -601.8); let slips = p.xz - vec2f(-136.0, -1075.0);
  let paper = step(dot(wall, wall), 676.0) * step(4.5, height) * step(height, 9.5);
  let silk = step(dot(slips, slips), 256.0) * step(height, 0.01);
  var light = vec3f(0.0);
  if (paper + silk > 0.0) {
    // Gusts run along the wall, lift the loose ends off it and let them beat, each at its own pace.
    let run = smoothstep(-0.3, 0.9, sin(t * 1.25 - dot(p.xz, vec2f(0.773, -0.635)) * 0.42 + 1.3 * sin(t * 0.31)));
    let beat = 0.6 * sin(t * mix(8.0, 11.0, fract(phase * 3.7)) + phase * 7.0) + 0.4 * sin(t * 14.3 + phase * 13.0);
    let off = vec3f(0.635, 0.3, 0.773) * (0.02 + 0.11 * run + 0.06 * run * beat + 0.012 * beat) + vec3f(0.773, 0.0, -0.635) * 0.035 * run * sin(t * 7.1 + phase * 5.0);
    let swing = vec3f(wind.x, 0.1, wind.y) * (0.16 * sin(t * 1.9 + phase) + 0.05 * run * sin(t * 6.3 + p.y * 1.5 + phase * 3.0));
    light = (off * paper + swing * silk) * wind.z * 1.67 * bend;
  }
  var made = vec3f(0.0);
  if (air.touched.x + air.touched.y > 0.0) {
    if (plant && paper + silk == 0.0) {
      // The visitor's own wind turns it about its foot, and it swings back: a bough's pad of needles nods about the bough, a tuft
      // leans over, a tall tree gives most at its top. Turned and not pushed, or a crown would be drawn out like dough. So the
      // whole of a small thing asks at its foot.
      let d = p - foot; let long = length(d);
      let v = swingAt(foot + d * (1.0 - exp(-long * long / 9.0)), t, 0.5 * (fract(phase * 5.3) - 0.5), before);
      // Far off it gives more, or nobody would see that it answers.
      let hard = length(v); let way = v / max(hard, 1e-3);
      let turn = 0.8 * (1.0 - exp(-hard * 0.12)) * mix(0.8, 1.8, smoothstep(12.0, 110.0, distance(p, view.lodEye.xyz)));
      swung = way * turn;
      let lean = way * abs(d.y) - vec3f(0.0, dot(d, way) * exp(-long * long / 7.0), 0.0);
      made = lean * turn * smoothstep(0.0, 0.25, bend) / (1.0 + long / 3.5) + v * 0.03 * bend;
    } else {
      // Paper beats rather than swings; the bell's blow it takes in a way of its own.
      made = touchWindBut(p, t, select(0.0, TAP_BELL, paper > 0.0)) * vec3f(1.0, 0.35, 1.0) * bend * mix(0.055 * min(0.35 + 0.22 * height, 1.6), 0.016 * (1.0 + 0.8 * sin(t * 17.0 + phase * 11.0)), paper);
    }
  }
  if (paper > 0.0 && air.touched.y > 0.0) {
    // The bell's blow goes along the notice wall: every order lifts off it, beats, and lies down again.
    for (var i = 0; i < i32(air.touched.y); i++) {
      let since = t - air.taps[i].w - distance(p, air.taps[i].xyz) / TAP_WAVE[u32(TAP_BELL)].x;
      if (air.tapKind[i] != TAP_BELL || since <= 0.0) { continue; }
      let blow = smoothstep(0.0, 0.10, since) * exp(-since * 0.85) * (1.0 - smoothstep(4.0, 5.2, since)) * bend;
      made += (vec3f(0.635, 0.55, 0.773) * (0.42 + 0.32 * sin(since * mix(15.0, 21.0, fract(phase * 3.7)) + phase * 7.0)) + vec3f(0.773, 0.0, -0.635) * 0.22 * sin(since * 11.3 + phase * 5.0)) * blow;
    }
  }
  return vec3f(wind.x, 0.0, wind.y) * lean * k * 0.10 * mix(height, 0.35 * height, paper) + (bough + shiver) * k * 0.05 + light + made;
}
${SHIVER}${HUNG}
fn fetch(vi: u32) -> Found {
  let job = visible[vi >> 7u];
  let rest = instances[job.instance & 0xffffffu];
  let inst = posed(rest);
  let mesh = meshes[inst.mesh];
  let at = clusters[job.cluster].firstVertex + (vi & 127u);
  var v = vertices[at];
  let local = unpackPos(mesh, v);
  var pos = place(inst, local);
  var was = pos;
  if (rest.mover > 0.5) { was = place(posedBefore(rest), local); }
  var normal = normalize(turn(inst, unpackNormal(v)));
  if ((mesh.flags & 16u) != 0u) {
    if ((v.masks >> 24u) != 0u) {
      // The mesh is the flat cloth: x and y say where on it, z how far off its face something is sewn, and which way that looks.
      let down = -local.y / mesh.windStiff;
      let kind = hung((inst.flags >> 8u) - 1u, vec2f(local.x / (mesh.windHeight * mix(1.0, mesh.pad1, down)) + 0.5, down), local.xy, mesh.windHeight);
      let side = select(-1.0, 1.0, unpackNormal(v).z > 0.0);
      let before = posedBefore(rest);
      pos = vec3f(inst.m0.w, inst.m1.w, inst.m2.w) + kind.pos;
      // From afar both sheets are drawn from fewer triangles: what is sewn on keeps some pixels off, or the cloth cuts through
      // it. In a shadow map it lies in the cloth, so that it throws no shadow on it.
      let apart = max(inst.scale, distance(view.lodEye.xyz, pos) / (view.lodEye.w * max(abs(local.z), 1e-3)));
      let off = kind.face * local.z * select(apart, 0.0, view.flags.x == 1u);
      pos += off;
      was = vec3f(before.m0.w, before.m1.w, before.m2.w) + kind.was + off;
      normal = kind.normal * side;
      // Little light finds its way into a fold: into the one that is hollow on the side we see.
      let hollow = kind.bend * sign(dot(kind.face, view.eye.xyz - pos));
      let open = 1.0 / (1.0 + 0.11 * max(hollow, 0.0));
      v.masks = (v.masks & 0xffffff00u) | u32(round(f32(v.masks & 0xffu) * open));
    }
  } else if ((mesh.flags & 4u) != 0u) {
    let bend = f32(v.masks >> 24u) / 255.0; let height = max(local.y, 0.0) * inst.scale;
    let foot = vec3f(inst.m0.w, inst.m1.w, inst.m2.w); let stuff = v.n >> 24u;
    let plant = (mesh.flags & 1u) != 0u || stuff == ${materialId("bark_pine")}u || stuff == ${materialId("bark_old")}u || stuff == ${materialId("bamboo")}u;
    was += sway(pos, bend, inst.phase, height, foot, plant, air.before, true);
    pos += sway(pos, bend, inst.phase, height, foot, plant, air.wind, false);
    // Bent over, a crown turns to the light and away from it.
    normal = normalize(normal + swung * normal.y - vec3f(0.0, dot(normal, swung), 0.0));
  } else if ((mesh.flags & 32u) != 0u && air.touched.y > 0.0) {
    was += shiver(pos, air.before.w);
    pos += shiver(pos, air.wind.w);
  }
  var baked = vec2u(0u);
  if ((mesh.flags & 2u) != 0u) { baked = light[mesh.firstLight + at - mesh.firstVertex]; }
  return Found(pos, was, normal, mesh, v, inst, baked, job.instance >> 24u);
}
`;

const fixed = (x: number) => (Number.isInteger(x) ? `${x}.0` : x.toFixed(4));
/** The glyph_ materials stand together in the list; how each breathes and runs is said in scene/fx.ts. */
const GLYPHS = MATERIALS.flatMap((m, i) => (m.name.startsWith("glyph_") ? [i] : []));
const runOf = (i: number) => RUNS.find((r) => r.material === MATERIALS[i].name) ?? { breathe: [8, 0.3] as [number, number], run: undefined };

export const GBUFFER = /* wgsl */ `
${COMMON}
${GEO_STRUCTS}
${AIR_STRUCT}
${WATER_EVENTS}
${MATERIAL_STRUCT}
${GEO_BINDINGS}
@group(0) @binding(8) var volumeSky: texture_3d<f32>;
@group(0) @binding(9) var volumeSun: texture_3d<f32>;
@group(0) @binding(10) var smooth3: sampler;
@group(1) @binding(0) var<storage, read> materials: array<Material>;
@group(1) @binding(1) var tileColor: texture_2d_array<f32>;
@group(1) @binding(2) var tileNormal: texture_2d_array<f32>;
@group(1) @binding(3) var scanColor: texture_2d_array<f32>;
@group(1) @binding(4) var scanNormal: texture_2d_array<f32>;
@group(1) @binding(5) var leafColor: texture_2d_array<f32>;
@group(1) @binding(6) var leafNormal: texture_2d_array<f32>;
@group(1) @binding(7) var aniso: sampler;
${VERTEX_STAGE}

struct Raster {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) masks: vec4f,
  /** a: which stone of a floor this is, 0 to 0.49; from a half up it says nothing */
  @location(4) tint: vec4f,
  @location(5) ambient: vec3f,
  @location(6) @interpolate(flat, either) material: u32,
  @location(7) local: vec3f,
  /** how far the wind has carried it over the picture since the last frame (shares of the picture) */
  @location(8) moved: vec2f,
}

${PROBE_LOOKUP}
@vertex fn vs(@builtin(vertex_index) vi: u32) -> Raster {
  let f = fetch(vi);
  var o: Raster;
  o.clip = view.viewProj * vec4f(f.pos, 1.0);
  o.world = f.pos;
  o.moved = vec2f(0.0);
  if ((f.mesh.flags & 36u) != 0u || f.inst.mover > 0.5) {
    let a = view.stillViewProj * vec4f(f.pos, 1.0); let b = view.stillViewProj * vec4f(f.was, 1.0);
    if (min(a.w, b.w) > 0.05) { o.moved = (a.xy / a.w - b.xy / b.w) * vec2f(0.5, -0.5); }
  }
  o.local = unpackPos(f.mesh, f.v);
  o.normal = f.normal;
  o.uv = f.mesh.uvMin + f.mesh.uvStep * vec2f(f32(f.v.uv & 0xffffu), f32(f.v.uv >> 16u));
  o.masks = unpack4x8unorm(f.v.masks);
  o.masks.w = max(o.masks.w * f32((f.mesh.flags & 4u) == 0u), f.inst.wet);
  let own = unpack4x8unorm(f.v.tint);
  o.tint = vec4f(own.rgb * unpack4x8unorm(f.inst.tint).rgb * 4.0, own.a);
  // Leaves that are blown over show their pale undersides: on a far slope that is all one sees of it, a light wave.
  o.tint = vec4f(o.tint.rgb * (1.0 + 0.9 * length(swung) * f32(f.mesh.flags & 1u)), own.a);
  // The low byte is the material, the next one the way the grain of a cliff runs, the third how far it has faded, the
  // last the mover it hangs on. The grain is told in the mesh's own plan: a cliff that is set out turned turns it along.
  var grain = f.v.tint >> 24u;
  if ((f.v.n >> 24u) == CLIFF && grain < 128u) { grain = (grain & 65u) | (u32(fract(f32(grain & 62u) / 64.0 - atan2(f.inst.m0.z, f.inst.m0.x) * 0.31830989 + 0.0001) * 64.0) & 62u); }
  o.material = (f.v.n >> 24u) | (grain << 8u) | (f.fade << 16u) | (u32(f.inst.mover) << 24u);
  if ((f.mesh.flags & 2u) != 0u) {
    o.ambient = unpackRgb9e5(f.light.x) * air.skyLight.rgb + unpackRgb9e5(f.light.y) * air.sunBounce.rgb;
  } else if (air.probeScale[0].w > 0.0) {
    // Of a cloth we may see either side.
    let away = (f.mesh.flags & 16u) != 0u && dot(f.normal, view.eye.xyz - f.pos) < 0.0;
    let baked = probe(f.pos, select(f.normal, -f.normal, away));
    o.ambient = baked.sky * air.skyLight.rgb + baked.sun * air.sunBounce.rgb;
    // The country's crowns (0.82, scripts/stage/green/trees.mjs) stand out on open slopes, but the wide grid has probes thirty
    // metres apart, and half of those next to a slope lie inside the hill: whole hillsides went black.
    if ((f.mesh.flags & 1u) != 0u && own.a > 0.8 && own.a < 0.9) { o.ambient = max(o.ambient, air.skyLight.rgb * 0.42 * (0.55 + 0.45 * f.normal.y)); }
  } else {
    o.ambient = air.skyLight.rgb * (0.6 + 0.4 * f.normal.y) + air.sunBounce.rgb * 0.03;
  }
  return o;
}

/** Up to 16 pixels a frame each way, finest where it is slow. Read back by movedOf (wgsl/light.ts). */
fn packMoved(m: vec2f) -> vec2f {
  let px = m * view.size.xy;
  return (round(sign(px) * sqrt(min(abs(px) / 16.0, vec2f(1.0))) * 127.0) + 128.0) / 255.0;
}
struct Buffers {
  /** colour; a = small-scale occlusion */
  @location(0) color: vec4f,
  /** octahedral normal, roughness, kind (0 solid, 1 leaf, 2 water, 3 anything solid that is moving) */
  @location(1) normal: vec4f,
  /** light that reaches here by way of the sky and other surfaces */
  @location(2) ambient: vec4f,
  /**
   * metal, glow, light let through, wetness. For kinds 1 and 3 the first and last say how it moved (packMoved), and for
   * kind 3 the third holds either the light let through (below a half) or the metal (above).
   */
  @location(3) extra: vec4f,
}

struct Layer { color: vec3f, rough: f32, bump: vec2f, height: f32 }
fn readTile(layer: u32, scan: bool, uv: vec2f, dx: vec2f, dy: vec2f) -> Layer {
  if (layer == 255u) { return Layer(vec3f(1.0), 0.5, vec2f(0.0), 0.5); }
  var c: vec4f; var n: vec3f;
  if (scan) {
    c = textureSampleGrad(scanColor, aniso, uv, layer, dx, dy);
    n = textureSampleGrad(scanNormal, aniso, uv, layer, dx, dy).xyz;
  } else {
    c = textureSampleGrad(tileColor, aniso, uv, layer, dx, dy);
    n = textureSampleGrad(tileNormal, aniso, uv, layer, dx, dy).xyz;
  }
  return Layer(c.rgb, c.a, n.xy * 2.0 - 1.0, n.z);
}
/** A bump in texture space, applied through the frame the uv's own derivatives give (no stored tangents). */
fn bendByUv(n: vec3f, bump: vec2f, dpx: vec3f, dpy: vec3f, dx: vec2f, dy: vec2f) -> vec3f {
  let a = cross(dpy, n); let b = cross(n, dpx);
  let t = a * dx.x + b * dy.x;
  let s = a * dx.y + b * dy.y;
  let inv = inverseSqrt(max(max(dot(t, t), dot(s, s)), 1e-20));
  let z = sqrt(max(1.0 - dot(bump, bump), 0.05));
  return normalize(t * inv * bump.x + s * inv * bump.y + n * z);
}

/** Slope of a small moving wave field: two directions of soft noise that never repeat together. */
fn ripple(p: vec2f, t: f32) -> vec2f {
  let e = 0.35;
  let a = vec3f(p * 0.55 + vec2f(t * 0.05, t * 0.021), t * 0.10);
  let b = vec3f(p * 1.9 - vec2f(t * 0.09, -t * 0.06), t * 0.17 + 9.0);
  let sa = vec2f(valueNoise(a + vec3f(e, 0.0, 0.0)) - valueNoise(a - vec3f(e, 0.0, 0.0)), valueNoise(a + vec3f(0.0, e, 0.0)) - valueNoise(a - vec3f(0.0, e, 0.0)));
  let sb = vec2f(valueNoise(b + vec3f(e, 0.0, 0.0)) - valueNoise(b - vec3f(e, 0.0, 0.0)), valueNoise(b + vec3f(0.0, e, 0.0)) - valueNoise(b - vec3f(0.0, e, 0.0)));
  return sa * 0.65 + sb * 0.35;
}

${FORMATION_CLOCK}
${WHEEL_CLOCK}
${SURFACE_ANSWERS}
const MIRROR_FACE = ${materialId("mirror_bronze")}u; const JADE_SLIP = ${materialId("jade_slip")}u;
/** Falls that strike a pool or wet the rock (scene/fx.ts): lip and width, foot and drop. */
const FALLS = array<vec4f, ${Math.max(1, WETTING.length)}>(${(WETTING.length ? WETTING : [{ at: [0, -999, 0], width: 0 }]).map((e) => `vec4f(${[...e.at, e.width].map(fixed).join(", ")})`).join(", ")});
const FEET = array<vec4f, ${Math.max(1, WETTING.length)}>(${(WETTING.length ? WETTING : [{ at: [0, 0, 0], foot: [0, -999, 0] }]).map((e) => `vec4f(${[...e.foot, e.at[1] - e.foot[1]].map(fixed).join(", ")})`).join(", ")});
/** How wet a fall keeps the rock beside it: drenched behind it, tongues and spray further off. */
fn wetBy(p: vec3f) -> f32 {
  var wet = 0.0;
  for (var i = 0; i < ${Math.max(1, WETTING.length)}; i++) {
    let lip = FALLS[i]; let foot = FEET[i];
    let far = p - foot.xyz;
    if (dot(far.xz, far.xz) > sq(foot.w * 0.6 + lip.w * 2.0) || far.y > foot.w + 3.0) { continue; }
    let f = sat((lip.y - p.y) / foot.w);
    let d = distance(p.xz, mix(lip.xz, foot.xz, sqrt(f)));
    let reach = lip.w * 0.75 + foot.w * 0.16 * f;
    let run = valueNoise(p * vec3f(0.9, 0.05, 0.9)) * 0.7 + valueNoise(p * vec3f(3.1, 0.2, 3.1)) * 0.3;
    wet = max(wet, sat(1.45 - d / reach + (run - 0.5) * 1.5));
  }
  return wet;
}

/** Colour of glowing iron by how hot it is, 0 (skinned over, barely red) to 1 (running): colour, and light over the white. */
fn ironGlow(hot: f32) -> vec4f {
  let c = mix(mix(vec3f(0.26, 0.022, 0.005), vec3f(1.0, 0.26, 0.018), smoothstep(0.05, 0.42, hot)), vec3f(1.0, 0.50, 0.10), smoothstep(0.40, 0.95, hot));
  return vec4f(c, mix(0.05, 11.0, pow(hot, 2.3)));
}
/**
 * Light in the joints of a floating island's stone. Joints run upright through it (x), beds lie level (y): long narrow
 * lines both, and none of them whole. foot: metres of a pixel, so that from afar they are wider and fainter, never a flicker.
 */
fn jointLines(p: vec3f, foot: f32) -> vec2f {
  // The fine grain keeps a line narrow where the slow noise lies flat: it would open into a blot there.
  let bend = (valueNoise(p * 0.17) - 0.5) * 0.5; let grain = (valueNoise(p * 0.9) - 0.5) * 0.13; let thin = 0.05 * foot;
  let c0 = (valueNoise(p * vec3f(0.14, 0.014, 0.14) + bend) - 0.5 + grain) / (0.018 + thin);
  let c1 = (valueNoise(p * vec3f(0.018, 0.13, 0.018) + bend * 0.7 + 5.0) - 0.5 + grain) / (0.014 + thin);
  return exp(-vec2f(c0 * c0, c1 * c1)) / (1.0 + 6.0 * thin);
}
/** Molten bronze: a broad soft glow that flows, white-hot where it leaves the ding, with a few dark skins that gather at the banks. The place says which way it flows. */
fn molten(r: Raster, dpx: vec3f, dpy: vec3f) -> Buffers {
  let t = air.wind.w;
  let n = normalize(r.normal); let q0 = r.world - vec3f(${FORGE_FIRE.map(fixed).join(", ")}); let out = length(q0.xz);
  // Level in a bowl it only turns over slowly; round the ring and down the channels it creeps; a falling rope runs.
  let steep = 1.0 - smoothstep(0.5, 0.9, abs(n.y));
  let bowl = f32(length(q0) < 3.6);
  var way = vec3f(1.0, 0.0, 0.0); var along = q0.x; var across = q0.z; var speed = 0.0;
  let angle = atan2(dot(q0.xz, vec2f(-0.957, -0.291)), dot(q0.xz, vec2f(-0.291, 0.957)));
  if (steep > 0.5) { way = vec3f(0.0, -1.0, 0.0); along = -r.world.y; across = atan2(n.x, n.z) * 0.12; speed = 2.6; }
  else if (out > 11.6 && out < 14.4) {
    // The seam of the angle lies behind the ding, seen from the flight.
    way = vec3f(-q0.z, 0.0, q0.x) / out; along = 13.0 * angle; across = out; speed = 0.42;
    way *= sign(dot(way.xz, vec2f(-0.957, -0.291)) * dot(q0.xz, vec2f(-0.291, 0.957)) - dot(way.xz, vec2f(-0.291, 0.957)) * dot(q0.xz, vec2f(-0.957, -0.291)));
  } else if (out > 3.6 && out <= 11.6) { way = vec3f(q0.x, 0.0, q0.z) / out; along = out; across = angle * out; speed = 0.55; }
  let side = normalize(cross(way, select(vec3f(0.0, 1.0, 0.0), n, steep > 0.5)) + vec3f(1e-5, 0.0, 0.0));
  let far = distance(r.world, view.eye.xyz);
  let slow = vec3f(across * mix(2.6, 7.0, steep), (along - t * speed) * mix(0.95, 0.8, steep), t * 0.055 + 3.0) * mix(1.0, 0.75, bowl);
  let bend = vec2f(valueNoise(slow * 0.8 + 11.0), valueNoise(slow.yxz * 0.8 + 29.0)) - 0.5;
  let q = vec3f(slow.xy + bend * 1.5, slow.z);
  let a = valueNoise(q * 0.95) - 0.5; let b = valueNoise(q * 2.1 + 7.0) - 0.5;
  // How far from the bank: the builder has painted the banks cooler. A bowl and a falling rope have none.
  let level = (1.0 - steep) * (1.0 - bowl);
  let bank = mix(1.0, smoothstep(0.42, 0.95, r.tint.r), level);
  var hot = 0.47 + a * 0.40 + b * 0.22 + 0.12 * (valueNoise(slow * 0.33 + t * 0.09) - 0.5);
  // White-hot in the bowl and near it, cooler the longer it has been under way.
  hot += mix(0.24 * exp(-max(out - 5.0, 0.0) / 2.2), 0.24, max(bowl, steep));
  // Skins swim on it: few and small in the middle, many at the banks. Their rims are soft.
  let skin = smoothstep(0.55, 0.80, valueNoise(q * vec3f(1.15, 0.8, 1.0) + 19.0) + 0.40 * (1.0 - bank) + 0.06 * level) * mix(1.0, 0.25, max(bowl, steep));
  hot = mix(hot, 0.20 + b * 0.1, skin * 0.88) * mix(0.55, 1.0, bank);
  // A falling rope is round: its sides turn away and show less of its heat, so its outline is soft.
  hot *= mix(1.0, mix(0.36, 1.0, sq(sat(dot(n, normalize(view.eye.xyz - r.world))))), steep);
  let g = ironGlow(sat(hot));
  var o: Buffers;
  // It outshines the fires beside it: its colour is stored low, so that they hardly show on it, and its glow so much higher.
  o.color = vec4f(g.rgb * 0.045, 0.0);
  o.normal = vec4f(octEncode(normalize(r.normal + vec3f(bend.x, 0.0, bend.y) * 0.35)), mix(0.9, 0.6, sat(hot)), 0.0);
  o.ambient = vec4f(r.ambient * 0.4, 0.0);
  // Metal all through, so that the fires above it leave no white shine. And it says how far the flow has carried it over
  // the picture, or the smoothing over time would rub the cracks out.
  let j = vec4f(dot(side, dpx), dot(side, dpy), dot(way, dpx), dot(way, dpy));
  let turn = j.x * j.w - j.y * j.z;
  let went = packMoved(select(vec2f(0.0), vec2f(-j.y, j.x) / turn, abs(turn) > 1e-10) * speed * (air.wind.w - air.before.w) * view.size.zw);
  o.normal.w = 1.0;
  o.extra = vec4f(went.x, min(log2(1.0 + 88.9 * g.a) * 0.1, 1.0), 1.0, went.y);
  return o;
}

/** seconds of one breath, how deep it goes; metres a second, metres between two heads (0 = none), metres of a tail. Per glyph_ material. */
const GLYPH_FIRST = ${GLYPHS[0]}u; const GLYPH_COUNT = ${GLYPHS.length}u; const MOLTEN = ${materialId("molten")}u; const EMBER = ${materialId("ember")}u;
const BREATHE = array<vec2f, ${GLYPHS.length}>(${GLYPHS.map((i) => `vec2f(${runOf(i).breathe.map(fixed).join(", ")})`).join(", ")});
const RUNNING = array<vec3f, ${GLYPHS.length}>(${GLYPHS.map((i) => `vec3f(${(runOf(i).run ?? [0, 0, 1]).map(fixed).join(", ")})`).join(", ")});
/** How bright a cut letter or channel is now, around 1. \`along\`: metres along the cut (its uv, or downwards where it has none). */
fn runLight(which: u32, p: vec3f, along: f32) -> f32 {
  let t = air.wind.w; let b = BREATHE[which]; let run = RUNNING[which];
  let q = p - F_MID;
  if (dot(q.xz, q.xz) < 2500.0 && abs(q.y) < 16.0) {
    // The formation: from station to station round the ring, then from all of them into the middle.
    let away = length(q.xz);
    let ring = sinceRing(t, ringTurn(p)); let home = sinceHome(t, sat((F_RING + 0.6 - away) / (F_RING - 9.0)));
    var flow = exp(-ring * 0.55) * smoothstep(0.0, 0.10, ring) + 1.25 * exp(-home * 0.95) * smoothstep(0.0, 0.12, home);
    if (air.touched.y > 0.0) {
      // Somebody has called it: its own round is hushed, and the light comes from where it was touched. Called again, the
      // first light runs on beside the second.
      var called = 0.0; var hush = 0.0;
      for (var i = 0; i < i32(air.touched.y); i++) {
        let tap = vec4f(air.taps[i].xyz, t - air.taps[i].w);
        if (air.tapKind[i] != TAP_ARRAY || tap.w < 0.0) { continue; }
        let r1 = max(calledRing(tap, ringTurn(p)), 0.0); let h1 = max(calledHome(tap, sat((F_RING + 0.6 - away) / (F_RING - 9.0))), 0.0);
        called = max(called, (1.9 * exp(-r1 * 0.62) * smoothstep(0.0, 0.08, r1) * smoothstep(F_RING - 5.0, F_RING - 1.5, away) + 2.6 * exp(-h1 * 0.80) * smoothstep(0.0, 0.10, h1)) * (1.0 - smoothstep(6.0, 8.0, tap.w)));
        hush = max(hush, hushed(tap.w));
      }
      flow = flow * (1.0 - hush) + called;
    }
    return 0.006 + 0.75 * flow * (0.85 + 0.15 * valueNoise(vec3f(p.xz * 1.3, t * 2.0)));
  }
  let w = p - WHEEL_AT;
  if (dot(w.xz, w.xz) < 324.0 && w.y < -6.3 && w.y > -11.0) {
    // The runes round the forge's ding and on its stones: each wakes as a relic comes over it, and goes out behind it.
    let over = passing(atan2(w.z, w.x), air.sunBounce.w);
    // The stoked fire drives a ring of light out over them.
    var driven = 0.0;
    for (var i = 0; i < i32(air.touched.y); i++) {
      if (air.tapKind[i] != TAP_FIRE) { continue; }
      let age = t - air.taps[i].w; let since = max(age - length(w.xz) / 11.0, 0.0);
      driven = max(driven, smoothstep(0.0, 0.15, since) * exp(-since * 0.9) * (1.0 - smoothstep(4.6, 6.0, age)));
    }
    return 0.010 + (0.62 * over + 0.55 * driven) * (0.80 + 0.40 * valueNoise(vec3f(p.xz * 2.3, t * 0.9)));
  }
  let place = dot(p, vec3f(0.031, 0.017, 0.027));
  var k = 1.0 - b.y * (0.5 + 0.5 * sin(6.2832 * (t / b.x - place)));
  if (air.touched.x + air.touched.y > 0.0 && nearSteles(p)) { k *= written(p, t); }
  if (run.y > 0.0) {
    // A head of light that goes along the cut, and its tail.
    let behind = fract((t * run.x - along) / run.y + place) * run.y;
    k = k * 0.72 + 0.95 * exp(-behind / run.z) * smoothstep(0.0, 0.25, behind);
  }
  return k * 0.45;
}

/** Metres of level water one pixel holds at p, the long way. */
fn pixelOn(p: vec3f) -> f32 {
  let far = distance(p, view.eye.xyz);
  return far * far / max(abs(view.eye.y - p.y), 0.1 * far) * 2.0 / (view.proj.y * view.size.y);
}
/**
 * A train of small waves running out from where something touched the water at c metres a second, the shorter ones
 * ahead: the slope along the way out, d metres from the middle. fp: pixelOn, or the crests would shimmer far off.
 */
fn wRing(d: f32, age: f32, c: f32, fine: f32, life: f32, fp: f32) -> f32 {
  if (age <= 0.0 || age >= life) { return 0.0; }
  // Far off the waves are drawn longer than they are, or a pixel holds a whole one and the ring is gone.
  let k = min(fine, 2.1 / max(fp, 1e-3));
  let width = max(0.17 + 0.12 * age, 2.2 / k);
  let x = d - c * age;
  if (x > 2.0 * width || x < -3.6 * width) { return 0.0; }
  let wide = select(width, 1.7 * width, x < 0.0);
  let wave = sin(k * x * (1.0 + 0.2 * clamp(x / width, -1.6, 1.6)));
  let gone = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.4 * life, life, age)) * exp(-age * 0.16);
  return wave * exp(-sq(x / wide)) * gone / sqrt(1.0 + 0.8 * d) * (1.0 - smoothstep(0.35, 0.9, fp * fine / 40.0));
}
/** Every ring on the ponds at p (the list is the page's, wgsl/water-events.ts ringsAt): the slope of the water. */
fn rings(p: vec3f, fp: f32) -> vec2f {
  var s = vec2f(0.0);
  for (var i = 0u; i < u32(air.water.z); i++) {
    let ring = air.rings[i]; let away = p.xz - ring.xy; let d2 = dot(away, away); let age = ring.z;
    if (d2 > sq(0.85 * age + 2.6 + 9.0 * fp)) { continue; }
    var life = ${RING_S[0].toFixed(1)}; var c = 0.52; var k = 15.0; var amp = 0.30;
    let kind = u32(ring.w);
    if (kind == ${HERO}u) { life = ${RING_S[HERO].toFixed(1)}; c = 0.62; k = 12.0; amp = 0.55; }
    else if (kind == ${KOI_UP}u) { life = ${RING_S[KOI_UP].toFixed(1)}; c = 0.8; k = 7.0; amp = 0.36; }
    else if (kind == ${DIP}u) { life = ${RING_S[DIP].toFixed(1)}; c = 0.45; k = 19.0; amp = 0.22; }
    let d = sqrt(d2);
    // A second, smaller train follows: the water closing over the hole it made.
    s += away / max(d, 0.02) * (wRing(d, age, c, k, life, fp) + 0.55 * wRing(d, age - 0.55, 0.62 * c, 1.25 * k, 0.6 * life, fp)) * amp;
  }
  return s;
}

/** A pond: nearly all we see is the mirror image; close by, a little of the dark bed. */
fn water(r: Raster, m: Material) -> Buffers {
  let far = distance(r.world, view.eye.xyz);
  let t = air.wind.w;
  // Cat's paws: each gust of the one wind lays a ruffled patch on the water and draws it along.
  let way = windWay(air.wind);
  let breath = smoothstep(0.7, 1.45, gustAt(r.world.xz, t, way)) * smoothstep(0.3, 0.72, valueNoise(vec3f((r.world.xz - way * t * 1.6) * 0.17, t * 0.05)));
  var s = ripple(r.world.xz, t) * (0.004 + 0.012 * breath * air.wind.z);
  if (breath > 0.0) {
    let q = vec3f(r.world.xz * 1.9 - way * t * 2.2, t * 1.3);
    s += (vec2f(valueNoise(q), valueNoise(q + 31.0)) - 0.5) * 0.04 * breath * air.wind.z;
  }
  s *= 1.0 / (1.0 + far * 0.004);
  let fp = pixelOn(r.world);
  s += rings(r.world, fp);
  // A click: a deeper ring, two trains of it.
  let away = r.world.xz - air.touch.xy;
  let d = length(away);
  let age = t - air.touch.z;
  if (air.touch.w > 0.0 && age > 0.0 && age < 8.0) {
    s += away / max(d, 0.02) * (wRing(d, age, 1.15, 8.0, 7.0, fp) + 0.6 * wRing(d, age - 0.6, 0.75, 11.0, 5.0, fp)) * 0.6 * air.touch.w;
  }
  // A finger drawn through it: small rings all along its way.
  for (var i = 0u; i < u32(air.water.y); i++) {
    let st = air.stirs[i];
    let q = r.world.xz - st.xy; let d0 = length(q);
    if (d0 > 2.5) { continue; }
    s += q / max(d0, 0.02) * wRing(d0, t - st.z, 0.55, 13.0, ${STIR_S.toFixed(2)}, fp) * 0.6 * st.w;
  }
  // Where a fall strikes: the water heaves, rings run out from it and foam rides on them.
  var foam = 0.0;
  for (var i = 0; i < ${Math.max(1, WETTING.length)}; i++) {
    let q = r.world - FEET[i].xyz; let d1 = length(q.xz); let w = FALLS[i].w;
    if (d1 > w * 4.0 || abs(q.y) > 3.0) { continue; }
    let out = q.xz / max(d1, 0.05);
    let bent = d1 + (valueNoise(vec3f(r.world.xz * 0.55, t * 0.5)) - 0.5) * 1.7;
    let fade = exp(-d1 / (w * 0.62));
    s += out * (cos(bent * 3.1 - t * 6.2) * 0.16 + cos(bent * 5.3 - t * 8.6 + 1.0) * 0.10) * fade;
    s += ripple(r.world.xz * 2.3, t * 9.0) * 0.55 * fade;
    // Carried outwards, torn into lace the further it gets.
    let lace = valueNoise(vec3f(out * d1 * 1.25 - out * t * 1.15, t * 0.35)) * 0.55 + valueNoise(vec3f(out * d1 * 3.3 - out * t * 2.4, t * 0.6 + 5.0)) * 0.45;
    let crest = 0.5 + 0.5 * cos(bent * 3.1 - t * 6.2);
    foam = max(foam, smoothstep(0.52, 0.80, lace * 0.72 + 0.62 * exp(-sq(d1 / (w * 0.62))) + 0.22 * fade * crest));
  }
  let bed = 0.6 + 0.8 * valueNoise(r.world * 0.5);
  var o: Buffers;
  o.color = vec4f(m.tint.rgb * bed, 1.0);
  o.color = vec4f(mix(o.color.rgb, vec3f(0.74, 0.78, 0.80), foam), 1.0);
  o.normal = vec4f(octEncode(normalize(vec3f(s.x, 1.0, s.y))), mix(0.03 + 0.05 * breath, 0.55, foam), 2.0 / 3.0);
  o.ambient = vec4f(r.ambient, 0.0);
  o.extra = vec4f(0.0, 0.0, 0.0, 1.0);
  return o;
}

/** The Ice-Fire Island's two pictures lie on it as they were taken (scene/island.ts): u and v by the place in the world. */
const ISLE = ${materialId("island_left")}u;
const ISLE_U = array<vec4f, 2>(${(["left", "right"] as const).map((k) => `vec4f(${islandPlanes(k)[0].join(", ")})`).join(", ")});
const ISLE_V = array<vec4f, 2>(${(["left", "right"] as const).map((k) => `vec4f(${islandPlanes(k)[1].join(", ")})`).join(", ")});

/** The grain of a cliff (its wall's direction, 0 to 63) carries 64 more on the later mountains: they are drawn as crag. */
const CLIFF = ${materialId("cliff")}u; const CRAG = ${materialId("crag")}u;

fn solid(seen: Raster, front: bool) -> Buffers {
  // Stone, jade and bronze are laid on by place. What hangs on a mover keeps the picture of the place where it rests: its
  // point, normal and derivatives are taken back there, and the finished normal comes forward again.
  var r = seen; var dpx = dpdx(r.world); var dpy = dpdy(r.world);
  var home = mat3x3f(1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0);
  if (r.material >= 0x1000000u) {
    let m = movers.rows[(r.material >> 24u) - 1u]; home = mat3x3f(m[0].xyz, m[1].xyz, m[2].xyz);
    r.world = home * (r.world - vec3f(m[0].w, m[1].w, m[2].w)); r.normal = home * r.normal; dpx = home * dpx; dpy = home * dpy;
  }
  let crag = (r.material & 255u) == CLIFF && (r.material & 0x4000u) != 0u;
  let m = materials[select(r.material & 255u, CRAG, crag)];
  // On the undersides of the floating islands the last mask does not say water but how deep one looks into a joint.
  let qi = select(0.0, r.masks.w, crag && (r.material & 0x100u) != 0u);
  if (qi > 0.0) { r.masks.w = 0.0; }
  var own = r.uv; var dux = dpdx(r.uv); var duy = dpdy(r.uv);
  let half = (r.material & 255u) - ISLE; let isle = half < 2u;
  if (isle) {
    let u = ISLE_U[half]; let v = ISLE_V[half];
    own = vec2f(dot(r.world, u.xyz) + u.w, dot(r.world, v.xyz) + v.w);
    dux = vec2f(dot(dpx, u.xyz), dot(dpx, v.xyz)); duy = vec2f(dot(dpy, u.xyz), dot(dpy, v.xyz));
  }
  // After the derivatives: WGSL wants those taken before the first branch.
  if ((m.mode & 16u) != 0u) { return water(seen, m); }
  if ((r.material & 255u) == MOLTEN) { return molten(seen, dpx, dpy); }
  let noise = ign(r.clip.xy, u32(air.skyLight.w));
  let noise2 = ign(r.clip.yx + 17.0, u32(air.skyLight.w));
  var geo = normalize(r.normal) * select(-1.0, 1.0, front);
  if ((m.mode & 32u) != 0u) {
    // Broken stone: a face that leans away from the averaged normal keeps its own, so edges are hard without doubled vertices.
    var flat0 = normalize(cross(dpx, dpy));
    flat0 *= select(-1.0, 1.0, dot(flat0, geo) > 0.0);
    geo = normalize(mix(flat0, geo, smoothstep(0.90, 0.985, dot(flat0, geo))));
  }
  var n = geo;
  let ao = r.masks.x;

  // Slow stains and tone shifts over metres, so no two stretches of a surface match.
  // The island's own picture has all of that in it.
  let slow = select(valueNoise(r.world * 0.35) * 0.6 + valueNoise(r.world * 1.3) * 0.4, 0.55, isle);
  let fine = select(valueNoise(r.world * 6.0), 0.5, isle);

  // Which layer shows here: the base, the worn edge, or what settled on top. One is picked per pixel and
  // the temporal pass blends the picks, so three layers cost the texture reads of one.
  let wornAmount = smoothstep(0.35, 0.75, r.masks.y * m.wornTint.w + (fine - 0.5) * 0.5 + (slow - 0.5) * 0.3);
  let up = smoothstep(0.35, 0.85, geo.y);
  let topAmount = smoothstep(0.40, 0.62, (r.masks.z * 0.7 + up * 0.45) * m.topTint.w + (slow - 0.5) * 0.7 + (fine - 0.5) * 0.35 - 0.12) * step(0.001, m.topTint.w);
  var layer = m.base; var scale = m.scale; var tint = m.tint.rgb * r.tint.rgb; var projected = (m.mode & 3u) == 1u;
  var scan = (m.mode & 4u) != 0u;
  var pick = 0u;
  if (noise2 < topAmount) { layer = m.top; scale = m.topScale; tint = m.topTint.rgb; projected = true; scan = false; pick = 2u; }
  else if (noise2 < wornAmount * step(0.001, m.wornTint.w)) { layer = m.worn; scale = m.wornScale; tint = m.wornTint.rgb; projected = true; scan = false; pick = 1u; }

  var l: Layer;
  let rocky = (m.mode & 32u) != 0u && pick == 0u;
  var weathered = vec3f(1.0);
  if (projected) {
    // World-projected: one of the three sides, picked per pixel by how much the surface faces it.
    var w = pow(abs(geo), vec3f(6.0)); w /= w.x + w.y + w.z;
    var side = 0u;
    if (noise > w.x) { side = select(2u, 1u, noise < w.x + w.y); }
    var uv: vec2f; var gx: vec2f; var gy: vec2f;
    var along = vec2f(1.0, 0.0);
    let grain = (r.material >> 8u) & select(255u, 191u, crag);
    let cliff = rocky && grain < 64u;
    // Two readings of a picture full of cracks may not lie over each other: crag changes over within a hand's breadth.
    let fade = select(1.0, 0.12, crag);
    if (cliff) {
      // A cliff is one stone: its picture is laid on along the whole wall, whatever way a single block looks. Only
      // level ground and the returns of deep steps, where it would smear, take another side.
      let even = normalize(r.normal);
      let turn8 = floor(f32(grain) / 8.0 + 0.5 + 0.4 * (noise - 0.5) * fade) * 0.39269908;
      let wall = vec2f(cos(turn8), sin(turn8));
      let flat0 = abs(mix(even.y, geo.y, 0.5)) > 0.79 + 0.10 * (noise - 0.5) * fade;
      let back = abs(dot(geo.xz, wall)) < (0.42 + 0.16 * (noise - 0.5) * fade) * length(geo.xz);
      along = select(vec2f(-wall.y, wall.x), wall, back);
      side = select(select(3u, 4u, back), 1u, flat0);
    }
    if (side >= 3u) { uv = vec2f(dot(r.world.xz, along), r.world.y); gx = vec2f(dot(dpx.xz, along), dpx.y); gy = vec2f(dot(dpy.xz, along), dpy.y); }
    else if (side == 0u) { uv = r.world.zy; gx = dpx.zy; gy = dpy.zy; }
    else if (side == 1u) { uv = r.world.xz; gx = dpx.xz; gy = dpy.xz; }
    else { uv = r.world.xy; gx = dpx.xy; gy = dpy.xy; }
    // Shift each cell of a few repeats, with a soft border, so the repeat never shows.
    let cell = uv * scale * 0.23 + (noise - 0.5) * 0.35 * fade + (slow - 0.5);
    let jump = hash33(vec3f(floor(cell), f32(side))).xy;
    l = readTile(layer, scan, uv * scale + jump, gx * scale, gy * scale);
    var b = l.bump * m.bump;
    if (rocky) {
      // The same stone read six times as large: tone and relief at the scale of a whole face, so a cliff is not one
      // even grey, and dark tongues where water comes down.
      let wide = scale * 0.16;
      let big = readTile(layer, false, uv * wide + 0.37, gx * wide, gy * wide);
      let lane = valueNoise(r.world * vec3f(0.55, 0.035, 0.55)) * 0.72 + valueNoise(r.world * vec3f(2.3, 0.14, 2.3)) * 0.28;
      let stain = max(r.masks.w * 0.8, 0.28 * f32(cliff)) * smoothstep(0.44, 0.64, lane) * sat(1.6 - 2.0 * abs(geo.y));
      weathered = clamp(pow(big.color / 0.24, vec3f(1.5)), vec3f(0.45), vec3f(1.7)) * mix(vec3f(1.0), vec3f(0.36, 0.34, 0.31), stain * 0.95);
      let foot = length(dpx) + length(dpy);
      if (cliff && side != 1u) {
        // Bedding: thin level lines at uneven heights that run on from block to block, dark where the soft bed is hollow.
        let bent = r.world.y + valueNoise(r.world * 0.045) * 7.0 + valueNoise(r.world * 0.31) * 0.8;
        let bed = valueNoise(vec3f(bent * 0.95, 4.0, 9.0)) - 0.5;
        let line = smoothstep(0.13 + 0.6 * foot, 0.0, abs(bed)) * smoothstep(0.30, 0.62, valueNoise(r.world * vec3f(0.07, 0.10, 0.07) + 31.0)) / (1.0 + 2.5 * foot);
        weathered *= 1.0 - 0.5 * line;
        b.y += bed * line * 3.0;
      }
      // An arm's length away the same stone is read again, five times as fine.
      let close = smoothstep(0.17, 0.05, foot);
      if (close > 0.0) {
        let small0 = scale * 5.3;
        let near = readTile(layer, false, uv.yx * small0 + 0.61, gx.yx * small0, gy.yx * small0);
        weathered *= mix(vec3f(1.0), clamp(pow(near.color / 0.24, vec3f(1.3)), vec3f(0.35), vec3f(2.0)), close);
        b += near.bump.yx * m.bump * 0.75 * close;
      }
      b += big.bump * m.bump * 0.8;
    }
    if (side >= 3u) { n = normalize(geo + vec3f(along.x * b.x, b.y, along.y * b.x)); }
    else if (side == 0u) { n = normalize(geo + vec3f(0.0, b.y, b.x)); }
    else if (side == 1u) { n = normalize(geo + vec3f(b.x, 0.0, b.y)); }
    else { n = normalize(geo + vec3f(b.x, b.y, 0.0)); }
  } else {
    l = readTile(layer, scan, own * scale, dux * scale, duy * scale);
    n = bendByUv(geo, l.bump * m.bump, dpx, dpy, dux, duy);
    if (isle) {
      // Its picture knows every gully but not the grain of the stone: that comes from the cliffs' own, at the size it has
      // there. Read larger, its cracks make a boulder of the mountain. On ice (the growth mask) only its breaks are used.
      var w = pow(abs(geo), vec3f(12.0)); w /= w.x + w.y + w.z;
      let side = select(select(2u, 1u, noise < w.x + w.y), 0u, noise <= w.x);
      let at = select(select(r.world.xy, r.world.xz, side == 1u), r.world.zy, side == 0u);
      let gx = select(select(dpx.xy, dpx.xz, side == 1u), dpx.zy, side == 0u); let gy = select(select(dpy.xy, dpy.xz, side == 1u), dpy.zy, side == 0u);
      let big = valueNoise(r.world * 0.021); let size0 = 0.058;
      let grit = readTile(materials[0].base, false, at * size0 + vec2f(0.0, floor(big * 5.0 + 0.15 * noise2) * 0.37), gx * size0, gy * size0);
      let icy = r.masks.z;
      weathered = vec3f(mix(clamp(pow(luma(grit.color) / 0.215, 1.6), 0.4, 2.0), 1.0, 0.72 * icy));
      let b = grit.bump * mix(1.3, 0.6, icy);
      n = normalize(n + select(select(vec3f(b, 0.0), vec3f(b.x, 0.0, b.y), side == 1u), vec3f(0.0, b.y, b.x), side == 0u));
    }
  }

  var color = l.color * tint * weathered;
  var rough = clamp(l.rough + m.tint.w * select(1.0, 0.0, pick > 0u), 0.05, 1.0);
  color *= mix(0.74, 1.18, slow);
  // Dirt collects where air does not reach.
  color *= mix(vec3f(0.42, 0.38, 0.34), vec3f(1.0), smoothstep(0.05, 0.75, ao + (fine - 0.5) * 0.25));

  // Water: porous stone darkens and smooths as it soaks, and stands in pools where the ground is level.
  let floored = (m.mode & 8u) != 0u;
  let laid = floored && r.tint.a < 0.495;
  let soak = sat(max(air.wet.x * m.wet, select(r.masks.w, 0.0, laid) * select(1.0, 0.3, rocky)) * (0.55 + 0.9 * slow));
  color *= mix(1.0, 0.52, soak * (1.0 - m.metal));
  rough = mix(rough, max(rough * 0.42, 0.10), soak);
  // Beside a fall a film of water runs down over everything: nearly black, and it shines.
  let film0 = wetBy(r.world);
  if (film0 > 0.0) {
    let k = smoothstep(0.0, 0.7, film0);
    color *= mix(1.0, 0.42, k * (1.0 - m.metal) * (1.0 - 0.5 * soak));
    // The film rounds off every grain. Its shine is broad, and broader from afar, or each grain would flash like tinsel.
    let away = max(length(dpx), length(dpy));
    rough = mix(rough, 0.30 + 0.10 * fine + 0.35 * smoothstep(0.02, 0.16, away), k * 0.92);
    let flow = valueNoise(vec3f(r.world.x * 2.6, r.world.y * 0.55 + air.wind.w * 3.4, r.world.z * 2.6)) - 0.5;
    n = normalize(mix(n, geo, 0.82 * k) + vec3f(flow, 0.0, -flow) * 0.12 * k * sat(1.0 - away * 12.0));
  }
  var pool = 0.0;
  if (floored && geo.y > 0.9) {
    // How deep the stone's face lies under the water that gathers round it, in metres. Laid stones know it at every
    // corner, so the shore follows their tilts, chips and joints; on other floors the hollows are guessed.
    var deep = (r.masks.w - 0.5) * 0.08;
    if (!laid) { deep = (valueNoise(r.world * 0.42 + 7.0) - 0.62) * 0.05 + (1.0 - ao) * 0.012; }
    let near = sat(1.4 - max(length(dpx), length(dpy)) * 7.0);
    // Only the stone's own picture counts: which layer a pixel shows is a throw of the dice.
    let bare = pick == 0u;
    // Water does not stop at a joint: the level itself rises and falls slowly over the court, so a pool runs across
    // stones and thins out within one.
    let level = (valueNoise(r.world * 0.31 + 5.0) - 0.5) * 0.020 + (valueNoise(r.world * 0.9 + 2.0) - 0.5) * 0.007;
    deep = deep * 0.62 + level + select(0.0, 0.5 - l.height, bare) * 0.0022 + (fine - 0.5) * 0.002 * near + (air.wet.y - 0.52) * 0.04;
    pool = smoothstep(0.0, 0.0065, deep) * step(0.01, air.wet.x);
    let damp = smoothstep(-0.018, 0.0005, deep);
    // Above the water only a film is left. Each stone has been ground differently, so each shines in its own way.
    let stone = select(slow, r.tint.a * 2.04, laid);
    let film = mix(0.21, 0.35, stone) + select(0.0, l.rough - 0.62, bare) * 0.35 + (slow - 0.5) * 0.10;
    n = normalize(mix(n, geo, mix(0.45, 0.85, damp)));
    rough = mix(rough, mix(film, 0.13, damp), sat(air.wet.x * 1.15));
    color *= mix(1.0, 0.66, damp);
    n = normalize(mix(n, vec3f(0.0, 1.0, 0.0), pool * 0.99));
    rough = mix(rough, 0.035, pool);
    color *= mix(1.0, 0.72, pool);
    // Drops from the eaves ring the puddles they fall into; on stone that only is wet they leave nothing.
    if (pool > 0.0 && air.water.x > 0.5 && abs(r.world.y - ${GROUND.toFixed(1)}) < 0.6 && abs(r.world.x) < 9.0 && (r.world.z > 6.0 || r.world.z < -33.0) && r.world.z < 19.0) {
      let fp = pixelOn(r.world);
      for (var i = 0u; i < ${DRIPS.length}u; i++) {
        let q = r.world.xz - W_DRIPS[i].xz; let d0 = length(q);
        if (d0 > 1.1) { continue; }
        let k = q / max(d0, 0.01) * wRing(d0, wDrip(i, air.wind.w, 0.0), 0.55, 15.0, 2.0, 0.6 * fp) * 1.1 * pool;
        n = normalize(n + vec3f(k.x, 0.0, k.y));
      }
    }
    if (pool > 0.0 && air.touched.y > 0.0 && abs(r.world.y - ${GROUND.toFixed(1)}) < 0.6 && abs(r.world.x) < 32.0) {
      let fp = pixelOn(r.world);
      // A sword that has been woken sends rings through every puddle of the court.
      for (var i = 0; i < i32(air.touched.y); i++) {
        if (air.tapKind[i] != TAP_SWORDS) { continue; }
        for (var side = -1.0; side < 2.0; side += 2.0) {
          let foot = vec2f(15.65 * side, 21.84); let q = r.world.xz - foot; let d0 = length(q);
          let age = air.wind.w - air.taps[i].w - distance(foot, air.taps[i].xz) / 26.0;
          let k = q / max(d0, 0.01) * (wRing(d0, age, 8.0, 6.0, 3.0, 0.4 * fp) + 0.6 * wRing(d0, age - 0.35, 7.0, 8.0, 3.0, 0.4 * fp)) * 1.6 * pool;
          n = normalize(n + vec3f(k.x, 0.0, k.y));
        }
      }
    }
  }
  let metal = m.metal * select(1.0, 0.0, pick > 0u);
  var glow = m.glow;
  if (m.glow > 0.0 && m.base != 255u) {
    // Paper round a flame: hot where we look straight at the fire, a deep orange towards the sides. Ribs, soot and
    // dead lanterns are painted into the growth mask.
    let facing = abs(dot(geo, home * normalize(view.eye.xyz - seen.world)));
    glow *= (1.0 - r.masks.z) * mix(0.58, 1.42, facing * facing * facing);
    color *= mix(vec3f(1.0, 0.72, 0.5), vec3f(1.0), facing * (1.0 - r.masks.z));
  }
  if (isle) {
    // The picture's fourth number is roughness above a half and heat below it: lava deep in its channel, white in the
    // middle, and the red it throws on the rock beside it. It creeps, and the crust on it opens and closes.
    let t = air.wind.w;
    var hot = sat(1.0 - 2.0 * l.rough);
    let creep = valueNoise(vec3f(own.x * 210.0, own.y * 60.0 + t * 0.05, t * 0.06));
    hot *= mix(0.78, 1.16, creep);
    rough = mix(max(2.0 * l.rough - 1.0, 0.2), 0.9, step(0.01, hot));
    let g = ironGlow(hot); let melt = smoothstep(0.26, 0.42, hot);
    // Rock beside it stays rock and takes on its red.
    color *= mix(vec3f(1.0), vec3f(1.0, 0.34, 0.12), smoothstep(0.02, 0.16, hot));
    color = mix(color, mix(g.rgb * 0.045, vec3f(0.09, 0.062, 0.026), smoothstep(0.7, 1.0, hot)), melt);
    glow = min(log2(1.0 + mix(150.0 * hot * hot, 60.0 * g.a, melt)) * 0.1, 1.0);
  }
  if (qi > 0.02 && distance(r.world.xz, vec2f(${ISLAND_MID.map((v) => v.toFixed(1)).join(", ")})) < 190.0) {
    // Under the Ice-Fire Island the same joints hold heat: a dull red that comes and goes, brightest where they are deep.
    let t = air.wind.w; let creep = valueNoise(r.world * vec3f(0.11, 0.07, 0.11) + vec3f(0.0, t * 0.05, 0.0));
    let joint = jointLines(r.world, length(dpx) + length(dpy));
    let hot = sat(qi * max(joint.x, 0.8 * joint.y) * mix(0.10, 1.05, smoothstep(0.35, 0.75, creep)) + 0.05 * qi);
    let g = ironGlow(hot); let melt = smoothstep(0.22, 0.46, hot);
    color = mix(color * mix(vec3f(1.0), vec3f(1.0, 0.34, 0.12), smoothstep(0.02, 0.16, hot)), g.rgb * 0.045, melt);
    glow = min(log2(1.0 + mix(110.0 * hot * hot, 42.0 * g.a, melt)) * 0.1, 1.0); rough = 0.9;
  } else if (qi > 0.02) {
    // The qi that holds an island, only where the stone gapes: hardly there by day, a breath of jade in the dark.
    let t = air.wind.w; let vein = smoothstep(0.30, 0.68, valueNoise(r.world * vec3f(0.24, 0.07, 0.24) + vec3f(0.0, t * 0.04, 0.0)));
    let k = qi * jointLines(r.world, length(dpx) + length(dpy)).x * vein * (0.72 + 0.28 * sin(t * 0.42 + r.world.y * 0.05));
    // By day only a tinge is left of it.
    let dark = 1.0 - smoothstep(0.12, 0.35, luma(air.skyLight.rgb));
    color = mix(color, vec3f(0.05, 0.62, 0.40), sat(2.5 * k) * mix(0.18, 1.0, dark)); glow = log2(1.0 + 13.0 * k * k) * 0.1;
  }
  if (air.touched.x + air.touched.y > 0.0) {
    // A slip of jade is asked by the place where it hangs at rest: what is on a mover has been taken back there.
    if ((r.material & 255u) == JADE_SLIP) { glow = min(log2(1.0 + (exp2(glow * 10.0) - 1.0) * (1.0 + 13.0 * chimes(r.world, air.wind.w))) * 0.1, 1.0); }
    if ((r.material & 255u) == MIRROR_FACE) {
      let wave = mirrored(r.world, air.wind.w, max(length(dpx), length(dpy)));
      n = normalize(n + wave.xyz * 0.42);
      // A breath of light goes with the crests, as if something behind the bronze had looked up.
      glow = min(log2(1.0 + 1.1 * max(wave.w, 0.0)) * 0.1, 1.0);
    }
  }
  let glyph = (r.material & 255u) - GLYPH_FIRST;
  if (glyph < GLYPH_COUNT) {
    // The strength is stored as stops, so brighter and darker is worked out in light. The cut itself is dark: where the
    // light has gone by, no paint is left to see.
    glow = clamp(log2(1.0 + (exp2(glow * 10.0) - 1.0) * runLight(glyph, seen.world, select(-seen.world.y, r.uv.y, abs(dux.y) + abs(duy.y) > 1e-7)) * 10.0) * 0.1, 0.0, 1.0);
    color *= 0.1;
  }
  if ((r.material & 255u) == EMBER) {
    let q = r.world - F_MID;
    if (dot(q.xz, q.xz) < 3600.0 && abs(q.y) < 16.0) {
      // The coals of the formation's fires: dark lumps under ash, the heat in the cracks between them, breathing slowly.
      let bend = vec3f(valueNoise(r.world * 5.0), valueNoise(r.world * 5.0 + 9.0), valueNoise(r.world * 5.0 + 17.0)) - 0.5;
      let c0 = abs(valueNoise(r.world * 3.4 + bend * 0.9) - 0.5) * 2.0; let c1 = abs(valueNoise(r.world * 7.3 + bend + 5.0) - 0.5) * 2.0;
      let heat = sat(exp(-c0 * c0 * 30.0) + 0.35 * exp(-c1 * c1 * 40.0)) * (0.25 + 0.85 * valueNoise(vec3f(r.world.xz * 1.1, air.wind.w * 0.30)));
      color = mix(vec3f(0.020, 0.017, 0.015), vec3f(1.0, 0.26, 0.035), sat(heat * 1.2));
      glow = min(log2(1.0 + 11.0 * heat * heat) * 0.1, 1.0); rough = 0.9;
    }
  }
  var o: Buffers;
  o.color = vec4f(color, ao);
  o.normal = vec4f(octEncode(n * home), rough, 0.0);
  // In the shade the sky is what shows the relief of broken stone: what looks up is lighter than what hangs over.
  let sky = select(1.0, clamp(1.0 + 0.85 * (n.y - normalize(r.normal).y), 0.45, 1.7), (m.mode & 32u) != 0u);
  o.ambient = vec4f(r.ambient * sky, 0.0);
  // Cloth lets light through, most where it has worn thin (the growth mask again, nothing grows on cloth).
  o.extra = vec4f(metal, glow, m.through * (0.3 + 0.7 * r.masks.z), max(pool, soak * 0.5));
  let px = r.moved * view.size.xy;
  if (dot(px, px) > 4e-4) {
    let went = packMoved(r.moved);
    o.extra = vec4f(went.x, glow, select(o.extra.z * 0.48, 0.52 + 0.48 * metal, metal > 0.05), went.y);
    o.normal.w = 1.0;
  }
  return o;
}

@fragment fn fs(r: Raster, @builtin(front_facing) front: bool) -> Buffers { return solid(r, front); }
/** The same while something comes or goes: a shader that can drop pixels costs the card its early depth test. */
@fragment fn fsFading(r: Raster, @builtin(front_facing) front: bool) -> Buffers {
  if (faded(r.clip.xy, (r.material >> 16u) & 255u, u32(air.skyLight.w))) { discard; }
  return solid(r, front);
}

/** Leaves and needles: cut out by the texture's alpha, lit from both sides. */
@fragment fn leaf(r: Raster, @builtin(front_facing) front: bool) -> Buffers {
  let m = materials[r.material & 255u];
  let c = textureSample(leafColor, aniso, r.uv, m.base);
  // Up close the edge is cut. Further off one pixel holds many needles and gaps, so it is let through by chance
  // and the temporal pass averages the picks: the crown stays airy instead of closing up.
  let dux = dpdx(r.uv); let duy = dpdy(r.uv);
  let size = vec2f(textureDimensions(leafColor));
  let mip = max(0.0, 0.5 * log2(max(dot(dux * size, dux * size), dot(duy * size, duy * size))));
  var a = c.a * (1.0 + mip * 0.06);
  // The fourth byte of the tint tells what this is: 0.94 a leaf of the later stops, 0.78 a soft body of leaves
  // (plants/crowns.mjs): close in its middle, frayed all round its rim, so that it is never an edge of a mesh. Anything
  // else (the first stretch, cards the stops' builders set) is drawn as it always was.
  let later = step(0.7, r.tint.a) * step(r.tint.a, 0.97); let body = later * step(r.tint.a, 0.9);
  // A crown is deeper than the few cards that draw it: far off it closes more than its picture, or bright cloud behind
  // it shows through every pixel and the tree looks frosted.
  a = sat(a * (1.0 + 0.2 * later * min(mip, 3.0)));
  if (body > 0.5) {
    let rim = abs(dot(normalize(r.normal), normalize(view.eye.xyz - r.world)));
    // 0.82: a whole crown's picture lies on it (scripts/stage/green/crowns.py). Its dark gaps open first towards the rim, so
    // that single bunches of leaves stand against the sky and not a smooth line.
    let bunch = select((valueNoise(r.world * 5.0) - 0.5) * 0.35, min(luma(c.rgb) * 7.0, 1.2) - 0.72, r.tint.a > 0.8);
    a = sat(a * 1.25) * smoothstep(0.04, 0.55, rim + bunch);
  }
  let dice = ign(r.clip.xy, u32(air.skyLight.w));
  if (a < mix(0.25 + 0.5 * dice, 0.03 + 0.94 * dice, sat(mip * 0.5)) || faded(r.clip.xy, (r.material >> 16u) & 255u, u32(air.skyLight.w))) { discard; }
  let bump = textureSample(leafNormal, aniso, r.uv, m.base).xy * 2.0 - 1.0;
  let n = bendByUv(normalize(r.normal), bump * 0.6, dpdx(r.world), dpdy(r.world), dux, duy);
  var o: Buffers;
  let slow = valueNoise(r.world * 0.8);
  o.color = vec4f(c.rgb * m.tint.rgb * r.tint.rgb * mix(0.75, 1.2, slow), r.masks.x);
  // Roughness 1 marks the later stops' leaves for the light: next to no shine on them (wgsl/light.ts).
  o.normal = vec4f(octEncode(n), mix(clamp(0.55 + m.tint.w, 0.1, 1.0), 1.0, later), 1.0 / 3.0);
  // The sky lights what faces it: that gives a crown in the shade its tops and its undersides.
  // A wood in the shade is seen by nothing else, so its round heads take more of it than single leaves do.
  o.ambient = vec4f(r.ambient * mix(1.0, mix(0.55 - 0.15 * body, 1.6 + 0.5 * body, sat(n.y * 0.5 + 0.5)), later), 0.0);
  let went = packMoved(r.moved);
  o.extra = vec4f(went.x, m.glow, m.through, went.y);
  return o;
}
`;

export const SHADOW = /* wgsl */ `
${COMMON}
${GEO_STRUCTS}
${AIR_STRUCT}
${MATERIAL_STRUCT}
${GEO_BINDINGS}
@group(1) @binding(0) var<storage, read> materials: array<Material>;
@group(1) @binding(5) var leafColor: texture_2d_array<f32>;
@group(1) @binding(7) var aniso: sampler;
${VERTEX_STAGE}
@vertex fn vs(@builtin(vertex_index) vi: u32) -> @invariant @builtin(position) vec4f {
  return view.viewProj * vec4f(fetch(vi).pos, 1.0);
}
struct Going { @invariant @builtin(position) clip: vec4f, @location(0) @interpolate(flat, either) fade: u32 }
/** Solid things while one of them comes or goes. */
@vertex fn vsFading(@builtin(vertex_index) vi: u32) -> Going {
  let f = fetch(vi);
  return Going(view.viewProj * vec4f(f.pos, 1.0), f.fade);
}
@fragment fn fading(g: Going) { if (faded(g.clip.xy, g.fade, u32(air.skyLight.w))) { discard; } }
struct Cut { @invariant @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat, either) material: u32 }
@vertex fn vsLeaf(@builtin(vertex_index) vi: u32) -> Cut {
  let f = fetch(vi);
  let uv = f.mesh.uvMin + f.mesh.uvStep * vec2f(f32(f.v.uv & 0xffffu), f32(f.v.uv >> 16u));
  return Cut(view.viewProj * vec4f(f.pos, 1.0), uv, (f.v.n >> 24u) | (f.fade << 16u));
}
@fragment fn cut(c: Cut) {
  if (textureSample(leafColor, aniso, c.uv, materials[c.material & 255u].base).a < 0.35 || faded(c.clip.xy, c.material >> 16u, u32(air.skyLight.w))) { discard; }
}
`;
