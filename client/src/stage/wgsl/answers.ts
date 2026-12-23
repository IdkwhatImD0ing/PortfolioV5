import { ANSWERS, type AnswerName } from "../scene/answers";
import { CHIME_SPEED, STROKE_S } from "../scene/kicks";
import { stopOf } from "../scene/layout";
import { touchWgsl } from "./touch";

/**
 * What the things of the sect show when they are tapped (scene/answers.ts), for the shaders. All of it is worked out from
 * the rows of the touch table: the place, the second, the kind. Each answer dies away before its row is let go, so nothing
 * goes out at a blow, and every use of it stands behind a look at how many rows there are: untouched, it costs nothing.
 */
const f = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(Number(v.toFixed(5))));
const vec3 = (v: readonly number[]) => `vec3f(${v.map(f).join(", ")})`;
const of = (name: AnswerName) => ANSWERS.find((a) => a.name === name)!;

/** Runs `body` for every tap of a kind: `tap` is its place and the seconds it has counted, from -`wait` on. */
const each = (table: string, now: string, kind: AnswerName, body: string) => /* wgsl */ `
  for (var i = 0; i < i32(${table}.touched.y); i++) {
    let tap = vec4f(${table}.taps[i].xyz, ${now} - ${table}.taps[i].w);
    if (${table}.tapKind[i] != TAP_${kind} || tap.w < ${f(-(of(kind).wait ?? 0))}) { continue; }
    ${body}
  }`;

const S = stopOf("steles");
/** How far the ring from the sword's foot has come: light, dust and banners all go by the one wave. */
const SWORD_FRONT = "fn swordFront(age: f32) -> f32 { return 1.5 + TAP_WAVE[u32(TAP_SWORD)].x * age; }";

/** For the solid surfaces (wgsl/surface.ts, which has the touch table as `air`). */
export const SURFACE_ANSWERS = /* wgsl */ `
/** How brightly a stroke still shows that many seconds later: up as the hand goes by (the page tells of it every 60 ms), down in its own time. */
fn strokeLeft(age: f32) -> f32 { return smoothstep(0.0, 0.14, age) * sq(1.0 - sat(age / ${f(STROKE_S)})); }
/** The letters of the steles: how many times as bright they are. They go out before the wave and are written anew from the top. */
fn written(p: vec3f, t: f32) -> f32 {
  var k = 1.0; var more = 0.0;
  ${each("air", "t", "LETTERS", /* wgsl */ `
    let left = 1.0 - smoothstep(${f(of("LETTERS").lasts - 1.6)}, ${f(of("LETTERS").lasts)}, tap.w);
    let since = tap.w - distance(p.xz, tap.xz) / 22.0 - max(192.0 - p.y, 0.0) * 0.17 - 0.25;
    k *= 1.0 - 0.96 * left * smoothstep(-0.95, -0.55, since) * (1.0 - smoothstep(-0.03, 0.05, since));
    more += left * smoothstep(0.0, 0.08, since) * (16.0 * exp(-max(since, 0.0) * 3.2) + 5.0 * exp(-max(since, 0.0) * 0.75));`)}
  var stroke = 0.0;
  for (var i = 0; i < i32(air.touched.x); i++) {
    let s = strokeAt(p, i, t);
    stroke = max(stroke, 17.0 * exp(-sq(s.x / 0.8)) * strokeLeft(s.y));
  }
  more += stroke;
  return k + min(more, 18.0);
}
fn nearSteles(p: vec3f) -> bool { let q = p - ${vec3(S.at)}; return dot(q.xz, q.xz) < ${f(S.radius ** 2)} && abs(q.y - 6.0) < 14.0; }
/** Light that passes through a jade slip as it turns on its cord. home: where the point hung at rest. */
fn chimes(home: vec3f, t: f32) -> f32 {
  let row = vec2f(0.7325, -0.6807); var lit = 0.0;
  ${each("air", "t", "CHIMES", /* wgsl */ `
    let far = abs(dot(home.xz - tap.xz, row)) / ${f(CHIME_SPEED)}; let since = tap.w - far;
    // It comes in at the top, where the cord turns first, and leaves at the foot.
    let run = since - (222.6 - home.y) * 0.055;
    lit += smoothstep(0.0, 0.16, run) * exp(-max(run, 0.0) * 1.15) * (0.62 + 0.38 * cos(run * 4.19)) * (1.0 - smoothstep(${f(of("CHIMES").lasts - 1.2)}, ${f(of("CHIMES").lasts)}, tap.w));`)}
  var stroke = 0.0;
  for (var i = 0; i < i32(air.touched.x); i++) {
    let s = strokeOver(home, 212.6, 223.6, i, t);
    stroke = max(stroke, 0.95 * exp(-sq(s.x / 0.9)) * strokeLeft(s.y));
  }
  lit += stroke;
  return min(lit, 1.5);
}
/** Rings on the face of the great mirror: which way its face leans (in the world), and how high the wave stands. fp: metres a pixel holds. */
fn mirrored(p: vec3f, t: f32, fp: f32) -> vec4f {
  let mid = vec3f(-101.2, 78.75, -208.5); let rim = 3.05;
  var lean = vec3f(0.0); var high = 0.0;
  ${each("air", "t", "MIRROR", /* wgsl */ `
    let c = 1.55; let out = p - tap.xyz; let d = length(out);
    let left = smoothstep(0.0, 0.10, tap.w) * (1.0 - smoothstep(3.0, ${f(of("MIRROR").lasts)}, tap.w)) * exp(-tap.w * 0.28);
    // The train that runs out, longer behind than before, and what the rim sends back of it.
    let k = min(9.0, 1.6 / max(fp, 1e-3)); let x = d - c * tap.w;
    let e = exp(-sq(x / select(0.42, 1.5, x < 0.0))) * left / sqrt(1.0 + 0.9 * d);
    lean += out / max(d, 0.03) * cos(k * x) * e; high += sin(k * x) * e;
    let q = p - mid; let r = length(q); let y = (rim - r) - c * (tap.w - max(rim - distance(tap.xyz, mid), 0.0) / c);
    let g = 0.55 * exp(-sq(y / select(0.35, 0.9, y < 0.0))) * left * smoothstep(0.0, 0.5, r);
    lean -= q / max(r, 0.03) * cos(k * y) * g; high += sin(k * y) * g;`)}
  return vec4f(lean, high);
}
`;

