import { envBlock } from "../../passes/frame";
import { COMMON } from "../common";

/**
 * Clear air after Hillaire (EGSR 2020): what is left of sunlight after crossing it, the light that bounced
 * more than once, and the whole sky seen from the sect. Kilometres from the centre of the earth.
 */
export const ATMOSPHERE = /* wgsl */ `
const R_GROUND = 6360.0;
const R_TOP = 6460.0;
/** The sect stands this high, on top of most of the haze. */
const EYE_KM = 1.75;
/** Sunlight above the air, lux per linear sRGB channel (sums to 132,550 lx). */
const SOLAR = vec3f(144810.0, 129444.0, 127098.0);
const RAY_S = vec3f(0.005802, 0.013558, 0.0331);
/** The table of light that bounced more than once holds it so many times over. */
const MULTI_UP = 16384.0;

struct Medium { ray: vec3f, mie: f32, ext: vec3f }
fn mediumAt(h: f32) -> Medium {
  let r = RAY_S * exp(-h / 8.0);
  let m = exp(-h / 1.2) * 2.2;
  let o = vec3f(0.00065, 0.001881, 0.000085) * max(0.0, 1.0 - abs(h - 25.0) / 15.0);
  return Medium(r, 0.003996 * m, r + 0.00444 * m + o);
}
/** Distance from inside the ball of radius R to its surface along mu, or -1 when the ray misses it. */
fn toBall(r: f32, mu: f32, R: f32) -> f32 {
  let d = r * r * (mu * mu - 1.0) + R * R;
  if (d < 0.0) { return -1.0; }
  let s = sqrt(d);
  let near = -r * mu - s;
  if (near > 0.0) { return near; }
  return -r * mu + s;
}
fn hitsGround(r: f32, mu: f32) -> bool { return mu < 0.0 && r * r * (mu * mu - 1.0) + R_GROUND * R_GROUND >= 0.0; }
fn airUv(r: f32, mu: f32) -> vec2f {
  let H = sqrt(R_TOP * R_TOP - R_GROUND * R_GROUND);
  let rho = sqrt(max(r * r - R_GROUND * R_GROUND, 0.0));
  let d = max(-r * mu + sqrt(max(r * r * (mu * mu - 1.0) + R_TOP * R_TOP, 0.0)), 0.0);
  let lo = R_TOP - r;
  return vec2f((d - lo) / max(rho + H - lo, 1e-4), rho / H);
}
/** Sunlight left at radius r, with the earth's edge as soft as the sun is wide. */
fn sunThrough(tex: texture_2d<f32>, s: sampler, r: f32, mu: f32) -> vec3f {
  let edge = -sqrt(max(1.0 - sq(R_GROUND / r), 0.0));
  return textureSampleLevel(tex, s, airUv(r, max(mu, edge)), 0.0).rgb * smoothstep(-0.0065, 0.0065, mu - edge);
}
fn phaseRay(c: f32) -> f32 { return 3.0 / (16.0 * PI) * (1.0 + c * c); }
fn phaseMie(c: f32) -> f32 {
  let g = 0.8;
  return 3.0 / (8.0 * PI) * (1.0 - g * g) * (1.0 + c * c) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * c, 1.5));
}
`;

export const TRANSMITTANCE = /* wgsl */ `
${COMMON}
${ATMOSPHERE}
@group(0) @binding(0) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = vec2f(id.xy) / (vec2f(textureDimensions(dst)) - 1.0);
  let H = sqrt(R_TOP * R_TOP - R_GROUND * R_GROUND);
  let rho = H * uv.y;
  let r = sqrt(rho * rho + R_GROUND * R_GROUND);
  let lo = R_TOP - r;
  let d = lo + uv.x * (rho + H - lo);
  var mu = 1.0;
  if (d > 0.0) { mu = clamp((H * H - rho * rho - d * d) / (2.0 * r * d), -1.0, 1.0); }
  var sum = vec3f(0.0);
  const N = 64;
  for (var i = 0; i < N; i++) {
    let t = d * (f32(i) + 0.5) / f32(N);
    let h = sqrt(r * r + t * t + 2.0 * r * mu * t) - R_GROUND;
    sum += mediumAt(max(h, 0.0)).ext * d / f32(N);
  }
  textureStore(dst, id.xy, vec4f(exp(-sum), 1.0));
}
`;

