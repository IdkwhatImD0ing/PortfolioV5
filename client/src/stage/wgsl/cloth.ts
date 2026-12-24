import { defineUniforms } from "../gpu/uniforms";
import { HOLDS, MAX_CLOTHS, MOST_POINTS } from "../scene/cloths";
import { COMMON } from "./common";
import { TOUCH_FIELDS, touchWgsl } from "./touch";
import { WIND } from "./wind";

/**
 * Cloth worked out on the card. One group of the machine does one whole cloth: it takes the points into its own quick
 * memory, goes through the time since the last picture in small steps, and puts them back. In each step the air pushes
 * every point along the cloth's own face there, by how fast it blows past it (that alone makes the waves that run from the
 * tied edge to the free one and grow on the way), then the threads pull the points back to their distances.
 *
 * Places are kept from the cloth's own origin and not from the world's: a kilometre and a half away from zero the card's
 * numbers are a tenth of a millimetre apart, more than a hanging cloth moves in a step.
 */

/** Metres a second on open ground where gustAt says 1 and the wind has its usual strength. */
export const CLOTH_WIND = 2.7;
/**
 * Banners and flags are heavy and stand broadside to the wind: the eddies move them this many times as much as they move light
 * stuff, and in a lull the eddies still go as they would in a wind of CLOTH_STIR metres a second, or a banner stands like a board.
 * A sheet broadside to the wind only leans in it, so on the heavy ones it also swells and slackens in long waves (rolled).
 */
export const CLOTH_EDDY = 1.6;
export const CLOTH_STIR = 2.7;
/** Nothing sewn is ever faster than this. */
export const CLOTH_FASTEST = 6;
/** Unless the wave of a tap strikes it: then the whole sheet cracks. */
const CLOTH_STRUCK = 11;
/** The visitor's own wind is worked out at so many knots across a cloth and along it, once a picture, and read between them. */
const KNOTS = [3, 5];

/** What the simulation is told once a picture. wind: as Air's. calm: 1 when nothing moves, and the cloth only has to hang well. */
export const SIM_FIELDS = { wind: "vec4f", calm: "vec4f", ...TOUCH_FIELDS } as const;

const KINDS = ["along", "across", "slant", "bend"];
const n = (x: number) => (Number.isInteger(x) ? `${x}.0` : String(x));

export const CLOTH_JOB = /* wgsl */ `
struct Job {
  /** Its own plan in the world, three rows, now and at the last picture. */
  now: mat3x4f, was: mat3x4f,
  /** width and length as sewn, size of its plan, kilograms a square metre */
  size: vec4f,
  /** points across, points along, where its block begins, its number */
  grid: vec4u,
  /** every how many-th point is tied, how close the ties are, width of the free end, how open to the wind */
  hold: vec4f,
  /** pole: x, z, how near; the height of the ground */
  pole: vec4f,
  /** when it starts, one step, how many steps, 1 = it has never hung before, 2 = it has slept and its plan may have turned */
  time: vec4f,
}
`;
export const JOB_BYTES = 48 * 2 + 16 * 5;

