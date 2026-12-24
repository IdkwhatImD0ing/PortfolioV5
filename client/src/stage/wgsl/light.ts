import { viewBlock } from "../geo/layout";
import { envBlock, MAX_LAMPS } from "../passes/frame";
import { SUN_LOOKUP } from "./air/reach";
import { LIGHT_ANSWERS } from "./answers";
import { COMMON } from "./common";

/** The triangle that covers the screen. */
export const FULLSCREEN = /* wgsl */ `
@vertex fn screen(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0, 0.0, 1.0);
}
`;

/** Bindings 0 and 1 of group 0 in every full-screen pass. */
export const SCREEN_HEAD = /* wgsl */ `
${COMMON}
${viewBlock().wgsl}
${envBlock().wgsl}
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<uniform> env: Env;
fn worldAt(px: vec2f, depth: f32) -> vec3f {
  let ndc = vec4f(px * view.size.zw * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), max(depth, 1e-9), 1.0);
  let p = view.invViewProj * ndc;
  return p.xyz / p.w;
}
/** How the wind moved a leaf or a cloth since the last frame, in shares of the picture (surface.ts packMoved). */
fn movedOf(g: vec4f, e: vec4f) -> vec2f {
  if ((g.w > 0.2 && g.w < 0.5) || g.w > 0.9) {
    let k = (round(vec2f(e.x, e.w) * 255.0) - 128.0) / 127.0;
    return k * abs(k) * 16.0 * view.size.zw;
  }
  return vec2f(0.0);
}
fn rayAt(px: vec2f) -> vec3f { return normalize(worldAt(px, 1e-4) - view.eye.xyz); }
`;

/** The sky as an octahedral picture whose mips are blurred for rougher and rougher mirrors. */
export const SKY_LOOKUP = /* wgsl */ `
fn skyUv(d: vec3f) -> vec2f { return octEncode(d.xzy); }
fn skyColor(tex: texture_2d<f32>, s: sampler, d: vec3f, rough: f32) -> vec3f {
  let top = f32(textureNumLevels(tex)) - 3.0;
  return textureSampleLevel(tex, s, skyUv(d), sqrt(rough) * top).rgb;
}
`;

