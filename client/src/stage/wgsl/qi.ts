import { WHEEL } from "../scene/movers";
import { RELICS, rideOf } from "../scene/relics";
import { FX_HEAD } from "./fx";

/**
 * The qi that carries what floats in the sect: at the forge the relics round the ding, with all that belongs to it.
 *
 *   stream  runs right round under the relics, a few ribbons wound loosely about one another
 *   wake    what each relic draws after it, widest behind it, frayed at its end
 *   rise    threads that leave the fire, turn round it as they climb and join the stream
 *   page    the faint thread under two of the books that climb round the library's pagoda
 *   grit    sand and sparks in the same whirl
 *
 * A ribbon is a real sheet, a few hundred corners long, that bends and twists. It is thin: where it is seen flat one looks
 * through it, where it turns its edge to the eye it closes and shines. That, and the strands in it, make silk of it and not a tube.
 */
const flat = (x: number) => (Number.isInteger(x) ? `${x}.0` : String(Number(x.toFixed(5))));
/** Corners along each kind of ribbon (half of them on the lighter levels), corners across, how many of it: one draw each. */
export const RIBBONS = {
  stream: { along: 300, across: 6, count: 5, first: 0 },
  wake: { along: 46, across: 8, count: RELICS.length, first: 8 },
  rise: { along: 128, across: 6, count: 7, first: 20 },
  page: { along: 120, across: 6, count: 3, first: 28 },
} as const;
const KINDS = [RIBBONS.stream, RIBBONS.wake, RIBBONS.rise, RIBBONS.page];
export const GRIT = 900;
/** Numbers one half of an entry may use. Instance = (2 x entry + 1 for what is in front of the fire) x this + the ribbon's own number. */
export const QI_STRIDE = 32;

/** Where the relics are on the wheel, for whoever lights something as they pass (needs nothing). */
export const WHEEL_CLOCK = /* wgsl */ `
const WHEEL_AT = vec3f(${WHEEL.at.map(flat).join(", ")});
const WHEEL_R = ${flat(WHEEL.radius)}; const WHEEL_TURN = ${flat((Math.PI * 2) / WHEEL.period)};
const RIDERS = array<f32, ${RELICS.length}>(${RELICS.map((r) => flat(rideOf(r).start * Math.PI * 2)).join(", ")});
/** The shorter way round from b to a, -pi to pi. */
fn between(a: f32, b: f32) -> f32 { let d = fract((a - b) / 6.2831853 + 0.5) - 0.5; return d * 6.2831853; }
/** How close the nearest relic is to standing over a place on the ring (its angle): 1 under it, a glow that dies behind it. */
fn passing(angle: f32, wheel: f32) -> f32 {
  var most = 0.0;
  for (var i = 0; i < ${RELICS.length}; i++) {
    let gone = between(RIDERS[i] + WHEEL_TURN * wheel, angle);
    most = max(most, select(exp(-gone * gone * 170.0), exp(-gone * 8.5), gone > 0.0));
  }
  return most;
}
`;