export const CLOTH = /* wgsl */ `
${COMMON}
${WIND}
${CLOTH_JOB}
${defineUniforms("Sim", SIM_FIELDS).wgsl}
@group(0) @binding(0) var<uniform> sim: Sim;
@group(0) @binding(1) var<storage, read> jobs: array<Job>;
@group(0) @binding(2) var<storage, read_write> cloth: array<vec4f>;

/** The points; w = 1 where it is free, 0 where it is tied. */
var<workgroup> p: array<vec4f, ${MOST_POINTS}>;
/** Their speeds, and during a step where they were before it. */
var<workgroup> q: array<vec4f, ${MOST_POINTS}>;
/** How hard it blows (metres a second) at the start and at the end, how far the eddies have drifted by then and then. */
var<workgroup> blow: vec4f;
var<workgroup> way: vec4f;
/** The visitor's wind at the knots. */
var<workgroup> made: array<vec4f, ${KNOTS[0] * KNOTS[1]}>;
${touchWgsl("sim")}
fn madeAt(at: vec2f) -> vec3f {
  let g = at * vec2f(${KNOTS[0] - 1}.0, ${KNOTS[1] - 1}.0); let c = min(vec2u(g), vec2u(${KNOTS[0] - 2}u, ${KNOTS[1] - 2}u)); let f = g - vec2f(c);
  let i = c.y * ${KNOTS[0]}u + c.x;
  return mix(mix(made[i].xyz, made[i + 1u].xyz, f.x), mix(made[i + ${KNOTS[0]}u].xyz, made[i + ${KNOTS[0] + 1}u].xyz, f.x), f.y);
}

const LANES = 256u;
struct Hold { step: vec2i, turn: u32, kind: u32 }
const HOLDS = array<Hold, ${HOLDS.length}>(${HOLDS.map((h) => `Hold(vec2i(${h.step.join(", ")}), ${h.turn}u, ${KINDS.indexOf(h.kind)}u)`).join(", ")});
/** How soft the threads of each kind are, as 1 / (stiffness over mass), and how much they rub, a second. */
const SOFT = array<f32, 4>(0.0, 0.0, ${n(1 / 26000)}, ${n(1 / 800)});
const RUB = array<f32, 4>(0.0, 0.0, 3.0, 3.5);

/** Where a point of the flat cloth lies in its own plan. */
fn laid(j: Job, at: vec2u) -> vec2f {
  let f = vec2f(at) / vec2f(j.grid.xy - 1u);
  return vec2f((f.x - 0.5) * j.size.x * mix(1.0, j.hold.z, f.y), -f.y * j.size.y);
}
fn turned(m: mat3x4f, v: vec3f) -> vec3f { return vec3f(dot(m[0].xyz, v), dot(m[1].xyz, v), dot(m[2].xyz, v)); }
fn back(m: mat3x4f, v: vec3f, size: f32) -> vec3f { return (m[0].xyz * v.x + m[1].xyz * v.y + m[2].xyz * v.z) / (size * size); }
/** The place of a tie, from the origin. */
fn tie(j: Job, m: mat3x4f, i: u32) -> vec3f { return turned(m, vec3f(laid(j, vec2u(i, 0u)).x * j.hold.y, 0.0, 0.0)); }
fn planAt(j: Job, k: f32) -> mat3x4f { return mat3x4f(mix(j.was[0], j.now[0], k), mix(j.was[1], j.now[1], k), mix(j.was[2], j.now[2], k)); }
fn sound(v: vec3f) -> bool { let e = bitcast<vec3u>(v) & vec3u(0x7f800000u); return all(e != vec3u(0x7f800000u)) && all(abs(v) < vec3f(200.0)); }

/** Eddies the wind carries along: each a few metres long, drifting with it, strongest across it. Parts of its speed. */
fn eddy(at: vec3f, drift: f32, t: f32) -> vec3f {
  let a = dot(at.xz, way.xy) - drift; let b = dot(at.xz, vec2f(-way.y, way.x));
  let across = 0.30 * sin(1.93 * a + 0.9 * b + 0.55 * at.y + 0.37 * t) + 0.17 * sin(3.71 * a - 1.7 * b + 1.3 * at.y - 0.61 * t + 1.9) + 0.09 * sin(6.9 * a + 2.3 * b - 2.1 * at.y + 4.1);
  let up = 0.24 * sin(2.37 * a + 1.1 * b - 0.8 * at.y - 0.43 * t + 0.7) + 0.14 * sin(4.9 * a - 0.9 * b + 1.7 * at.y + 2.3);
  let along = 0.22 * sin(1.31 * a - 0.8 * b + 0.7 * at.y + 0.29 * t + 5.0) + 0.13 * sin(4.3 * a + 1.9 * b + 0.9 * at.y + 0.4);
  return vec3f(way.x * along - way.y * across, up, way.y * along + way.x * across);
}

/** How much harder or softer than the mean it blows on a point of a heavy cloth: swells that run down it and across it, each about two seconds. */
fn rolled(at: vec3f, t: f32) -> f32 {
  let a = dot(at.xz, way.xy); let b = dot(at.xz, vec2f(-way.y, way.x));
  return 0.55 * sin(1.5 * at.y + 2.6 * t + 0.6 * a) + 0.4 * sin(1.7 * b - 1.9 * t + 0.8 * at.y + 0.3 * a);
}

@compute @workgroup_size(256) fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) lane: u32) {
  let j = jobs[wg.x];
  let nx = j.grid.x; let ny = j.grid.y; let count = nx * ny;
  let across = nx + 2u;
  let first = j.grid.z; let old = first + across * (ny + 2u); let speeds = old + across * (ny + 2u);
  let steps = u32(j.time.z); let h = j.time.y; let fresh = j.time.w == 1.0; let woke = j.time.w == 2.0;
  let size = j.size.z;

  if (lane == 0u) {
    let at = vec2f(j.now[0].w, j.now[2].w); let end = j.time.x + h * f32(steps);
    let base = windWay(sim.wind);
    // It veers a little from place to place and as time goes by, the same for all that hang near each other.
    let veer = 0.55 * (valueNoise(vec3f(at / 74.0, end * 0.045)) - 0.5) + 0.25 * (valueNoise(vec3f(at / 21.0, end * 0.13 + 9.0)) - 0.5);
    let c = cos(veer); let s = sin(veer);
    way = vec4f(base.x * c - base.y * s, base.x * s + base.y * c, 0.0, 0.0);
    let hard = ${n(CLOTH_WIND)} * sim.wind.z / 0.6 * j.hold.w;
    let g = vec2f(gustAt(at, j.time.x, base), gustAt(at, end, base)) * hard;
    let v = select(g, vec2f(hard * 0.6), sim.calm.x > 0.5);
    let before = select(cloth[${MAX_CLOTHS}u + j.grid.w].x, f32(j.grid.w) * 7.31, fresh);
    let after = before + 0.5 * (v.x + v.y) * h * f32(steps);
    blow = vec4f(v, before, after);
    cloth[${MAX_CLOTHS}u + j.grid.w] = vec4f(after, v.y, veer, 0.0);
  }
  for (var k = lane; k < count; k += LANES) {
    let at = vec2u(k % nx, k / nx);
    let free = f32(at.y > 0u || at.x % u32(j.hold.x) != 0u);
    let flat0 = laid(j, at);
    // A cloth that has never hung starts straight, a little uneven, and is given time before anyone sees it.
    let rest = turned(j.now, vec3f(flat0.x * j.hold.y, flat0.y, 0.03 * sin(f32(at.x) * 1.9 + flat0.y * 1.3 + f32(j.grid.w)) * free));
    var a = cloth[first + (at.y + 1u) * across + at.x + 1u].xyz;
    var v = cloth[speeds + k].xyz;
    if (woke) { a = turned(j.now, back(j.was, a, size)); v = vec3f(0.0); }
    if (fresh || !sound(a) || !sound(v)) { a = rest; v = vec3f(0.0); }
    p[k] = vec4f(a, free);
    q[k] = vec4f(v, 0.0);
  }
  workgroupBarrier();

  let origin = vec3f(j.now[0].w, j.now[1].w, j.now[2].w);
  let touched = sim.touched.x + sim.touched.y > 0.0;
  if (touched) {
    if (lane < ${KNOTS[0] * KNOTS[1]}u) {
      let at = vec2f(f32(lane % ${KNOTS[0]}u) / ${KNOTS[0] - 1}.0, f32(lane / ${KNOTS[0]}u) / ${KNOTS[1] - 1}.0);
      let k = u32(round(at.y * f32(ny - 1u))) * nx + u32(round(at.x * f32(nx - 1u)));
      made[lane] = vec4f(touchWind(origin + p[k].xyz, j.time.x + h * f32(steps)) * min(j.hold.w, 1.0), 0.0);
    }
    workgroupBarrier();
  }
  let fastest = select(${n(CLOTH_FASTEST)}, ${n(CLOTH_STRUCK)}, touched);
  let began = select(vec3f(j.was[0].w, j.was[1].w, j.was[2].w), origin, fresh || woke);
  let went = (origin - began) / max(f32(steps), 1.0);
  // 1 for what is heavy, as banners and flags are, 0 for ribbons, streamers and rags.
  let heavy = select(smoothstep(0.26, 0.42, j.size.w), 0.0, sim.calm.x > 0.5);
  for (var s = 0u; s < steps; s++) {
    let part = (f32(s) + 1.0) / f32(steps);
    var plan = j.now;
    if (!fresh && !woke) { plan = planAt(j, part); }
    let t = j.time.x + h * f32(s + 1u);
    let hard = mix(blow.x, blow.y, part); let drift = mix(blow.z, blow.w, part);

    // The air and the weight.
    for (var k = lane; k < count; k += LANES) {
      let i = k % nx; let l = k / nx;
      let a = p[k].xyz;
      let du = p[select(k, k + 1u, i + 1u < nx)].xyz - p[select(k, k - 1u, i > 0u)].xyz;
      let dv = p[select(k, k - nx, l > 0u)].xyz - p[select(k, k + nx, l + 1u < ny)].xyz;
      let c = cross(du, dv);
      let face = c / max(length(c), 1e-6);
      var v = q[k].xyz;
      let stirred = mix(hard, max(hard, ${n(CLOTH_STIR)}) * ${n(CLOTH_EDDY)}, heavy) * select(1.0, 0.35, sim.calm.x > 0.5);
      var air = hard * vec3f(way.x, 0.0, way.y) + eddy(origin + a, drift, t) * stirred - v;
      if (heavy > 0.0) { air += vec3f(way.x, 0.0, way.y) * rolled(origin + a, t) * max(hard, ${n(CLOTH_STIR)}) * heavy; }
      if (touched) { air += madeAt(vec2f(f32(i) / f32(nx - 1u), f32(l) / f32(ny - 1u))); }
      let speed = length(air); let push = dot(air, face);
      // Nearly edge-on a sheet is lifted like a wing, broadside it only stands in the way.
      let grip = mix(3.0, 1.7, smoothstep(0.05, 0.6, abs(push) / max(speed, 1e-3)));
      let force = 0.6 * speed * (face * push * grip + (air - face * push) * 0.045) / j.size.w;
      var acc = vec3f(0.0, -9.81, 0.0) + force;
      // The air right at the cloth has to move with it, so across its face it is slower to start than its weight says.
      acc -= face * dot(acc, face) * (0.22 / (0.22 + j.size.w));
      v += acc * h;
      q[k] = vec4f(v * min(1.0, fastest / max(length(v), 1e-3)), 0.0);
    }
    workgroupBarrier();
    for (var k = lane; k < count; k += LANES) {
      if (p[k].w == 0.0) {
        let a = tie(j, plan, k);
        p[k] = vec4f(a, 0.0); q[k] = vec4f(a, 0.0);
      } else {
        let a = p[k].xyz - went;
        p[k] = vec4f(a + q[k].xyz * h, 1.0); q[k] = vec4f(a, 0.0);
      }
    }
    workgroupBarrier();

    // The threads. Those that run along it carry the weight and the pull of the wind: they are pulled twice.
    for (var r = 0u; r < ${HOLDS.length + 2}u; r++) {
      let hold = HOLDS[select(r, r - 2u, r >= ${HOLDS.length}u)];
      let level = hold.step.y == 0;
      let reach = u32(max(abs(hold.step.x), hold.step.y));
      let lanes = select(nx, ny, level);
      let tries = lanes * ((select(ny, nx, level) + 2u * reach - 1u) / (2u * reach)) * reach;
      let soft = SOFT[hold.kind] / (h * h); let rub = min(RUB[hold.kind] * h, 0.5);
      for (var k = lane; k < tries; k += LANES) {
        let m = k / lanes;
        let own = hold.turn * reach + m % reach + m / reach * 2u * reach;
        let a = vec2i(select(vec2u(k % lanes, own), vec2u(own, k % lanes), level));
        let b = a + hold.step;
        if (b.x < 0 || b.x >= i32(nx) || b.y >= i32(ny) || a.x >= i32(nx)) { continue; }
        let ka = u32(a.y) * nx + u32(a.x); let kb = u32(b.y) * nx + u32(b.x);
        let wa = p[ka].w; let wb = p[kb].w;
        if (wa + wb == 0.0) { continue; }
        let long = distance(laid(j, vec2u(a)), laid(j, vec2u(b))) * size;
        let d = p[kb].xyz - p[ka].xyz; let l = max(length(d), 1e-5);
        var pull = d * ((l - long) / l) / (wa + wb + soft);
        pull += (d - (q[kb].xyz - q[ka].xyz)) * rub / (wa + wb);
        p[ka] += vec4f(pull * wa, 0.0); p[kb] -= vec4f(pull * wb, 0.0);
      }
      workgroupBarrier();
    }

    // No point gets farther from its ties than the cloth is long, none goes through the pole or the ground.
    for (var k = lane; k < count; k += LANES) {
      if (p[k].w == 0.0) { q[k] = vec4f(0.0); continue; }
      var a = p[k].xyz; var o = q[k].xyz;
      let at = vec2u(k % nx, k / nx); let every = u32(j.hold.x);
      let mine = laid(j, at);
      let left = min(at.x / every * every, nx - 1u); let right = min(left + every, nx - 1u);
      let ends = vec2u(left, right);
      for (var e = 0u; e < 2u; e++) {
        let knot = tie(j, plan, ends[e]);
        let most = distance(mine, laid(j, vec2u(ends[e], 0u))) * size * 1.004;
        let d = a - knot; let l = length(d);
        if (l > most) { a = knot + d * (most / l); }
      }
      if (j.pole.z > 0.0) {
        let up = turned(plan, vec3f(0.0, 1.0, 0.0)) / size;
        var off = a - turned(plan, vec3f(j.pole.x, 0.0, j.pole.y));
        off -= up * dot(off, up);
        // A pole behind the middle of a wide cloth: whatever of it got round is brought back in front. Pushed straight out
        // from the pole, it stayed behind, and the banner hung over its own pole with a crease down the middle.
        if (j.pole.x == 0.0 && j.size.x > 1.0) {
          let behind = turned(plan, vec3f(0.0, 0.0, sign(j.pole.y))) / size;
          let side = dot(off, turned(plan, vec3f(1.0, 0.0, 0.0)) / size) / (1.6 * j.pole.z);
          let past = dot(off, behind) + j.pole.z * sqrt(max(1.0 - side * side, 0.0));
          if (abs(side) < 1.0 && past > 0.0) { a -= behind * past; o = mix(o, a, 0.3); }
        } else {
          let l = length(off);
          if (l < j.pole.z) { a += off / max(l, 1e-4) * (j.pole.z - l); o = mix(o, a, 0.3); }
        }
      }
      let floor0 = j.pole.w - origin.y;
      if (a.y < floor0) { a.y = floor0; o = mix(o, a, 0.5); }
      p[k] = vec4f(a, 1.0);
      q[k] = vec4f((a - o) / h * (1.0 - 0.12 * h), 0.0);
    }
    workgroupBarrier();
  }

  for (var k = lane; k < across * (ny + 2u); k += LANES) {
    // The border goes straight on from the last two points: so the curve through them ends where the cloth ends.
    let at = vec2i(i32(k % across), i32(k / across)) - 1;
    let last = vec2i(i32(nx), i32(ny)) - 1;
    let c = clamp(at, vec2i(0), last); let inner = clamp(c + (c - at), vec2i(0), last);
    let edge = p[u32(c.y) * nx + u32(c.x)].xyz;
    let now = select(2.0 * edge - p[u32(inner.y) * nx + u32(inner.x)].xyz, edge, all(at == c));
    let was = cloth[first + k].xyz;
    cloth[old + k] = vec4f(select(was, now, fresh || woke), 0.0);
    cloth[first + k] = vec4f(now, 0.0);
  }
  for (var k = lane; k < count; k += LANES) { cloth[speeds + k] = q[k]; }
}
`;