export const MULTI = /* wgsl */ `
${COMMON}
${ATMOSPHERE}
@group(0) @binding(0) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(1) var tAir: texture_2d<f32>;
@group(0) @binding(2) var s: sampler;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / vec2f(textureDimensions(dst));
  let mu = uv.x * 2.0 - 1.0;
  let r = R_GROUND + 0.01 + uv.y * (R_TOP - R_GROUND - 0.02);
  let sun = vec3f(sqrt(1.0 - mu * mu), mu, 0.0);
  var second = vec3f(0.0); var again = vec3f(0.0);
  const D = 64;
  for (var i = 0; i < D; i++) {
    let y = 1.0 - 2.0 * (f32(i) + 0.5) / f32(D);
    let a = f32(i) * 2.39996323;
    let dir = vec3f(sqrt(1.0 - y * y) * cos(a), y, sqrt(1.0 - y * y) * sin(a));
    let ground = hitsGround(r, dir.y);
    let len = select(toBall(r, dir.y, R_TOP), toBall(r, dir.y, R_GROUND), ground);
    var through = vec3f(1.0); var one = vec3f(0.0); var l = vec3f(0.0);
    const N = 20;
    let ds = len / f32(N);
    for (var k = 0; k < N; k++) {
      let p = vec3f(0.0, r, 0.0) + dir * ds * (f32(k) + 0.5);
      let rp = length(p); let m = mediumAt(rp - R_GROUND);
      let scat = m.ray + m.mie;
      let step = exp(-m.ext * ds);
      let gain = through * (scat - scat * step) / m.ext;
      one += gain;
      l += gain * sunThrough(tAir, s, rp, dot(p, sun) / rp) / (4.0 * PI);
      through *= step;
    }
    // The floor is the cloud sea, so it gives most of the light back.
    if (ground) {
      let p = vec3f(0.0, r, 0.0) + dir * len; let rp = length(p); let c = dot(p, sun) / rp;
      l += through * 0.75 / PI * max(c, 0.0) * sunThrough(tAir, s, R_GROUND + 0.02, c);
    }
    second += l / f32(D); again += one / f32(D);
  }
  // With the sun ten degrees down these are too small for a half float: green and blue would go out before red does.
  textureStore(dst, id.xy, vec4f(second / (1.0 - min(again, vec3f(0.98))) * MULTI_UP, 1.0));
}
`;

/** Where a direction lies in the sky picture: turn from the sun across, height up, finest at the horizon. */
export const SKY_VIEW = /* wgsl */ `
fn skyViewUv(d: vec3f, sun: vec3f, wide: f32) -> vec2f {
  let a = normalize(d.xz + vec2f(1e-6, 0.0)); let b = normalize(sun.xz + vec2f(1e-6, 0.0));
  let turn = acos(clamp(dot(a, b), -1.0, 1.0)) / PI;
  let h = asin(clamp(d.y, -1.0, 1.0)) / (0.5 * PI);
  return vec2f((turn * (wide - 1.0) + 0.5) / wide, 0.5 + 0.5 * sign(h) * sqrt(abs(h)));
}
`;