export const LIGHTING = /* wgsl */ `
${SCREEN_HEAD}
${FULLSCREEN}
${SKY_LOOKUP}
${SUN_LOOKUP}
struct Lamp { pos: vec3f, reach: f32, color: vec3f, size: f32 }
@group(0) @binding(2) var tDepth: texture_depth_2d;
@group(0) @binding(3) var tColor: texture_2d<f32>;
@group(0) @binding(4) var tNormal: texture_2d<f32>;
@group(0) @binding(5) var tAmbient: texture_2d<f32>;
@group(0) @binding(6) var tExtra: texture_2d<f32>;
@group(0) @binding(7) var tShade: texture_2d<f32>;
@group(0) @binding(8) var tShadow: texture_depth_2d_array;
@group(0) @binding(9) var sShadow: sampler_comparison;
@group(0) @binding(10) var tSky: texture_2d<f32>;
@group(0) @binding(11) var sLinear: sampler;
@group(0) @binding(12) var tLast: texture_2d<f32>;
@group(0) @binding(13) var<storage, read> lamps: array<Lamp>;
@group(0) @binding(14) var tCloudShade: texture_2d<f32>;

/** How much of the sun's disc reaches p: soft where the blocker is far, sharp where it is near. */
fn sunShadow(p: vec3f, n: vec3f, turn: f32) -> f32 {
  let dist = distance(p, view.eye.xyz);
  var c = 0u;
  for (; c < 4u; c++) { if (dist < env.shadowInfo[c].w * (1.0 - 0.12 * turn)) { break; } }
  if (c >= 4u) { return 1.0; }
  let info = env.shadowInfo[c];
  let slope = 1.0 - sat(dot(n, env.sunDir.xyz));
  let q0 = env.shadowMatrix[c] * vec4f(p + n * info.x * (0.8 + 2.6 * slope) + env.sunDir.xyz * info.x * 0.7, 1.0);
  let uv = q0.xy * vec2f(0.5, -0.5) + 0.5;
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return 1.0; }
  let width = env.counts.y;
  let texel = 1.0 / width;
  // Find the average blocker, then let the half shadow widen with its distance.
  let reach = clamp(env.sunDir.w * 14.0 / (info.x * width), 1.5 * texel, 14.0 * texel);
  var blockers = 0.0; var depthSum = 0.0;
  for (var i = 0u; i < 6u; i++) {
    let d = textureLoad(tShadow, vec2i((uv + vogel(i, 6u, turn) * reach) * width), c, 0);
    if (d > q0.z) { blockers += 1.0; depthSum += d; }
  }
  if (blockers == 0.0) { return 1.0; }
  let gap = (depthSum / blockers - q0.z) * info.y;
  let radius = clamp(gap * env.sunDir.w / (info.x * width), 0.9 * texel, 14.0 * texel);
  var lit = 0.0;
  for (var i = 0u; i < 10u; i++) { lit += textureSampleCompareLevel(tShadow, sShadow, uv + vogel(i, 10u, turn) * radius, c, q0.z); }
  return lit / 10.0;
}

/** A short march through the depth picture: the shadows of small things the maps are too coarse for. */
fn contactShadow(p: vec3f, dist: f32, turn: f32) -> f32 {
  let len = clamp(dist * 0.018, 0.05, 1.4);
  for (var i = 0u; i < 8u; i++) {
    let q = p + env.sunDir.xyz * len * (f32(i) + 0.3 + turn) / 8.0;
    let c = view.viewProj * vec4f(q, 1.0);
    if (c.w <= 0.0) { break; }
    let s = (c.xy / c.w * vec2f(0.5, -0.5) + 0.5);
    if (any(s <= vec2f(0.0)) || any(s >= vec2f(1.0))) { break; }
    let d = textureLoad(tDepth, vec2i(s * view.size.xy), 0);
    if (d <= 0.0) { continue; }
    let behind = c.w - view.forward.w / d;
    if (behind > 0.012 * len + 0.0006 * dist && behind < len * 0.55) { return 0.0; }
  }
  return 1.0;
}

${LIGHT_ANSWERS}
const ANSWERING = false;
struct Shine { d: f32, v: f32 }
fn ggx(nh: f32, nl: f32, nv: f32, a: f32) -> Shine {
  let a2 = a * a;
  let d = a2 / (PI * sq(nh * nh * (a2 - 1.0) + 1.0) + 1e-7);
  let v = 0.5 / (nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2) + 1e-5);
  return Shine(d, v);
}
fn envBrdf(f0: vec3f, rough: f32, nv: f32) -> vec3f {
  let r = rough * vec4f(-1.0, -0.0275, -0.572, 0.022) + vec4f(1.0, 0.0425, 1.04, -0.04);
  let a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  let ab = vec2f(-1.04, 1.04) * a + r.zw;
  return f0 * ab.x + ab.y;
}

/** Follows a mirror ray across the picture. rgb = what it hit in the last frame, a = how sure. */
fn mirrorRay(p: vec3f, dir: vec3f, rough: f32, turn: f32) -> vec4f {
  let a = view.viewProj * vec4f(p, 1.0);
  let far = 220.0;
  var b = view.viewProj * vec4f(p + dir * far, 1.0);
  if (b.w < view.forward.w) { b = mix(a, b, (a.w - view.forward.w * 1.01) / (a.w - b.w)); }
  let sa = a.xyz / a.w; let sb = b.xyz / b.w;
  var span = sb - sa;
  // Stop at the edge of the picture so every step is spent on it.
  let edge = (select(vec2f(-1.0), vec2f(1.0), span.xy > vec2f(0.0)) - sa.xy) / select(span.xy, vec2f(1e-6), abs(span.xy) < vec2f(1e-6));
  span *= min(1.0, min(edge.x, edge.y));
  const STEPS = 40u;
  var last = 0.0;
  for (var i = 0u; i < STEPS; i++) {
    let t = pow((f32(i) + turn) / f32(STEPS), 1.6);
    let s = sa + span * t;
    let px = (s.xy * vec2f(0.5, -0.5) + 0.5) * view.size.xy;
    let d = textureLoad(tDepth, vec2i(px), 0);
    let zRay = view.forward.w / max(s.z, 1e-7);
    let zHit = view.forward.w / max(d, 1e-7);
    if (d > s.z * 1.0005 && zRay - zHit < max(0.35, zRay * 0.03) + 2.5 * (t - last) * abs(b.w - a.w)) {
      var lo = last; var hi = t;
      for (var k = 0u; k < 5u; k++) {
        let mid = 0.5 * (lo + hi);
        let sm = sa + span * mid;
        let dm = textureLoad(tDepth, vec2i((sm.xy * vec2f(0.5, -0.5) + 0.5) * view.size.xy), 0);
        if (dm > sm.z) { hi = mid; } else { lo = mid; }
      }
      let hit = sa + span * hi;
      let hd = textureLoad(tDepth, vec2i((hit.xy * vec2f(0.5, -0.5) + 0.5) * view.size.xy), 0);
      if (view.forward.w / max(hit.z, 1e-7) - view.forward.w / max(hd, 1e-7) > max(0.5, zRay * 0.02)) { last = t; continue; }
      let w = worldAt((hit.xy * vec2f(0.5, -0.5) + 0.5) * view.size.xy, hd);
      let old = view.prevViewProj * vec4f(w, 1.0);
      let uv = old.xy / old.w * vec2f(0.5, -0.5) + 0.5;
      let border = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
      if (border <= 0.0) { return vec4f(0.0); }
      // A rough mirror sees a patch, not a point: a few reads around the hit, or a single ray leaves grain.
      var seen = vec3f(0.0);
      let wide = rough * 0.024 * vec2f(view.size.y / view.size.x, 1.0);
      for (var k = 0u; k < 6u; k++) { seen += min(textureSampleLevel(tLast, sLinear, uv + vogel(k, 6u, turn) * wide, 0.0).rgb, vec3f(12.0)); }
      return vec4f(seen / 6.0, smoothstep(0.0, 0.07, border));
    }
    last = t;
  }
  return vec4f(0.0);
}

@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let px = vec2i(at.xy);
  let depth = textureLoad(tDepth, px, 0);
  if (depth <= 0.0) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  let p = worldAt(at.xy, depth);
  let toEye = view.eye.xyz - p;
  let dist = length(toEye);
  let v = toEye / dist;
  let c = textureLoad(tColor, px, 0);
  let g = textureLoad(tNormal, px, 0);
  let e = textureLoad(tExtra, px, 0);
  let n = octDecode(g.xy);
  let isLeaf = g.w > 0.2 && g.w < 0.5;
  let rough = max(g.z, 0.03);
  // Leaves and moving things keep their movement where the others keep metal and wetness (surface.ts, Buffers).
  let moves = g.w > 0.9; let sways = isLeaf || moves;
  let metal = select(select(e.x, 0.0, isLeaf), max(e.z - 0.52, 0.0) / 0.48, moves);
  let through = select(e.z, select(e.z / 0.48, 0.0, e.z > 0.5), moves); let wet = select(e.w, 0.0, sways);
  let noise = ign(at.xy, u32(env.clock.y));
  let shade = textureLoad(tShade, px / 2, 0).r;
  let ao = c.a * shade;

  let albedo = c.rgb * (1.0 - metal);
  let f0 = mix(vec3f(0.04), c.rgb, metal);
  let nv = max(abs(dot(n, v)), 1e-3);
  let a = rough * rough;
  let l = env.sunDir.xyz;
  let nl = dot(n, l);
  var sun = 0.0;
  // A far crown is one body in the depth picture and would shade its own near side from a sun that stands behind it: only
  // a thin line of light would be left round each. From there on its own open and closed parts (c.a) say what the light gets through to.
  let crown = select(0.0, smoothstep(90.0, 220.0, dist), isLeaf);
  if (nl > 0.0 || through > 0.0) {
    // Needles let some sun through: only what stands well in front of them, not their own spray, puts them in shade.
    // Cloth and paper seen from their shaded side would shadow themselves: look for what stands beyond them.
    let lit = isLeaf || (through > 0.0 && nl < 0.0);
    sun = sunShadow(p + l * select(0.0, select(0.45, 0.75, isLeaf), lit), select(n, l, lit), noise);
    if (sun > 0.01 && crown < 1.0) { sun *= mix(contactShadow(p + select(n * 0.004 * dist * 0.1, l * 0.45, lit && !isLeaf), dist, noise), 1.0, crown); }
    let reach = sunReach(tCloudShade, sLinear, p);
    sun *= reach.y * select(1.0, reach.x, dist > env.shadowInfo[3].w * 0.85);
  }
  // By moonlight an eye sees no green: leaves and grass go blue-black, and what the moon stands behind gets a silver rim.
  // Lanterns bring the colour back (below, they take it as it is).
  let dark = 1.0 - smoothstep(0.10, 0.32, luma(env.skyLight.rgb));
  let leafy = select(sat((c.g / max(max(c.r, c.b), 1e-4) - 1.04) * 4.0), 1.0, isLeaf);
  let pale = mix(albedo, luma(albedo) * vec3f(0.50, 0.68, 0.88), 0.9 * dark * leafy);
  var light = vec3f(0.0);
  {
    let h = normalize(v + l);
    let nlc = sat(nl);
    let s = ggx(sat(dot(n, h)), nlc, nv, max(a, 0.002));
    let f = f0 + (1.0 - f0) * pow(1.0 - sat(dot(v, h)), 5.0);
    // Low sun behind a crown would lay a white shine on every leaf: the later stops' leaves let it through instead.
    let spec = f * s.d * s.v * select(1.0, 0.15, isLeaf && g.z > 0.98);
    light += env.sunLight.rgb * sun * nlc * (pale / PI * (1.0 - f) + min(spec, vec3f(60.0)));
    if (through > 0.0) {
      // Light that comes through the leaf, strongest when we look towards the sun.
      let back = sat(-nl * 0.6 + 0.4) * (0.5 + 2.4 * pow(sat(dot(-v, l)), 4.0)) * mix(1.0, min(0.35 + 1.1 * c.a, 1.15), crown);
      light += env.sunLight.rgb * sun * back * through * pale * mix(vec3f(1.05, 1.0, 0.55), vec3f(0.34, 0.38, 0.42), dark) / PI;
    }
  }
  // Light from the sky and from other surfaces. Occlusion lets some coloured light bounce back out.
  let bounce = max(vec3f(ao), ((ao * (2.0404 * pale - 0.3324) - (4.7951 * pale - 0.6417)) * ao + (2.7552 * pale + 0.6903)) * ao);
  let ambient = textureLoad(tAmbient, px, 0).rgb;
  light += ambient * pale / PI * bounce;
  if (through > 0.0) { light += ambient * pale * through * 0.35 / PI * ao; }

  // Lanterns and fires.
  for (var i = 0u; i < u32(env.counts.x); i++) {
    let lamp = lamps[i];
    let d = lamp.pos - p;
    let d2 = dot(d, d);
    if (d2 > lamp.reach * lamp.reach) { continue; }
    let ld = d / sqrt(d2);
    let fall = sq(sat(1.0 - sq(d2 / (lamp.reach * lamp.reach)))) / max(d2, lamp.size * lamp.size);
    let nld = sat(dot(n, ld));
    let h = normalize(v + ld);
    let s = ggx(sat(dot(n, h)), nld, nv, max(a, 0.02));
    let f = f0 + (1.0 - f0) * pow(1.0 - sat(dot(v, h)), 5.0);
    light += lamp.color * fall * (nld * (albedo / PI + min(f * s.d * s.v, vec3f(8.0))) + through * 0.15 * albedo / PI) * mix(1.0, ao, 0.6);
  }

  // Mirror light: what the picture itself can show, else the sky, dimmed where the surroundings close in.
  let r0 = reflect(-v, n);
  let spec = envBrdf(f0, rough, nv);
  let open = sat(luma(ambient) / max(luma(env.skyLight.rgb), 1e-5) * 1.3);
  let horizon = sq(sat(1.0 + dot(r0, n)));
  let specAo = sat(pow(nv + ao, exp2(-16.0 * rough - 1.0)) - 1.0 + ao) * mix(open, 1.0, 0.15) * horizon;
  var mirror = skyColor(tSky, sLinear, normalize(vec3f(r0.x, max(r0.y, 0.01), r0.z)), rough) * specAo;
  if (rough < 0.42) {
    // Tilting the facet and not the ray draws the image out towards the viewer, as wet stone does.
    let j = (vec3f(noise, 0.5, ign(at.yx + 47.0, u32(env.clock.y))) - 0.5) * a * 0.95;
    let dir = reflect(-v, normalize(n + j));
    let hit = mirrorRay(p + n * 0.02, select(r0, dir, dot(dir, n) > 0.03), rough, noise);
    mirror = mix(mirror, hit.rgb, hit.a * smoothstep(0.42, 0.28, rough));
  }
  light += mirror * spec * select(1.0, 0.2, isLeaf && g.z > 0.98);
  // What the pointer is on: a gold rim, as if a low sun stood behind it, and a breath of gold on its face.
  for (var i = 0u; i < u32(env.counts.z); i++) {
    let lo = env.glowMin[i]; let hi = env.glowMax[i].xyz;
    if (any(p < lo.xyz) || any(p > hi)) { continue; }
    let ground = smoothstep(0.75, 0.95, n.y) * (1.0 - smoothstep(0.25, 0.7, p.y - lo.y));
    light += vec3f(1.0, 0.70, 0.30) * lo.w * (0.018 + 0.7 * pow(1.0 - nv, 3.0)) * (1.0 - ground) * mix(0.4, 1.0, ao);
  }
  if (ANSWERING && env.touched.y > 0.0) {
    let a = answered(p, n, dist);
    light += a.own + a.onIt * (albedo / PI + f0 * 0.05) * mix(1.0, ao, 0.6);
  }
  // Things that shine by themselves keep their colour; the value is stops above the exposed white.
  light += c.rgb * (exp2(e.y * 10.0) - 1.0) * 0.25;
  return vec4f(min(light, vec3f(400.0)), 1.0);
}
`;
/** The same while something answers a tap. Without a tap the compiler leaves all of that out: to be asked alone cost every picture 0.1 ms. */
export const LIGHTING_ANSWERING = LIGHTING.replace("const ANSWERING = false;", "const ANSWERING = true;");
export const LAMP_BYTES = 32;
export const LAMP_BUFFER_BYTES = LAMP_BYTES * MAX_LAMPS;