/** Iron that hangs in chains shivers when the sword it holds is struck. For the vertex stage, which has the touch table as `air`. */
export const SHIVER = /* wgsl */ `
fn shiver(p: vec3f, t: f32) -> vec3f {
  var o = vec3f(0.0);
  for (var i = 0; i < i32(air.touched.y); i++) {
    let kind = air.tapKind[i]; let age0 = t - air.taps[i].w;
    let great = kind == TAP_SWORD;
    if ((!great && kind != TAP_SWORDS) || age0 <= 0.0) { continue; }
    // From the blade outwards along the chain: held fast at the blade and where it is made fast to the ground.
    let blade = select(vec2f(select(-15.65, 15.65, p.x > 0.0), 21.84), vec2f(-63.28, -513.28), great);
    let away = p.xz - blade; let r = length(away); let side = vec3f(-away.y, 0.0, away.x) / max(r, 0.1);
    if (r > select(9.0, 42.0, great)) { continue; }
    let high = p.y - select(40.0, 120.0, great);
    let held = select(smoothstep(0.5, 1.6, r) * smoothstep(0.7, 2.2, high), smoothstep(3.6, 8.0, r) * smoothstep(1.8, 5.5, high), great);
    let age = age0 - r / 30.0 - select(length(blade - air.taps[i].xz) / 26.0, 0.0, great);
    if (age <= 0.0) { continue; }
    let long = select(2.6, 8.5, great); let beat = select(3.4, 2.7, great);
    let k = held * smoothstep(0.0, 0.12, age) * exp(-age * 1.25) * (1.0 - smoothstep(2.6, 3.8, age0));
    o += (vec3f(0.0, 1.0, 0.0) * sin(6.2832 * (r / long - age * beat)) + side * 0.8 * sin(6.2832 * (r / long * 0.7 - age * beat * 0.83))) * k * select(0.05, 0.24, great);
  }
  return o;
}
`;