export const SKY_BUILD = /* wgsl */ `
${COMMON}
${envBlock().wgsl}
${ATMOSPHERE}
@group(0) @binding(0) var<uniform> env: Env;
@group(0) @binding(1) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var tAir: texture_2d<f32>;
@group(0) @binding(3) var tMulti: texture_2d<f32>;
@group(0) @binding(4) var s: sampler;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = vec2f(textureDimensions(dst));
  let turn = f32(id.x) / (size.x - 1.0) * PI;
  let v = (f32(id.y) + 0.5) / size.y * 2.0 - 1.0;
  let h = sign(v) * v * v * 0.5 * PI;
  let dir = vec3f(cos(h) * cos(turn), sin(h), cos(h) * sin(turn));
  let sun = vec3f(sqrt(max(1.0 - sq(env.day.y), 0.0)), env.day.y, 0.0);
  // The moon stands across from the sun, near enough.
  let moon = vec3f(-sqrt(max(1.0 - sq(env.moon.y), 0.0)), env.moon.y, 0.0);
  let r = R_GROUND + EYE_KM;
  let ground = hitsGround(r, dir.y);
  let len = select(toBall(r, dir.y, R_TOP), toBall(r, dir.y, R_GROUND), ground);
  let c = dot(dir, sun); let cm = dot(dir, moon);
  var through = vec3f(1.0); var l = vec3f(0.0); var before = 0.0;
  const N = 40;
  for (var i = 0; i < N; i++) {
    let next = len * sq(f32(i + 1) / f32(N));
    let ds = next - before;
    let p = vec3f(0.0, r, 0.0) + dir * (before + ds * 0.4);
    before = next;
    let rp = length(p); let m = mediumAt(max(rp - R_GROUND, 0.0)); let mu = dot(p, sun) / rp;
    let high = (rp - R_GROUND) / (R_TOP - R_GROUND);
    var light = sunThrough(tAir, s, rp, mu) * (m.ray * phaseRay(c) + m.mie * phaseMie(c));
    light += textureSampleLevel(tMulti, s, vec2f(mu * 0.5 + 0.5, high), 0.0).rgb * (m.ray + m.mie) / MULTI_UP;
    // Each light's sky is put right by its own height: twilight and moonlight fill the same air.
    light *= env.air.rgb;
    if (env.day.w > 0.0) {
      let mm = dot(p, moon) / rp;
      light += env.moonAir.rgb * env.day.w * (sunThrough(tAir, s, rp, mm) * (m.ray * phaseRay(cm) + m.mie * phaseMie(cm))
        + textureSampleLevel(tMulti, s, vec2f(mm * 0.5 + 0.5, high), 0.0).rgb * (m.ray + m.mie) / MULTI_UP);
    }
    let step = exp(-m.ext * ds);
    l += through * (light - light * step) / m.ext;
    through *= step;
  }
  // Exposed here, so faint twilight keeps its steps in a half float.
  textureStore(dst, id.xy, vec4f(l * SOLAR * env.clock.w, 1.0));
}
`;

/** The same picture as thick air hands it on: every direction gathers a wide cone of sky. Small, so it is read once per ray. */
export const SKY_GLOW = /* wgsl */ `
${COMMON}
${envBlock().wgsl}
${SKY_VIEW}
@group(0) @binding(0) var<uniform> env: Env;
@group(0) @binding(1) var tSkyView: texture_2d<f32>;
@group(0) @binding(2) var s: sampler;
@group(0) @binding(3) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = vec2f(textureDimensions(dst));
  let turn = f32(id.x) / (size.x - 1.0) * PI;
  let v = (f32(id.y) + 0.5) / size.y * 2.0 - 1.0;
  let h = sign(v) * v * v * 0.5 * PI;
  let sun = vec3f(env.day.xz, 0.0) / max(length(env.day.xz), 1e-4);
  let side = vec2f(-sun.y, sun.x);
  let flat = sun.xy * cos(turn) + side * sin(turn);
  let b = basis(vec3f(flat.x * cos(h), sin(h), flat.y * cos(h)));
  let floorLight = (env.sunLight.rgb * max(env.sunDir.y, 0.0) * 0.7 + env.skyLight.rgb * 0.8) / PI;
  var sum = vec3f(0.0); var w = 0.0;
  for (var i = 0u; i < 96u; i++) {
    let o = vogel(i, 96u, 0.0) * 0.95;
    let d = normalize(b * vec3f(o, 1.0));
    let k = exp(-dot(o, o) * 3.4);
    var c = floorLight;
    if (d.y > 0.0) { c = textureSampleLevel(tSkyView, s, skyViewUv(vec3f(d.x, max(d.y, 0.0015), d.z), env.day.xyz, 192.0), 0.0).rgb; }
    sum += c * k; w += k;
  }
  textureStore(dst, id.xy, vec4f(sum / w, 1.0));
}
`;