export const QI = /* wgsl */ `
${FX_HEAD}
${WHEEL_CLOCK}
const DIP = vec2f(${WHEEL.dip.map(flat).join(", ")});
/** How far under its middle each relic is carried. */
const UNDER = array<f32, ${RELICS.length}>(${RELICS.map((r) => flat(-r.low[1] * 0.96 + 0.1)).join(", ")});
const GOLD = vec3f(1.0, 0.53, 0.13); const JADE = vec3f(0.40, 1.0, 0.72);
struct Silk {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  /** metres along it, -1 to 1 across it, how much of it is there, its own number */
  @location(2) run: vec4f,
  /** its own light: gold and strong by the fire, jade and faint far from it */
  @location(3) color: vec3f,
  @location(4) light: vec3f,
  /** half its width in metres, how frayed it is, how many strands lie side by side in it */
  @location(5) make: vec3f,
  /** above 0: on the side of the fire this draw is for */
  @location(6) mine: f32,
}
/** Metres a place stands in front of the fire, seen from the eye. */
fn before(p: vec3f, entry: u32) -> f32 { let f = things[entry].at.xz; return dot(p.xz - f, normalize(view.eye.xz - f)); }
fn ringAt(angle: f32) -> vec3f {
  let o = vec2f(cos(angle), sin(angle)) * WHEEL_R;
  return WHEEL_AT + vec3f(o.x, -dot(DIP, o), o.y);
}
/** Slow wandering of a point along a ribbon, about a metre at most, from a few sines that never meet again. */
fn wander(s: f32, k: f32, t: f32) -> vec2f {
  return vec2f(sin(s * 0.31 + k * 2.1 + t * 0.23) + 0.6 * sin(s * 0.73 - k * 1.3 - t * 0.31) + 0.35 * sin(s * 1.57 + k * 5.0 + t * 0.47),
               sin(s * 0.27 - k * 3.7 - t * 0.19) + 0.6 * sin(s * 0.64 + k * 0.9 + t * 0.27) + 0.35 * sin(s * 1.41 - k * 2.0 - t * 0.41));
}
/** A place on a ribbon: the point, and what it has to know of itself. */
struct Spot { p: vec3f, part: f32, half: f32, fray: f32, gold: f32, s: f32 }
fn spotOn(kind: u32, k: f32, u: f32, v: f32, t: f32, wheel: f32, e: u32) -> Spot {
  var o: Spot;
  var mid: vec3f; var out: vec3f; var up = vec3f(0.0, 1.0, 0.0); var twist = 0.0; var bend = 0.0;
  if (kind == 0u) {
    // Round with the wheel, so that a relic always lies in the same bed; what is in the stream slips back under it.
    let own = u * 6.2831853; let angle = own + WHEEL_TURN * wheel;
    let s = own * WHEEL_R;
    var under = 1.5; var bed = 0.0;
    for (var i = 0; i < ${RELICS.length}; i++) { let d = between(own, RIDERS[i]) * WHEEL_R; let w = exp(-d * d / 7.0); under += (UNDER[i] - 1.5) * w; bed += w; }
    out = vec3f(cos(angle), 0.0, sin(angle));
    // Wound about one another, drawn together under each relic. All lengths fit the ring, or its ends would not meet.
    let turns = own * (3.0 + floor(k * 0.5)) + k * 1.2566 + t * 0.11;
    let w = vec2f(sin(own * 5.0 + k * 2.1 + t * 0.23) + 0.6 * sin(own * 12.0 - k * 1.3 - t * 0.31) + 0.35 * sin(own * 25.0 + k * 5.0 + t * 0.47),
                  sin(own * 4.0 - k * 3.7 - t * 0.19) + 0.6 * sin(own * 10.0 + k * 0.9 + t * 0.27) + 0.35 * sin(own * 23.0 - k * 2.0 - t * 0.41));
    let wide = mix(0.85, 0.34, sat(bed));
    mid = ringAt(angle) - up * under + (out * cos(turns) + up * sin(turns) * 0.8) * wide + (out * w.x + up * w.y * 0.7) * mix(0.42, 0.14, sat(bed));
    twist = own * (4.0 + (k % 3.0)) + k * 2.4 + t * 0.13 + 0.9 * w.x;
    o.half = mix(0.34, 0.62, sat(bed)) * (1.0 + 0.35 * w.y);
    o.part = mix(0.52, 1.15, sat(bed)) * (0.80 + 0.35 * sin(own * 7.0 + k * 4.1 - t * 0.17));
    o.fray = 0.55; o.gold = 0.10; o.s = s + t * 0.55; bend = 0.35;
  } else if (kind == 1u) {
    // From under the relic back along the way it came.
    let i = u32(k + 0.5); let long = 7.5 + 1.6 * sin(k * 2.7);
    let back = u * long; let own = RIDERS[i] - (back - 1.5) / WHEEL_R; let angle = own + WHEEL_TURN * wheel;
    out = vec3f(cos(angle), 0.0, sin(angle));
    let w = wander(back * 1.3 + wheel * 0.5, k * 1.7, t) * smoothstep(0.0, 0.8, u);
    mid = ringAt(angle) + up * (-UNDER[i] + 0.12 + 1.0 * u * u + 0.55 * w.y * u) + out * (0.8 * w.x * u);
    twist = 0.35 + 0.5 * sin(k * 3.1) + 1.7 * u * sin(k * 5.3 + 1.0) + 0.7 * w.x * u + 0.18 * sin(t * 0.4 + k);
    o.half = mix(1.05, 0.50, smoothstep(0.1, 1.0, u)) * mix(0.55, 1.0, smoothstep(0.0, 0.16, u));
    o.part = smoothstep(0.0, 0.14, u) * pow(1.0 - u, 1.3) * 1.25;
    o.fray = 0.25 + 1.0 * u; o.gold = 0.22 * (1.0 - u); o.s = back - t * 0.4 + k * 9.0; bend = 0.55;
  } else if (kind == 3u) {
    // Through the places of the two books and on past both, swaying as their mover sways (scene/movers.ts).
    let a = things[e].a; let from_ = things[e].b; let to = things[e].c;
    let far = to.y - from_.y; let more0 = 0.75 / abs(far); let q = mix(-more0, 1.0 + more0, u);
    let bow = clamp(q, 0.0, 1.0) + 0.45 * (q - clamp(q, 0.0, 1.0));
    // Stirred up, the books fly once round the pagoda, and their thread with them (scene/kicks.ts whirl).
    let angle = from_.y + far * q - a.z * sin(6.2831853 * (t / a.w + from_.x)) + job.live[e].y;
    let s = far * q * from_.z; let w = wander(s * 0.8 + k * 5.0, k * 2.3, t);
    out = vec3f(cos(angle), 0.0, sin(angle));
    let near = exp(-sq(far * q * from_.z / 3.0)) + exp(-sq(far * (q - 1.0) * from_.z / 3.0));
    mid = vec3f(things[e].at.x, mix(from_.w, to.w, bow) - mix(0.5, 0.95, sat(near)) + job.live[e].z, things[e].at.z) + out * (mix(from_.z, to.z, bow) + w.x * mix(0.75, 0.3, sat(near)) + 0.35 * (k - 1.0)) + up * w.y * mix(0.6, 0.2, sat(near));
    twist = s * 0.21 + k * 2.1 + t * 0.12 + w.y * 0.8;
    o.half = mix(0.40, 0.85, sat(near)) * (1.0 + 0.3 * w.y); o.part = 1.15 * smoothstep(0.0, 0.3, u) * smoothstep(1.0, 0.7, u) * mix(0.6, 1.0, sat(near));
    o.fray = 0.9; o.gold = 0.0; o.s = s - t * 0.45 * sign(far) + k * 11.0; bend = 0.4;
  } else {
    // Out of the fire: it climbs in the draught, turning fast, then the wheel takes it outward and lays it into the stream.
    let q = u; let lean = 0.10 * sin(t * 0.21 + k * 2.0);
    let own = k * ${flat((Math.PI * 2) / RIBBONS.rise.count)} + 0.35 * sin(k * 7.7); let home = own + WHEEL_TURN * wheel + lean;
    let angle = home + (3.3 + 0.6 * sin(k * 4.4)) * pow(1.0 - q, 1.5) + 0.5 * (1.0 - q);
    out = vec3f(cos(angle), 0.0, sin(angle));
    let r = 1.1 + (WHEEL_R - 1.1) * pow(q, 1.55);
    let w = wander(q * 17.0 - t * 0.8, k * 1.9 + 3.0, t) * (0.25 + 0.75 * sin(3.14159 * q));
    let y = mix(${flat(102.4)}, ringAt(home).y - 1.7, smoothstep(0.0, 1.0, q)) + (4.6 + 4.2 * fract(k * 0.618 + 0.2)) * pow(sin(3.14159 * pow(q, 0.8)), 1.15);
    mid = vec3f(WHEEL_AT.x, y, WHEEL_AT.z) + out * r + out * w.x * 0.55 + up * w.y * 0.50;
    twist = k * 1.9 + q * 5.0 + t * 0.17 + 0.8 * w.y;
    // Here it gathers, there it is stretched thin.
    let swell = sin(q * 9.0 - t * 0.35 + k * 2.7) + 0.5 * sin(q * 23.0 - t * 0.6 + k * 4.9);
    o.half = mix(0.24, 0.74, smoothstep(0.0, 0.8, q)) * (1.0 + 0.25 * w.x + 0.22 * swell);
    o.part = smoothstep(0.02, 0.14, q) * (0.80 + 0.30 * swell) * mix(1.15, 0.35, smoothstep(0.75, 1.0, q)) * smoothstep(1.0, 0.93, q);
    o.fray = mix(0.25, 0.7, q); o.gold = 1.0 - smoothstep(0.22, 0.80, q); o.s = q * 28.0 - t * 1.5 + k * 13.0; bend = 0.4;
  }
  let across = out * cos(twist) + up * sin(twist); let off = up * cos(twist) - out * sin(twist);
  // The sheet is hollow across, more in some places than in others, and its rims lift.
  let curl = bend * sin(o.s * 0.21 + k * 3.3 + t * 0.2) + 0.25 * sin(o.s * 0.9 + v * 1.6 + k);
  o.p = mid + across * (v * o.half) + off * (o.half * (curl * (v * v - 0.33) + 0.16 * sin(v * 3.1 + o.s * 0.55 + t * 0.6)));
  return o;
}
@vertex fn silk(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Silk {
  let number = ii % ${QI_STRIDE}u; let entry = ii / ${2 * QI_STRIDE}u;
  let kind = select(select(select(3u, 2u, number < ${RIBBONS.page.first}u), 1u, number < ${RIBBONS.rise.first}u), 0u, number < ${RIBBONS.wake.first}u);
  let along = array<f32, 4>(${KINDS.map((r) => flat(r.along)).join(", ")})[kind] * select(0.5, 1.0, job.size.z >= 1.0);
  let wide = array<f32, 4>(${KINDS.map((r) => flat(r.across)).join(", ")})[kind];
  let k = f32(number - array<u32, 4>(${KINDS.map((r) => `${r.first}u`).join(", ")})[kind]);
  let cell = vi / 6u; let corner = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, 1.0), vec2f(0.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0))[vi % 6u];
  let u = (f32(cell / u32(wide)) + corner.x) / along; let v = (f32(cell % u32(wide)) + corner.y) / wide * 2.0 - 1.0;
  let t = job.wind.w; let wheel = job.spare.x;
  let a = spotOn(kind, k, u, v, t, wheel, entry);
  let e = 0.35 / along; let f = 0.06;
  let du = spotOn(kind, k, u + e, v, t, wheel, entry).p - a.p; let dv = spotOn(kind, k, u, v + f, t, wheel, entry).p - a.p;
  var o: Silk;
  o.clip = view.viewProj * vec4f(a.p, 1.0);
  o.world = a.p; o.normal = normalize(cross(du, dv) + vec3f(1e-7, 0.0, 0.0));
  let there = a.part * job.live[entry].x;
  o.run = vec4f(a.s, v, there, k + f32(kind) * 17.0);
  o.mine = select(before(a.p, entry), 1.0, kind == 3u) * select(-1.0, 1.0, (ii / ${QI_STRIDE}u) % 2u == 1u);
  o.make = vec3f(a.half, a.fray, select(3.0, 5.0, kind == 1u));
  o.color = mix(JADE, GOLD * 2.7, a.gold) * select(1.0 + 1.7 * job.live[entry].y, 1.0, kind == 3u);
  // Thin smoke passes the sun on towards the eye, and the fire's light, and is as blue as the sky in the shade.
  let d = normalize(a.p - view.eye.xyz); let c = dot(d, env.sunDir.xyz);
  let fire = things[entry].at.xyz - a.p;
  o.light = env.sunLight.rgb * sunAt(a.p) * (0.55 * lobe(c, 0.55) + 0.06) + skyOn() * 0.12
    + vec3f(1.0, 0.42, 0.13) * job.size.y * select(17.0 / (dot(fire, fire) + 22.0), 0.0, kind == 3u);
  return o;
}
@fragment fn thread(v: Silk) -> Laid {
  let to = v.world - view.eye.xyz; let z = length(to); let d = to / z;
  // How much of a strand one pixel covers: finer ones than that are left out before they could flicker.
  let wideAcross = fwidth(v.run.y); let wideAlong = fwidth(v.run.x);
  let depth = textureLoad(tDepth, vec2i(v.clip.xy), 0);
  var limit = 1e6;
  if (depth > 0.0) { limit = distance(worldAt(v.clip.xy, depth), view.eye.xyz); }
  let soft = sat((limit - z) / 0.5) * smoothstep(1.5, 6.0, z);
  if (soft * v.run.z <= 0.0 || v.mine < 0.0) { discard; }
  let t = job.wind.w; let s = v.run.x; let half = v.make.x;
  let lod = clamp(log2(max(wideAlong * 7.0, wideAcross * half * 26.0)) + 1.0, 0.0, 4.0);
  // Drawn out along the way it flows: a slow swell, and the strands, bent by it.
  let slow = noiseAt(vec3f(s * 0.045, v.run.y * half * 0.16 + v.run.w * 0.37, t * 0.016), lod);
  let fine = noiseAt(vec3f(s * 0.11 + slow.b * 0.25, v.run.y * half * 0.75 + slow.a * 0.5 + v.run.w * 0.21, t * 0.03 + 0.4), lod);
  let bent = v.run.y + slow.b * 1.1 + fine.a * 0.5;
  let strand = 0.5 + 0.5 * cos(bent * 3.14159 * v.make.z); let hair = 0.5 + 0.5 * cos(bent * 3.14159 * v.make.z * 3.3 + slow.r * 9.0);
  let coarse = smoothstep(0.9, 0.35, wideAcross * v.make.z); let thin = smoothstep(0.9, 0.35, wideAcross * v.make.z * 3.3);
  let body = mix(0.40, pow(max(strand, 0.0), 2.6), coarse) + 0.55 * mix(0.30, pow(max(hair, 0.0), 5.0), thin) * coarse + 0.16;
  // It ends in the air like ink in water: its rims and its thin places are eaten into.
  let rim = 1.0 - abs(v.run.y);
  let eaten = smoothstep(0.0, 0.55, rim + (slow.a * 1.2 + fine.b * 1.5) * v.make.y - 0.12 * v.make.y) * smoothstep(0.0, 0.34, rim);
  let veil = sat(0.62 + slow.r * 1.5 + fine.g * 1.3);
  // Seen flat it is clear, seen along its face it closes. Where it turns away for good it thins out again, or its edge would cut.
  let facing = abs(dot(normalize(v.normal), d));
  let fold = min(1.0 / (facing + 0.17), 3.6) / 1.75 * smoothstep(0.0, 0.20, facing);
  let thick = body * eaten * veil * fold * v.run.z * soft;
  let cover = 1.0 - exp(-thick * 0.34);
  // Its own light: strongest where the strands lie close. The rest is what falls on it.
  let own = v.color * (0.42 + 1.15 * sq(sat(thick * 0.55))) * job.size.y * 1.25;
  let c = hazed(vec4f((own + v.light * 0.9) * cover, cover * 0.5), v.clip.xy, z, d);
  if (cover < 0.003) { discard; }
  return Laid(c, job.size.w * (0.085 + 0.075 * sat(cover * 3.0)));
}

struct Grain {
  @builtin(position) clip: vec4f,
  /** from its middle in pixels: along the way it came (x), beside it (y) */
  @location(0) at: vec2f,
  @location(1) @interpolate(flat) color: vec4f,
  /** metres to it, its radius in pixels */
  @location(2) @interpolate(flat) make: vec2f,
}
struct Loose { p: vec3f, there: f32 }
fn looseAt(i: f32, wheel: f32, floor0: f32) -> Loose {
  let life = 11.0 + 9.0 * more(i, 2.0); let lap = wheel / life + more(i, 3.0); let age = fract(lap); let turn = floor(lap);
  let r3 = more(i, 4.0);
  let r = mix(8.5, 19.5, sqrt(more(i + turn * 7.0, 5.0))) + 1.4 * sin(age * 3.0 + r3 * 6.0);
  let angle = 6.2831853 * more(i + turn * 3.0, 6.0) + WHEEL_TURN * wheel + age * life * 0.085 * pow(16.0 / r, 1.3);
  let high = (0.4 + 6.5 * r3 * r3) * age * age * (1.6 - 0.6 * age) + 0.16 * sin(wheel * 0.9 + i) * age;
  return Loose(vec3f(WHEEL_AT.x + cos(angle) * r, floor0 + 0.03 + high, WHEEL_AT.z + sin(angle) * r), smoothstep(0.0, 0.10, age) * smoothstep(1.0, 0.72, age));
}
/** The smoothing over time would keep a grain wherever it has been: so many seconds of its way are said to be lively too. */
const TRAIL = 0.15;
/** Sand, crumbs and sparks that the wheel lifts off the paving: they go round with it, the inner ones faster, and rise as they go. */
@vertex fn grit(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Grain {
  let i = f32(ii % 4096u); let entry = ii / 8192u;
  let r0 = more(i, 1.0); let r1 = more(i, 2.0); let r2 = more(i, 3.0); let t = job.wind.w;
  let now = looseAt(i, job.spare.x, things[entry].a.x); let was = looseAt(i, job.spare.x - TRAIL, things[entry].a.x);
  let p = now.p; let there = now.there * job.live[entry].x; let spark = step(0.80, r0);
  let z = distance(p, view.eye.xyz); let pixel = z / (view.proj.y * 0.5 * view.size.y);
  // Never smaller than a pixel: a smaller one is drawn as large and as much fainter.
  let true0 = mix(0.012, 0.034, more(i, 7.0)) * mix(1.0, 0.75, spark) / pixel; let size = max(true0, 0.8);
  let a = view.viewProj * vec4f(p, 1.0); let b = view.viewProj * vec4f(was.p, 1.0);
  var back = (b.xy / max(b.w, 0.1) - a.xy / max(a.w, 0.1)) * 0.5 * view.size.xy;
  var long = length(back); back = select(vec2f(1.0, 0.0), back / max(long, 1e-3), long > 0.05);
  if (distance(p, was.p) > 2.0) { long = 0.0; }
  let corner = vec2f(select(-size - 1.0, long + size + 1.0, (vi & 1u) == 1u), select(-1.0, 1.0, vi > 1u) * (size + 1.0));
  var o: Grain;
  o.clip = vec4f(a.xy + (back * corner.x + vec2f(-back.y, back.x) * corner.y) * 2.0 * view.size.zw * a.w, a.zw);
  if (a.w < 1.0 || there <= 0.0 || (before(p, entry) > 0.0) != ((ii / 4096u) % 2u == 1u)) { o.clip = vec4f(0.0, 0.0, -1.0, 1.0); }
  o.at = corner; o.make = vec2f(z, size);
  let fire = things[entry].at.xyz - p; let share = sq(min(true0 / size, 1.0)) * there;
  let lit = vec3f(0.34, 0.30, 0.25) * (env.sunLight.rgb * sunAt(p) * 0.45 + skyOn() * 0.5 + vec3f(1.0, 0.42, 0.13) * job.size.y * 130.0 / (dot(fire, fire) + 12.0));
  let glow = mix(vec3f(1.0, 0.30, 0.05), vec3f(1.0, 0.62, 0.24), r1) * (2.2 + 1.6 * sin(t * (2.0 + 3.0 * r2) + i)) * job.size.y;
  o.color = vec4f(mix(lit, glow, spark) * share, share * mix(0.9, 0.2, spark));
  return o;
}
@fragment fn grain(v: Grain) -> Laid {
  let depth = textureLoad(tDepth, vec2i(v.clip.xy), 0);
  if (depth > 0.0 && distance(worldAt(v.clip.xy, depth), view.eye.xyz) < v.make.x) { discard; }
  let c = v.color * smoothstep(v.make.y + 0.5, v.make.y - 0.5, length(v.at));
  return Laid(c, 0.34 * job.size.w * step(abs(v.at.y), v.make.y + 0.7));
}
`;