/** For the light (wgsl/light.ts, which has the touch table as `env`): what shines of itself while it answers, and what that throws on its surroundings. */
export const LIGHT_ANSWERS = /* wgsl */ `
${touchWgsl("env")}
${SWORD_FRONT}
/** The light of the ring that leaves the sword: pale, a breath of jade in it. */
const QI_PALE = vec3f(0.80, 1.0, 0.92);
/** Iron that remembers the forge: near white where the light runs, then gold, amber, and a last dull red. */
fn remembered(k: f32) -> vec3f {
  return mix(mix(vec3f(0.55, 0.055, 0.012), vec3f(1.0, 0.36, 0.055), smoothstep(0.03, 0.45, k)), vec3f(1.0, 0.80, 0.50), smoothstep(0.6, 3.2, k)) * k;
}
fn segment(p: vec2f, a: vec2f, b: vec2f) -> f32 { let d = b - a; return distance(p, a + d * sat(dot(p - a, d) / dot(d, d))); }
/** The squared spiral of old bronzes (leiwen, thunder scrolls): how far a place (cells of 1) is from its line. */
fn meander(p: vec2f) -> f32 {
  let cell = floor(p); var q = p - cell;
  if (fract(cell.y * 0.5) > 0.25) { q = 1.0 - q; }
  return min(min(min(segment(q, vec2f(0.0, 0.10), vec2f(0.88, 0.10)), segment(q, vec2f(0.88, 0.10), vec2f(0.88, 0.88))), min(segment(q, vec2f(0.88, 0.88), vec2f(0.14, 0.88)), segment(q, vec2f(0.14, 0.88), vec2f(0.14, 0.34)))),
             min(min(segment(q, vec2f(0.14, 0.34), vec2f(0.63, 0.34)), segment(q, vec2f(0.63, 0.34), vec2f(0.63, 0.64))), segment(q, vec2f(0.63, 0.64), vec2f(0.38, 0.64))));
}
/** The great sword of the arena. fp: metres one pixel holds. */
fn greatSword(p: vec3f, fp: f32, now: f32) -> vec3f {
  let o = p - vec3f(-63.284, 120.0, -513.284);
  let q = vec3f(dot(o, vec3f(0.498, 0.096, -0.862)), dot(o, vec3f(-0.015, 0.995, 0.102)), dot(o, vec3f(0.867, -0.038, 0.496)));
  if (q.y < -1.0 || q.y > 26.4 || abs(q.x) > 6.8 || abs(q.z) > 1.75) { return vec3f(0.0); }
  let wide = mix(2.72, 3.18, (q.y + 7.0) / 31.0); let u = abs(q.x) / wide; let soft = max(fp * 0.7, 0.02);
  // The channel down its middle, cut with thunder scrolls that nobody sees until light runs in them; its two banks; the edges.
  // x: the lines, y: the breath of light round them on the steel.
  var line = vec2f(0.0);
  if (q.y < 23.8 && abs(q.z) < 1.12 && u < 1.03) {
    let cell = 0.44 * wide; let d = select(1.0, meander(vec2f(1.0 - abs(q.x) / cell, q.y / cell)) * cell, u < 0.43);
    let bank = abs(u - 0.46) * wide; let edge = max(1.0 - u, 0.0) * wide;
    line = vec2f(0.8 * exp(-sq(d / (0.035 + soft * 0.75))) + 0.9 * exp(-sq(bank / (0.03 + soft * 0.75))) + 0.8 * exp(-sq(edge / (0.04 + soft * 0.75))),
                 0.045 * exp(-d / 0.16) + 0.07 * exp(-bank / 0.25) + 0.08 * exp(-edge / 0.30)) * smoothstep(-1.0, 1.5, q.y);
  }
  // The two characters on its guard light first: they stand out from the boss they are laid on.
  let name = step(24.0, q.y) * step(abs(q.x), 1.75) * smoothstep(1.60, 1.63, abs(q.z));
  var sum = vec3f(0.0);
  ${each("env", "now", "SWORD", /* wgsl */ `
    // Down it goes, faster and faster, and is at the ground when the ring leaves its foot.
    let u0 = tap.w + ${f(of("SWORD").wait ?? 0)}; let since = u0 - ${f(of("SWORD").wait ?? 0)} * pow(sat((24.5 - q.y) / 24.5), 0.62);
    let left = 1.0 - smoothstep(3.6, ${f(of("SWORD").lasts - 0.4)}, tap.w);
    // It rings: what is left of the light beats down the blade a few times, each weaker.
    let hum = 0.74 + 0.26 * cos(6.2832 * (q.y / 7.0 + tap.w * 1.9));
    let k = smoothstep(0.0, 0.05, since) * (9.0 * exp(-max(since, 0.0) * 6.0) + 2.3 * exp(-max(since, 0.0) * 0.85) * hum) * left;
    sum += remembered(k * (line.x + name * 0.8)) + vec3f(1.0, 0.45, 0.13) * k * line.y;`)}
  return sum;
}
/** The two blades at the gate: a glint that runs up the edges, first on the one that was touched. */
fn gateSwords(p: vec3f, fp: f32, now: f32) -> vec3f {
  let left0 = p.x < 0.0; let o = p - select(vec3f(15.653, 51.49, 21.842), vec3f(-15.647, 51.61, 21.84), left0);
  let s = select(1.0, -1.0, left0);
  let q = vec3f(dot(o, vec3f(0.977, 0.038 * s, -0.208 * s)), dot(o, vec3f(-0.043 * s, 0.999, -0.016)), dot(o, vec3f(0.207 * s, 0.024, 0.978)));
  if (q.y < -9.8 || q.y > 0.4 || abs(q.x) > 1.7 || abs(q.z) > 0.4) { return vec3f(0.0); }
  let soft = max(fp, 0.012); let u = abs(q.x);
  let edge = exp(-sq((u - 0.70) / (0.025 + soft * 0.6))) + 0.7 * exp(-sq(u / (0.02 + soft * 0.6)));
  var sum = vec3f(0.0);
  ${each("env", "now", "SWORDS", /* wgsl */ `
    let since = tap.w - distance(tap.xz, vec2f(15.65 * s, 21.84)) / 26.0 - (q.y + 9.8) / 15.0;
    let k = smoothstep(-0.03, 0.02, since) * (9.0 * exp(-max(since, 0.0) * 13.0) + 0.42 * exp(-max(since, 0.0) * 1.2)) * (1.0 - smoothstep(3.0, ${f(of("SWORDS").lasts)}, tap.w));
    sum += vec3f(1.0, 0.86, 0.62) * k * (edge + 0.035 * exp(-max(since, 0.0) * 9.0));`)}
  return sum;
}
/** The crescent on the summit: moonlight runs along it from the place touched, both ways. */
fn moonArch(p: vec3f, now: f32) -> vec3f {
  let o = p - vec3f(25.535, 327.28, -1477.249);
  let q = vec3f(dot(o, vec3f(0.665, 0.0, -0.747)), o.y, dot(o, vec3f(0.747, 0.0, 0.665))); let r = length(q.xy);
  if (abs(q.z) > 1.1 || r > 11.4 || r < 8.6) { return vec3f(0.0); }
  // It falls on the stone, a little more on its two rims, so joints and carving stay what they are.
  let rim = 0.45 + 0.8 * exp(-sq((r - 10.75) / 0.30)) + 0.8 * exp(-sq((r - 9.75) / 0.26));
  var sum = vec3f(0.0);
  ${each("env", "now", "ARCH", /* wgsl */ `
    let c = tap.xyz - vec3f(25.535, 327.28, -1477.249); let from_ = atan2(c.y, dot(c, vec3f(0.665, 0.0, -0.747)));
    let way = abs(fract((atan2(q.y, q.x) - from_) / 6.2831853 + 0.5) - 0.5) * 6.2831853 * 10.5; let since = tap.w - way / 11.0;
    let k = smoothstep(0.0, 0.10, since) * (7.0 * exp(-max(since, 0.0) * 3.2) + 1.7 * exp(-max(since, 0.0) * 0.7)) * (1.0 - smoothstep(4.2, ${f(of("ARCH").lasts)}, tap.w));
    sum += vec3f(0.72, 0.86, 1.0) * k * rim;`)}
  return sum;
}
/** What the ring that leaves the sword's foot throws on the stones, the banners and whoever stands there: a hoop of light, knee high. */
fn swordRing(p: vec3f, n: vec3f, now: f32) -> vec3f {
  let c = vec3f(-63.28, 120.0, -513.28); let away = p.xz - c.xz; let r = length(away);
  if (r > 62.0 || abs(p.y - c.y) > 14.0) { return vec3f(0.0); }
  var sum = vec3f(0.0);
  ${each("env", "now", "SWORD", /* wgsl */ `
    if (tap.w < 0.0) { continue; }
    let front = swordFront(tap.w); let strong = (1.0 - smoothstep(18.0, 60.0, front)) * smoothstep(0.0, 0.06, tap.w);
    let to = vec3f(away.x / max(r, 0.1) * (front - r), 0.45 - (p.y - c.y), away.y / max(r, 0.1) * (front - r));
    let d2 = dot(to, to); let l = to * inverseSqrt(max(d2, 1e-4));
    // Behind the front the stones still glow a little, as if the air had been pressed hot.
    sum += QI_PALE * strong * (48.0 * sat(dot(n, l) + 0.12) / (d2 + 0.9) + 3.4 * smoothstep(0.0, 1.0, front - r) * exp(-(front - r) / 3.6));`)}
  return sum;
}
/** Light that shines by itself (first), and light that falls on what is there. */
struct Answered { own: vec3f, onIt: vec3f }
fn answered(p: vec3f, n: vec3f, dist: f32) -> Answered {
  let now = env.clock.x; let fp = dist * 2.0 / (view.proj.y * view.size.y);
  var a = Answered(vec3f(0.0), vec3f(0.0));
  var kinds = vec3f(0.0);
  for (var i = 0; i < i32(env.touched.y); i++) { kinds = max(kinds, vec3f(f32(env.tapKind[i] == TAP_SWORD), f32(env.tapKind[i] == TAP_SWORDS), f32(env.tapKind[i] == TAP_ARCH))); }
  if (kinds.x > 0.0) { a.own += greatSword(p, fp, now); a.onIt += swordRing(p, n, now); }
  if (kinds.y > 0.0) { a.own += gateSwords(p, fp, now); }
  if (kinds.z > 0.0) { a.onIt += moonArch(p, now); }
  return a;
}
`;