/** Everything behind the clouds: air, high thin cloud, moon. Needs env, tSkyView, tAir, tNoise, tMoon, sClamp, sWrap. */
export const SKY = /* wgsl */ `
fn clearSky(d: vec3f) -> vec3f {
  return textureSampleLevel(tSkyView, sClamp, skyViewUv(vec3f(d.x, max(d.y, 0.0015), d.z), env.day.xyz, 192.0), 0.0).rgb;
}
/**
 * The air right over the far edge of the sea of cloud. It is lit by that sea as much as by the sky, so by day it is pale
 * and not as blue as the sky's own rim, and by moonlight grey and not brown. Dawn and dusk keep their colours.
 */
fn rimAir(d: vec3f) -> vec3f {
  let c = clearSky(normalize(vec3f(d.x, 0.012, d.z)));
  let day = smoothstep(0.15, 0.42, env.day.y); let night = smoothstep(-0.10, -0.22, env.day.y) * smoothstep(0.06, 0.20, env.moon.y);
  return mix(c, luma(c) * mix(vec3f(0.80, 0.98, 1.36), vec3f(1.05, 1.0, 0.97), day), 0.75 * max(day, night));
}
/** Ice cloud eight kilometres up: long combed streaks. It meets the sun before the mountains do. */
fn highCloud(d: vec3f) -> vec4f {
  if (d.y < 0.012 || env.air.w <= 0.0) { return vec4f(0.0); }
  let h = 6.6;
  let t = (sqrt(sq((R_GROUND + EYE_KM) * d.y) + h * (2.0 * (R_GROUND + EYE_KM) + h)) - (R_GROUND + EYE_KM) * d.y);
  let q = d.xz * t + env.clock.x * vec2f(0.012, 0.004);
  let comb = vec2f(q.x * 0.82 + q.y * 0.57, q.y * 0.82 - q.x * 0.57);
  let lod = log2(1.0 + t * 0.03);
  let bend = (textureSampleLevel(tNoise, sWrap, vec3f(comb * 0.011, 0.31), lod).b - 0.5) * 9.0;
  let wide = textureSampleLevel(tNoise, sWrap, vec3f(comb.x * 0.0036, (comb.y + bend) * 0.0125, 0.67), lod).b;
  let thin = textureSampleLevel(tNoise, sWrap, vec3f(comb.x * 0.012, (comb.y + bend * 0.6) * 0.075, 0.13), lod);
  let cover = smoothstep(0.47, 0.80, wide) * smoothstep(0.18, 0.95, thin.b * 0.65 + thin.a * 0.35 + (wide - 0.5));
  let a = cover * env.air.w * smoothstep(0.012, 0.10, d.y);
  if (a <= 0.001) { return vec4f(0.0); }
  let up = R_GROUND + EYE_KM + h;
  let c = dot(d, env.sunDir.xyz);
  let sun = SOLAR * env.clock.w * (env.air.rgb * sunThrough(tAir, sClamp, up, env.day.y) + env.moonAir.rgb * env.day.w * sunThrough(tAir, sClamp, up, env.moon.y));
  let shine = sun * (0.055 + 0.11 * pow(sat(c * 0.5 + 0.5), 6.0) + 0.5 * pow(sat(c), 40.0));
  return vec4f((shine + clearSky(vec3f(d.x * 0.3, 0.8, d.z * 0.3)) * 0.7) * a, a * 0.55);
}
/**
 * What the moon sends towards the eye beside its own face: a breath of it in clear air, far more in ice cloud, whose
 * crystals bend the light only a little. Close to the rim it is white, further out it has a faint brown ring.
 */
fn moonHalo(d: vec3f, veil: f32) -> vec3f {
  let night = smoothstep(0.02, -0.06, env.day.y) * smoothstep(-0.03, 0.03, env.moon.y);
  if (night <= 0.0) { return vec3f(0.0); }
  let off = max(acos(clamp(dot(d, env.moon.xyz), -1.0, 1.0)) / env.moon.w - 0.96, 0.0);
  let ring = exp(-sq((off - 0.62) / 0.34));
  let tint = mix(vec3f(0.90, 0.97, 1.06), vec3f(1.05, 0.84, 0.64), ring * 0.55);
  let clear = 0.050 * exp(-off * 3.4) + 0.021 * exp(-off * 0.95) + 0.006 * exp(-off * 0.33);
  let cloud = 0.44 * exp(-off * 2.6) + 0.36 * exp(-off * 0.85) + 0.10 * exp(-off * 0.30);
  return env.moonLight.rgb * night * (tint * (clear + veil * cloud) + veil * ring * vec3f(0.030, 0.012, 0.0));
}
fn moonFace(d: vec3f) -> vec4f {
  let m = env.moon.xyz; let r = env.moon.w;
  if (dot(d, m) < cos(r * 1.02)) { return vec4f(0.0); }
  let side = normalize(cross(vec3f(0.0, 1.0, 0.0), m)); let top = cross(m, side);
  let q = vec2f(dot(d, side), dot(d, top)) / sin(r);
  let rr = length(q);
  // The air it is seen through softens its rim.
  let edge = 1.0 - smoothstep(0.972, 1.004, rr);
  let face = textureSampleLevel(tMoon, sClamp, vec2f(0.5 - q.x * 0.497, 0.5 - q.y * 0.497), 0.0).rgb;
  // Its dark seas a little deeper than the picture has them. It is a ball: a little darker towards the rim.
  return vec4f(face * face * 1.5 * env.moonLight.rgb * (0.66 + 0.34 * pow(max(1.0 - rr * rr, 0.0), 0.35)), edge);
}
/** \`far\`: what shines from behind the air (stars), for the picture alone. */
fn skyBehind(d: vec3f, far: vec3f) -> vec3f {
  var c = clearSky(d);
  let mu = max(d.y, 0.0);
  // It sinks behind the haze over the sea, not in front of it.
  let moon = moonFace(d) * vec4f(1.0, 1.0, 1.0, smoothstep(-0.004, 0.012, d.y));
  let ice = highCloud(d);
  // Thin cloud dims a bright small thing behind it more than the wide sky: what it takes out of the way goes into the halo.
  let veil = ice.a / 0.55;
  c += far * exp(-2.4 * veil);
  let halo = moonHalo(d, veil);
  if (moon.a + halo.g > 0.0) {
    let air = textureSampleLevel(tAir, sClamp, airUv(R_GROUND + EYE_KM, mu), 0.0).rgb * smoothstep(-0.002, 0.03, d.y);
    // The bright sky behind the face does not shine through it.
    c = mix(c, c * 0.55, moon.a) + air * (moon.rgb * moon.a * exp(-2.9 * veil) + halo);
  }
  return c * (1.0 - ice.a) + ice.rgb;
}
`;