/** What the surface shaders read the finished points with. Needs a binding called `cloths`. */
export const HUNG = /* wgsl */ `
struct Hung { pos: vec3f, was: vec3f, /** out of the sheet, and the same with its creases */ face: vec3f, normal: vec3f, /** how it bends towards the side it faces, one over metres */ bend: f32 }
/** Creases that years of folding have left in old silk, too fine for the points: how far out, and the slope both ways. */
fn creased(q: vec2f, s: f32) -> vec3f {
  let a = 9.7 * q.x + 1.1 * sin(0.8 * q.y + s) + 1.7 * s; let b = 15.3 * q.x + 1.9 * q.y + 2.1 * s; let c = 4.1 * q.y + 2.3 * q.x + sin(1.9 * q.x + s);
  return vec3f(0.5 * sin(a) + 0.2 * sin(b) + 0.35 * sin(c),
    4.85 * cos(a) + 3.06 * cos(b) + 0.35 * cos(c) * (2.3 + 1.9 * cos(1.9 * q.x + s)),
    0.44 * cos(a) * cos(0.8 * q.y + s) + 0.38 * cos(b) + 1.43 * cos(c));
}
/** The smooth sheet through a cloth's points. at: 0 to 1 across it and along it. q: the same in metres. Places from the cloth's origin. */
fn hung(number: u32, at: vec2f, q: vec2f, wide: f32) -> Hung {
  let head = cloths[number];
  let n = head.yz;
  let g = clamp(at, vec2f(0.0), vec2f(1.0)) * (n - 1.0);
  let c = min(floor(g), n - 2.0); let f = g - c;
  let across = u32(n.x) + 2u; let page = across * (u32(n.y) + 2u);
  let first = u32(head.x) + u32(c.y) * across + u32(c.x);
  // Weights of the four rows either way, those of the slope and those of the bend.
  let f2 = f * f; let f3 = f2 * f; let e = 1.0 - f;
  let w = mat4x2f(e * e * e / 6.0, (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0, (-3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0) / 6.0, f3 / 6.0);
  let d = mat4x2f(-0.5 * e * e, 1.5 * f2 - 2.0 * f, -1.5 * f2 + f + 0.5, 0.5 * f2);
  let b = mat4x2f(e, 3.0 * f - 2.0, 1.0 - 3.0 * f, f);
  var o: Hung; var du = vec3f(0.0); var dv = vec3f(0.0); var duu = vec3f(0.0); var dvv = vec3f(0.0);
  for (var y = 0u; y < 4u; y++) {
    var row = vec3f(0.0); var slope = vec3f(0.0); var curve = vec3f(0.0); var was = vec3f(0.0);
    for (var x = 0u; x < 4u; x++) {
      let k = first + y * across + x;
      let v = cloths[k].xyz;
      row += v * w[x].x; slope += v * d[x].x; curve += v * b[x].x; was += cloths[k + page].xyz * w[x].x;
    }
    o.pos += row * w[y].y; o.was += was * w[y].y; du += slope * w[y].y; dv += row * d[y].y; duu += curve * w[y].y; dvv += row * b[y].y;
  }
  let face = cross(dv, du); let l = length(face);
  o.face = select(vec3f(0.0, 0.0, 1.0), face / max(l, 1e-9), l > 1e-9);
  // None at the edge it is tied by, none on a ribbon.
  let crease = creased(q, f32(number) * 2.4) * 0.011 * smoothstep(0.7, 1.6, wide) * smoothstep(0.0, 0.12, at.y);
  o.pos += o.face * crease.x; o.was += o.face * crease.x;
  o.normal = normalize(o.face - du * (crease.y / max(length(du), 1e-6)) + dv * (crease.z / max(length(dv), 1e-6)));
  o.bend = dot(duu, o.face) / max(dot(du, du), 1e-6) + dot(dvv, o.face) / max(dot(dv, dv), 1e-6);
  return o;
}
`;

/** Rows of the buffer before the first cloth's points: where each begins, then what each remembers of the wind. */
export const CLOTH_HEAD = MAX_CLOTHS * 2;