/**
 * For the smoothing over time (passes/temporal.ts, touch table `env`): how much a place changes because of an answer, 0 still to
 * 1 new with every picture. Without it a light that runs over a stone would be averaged away with the frames before it.
 */
export const LIVELY_ANSWERS = /* wgsl */ `
${touchWgsl("env")}
${SWORD_FRONT}
fn answeringAt(p: vec3f) -> f32 {
  var most = 0.0; let t = env.clock.x;
  for (var i = 0; i < i32(env.touched.y); i++) {
    let kind = env.tapKind[i]; let age = t - env.taps[i].w; let far = distance(p, env.taps[i].xyz);
    if (kind == TAP_SWORD) {
      let r = distance(p.xz, vec2f(-63.28, -513.28)); let front = swordFront(max(age, 0.0));
      most = max(most, 0.55 * smoothstep(6.0, 4.0, r) * step(p.y, 147.0) * (1.0 - smoothstep(0.6, 2.0, age)));
      if (age > 0.0 && r < 62.0) { most = max(most, 0.6 * smoothstep(-2.0, 0.0, front - r + 1.0) * smoothstep(9.0, 3.0, front - r)); }
    } else if (kind == TAP_MIRROR) {
      most = max(most, 0.40 * step(distance(p, vec3f(-101.2, 78.75, -208.5)), 3.15) * (1.0 - smoothstep(3.6, 5.0, age)));
    } else if (kind == TAP_LETTERS) {
      let since = age - distance(p.xz, env.taps[i].xz) / 22.0;
      most = max(most, 0.40 * step(far, 70.0) * smoothstep(-1.0, -0.8, since) * smoothstep(3.0, 1.8, since));
    } else if (kind == TAP_CHIMES) {
      most = max(most, 0.30 * step(distance(p, vec3f(-130.0, 218.0, -1034.0)), 13.0) * (1.0 - smoothstep(5.0, 7.0, age)));
    } else if (kind == TAP_ARRAY) {
      most = max(most, 0.20 * step(distance(p, vec3f(65.0, 222.0, -1195.0)), 42.0) * (1.0 - smoothstep(4.5, 8.0, age)));
    } else if (kind == TAP_FIRE) {
      most = max(most, 0.16 * smoothstep(40.0, 28.0, far) * (1.0 - smoothstep(0.6, 3.0, age)));
    } else if (kind == TAP_CAVE) {
      most = max(most, 0.20 * step(far, 20.0) * (1.0 - smoothstep(1.2, 2.4, age)));
    } else if (kind == TAP_SWORDS) {
      most = max(most, 0.45 * smoothstep(1.9, 1.3, abs(abs(p.x) - 15.65)) * step(abs(p.z - 21.84), 0.8) * (1.0 - smoothstep(3.2, 4.0, age)));
    } else if (kind == TAP_ARCH) {
      most = max(most, 0.30 * step(distance(p, vec3f(25.535, 327.28, -1477.249)), 12.0) * (1.0 - smoothstep(4.0, 6.0, age)));
    }
  }
  return most;
}
/** The same for what the pointer strokes: letters and slips light up under it. */
fn strokedAt(p: vec3f) -> f32 {
  var most = 0.0;
  let q = p - ${vec3(S.at)}; let letters = dot(q.xz, q.xz) < ${f(S.radius ** 2)} && abs(q.y - 6.0) < 14.0;
  let jade = distance(p, vec3f(-130.0, 218.0, -1034.0)) < 13.0;
  if (!letters && !jade) { return 0.0; }
  for (var i = 0; i < i32(env.touched.x); i++) {
    var s: vec2f;
    if (jade) { s = strokeOver(p, 212.6, 223.6, i, env.clock.x); } else { s = strokeAt(p, i, env.clock.x); }
    if (s.y >= 0.0) { most = max(most, 0.30 * smoothstep(2.6, 1.4, s.x) * (1.0 - smoothstep(0.9, 1.6, s.y))); }
  }
  return most;
}
`;