/**
 * The stars turn round a point high behind the visitor, slowly to and fro: were they to go on round, somebody who has read for
 * a while would find the Milky Way gone from over the summit. passes/temporal.ts asks how far they went since the last picture.
 */
const [SWING, PACE] = [-0.12, 0.01];
export const starAngle = (seconds: number) => SWING * Math.sin(seconds * PACE);
export const STAR_TURN = /* wgsl */ `
fn starAngle(seconds: f32) -> f32 { return ${SWING} * sin(seconds * ${PACE}); }
fn starTurn(d: vec3f, a: f32) -> vec3f {
  let k = vec3f(0.0, 0.6428, 0.7660);
  return d * cos(a) + cross(k, d) * sin(a) + k * dot(k, d) * (1.0 - cos(a));
}
`;

/** Only for the picture itself (the mirrors' small map cannot hold a point). Needs what SKY needs, view, and job (march.ts). */
export const STARS = /* wgsl */ `
/**
 * The way the band of the Milky Way faces, and its thick middle. It rises left of the moon and leans over it, at the summit's
 * stop as in the last picture of all, and comes in from the right on the way there.
 */
const GALAXY = vec3f(0.8247, -0.5455, -0.1491); const BULGE = vec3f(0.0808, 0.3746, -0.9237);
${STAR_TURN}
fn turned(d: vec3f) -> vec3f { return starTurn(d, starAngle(env.clock.x)); }
/** One net of cells over the six faces of a cube, at most one star in each. \`many\`: the share of cells that hold one. */
fn starNet(d: vec3f, cells: f32, many: f32, px: f32, seed: f32, faint: f32) -> vec3f {
  let a = abs(d); var face = 0.0; var q = vec2f(0.0); var m = 0.0;
  if (a.x >= a.y && a.x >= a.z) { m = a.x; face = select(0.0, 1.0, d.x > 0.0); q = d.yz; }
  else if (a.y >= a.z) { m = a.y; face = select(2.0, 3.0, d.y > 0.0); q = d.xz; }
  else { m = a.z; face = select(4.0, 5.0, d.z > 0.0); q = d.xy; }
  // Even steps of angle, not of the plane, so that the cells are about equal.
  let g = atan(q / m) * (4.0 / PI) * 0.5 * cells; let c = floor(g);
  let h = hash33(vec3f(c + 311.0, face * 17.0 + seed));
  if (h.x > many) { return vec3f(0.0); }
  let h2 = hash33(vec3f(c.yx + 97.0, face * 29.0 + seed + 5.0));
  // One in some hundred is bright, as in the sky.
  let bright = pow(h2.x, 26.0);
  // In pixels, so it is a point at any size of the picture and never slips between two.
  let cell = PI * 0.5 / cells / px;
  let off = (g - c - (0.22 + 0.56 * h.yz)) * cell;
  // A point of the finished picture, also where fewer pixels are drawn than it has.
  let wide = (0.48 + 0.55 * bright) * max(job.drawn, 0.6);
  let point = exp(-dot(off, off) / (wide * wide));
  let glare = 0.05 * bright * exp(-length(off) * 0.8) * step(length(off), 5.0);
  let t = env.clock.x;
  let twinkle = 1.0 + mix(0.45, 0.12, sat(d.y * 1.8)) * sin(t * (2.0 + 4.0 * h2.y) + h2.z * 40.0) * sin(t * (0.7 + h2.z) + h2.y * 30.0);
  let warm = mix(mix(vec3f(0.58, 0.72, 1.0), vec3f(1.0, 0.98, 0.95), smoothstep(0.0, 0.55, h2.z)), vec3f(1.0, 0.70, 0.42), smoothstep(0.72, 1.0, h2.z));
  return warm * (point + glare) * (faint * (0.15 + 2.6 * h2.x * h2.x * h2.x) + 4.5 * bright) * twinkle;
}
/** Stars and the Milky Way, as bright as they shall look. The first come out while the west still glows. */
fn stars(ray: vec3f) -> vec3f {
  let dusk = sat((-env.day.y - 0.075) / 0.20);
  if (dusk <= 0.0 || ray.y < 0.0) { return vec3f(0.0); }
  let px = 2.0 / (view.size.y * view.proj.y);
  let d = turned(ray);
  // Air near the horizon takes the faint ones, and so does the moon's glow round it.
  let air = smoothstep(0.0, 0.30, ray.y);
  let glow = acos(clamp(dot(ray, env.moon.xyz), -1.0, 1.0));
  let clear = mix(smoothstep(env.moon.w * 1.02, env.moon.w * 3.0, glow), 1.0, step(env.moon.y, -0.05)) * step(env.moon.w * 1.02, glow);
  let lat = dot(d, GALAXY);
  let core = pow(sat(dot(d, BULGE) * 0.5 + 0.5), 3.0);
  // Drawn out along the band: its clouds of stars and its dust lie in the plane of the galaxy.
  let flat = d - GALAXY * lat * 0.45;
  let bend = textureSampleLevel(tNoise, sWrap, flat * 0.80 + 0.13, 0.0);
  let fine = textureSampleLevel(tNoise, sWrap, d * 2.9 + 0.31, 0.0);
  let grain = textureSampleLevel(tNoise, sWrap, d * 9.0 + 0.57, 0.0);
  let band = exp(-sq((lat + (bend.b - 0.5) * 0.12) / mix(0.09, 0.17, core)));
  // Dark lanes run along its middle.
  let lane = smoothstep(0.42, 0.62, bend.a * 0.35 + fine.b * 0.43 + grain.b * 0.22) * exp(-sq((lat - 0.012 + (bend.r - 0.5) * 0.06) / 0.055));
  let cloudy = band * (0.30 + 2.0 * fine.b * bend.b) * (0.35 + 1.3 * grain.b) * (1.0 - 0.92 * lane) * (0.30 + 1.1 * core);
  var c = starNet(d, 26.0, 0.40, px, 3.0, 0.22) * smoothstep(0.0, 0.5, dusk);
  let later = smoothstep(0.25, 1.0, dusk) * air * clear;
  if (later > 0.0) {
    c += starNet(d, 80.0, 0.27 + 0.27 * band * (1.0 - lane), px, 11.0, 0.05) * later;
    c += starNet(d, 230.0, 0.13 + 0.80 * cloudy, px, 23.0, 0.026) * later;
    c += starNet(d, 410.0, 1.2 * cloudy, px, 41.0, 0.030) * later;
    c += mix(vec3f(0.58, 0.70, 1.0), vec3f(1.0, 0.84, 0.74), sat(core * 0.8 + (fine.a - 0.5) * 0.6)) * cloudy * cloudy * 0.075 * later;
  }
  return c * mix(air, 1.0, 0.25) * mix(0.25, 1.0, clear) * step(env.moon.w * 1.02, glow);
}
`;