/** For the last step (passes/lens.ts, touch table `env`): pressed air bends what is seen through it. */
export const AIR_ANSWERS = /* wgsl */ `
${touchWgsl("env")}
/**
 * The blow of the bell and of the great sword, as a shell of pressed air that runs outwards. Only near its outline does one
 * look along the shell, through enough of it to see anything: a thin ring that bends the picture. xy: how far off to look
 * instead (shares of the picture), z: how much brighter the ring is. deep: metres to what stands there, along the lens's axis.
 */
fn pressed(uv: vec2f, deep: f32) -> vec3f {
  var o = vec3f(0.0); let ndc = uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0);
  let far = view.invViewProj * vec4f(ndc, 1e-6, 1.0); let d = normalize(far.xyz / far.w - view.eye.xyz);
  let ahead = dot(d, view.forward.xyz);
  for (var i = 0; i < i32(env.touched.y); i++) {
    let kind = env.tapKind[i]; let age = env.clock.x - env.taps[i].w;
    let bell = kind == TAP_BELL;
    if ((!bell && kind != TAP_SWORD) || age <= 0.0) { continue; }
    let wave = TAP_WAVE[u32(kind)]; let c = env.taps[i].xyz - view.eye.xyz; let along = dot(c, d);
    if (along * ahead <= 0.5) { continue; }
    // A bell gives more than one.
    for (var k = 0; k < select(1, 3, bell); k++) {
      let r = select(1.0, 1.2, bell) + wave.x * (age - 0.34 * f32(k)); if (r < 1.3 || r > wave.z) { continue; }
      let side = d * along - c; let miss = length(side); let thick = 0.35 + 0.045 * r;
      let x = (miss - r) / thick;
      if (abs(x) > 3.0) { continue; }
      // What stands before the ring is seen as it is.
      let free = smoothstep(-2.0, 2.0, deep - along * ahead);
      let strong = sq(1.0 - r / wave.z) * free * pow(0.55, f32(k));
      let out = side / max(miss, 1e-3); let to = view.stillViewProj * vec4f(view.eye.xyz + d * along + out * 0.02 * along, 1.0);
      let way = (to.xy / to.w - ndc) * vec2f(0.5, -0.5);
      // Bright before, dark behind: so pressed air shows even before an even cloud.
      o += vec3f(way * -1.7 * x * exp(-x * x) * strong * select(0.55, 0.85, bell), (0.9 * exp(-x * x * 1.6) + 1.5 * x * exp(-x * x)) * strong * select(0.14, 0.38, bell));
    }
  }
  return o;
}
`;