const SKY_BINDINGS = /* wgsl */ `
@group(0) @binding(0) var<uniform> env: Env;
@group(0) @binding(1) var tSkyView: texture_2d<f32>;
@group(0) @binding(2) var tAir: texture_2d<f32>;
@group(0) @binding(3) var tNoise: texture_3d<f32>;
@group(0) @binding(4) var tMoon: texture_2d<f32>;
@group(0) @binding(5) var sClamp: sampler;
@group(0) @binding(6) var sWrap: sampler;
@group(0) @binding(7) var dst: texture_storage_2d<rgba16float, write>;
`;
/** The sky as mirrors see it, all round. Below the horizon lies the cloud sea, as a flat bright floor. */
export const SKY_MAP = /* wgsl */ `
${COMMON}
${envBlock().wgsl}
${ATMOSPHERE}
${SKY_VIEW}
${SKY_BINDINGS}
${SKY}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let d = octDecode((vec2f(id.xy) + 0.5) / vec2f(textureDimensions(dst))).xzy;
  var c = skyBehind(vec3f(d.x, max(d.y, 0.0), d.z), vec3f(0.0));
  if (d.y < 0.0) {
    let floorLight = (env.sunLight.rgb * max(env.sunDir.y, 0.0) * 0.7 + env.skyLight.rgb * 0.8) / PI;
    c = mix(c, floorLight, 1.0 - exp(d.y * 14.0));
  }
  textureStore(dst, id.xy, vec4f(min(c, vec3f(60.0)), 1.0));
}
`;
/** Each smaller step of that map is the last one, blurred by a wider cone. \`wide\`: cells a side of the first. */
export const skyBlur = (wide: number) => /* wgsl */ `
${COMMON}
${envBlock().wgsl}
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
@group(0) @binding(2) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(3) var<uniform> env: Env;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = vec2f(textureDimensions(dst));
  let d = octDecode((vec2f(id.xy) + 0.5) / size);
  let b = basis(d);
  let wide = 1.9 / size.x + 0.55 * smoothstep(20.0, 2.0, size.x);
  var sum = textureSampleLevel(src, s, octEncode(d), 0.0).rgb; var w = 1.0;
  for (var i = 0u; i < 20u; i++) {
    let o = vogel(i, 20u, 0.37) * wide * 2.2;
    let k = exp(-dot(o, o) / (wide * wide * 2.0));
    sum += textureSampleLevel(src, s, octEncode(normalize(b * vec3f(o, 1.0))), 0.0).rgb * k; w += k;
  }
  // By night the warm rim where the sun went down would stand on every rough stone as golden specks. What is wet or polished
  // reads the first three steps and keeps its shine. (Done here and not where the stone is lit: there it cost 0.1 ms.)
  let step = log2(${wide}.0 / size.x);
  if (step > 2.5 && step < 4.5) { sum *= 1.0 - 0.68 * smoothstep(-0.06, -0.13, env.day.y); }
  textureStore(dst, id.xy, vec4f(sum / w, 1.0));
}
`;
