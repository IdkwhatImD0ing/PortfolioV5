// The shape of a floating island as one function (negative inside the stone), its mesh and what the weather did to it.
//
//   body mesh SPEC OUT          points and quads of its surface
//   body mask SPEC POINTS OUT   shelter, wear, growth, water, tone and grain at given points
//
// The stone is broken the way the mountains are (scripts/stage/rock/field.wgsl): the same joints, slabs, tiers and beds,
// so that an island looks torn out of them. What is new is the outline (lumpAt): below its rim it does not spread into
// the cloud, it draws in tier by tier round an axis that wanders off, and columns and spires of uneven length hang from it.
// Plain C: 30 million questions take some seconds here. Built and run by scripts/stage/isles.mjs.
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef uint32_t u32;
typedef struct { float x, y; } V2;
typedef struct { float x, y, z; } V3;
static inline V3 v3(float x, float y, float z) { V3 v = { x, y, z }; return v; }
static inline V3 add(V3 a, V3 b) { return v3(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V3 mul(V3 a, float k) { return v3(a.x * k, a.y * k, a.z * k); }
static inline float dot3(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float len3(V3 a) { return sqrtf(dot3(a, a)); }
static inline V3 unit(V3 a) { float l = len3(a); return l > 1e-9f ? mul(a, 1 / l) : v3(0, 1, 0); }
static inline float mix(float a, float b, float t) { return a + (b - a) * t; }
static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float sat(float x) { return clampf(x, 0, 1); }
static inline float smoothstep(float a, float b, float x) { float t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }
static inline float sq(float x) { return x * x; }

// ---- dice and noise, as in rock/field.wgsl
static inline u32 h1(u32 x) {
  u32 v = x * 747796405u + 2891336453u;
  u32 w = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u;
  return (w >> 22u) ^ w;
}
static inline u32 mixh(u32 a, int b) { return h1(a ^ ((u32)b * 0x9E3779B9u + 0x7F4A7C15u)); }
static inline float rnd(u32 h, u32 k) { return (float)(h1(h + k * 0x9E3779B9u) >> 8u) / 16777216.0f; }
static inline u32 cellHash(int x, int y, int z, u32 seed) { return h1(((u32)x * 73856093u) ^ ((u32)y * 19349663u) ^ ((u32)z * 83492791u) ^ seed); }
static inline V3 slope(u32 h, V3 f) {
  V3 a = v3((float)(h & 1023u) / 511.5f - 1, (float)((h >> 10u) & 1023u) / 511.5f - 1, (float)((h >> 20u) & 1023u) / 511.5f - 1);
  u32 g = h1(h);
  V3 b = v3((float)(g & 1023u) / 511.5f - 1, (float)((g >> 10u) & 1023u) / 511.5f - 1, (float)((g >> 20u) & 1023u) / 511.5f - 1);
  return v3(dot3(a, f), dot3(b, f), a.y * f.x - b.x * f.y + a.z * f.z);
}
static inline V3 lerp3(V3 a, V3 b, float t) { return v3(mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t)); }
static V3 noise3(V3 p, u32 seed) {
  float ix = floorf(p.x), iy = floorf(p.y), iz = floorf(p.z);
  V3 f = v3(p.x - ix, p.y - iy, p.z - iz);
#define EASE(t) ((t) * (t) * (t) * ((t) * ((t) * 6 - 15) + 10))
  float ux = EASE(f.x), uy = EASE(f.y), uz = EASE(f.z);
  V3 c[8];
  for (int k = 0; k < 8; k++) {
    int ox = k & 1, oy = (k >> 1) & 1, oz = k >> 2;
    c[k] = slope(cellHash((int)ix + ox, (int)iy + oy, (int)iz + oz, seed), v3(f.x - ox, f.y - oy, f.z - oz));
  }
  return lerp3(lerp3(lerp3(c[0], c[1], ux), lerp3(c[2], c[3], ux), uy), lerp3(lerp3(c[4], c[5], ux), lerp3(c[6], c[7], ux), uy), uz);
}
static inline float noise1(V3 p, u32 seed) { return noise3(p, seed).x; }
static inline float soft(V3 p, u32 seed) { return sat(noise1(p, seed) * 0.9f + 0.5f); }
static float facets(V3 p, u32 seed) {
  int ix = (int)floorf(p.x - 0.5f), iy = (int)floorf(p.y - 0.5f), iz = (int)floorf(p.z - 0.5f);
  float best = 81; V3 at = v3(0, 0, 0); u32 id = 0;
  for (int k = 0; k < 8; k++) {
    int ox = ix + (k & 1), oy = iy + ((k >> 1) & 1), oz = iz + (k >> 2);
    u32 h = cellHash(ox, oy, oz, seed);
    V3 d = v3(p.x - (ox + 0.15f + 0.7f * rnd(h, 1)), p.y - (oy + 0.15f + 0.7f * rnd(h, 2)), p.z - (oz + 0.15f + 0.7f * rnd(h, 3)));
    float q = dot3(d, d);
    if (q < best) { best = q; at = d; id = h; }
  }
  V3 n = unit(v3(rnd(id, 4) * 2 - 1 + 1e-3f, rnd(id, 5) * 2 - 1 + 1e-3f, rnd(id, 6) * 2 - 1 + 1e-3f));
  return dot3(at, n) * 0.8f + (rnd(id, 7) - 0.5f) * 0.35f;
}
typedef struct { float k, a, b; } Part;
static inline float line(float k, u32 seed, float jitter) { return k + (rnd(mixh(seed, (int)k), 1) - 0.5f) * jitter; }
static Part part(float x, u32 seed, float jitter) {
  float k = floorf(x), a = line(k, seed, jitter), b = line(k + 1, seed, jitter);
  if (x < a) return (Part){ k - 1, line(k - 1, seed, jitter), a };
  if (x >= b) return (Part){ k + 1, b, line(k + 2, seed, jitter) };
  return (Part){ k, a, b };
}
static inline float lineN(float k, float n, u32 seed) { return k <= 0 ? 0 : k >= n ? n : line(k, seed, 0.6f); }
static Part partN(float x, float n, u32 seed) {
  float k = clampf(floorf(x), 0, n - 1), a = lineN(k, n, seed), b = lineN(k + 1, n, seed);
  if (x < a) return (Part){ k - 1, lineN(k - 1, n, seed), a };
  if (x >= b && k + 1 < n) return (Part){ k + 1, b, lineN(k + 2, n, seed) };
  return (Part){ k, a, b };
}
static inline float smax(float a, float b, float k) { float h = fmaxf(k - fabsf(a - b), 0) / fmaxf(k, 1e-4f); return fmaxf(a, b) + h * h * k * 0.25f; }
static inline float smin(float a, float b, float k) { return -smax(-a, -b, k); }
static inline float boxDistance(float x, float y, float ex, float ey) {
  float a = fabsf(x) - ex, b = fabsf(y) - ey;
  return hypotf(fmaxf(a, 0), fmaxf(b, 0)) + fminf(fmaxf(a, b), 0);
}

// ---- what an island is made of
/** A part of the outline: a rounded box seen from above. Hanging: draws in to a tip `depth` metres down. Else a head of rock that stands on it. */
typedef struct {
  int hangs, soil;
  float x, z, ex, ez, r, cs, sn;
  float top, depth;
  /** Share of the depth that stays an upright wall, how fast it draws in below, where its tip has wandered to. */
  float wall, power, tx, tz;
  float crown, dome, tops, sides, skirt;
  /** How much of its width is left at the bottom, where the rest has broken off: 0 = it ends in a point. */
  float foot;
} Lump;
/** An outline drawn as a map instead of lumps (the Ice-Fire Island, island/rim.py): height of its land over the rim, way to the rim (minus = on it), share of ice. */
static float* chart; static int nChart; static float chartCell;
static float chartAt(int k, float x, float z) {
  float u = clampf(x / chartCell + nChart * 0.5f - 0.5f, 0, nChart - 1.001f), v = clampf(z / chartCell + nChart * 0.5f - 0.5f, 0, nChart - 1.001f);
  int i = (int)u, j = (int)v; u -= i; v -= j;
  const float* m = chart + (size_t)k * nChart * nChart + (size_t)j * nChart + i;
  return mix(mix(m[0], m[1], u), mix(m[nChart], m[nChart + 1], u), v);
}
/** Stone that is gone: an egg of air. a, b, c = its half axes, turned about y. */
typedef struct { float x, y, z, a, b, c, cs, sn; } Bite;
/** Level ground for something people built: height, radius. */
typedef struct { float x, z, y, r; } Seat;
typedef struct { float x, z, rx, rz, level, depth; } Pool;
#define MOST 64
static Lump lumps[MOST]; static int nLumps;
static Bite bites[MOST]; static int nBites;
static Seat seats[MOST]; static int nSeats;
static Pool pools[MOST]; static int nPools;
static u32 seed = 1;
static float S = 1, cell = 0.5f, cs0 = 1, sn0 = 0, leanX = 0, leanZ = 0, shear = 0.18f, tiers = 26, hills = 1, wander = 1, ragged = 1, warm = 0, light = 0, broken0 = 0.95f;
static float lo[3], hi[3];

typedef struct { float d, side, thick, under, down, torn; int soil; } Mass;
/** The outline without its joints. y = where one asks, yt = the height its taper is read at; long0 = how much longer this column hangs; ground = the earth that lies on it. */
static Mass lumpAt(float ax, float az, float y, float yt, float hx, float hy, float drop, float go, float long0, float ground) {
  Mass best = { 1e5f, 1e5f, 1, 0, 0, 1e5f, 0 };
  float high = -1e9f;
  V3 n = noise3(v3(ax / (24 * S), 0, az / (24 * S)), seed + 41);
  V3 rib = noise3(v3(ax / (8.5f * S), y * 0.06f / (8.5f * S), az / (8.5f * S)), seed + 43);
  float shift = n.x * 9 * wander * S + (rib.x * 1.7f + fabsf(rib.y) * 0.6f) * S;
  for (int i = 0; i < nLumps; i++) {
    const Lump* m = &lumps[i];
    float t = 0;
    if (m->hangs) {
      // Broken off in steps above, drawn out to points below.
      float even = sat((m->top - y) / (m->depth * long0));
      t = mix(sat((m->top - yt) / (m->depth * long0)), even, smoothstep(0.45f, 0.9f, even));
    }
    float px = ax - m->x - m->tx * powf(t, 1.35f), pz = az - m->z - m->tz * powf(t, 1.35f);
    float qx = px * m->cs + pz * m->sn, qz = -px * m->sn + pz * m->cs;
    float k = 1;
    if (m->hangs) { float u = sat((t - m->wall) / (1 - m->wall)); k = (1 + 0.05f * smoothstep(0, m->wall, t)) * mix(powf(1 - u, m->power), 1, m->foot * smoothstep(0, 0.4f, u)); }
    float ex = m->ex * k, ez = m->ez * k, r = m->r * k;
    // A drawn outline draws in as a whole; its distances shrink with it.
    float bare = boxDistance(qx, qz, ex, ez) - r;
    if (m->hangs == 2) {
      k = fmaxf(k, 0.03f); bare = chartAt(1, m->x + px / k, m->z + pz / k) * k;
      // Under the glacier the stone stands back behind its ice.
      bare += 5 * chartAt(2, ax, az);
    }
    float d = bare + shift * (m->hangs == 2 ? smoothstep(0.03f, 0.4f, t) : 1) * mix(0.35f, 1, k) + (hx - 0.5f) * m->sides * mix(0.5f, 1, k);
    // A head spreads down to the ground and is rooted a little way in the stone under it.
    if (!m->hangs) d -= 0.01f * m->skirt * fminf(fmaxf(m->top - y, 0), m->top + 4 * S) - 0.9f * fmaxf(-4 * S - y, 0);
    float rim = sat(1 + d / m->dome);
    float top = m->top - m->crown * rim * rim * (0.35f + 0.65f * rim) - m->tops * mix(0.25f, 1, rim) * (0.75f * powf(hy, 1.5f) + 0.8f * fabsf(n.y)) - (m->hangs ? 0 : drop * mix(0.35f, 1, rim) + fabsf(rib.y) * 2.5f * S * rim);
    // What carries earth reaches well up into it, or every joint would open a crater. rockAt cuts it off under the grass.
    if (m->soil && ground > -9000) top = fmaxf(top, ground + 5 * S);
    if (m->hangs == 2) {
      // Under the land that lies on it, but along the rim its stone stands up ragged and hides where that ends.
      float land = chartAt(0, ax, az), way = chartAt(1, ax, az);
      top = mix(fmaxf(fminf(land, 6), -3) + (2.6f - 4.5f * powf(hy, 1.4f) + 1.6f * n.y) * S - 0.25f * fmaxf(way, 0), land - 3.5f, smoothstep(-2.5f, -9, way));
    }
    float wall = d - 1.9f * S;
    // Past its tip there is nothing of it left. A foot that broke off lies aslant.
    float torn = 1e5f;
    if (m->hangs) {
      u32 a = mixh(seed + 87, i);
      torn = y - (m->top - m->depth * long0) - m->foot * ((rnd(a, 1) - 0.5f) * px + (rnd(a, 2) - 0.5f) * pz) * 0.9f;
      wall = fmaxf(wall, -torn);
    }
    float steep = 1.9f * m->crown / fmaxf(m->dome, 0.1f);
    float cap = (y - top) / sqrtf(1 + steep * steep) - 0.8f * S;
    float f = smax(wall, cap, mix(2.4f, 1, go) * S);
    if (f < best.d) { best.thick = r + fminf(ex, ez); best.under = m->top - y; best.down = t; best.torn = m->foot > 0 ? torn : 1e5f; }
    float stands = top - 9 * fmaxf(d, 0);
    if (stands > high) { high = stands; best.side = d; best.soil = m->soil; }
    best.d = i == 0 ? f : smin(best.d, f, 3.2f * S);
  }
  return best;
}
/** How far a place of the plan lies from the rim of the grown ground (minus = on it). */
static float rimAt(float x, float z) {
  float best = 1e5f;
  float shift = noise1(v3(x / (24 * S), 0, z / (24 * S)), seed + 41) * 9 * wander * S;
  for (int i = 0; i < nLumps; i++) {
    const Lump* m = &lumps[i];
    if (!m->soil) continue;
    float px = x - m->x, pz = z - m->z;
    best = fminf(best, boxDistance(px * m->cs + pz * m->sn, -px * m->sn + pz * m->cs, m->ex, m->ez) - m->r + shift);
  }
  return best;
}
/** Height of the ground, and the way to its edge. */
static V2 soilAt(float x, float z) {
  float e = rimAt(x, z) + noise1(v3(x / (9 * S), 5, z / (9 * S)), seed + 2) * 3.4f * S;
  float g = -1e4f, w = 0;
  // Every part of the plan has its own level; between them the ground passes over.
  float sum = 0;
  for (int i = 0; i < nLumps; i++) {
    const Lump* m = &lumps[i];
    if (!m->soil) continue;
    float px = x - m->x, pz = z - m->z;
    float d = boxDistance(px * m->cs + pz * m->sn, -px * m->sn + pz * m->cs, m->ex, m->ez) - m->r;
    float k = expf(-fmaxf(d, -0.55f * m->r) / (0.16f * m->r + 2 * S));
    sum += k * m->top; w += k;
  }
  if (w > 0) g = sum / w;
  float lump = noise1(v3(x / (19 * S), 3, z / (19 * S)), seed) * 6.5f * S + noise1(v3(x / (6.5f * S), 9, z / (6.5f * S)), seed) * 1.3f * S + noise1(v3(x / 2.1f, 1, z / 2.1f), seed) * 0.14f;
  // It swells towards the middle and slumps at the rim.
  g += hills * (lump + 2.6f * S * smoothstep(0, -16 * S, e)) - 1.5f * S * smoothstep(-6 * S, 1 * S, e);
  for (int i = 0; i < nSeats; i++) {
    float d = hypotf(x - seats[i].x, z - seats[i].z) - seats[i].r;
    g = mix(seats[i].y, g, smoothstep(0, 7 * S, d));
  }
  for (int i = 0; i < nPools; i++) {
    float q = hypotf((x - pools[i].x) / pools[i].rx, (z - pools[i].z) / pools[i].rz) - 1 + noise1(v3(x / (7 * S), 0, z / (7 * S)), 91) * 0.3f;
    float shore = q * fminf(pools[i].rx, pools[i].rz);
    g = mix(g, pools[i].level + 0.3f, smoothstep(6 * S, 0.6f * S, shore));
    g -= pools[i].depth * smoothstep(0.3f * S, -2.5f * S, shore);
  }
  return (V2){ g, e };
}

typedef struct { float f, depth, broken, fresh, down; u32 column, block, slab; int ground; float rim; } Stone;
static inline float few(float r, float a, float b, float c, float d) { return r < 0.30f ? a : r < 0.58f ? b : r < 0.82f ? c : d; }
typedef struct { int great, small, line, greatLine; float lo, hi, near, nearGreat; } Joint;
static Joint joints(float x, float wide, u32 sd, float a, float b, float c0, float d) {
  Part g = part(x / wide, sd, 0.9f);
  float n = few(rnd(mixh(sd, (int)g.k), 3), a, b, c0, d);
  Part c = partN((x / wide - g.a) / (g.b - g.a) * n, n, mixh(sd + 5, (int)g.k));
  float l = mix(g.a, g.b, c.a / n) * wide, h = mix(g.a, g.b, c.b / n) * wide;
  int low = x - l < h - x;
  Joint j;
  j.great = (int)g.k; j.small = (int)g.k * 8 + (int)c.k; j.lo = l; j.hi = h; j.near = fminf(x - l, h - x);
  j.line = (!low && c.k + 1 >= n) ? ((int)g.k + 1) * 8 : (int)g.k * 8 + (int)c.k + (low ? 0 : 1);
  j.nearGreat = fminf(x - g.a * wide, g.b * wide - x);
  j.greatLine = (int)g.k + (x - g.a * wide < g.b * wide - x ? 0 : 1);
  return j;
}
static inline float crack(float near, float wide, float deep) { float k = sat(1 - near / wide); return deep * k * k; }
typedef struct { int id, line; float lo, hi, near; } Slab;
static inline int deepJoint(int k, u32 sd) { return (k & 3) == 0 || rnd(mixh(sd + 77, k), 5) < 0.30f; }
static Slab slabAt(float x, float wide, u32 sd) {
  int g = (int)part(x / wide, sd, 0.9f).k, a = g, c = g + 1;
  for (int i = 0; i < 3; i++) { if (!deepJoint(a, sd)) a--; if (!deepJoint(c, sd)) c++; }
  float l = line((float)a, sd, 0.9f) * wide, h = line((float)c, sd, 0.9f) * wide;
  return (Slab){ a, x - l < h - x ? a : c, l, h, fminf(x - l, h - x) };
}

static Stone rockAt(V3 p0, V2 soil) {
  const float s = S;
  V3 w0 = noise3(mul(p0, 1 / (46 * s)), seed), w1 = noise3(mul(p0, 1 / (13 * s)), seed + 5), w2 = noise3(mul(p0, 1 / (3.6f * s)), seed + 6);
  V3 p = add(p0, mul(add(add(mul(w0, 3.2f), mul(w1, 1.1f)), mul(w2, 0.24f)), s));
  float wx = p.x - leanX * p.y, wz = p.z - leanZ * p.y;
  float ux = wx * cs0 + wz * sn0, uy = -wx * sn0 + wz * cs0;
  ux += shear * uy;
  const float A = 6.4f * s * 2.3f, B = 8.8f * s * 1.9f;
  float dipx = (rnd(seed, 90) - 0.5f) * 0.24f, dipz = (rnd(seed, 91) - 0.5f) * 0.24f;
  float yl = p.y + p.x * dipx + p.z * dipz;
  Joint ju = joints(ux, A, seed ^ 0x51u, 3, 2, 4, 1), jv = joints(uy, B, seed ^ 0x52u, 3, 2, 5, 1), jb = joints(yl, 7.5f * s * 2.4f, seed ^ 0x77u, 2, 3, 1, 4);
  u32 G = mixh(mixh(seed, ju.great), jv.great + 977), C = mixh(mixh(seed + 3, ju.small), jv.small + 977);
  u32 GB = mixh(G, jb.great + 101), CB = mixh(C, jb.small + 211), bed = mixh(seed + 9, jb.great);
  float mu = 0.5f * (ju.lo + ju.hi), mv = 0.5f * (jv.lo + jv.hi);
  mu -= shear * mv;
  float cx = cs0 * mu - sn0 * mv, cz = sn0 * mu + cs0 * mv;

  Slab su = slabAt(ux, A, seed ^ 0x51u), sv = slabAt(uy, B, seed ^ 0x52u);
  u32 M = mixh(mixh(seed + 61, su.id), sv.id + 977);
  float tier = tiers * s;
  float ys = yl + 0.6f * tier * (rnd(M, 9) - 0.5f) + (noise1(mul(p0, 1 / (8.5f * s)), seed + 71) * 2.6f + noise1(mul(p0, 1 / (2.8f * s)), seed + 72) * 0.8f) * s;
  Part jt = part(ys / tier, seed ^ 0x78u, 0.6f);
  float tl = jt.a * tier, th = jt.b * tier;
  u32 F = mixh(M, (int)jt.k + 57);
  float r = rnd(F, 1), fresh = 0;
  float big = 6.5f * powf(rnd(M, 2), 1.6f) - 1.8f;
  if (r < 0.36f) { fresh = 1; big += 2 + 6 * rnd(F, 2); } else if (r > 0.72f) big -= 1 + 4 * rnd(F, 2); else big += 1.4f * rnd(F, 2);
  // Under the rim faces lean out over the depth oftener than back.
  float below = smoothstep(0, -14 * s, p0.y);
  big += (rnd(F, 3) - mix(0.5f, 0.72f, below)) * 0.30f * (ys - 0.5f * (tl + th));
  float across0 = ux - 0.5f * (su.lo + su.hi) + uy - 0.5f * (sv.lo + sv.hi);
  float slant = ys - mix(tl, th, 0.35f + 0.3f * rnd(F, 4)) - (rnd(F, 5) < 0.5f ? 1.3f : -1.3f) * across0;
  // Below, wedges have gone from the foot of a tier: that leaves a roof.
  if (below > 0.5f) slant = -slant;
  if (rnd(F, 6) < 0.40f && slant > 0) { big += 1.6f + 3.6f * rnd(F, 7); fresh = fmaxf(fresh, rnd(F, 8) > 0.45f); }
  u32 so = mixh(seed + 63, (int)jt.k);
  big += (0.4f + 4.6f * powf(rnd(so, 1), 1.3f)) * (0.3f + 0.7f * rnd(F, 9)) * sat(1.9f * soft(mul(p0, 1 / (10 * s)), seed + 73) - 0.35f) * expf(-(th - ys) / (2.2f * s));
  u32 du = mixh(seed + 31, su.line), dv = mixh(seed + 32, sv.line);
  float hollow = 0.35f + 1.1f * soft(v3(p0.x / (19 * s), p0.y * 0.7f / (19 * s), p0.z / (19 * s)), seed + 64);
  float split = crack(su.near / s, 1 + 3.4f * rnd(du, 1), (2 + 9 * rnd(du, 1)) * hollow) + crack(sv.near / s, 1 + 3.4f * rnd(dv, 1), (2 + 9 * rnd(dv, 1)) * hollow);
  float chip = 0.25f + 1.25f * soft(mul(p0, 1 / (8 * s)), seed + 69);
  float lips = (crack(fminf(su.near, sv.near) / s, 4.6f, 2.3f) + crack(fminf(th - ys, ys - tl) / s, 3.4f, 1.5f)) * chip;
  float drop = 11 * powf(rnd(M, 10), 1.6f) * s;
  float plain = mix(0.50f, 1.10f, smoothstep(0.36f, 0.62f, soft(mul(p0, 1 / (36 * s)), seed + 66)));
  plain *= mix(1, 0.58f, fresh);

  // What people stand on and what is grown over keeps its head.
  float free = soil.x > -9000 ? fmaxf(smoothstep(-1 * s, -6 * s, p0.y - soil.x), smoothstep(1.5f * s, 5 * s, p0.y - soil.x)) : 1;
  free = fmaxf(free, smoothstep(-5 * s, 1 * s, soil.y));
  big *= mix(0.25f, 1, free);

  float ax = mix(wx, cx, 0.5f), az = mix(wz, cz, 0.5f);
  // Below the rim the taper goes in steps: inside a tier the wall stands, at its foot the stone jumps back. And no two
  // columns hang equally deep.
  float mid = p0.y + 0.5f * (tl + th) - ys, small = p0.y + 0.5f * (jb.lo + jb.hi) - yl;
  float yt = mix(p0.y, mix(mid, small, 0.35f), 0.86f * below);
  float long0 = 1 + ragged * below * (0.34f * (rnd(M, 11) - 0.5f) + 0.26f * (rnd(G, 12) - 0.55f) + 0.14f * (rnd(C, 13) - 0.6f));
  Mass m = lumpAt(ax, az, p.y, yt, rnd(G, 1), rnd(G, 2) * 0.7f + rnd(C, 2) * 0.3f, drop, 1, long0, soil.x);
  float limit = m.thick / s;
  float headless = sat((24 - limit) / 9);
  big = mix(big, fminf(big, 0.4f), headless * smoothstep(17, 6, m.under / s) * (m.soil ? 0 : 1));
  big = clampf(big, -fminf(3.2f, fmaxf(0.02f, 0.012f * limit - 0.03f) * limit), fminf(7.5f, fminf(0.36f, 0.05f + 0.014f * limit) * limit)) + lips * sat((limit - 5) / 13);
  // No chasm runs through what is grown over: people walk there.
  split = fminf(split, 0.45f * limit) * mix(0.12f, 1, free);
  // Where the rest broke off the stone is young.
  if (m.torn < 2.5f * s) fresh = 1;
  Stone o = { 3 * s, -m.d, 0.5f, fresh, m.down, G, GB, M, 0, 0 };
  if (m.d + fminf(big, 0) * s > 6 * s) return o;
  float hold = mix(0.45f, 1, free);
  float broken = broken0 * mix(0.45f, 1.15f, soft(mul(p0, 1 / (21 * s)), seed + 12));
  float back = 2.6f * powf(rnd(G, 5), 1.3f) + sq(rnd(C, 5)) + 1.2f * sq(rnd(GB, 5)) + 0.9f * powf(rnd(CB, 5), 2.4f) + 0.9f * sq(rnd(bed, 5));
  if (rnd(CB, 6) < 0.05f) back += 1.5f;
  Part t0 = part(ux / (2.2f * s), seed ^ 0x61u, 0.9f), t1 = part(uy / (2.6f * s), seed ^ 0x62u, 0.9f), t2 = part(yl / (2.9f * s), seed ^ 0x63u, 0.9f);
  float rotten = smoothstep(0.36f, 0.58f, soft(mul(p0, 1 / (13 * s)), seed + 17));
  back += 0.85f * sq(rnd(cellHash((int)t0.k, (int)t1.k, (int)t2.k, seed + 51), 1)) * mix(0.2f, 1, rotten);
  back = 4.2f * (1 - expf(-back / 4.2f)) * broken * plain;
  u32 hu = mixh(mixh(seed + 21, ju.line), jb.great), hv = mixh(mixh(seed + 22, jv.line), jb.great), hb = mixh(mixh(seed + 23, jb.line), ju.great + 31 * jv.great);
  float open = crack(ju.near / s, 1.3f, 0.45f + powf(rnd(hu, 1), 1.6f)) + crack(jv.near / s, 1.3f, 0.45f + powf(rnd(hv, 1), 1.6f)) + crack(jb.near / s, 1, 0.32f + 0.95f * sq(rnd(hb, 1)));
  float cu = rnd(mixh(seed + 31, ju.greatLine), 1), cv = rnd(mixh(seed + 32, jv.greatLine), 1);
  // Great joints gape between the hanging buttresses.
  float gapes = mix(0.3f, 0.8f, below) * sat(limit / 14) * free;
  open += (crack(ju.nearGreat / s, 2.6f + 2.6f * cu, 6 * powf(cu, 1.8f)) + crack(jv.nearGreat / s, 2.6f + 2.6f * cv, 6 * powf(cv, 1.8f))) * gapes;
  float x0 = fminf(ux / s - t0.a * 2.2f, t0.b * 2.2f - ux / s), x1 = fminf(uy / s - t1.a * 2.6f, t1.b * 2.6f - uy / s), x2 = fminf(yl / s - t2.a * 2.9f, t2.b * 2.9f - yl / s);
  open += (crack(x0, 0.6f, 0.42f) + crack(x1, 0.6f, 0.42f) + crack(x2, 0.5f, 0.34f)) * mix(0.15f, 1, rotten);
  open *= mix(1, plain, 0.75f);
  Part thin = part(yl / (1.25f * s), seed ^ 0x99u, 0.9f);
  float lines = smoothstep(0.38f, 0.62f, soft(mul(p0, 1 / (17 * s)), seed + 14));
  float leaf0 = 0.26f * rnd(mixh(seed + 41, (int)thin.k), 1) * (0.25f + 0.75f * lines);
  float f = m.d + (back + open + leaf0 * mix(1, 0.4f, fresh)) * s * hold + (big + split) * s;
  float few0 = sat(0.3f + 0.045f * limit) * mix(0.3f, 1, free);
  f += facets(mul(p0, 1 / (7 * s)), seed + 68) * 2.7f * s * mix(1, 0.70f, fresh) * few0;
  float lump0 = facets(v3(p0.x / (3.1f * s), p0.y * 0.62f / (3.1f * s), p0.z / (3.1f * s)), seed + 74);
  V3 bent = mul(noise3(mul(p0, 1 / (7 * s)), seed + 75), 1.5f);
  float e0 = yl / s + 0.85f * ux / s - 0.55f * uy / s + bent.x, e1 = 0.75f * yl / s - 0.9f * ux / s + 0.7f * uy / s + bent.y;
  Part c0 = part(e0 / 6.5f, seed + 76, 0.9f), c1 = part(e1 / 8.5f, seed + 77, 0.9f);
  float x3 = fminf(e0 - c0.a * 6.5f, c0.b * 6.5f - e0), x4 = fminf(e1 - c1.a * 8.5f, c1.b * 8.5f - e1);
  float gape = smoothstep(0.40f, 0.62f, soft(mul(p0, 1 / (9 * s)), seed + 78));
  f += s * few0 * (lump0 * 1.7f + (crack(x3, 0.8f, 0.85f) + crack(x4, 0.8f, 0.95f)) * gape + 0.5f * (rnd(mixh(seed + 79, (int)c0.k * 57 + (int)c1.k), 1) - 0.3f) * (1 - 0.5f * fresh));
  f += (noise1(mul(p0, 1 / (5.2f * s)), seed + 15) * 0.7f + noise1(mul(p0, 1 / (1.9f * s)), seed + 16) * 0.22f) * s * hold * mix(1, 0.55f, fresh);
  if (m.soil && soil.x > -9000) {
    // Under soil the stone keeps low, breaks through in ribs, and stands bare along the rim.
    float bare = smoothstep(0.56f, 0.72f, soft(v3(p0.x / (12 * s), 0, p0.z / (12 * s)), seed + 31));
    for (int i = 0; i < nSeats; i++) bare *= smoothstep(1, 5 * s, hypotf(p0.x - seats[i].x, p0.z - seats[i].z) - seats[i].r);
    f = fmaxf(f, (p0.y - soil.x - mix(-0.7f, 0.4f + 1.3f * rnd(C, 60), smoothstep(-5 * s, -1 * s, soil.y)) - bare * (1.0f + 2.6f * rnd(G, 61) + 0.9f * rnd(C, 61)) * s) * 0.95f);
  }
  f -= 3 * s * smoothstep(5.5f * s, 10 * s, o.depth);
  // Whatever the joints have taken, the edge of the land that lies on top has stone behind and under it.
  if (chart) f = fminf(f, fmaxf(fmaxf(chartAt(1, p0.x, p0.z) + 0.9f + 7 * chartAt(2, p0.x, p0.z) - 0.5f * p0.y * (p0.y < 0), p0.y - chartAt(0, p0.x, p0.z) + 0.9f), -14 - p0.y));
  o.f = f;
  o.broken = broken * mix(1, plain, 0.6f);
  o.rim = smoothstep(1.3f * s, 0, fminf(fminf(ju.near, jv.near), jb.near));
  return o;
}

// ---- the ice under a glacier: a waterfall that froze where it fell, its upright ribs drawn out into tongues, icicles of
// three sizes under them, and the snow of the land rolling over its upper edge
static int isIce;
/** Underside of the ice masses at a place of the plan. */
static float iceFoot(float x, float z, float way) {
  float in = fmaxf(-way, 0), lump = noise1(v3(x / 21, 1, z / 21), seed) * 9 + noise1(v3(x / 8, 4, z / 8), seed + 1) * 4;
  return -(3 + 25 * smoothstep(0, 46, in)) + lump * smoothstep(-2, 9, in);
}
/** Upright ribs `wide` metres apart: 0 in the grooves between them, 1 on their rounded backs. They run on for `long` metres and wander a little. */
static float rib(V3 p, float wide, float tall, u32 salt) {
  float sway = noise1(v3(p.x / 13, p.y / 15, p.z / 13), salt + 1) * 1.6f;
  return sqrtf(sat(fabsf(noise1(v3((p.x + sway) / wide, p.y / tall, (p.z - sway) / wide), salt)) * 2.2f));
}
static Stone iceAt(V3 p) {
  Stone o = { 1e3f, 0, 0, 0, sat(-p.y / 60), 7, 7, 7, 0, 0 };
  float way = chartAt(1, p.x, p.z), side = chartAt(2, p.x, p.z);
  if (way > 14 || side < 0.02f) { o.f = fmaxf(way - 8, 4 - side * 100); return o; }
  float land = chartAt(0, p.x, p.z), foot = iceFoot(p.x, p.z, way);
  float wide = rib(p, 6.4f, 55, seed + 6), fine = rib(p, 2.3f, 21, seed + 8);
  // The curtain: it stands out in ribs, and each rib reaches down as far as its own water did.
  float hem = foot - 17 * sat(noise1(v3(p.x / 7.5f, 2, p.z / 7.5f), seed + 10) * 1.5f + 0.3f);
  float short0 = sat((hem + 13 - p.y) / 13);
  float lip = 0.6f + 2.4f * smoothstep(-9, -1, p.y - land) + 3.4f * wide + 1.1f * fine + 1.4f * noise1(v3(p.x / 17, p.y / 23, p.z / 17), seed + 2) + facets(mul(p, 1 / 9.0f), seed + 3) * 0.8f - short0 * (2.5f + 4.5f * (1 - wide));
  float wall = way + 0.34f * fmaxf(-p.y - 4, 0) - lip;
  // Above, it stays under the snow of the land and rounds off outwards, so that no edge of it stands up against the sky.
  float out = fmaxf(way, 0), top = fminf(land, 22) + 0.1f - 0.12f * out * out;
  float f = smax(wall, smax((p.y - top) * 0.8f, (hem - p.y) * 0.8f, 2.5f), 4);
  f = smax(f, (0.42f - side) * 22 + facets(mul(p, 1 / 9.0f), seed + 3) * 2.5f, 3);
  static const float SIZE[3] = { 10.5f, 4.8f, 2.3f };
  for (int k = 0; k < 3; k++) {
    float w = SIZE[k];
    int ix = (int)floorf(p.x / w - 0.5f), iz = (int)floorf(p.z / w - 0.5f);
    for (int i = 0; i < 4; i++) {
      int a = ix + (i & 1), b = iz + (i >> 1);
      u32 h = cellHash(a, k, b, seed + 9);
      if (rnd(h, 1) < (k ? 0.30f : 0.36f)) continue;
      float cx = (a + 0.25f + 0.5f * rnd(h, 2)) * w, cz = (b + 0.25f + 0.5f * rnd(h, 3)) * w;
      float at = chartAt(1, cx, cz);
      if (at > 1.2f || chartAt(2, cx, cz) < 0.5f) continue;
      // The longest hang where water runs: from the rim, and in a few places farther in.
      float r0 = w * (0.24f + 0.16f * rnd(h, 4)), rim = smoothstep(-16, -1, at);
      float high = iceFoot(cx, cz, at) + 1.1f * r0, len = w * (1.4f + 3.0f * powf(rnd(h, 5), 1.7f)) * (0.8f + 0.45f * rim);
      float t = (high - p.y) / len;
      if (t < -0.4f) continue;
      float x = p.x - cx - 0.05f * w * sinf(p.y / w * 0.9f + 6 * rnd(h, 6)), z = p.z - cz - 0.05f * w * cosf(p.y / w * 0.7f + 6 * rnd(h, 7));
      // Fluted from top to tip, never ringed.
      float round = r0 * powf(fmaxf(1 - fmaxf(t, 0), 0), 0.8f) * (1 + 0.17f * sinf(atan2f(z, x) * (3 + k % 2 * 2) + 6 * rnd(h, 8)) + 0.3f * (fine - 0.6f));
      float d = t > 1 ? hypotf(hypotf(x, z), (t - 1) * len) : (hypotf(x, z) - round) * 0.85f;
      d = smax(d, (p.y - high) * 0.8f, 0.4f * r0);
      f = smin(f, d, 0.34f * w);
    }
  }
  o.f = f; o.depth = -f;
  return o;
}

// ---- what hangs under a volcano: basalt, which shrinks into upright columns as it cools. They have broken off at uneven
// heights, so that the underside goes up and down in steps; between them it is broken without any order.
typedef struct { float x, z, wide, deep; } Peak;
static Peak peaks[MOST]; static int nPeaks;
/** How deep it hangs at a place of the plan (minus = under the cut). */
static float basaltFoot(float x, float z) {
  float in = fmaxf(-chartAt(1, x, z) - 4 * chartAt(2, x, z), 0), deep = 4 + 26 * (1 - expf(-in / 24));
  for (int i = 0; i < nPeaks; i++) {
    const Peak* m = &peaks[i];
    float d = hypotf(x - m->x, z - m->z) / m->wide;
    // Like a mountain's top: its flanks grow steeper towards the tip.
    if (d < 1) deep += m->deep * powf(1 - d, 1.25f) * smoothstep(0, 16, in);
  }
  deep += noise1(v3(x / 30, 1, z / 30), seed + 3) * 10 * smoothstep(4, 30, in);
  // Under the glacier it stands back behind its ice.
  return -deep * mix(1, 0.4f, chartAt(2, x, z));
}
static Stone basaltAt(V3 p) {
  Stone o = { 1e3f, 0, 0.5f, 0, sat(-p.y / 80), 7, 7, 7, 0, 0 };
  float way = chartAt(1, p.x, p.z), side = chartAt(2, p.x, p.z), land = chartAt(0, p.x, p.z);
  if (way > 16) { o.f = way - 12; return o; }
  V3 slow = noise3(v3(p.x / 58, p.y / 90, p.z / 58), seed + 5), small = noise3(mul(p, 1 / 7.0f), seed + 6);
  // Columns lean out over the depth, each stand of them its own way, and are never quite straight.
  float x = p.x + slow.y * 0.34f * p.y + small.x * 0.5f, z = p.z + slow.z * 0.34f * p.y + small.z * 0.5f;
  const float W = 5.0f;
  int ix = (int)floorf(x / W), iz = (int)floorf(z / W);
  float near = 1e9f; V2 mid = { 0, 0 }; u32 id = 0;
  struct { float x, z; u32 h; } spot[25]; int n = 0;
  for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
    // Rows set off against one another give six sides, the dice keep them from being all alike.
    int a = ix + i, b = iz + j;
    u32 h = cellHash(a, 11, b, seed + 9);
    float cx = (a + 0.5f + 0.5f * (b & 1) - 0.25f + 0.62f * (rnd(h, 1) - 0.5f)) * W, cz = (b + 0.5f + 0.62f * (rnd(h, 2) - 0.5f)) * W;
    spot[n].x = cx; spot[n].z = cz; spot[n++].h = h;
    float d = sq(cx - x) + sq(cz - z);
    if (d < near) { near = d; mid = (V2){ cx, cz }; id = h; }
  }
  float f = 1e3f;
  for (int i = 0; i < n; i++) {
    float cx = spot[i].x, cz = spot[i].z; u32 h = spot[i].h;
    if (sq(cx - x) + sq(cz - z) > sq(2.1f * W)) continue;
    float out = chartAt(1, cx, cz) + 13 * chartAt(2, cx, cz);
    if (out > 2.2f + 2 * rnd(h, 3)) continue;
    // Way to this column's own ground: over the line half way to its neighbour.
    float edge;
    if (h == id) {
      edge = -1e3f;
      for (int j = 0; j < n; j++) if (spot[j].h != id) {
        float ex = spot[j].x - cx, ez = spot[j].z - cz, l = hypotf(ex, ez);
        edge = fmaxf(edge, ((x - cx) * ex + (z - cz) * ez) / l - 0.5f * l);
      }
    } else {
      float ex = cx - mid.x, ez = cz - mid.y, l = hypotf(ex, ez);
      edge = 0.5f * l - ((x - mid.x) * ex + (z - mid.y) * ez) / l;
    }
    // Whole stands have broken off together, and in each of them every column a little differently.
    u32 stand = cellHash((int)floorf(cx / 19 + 0.6f * slow.x), 5, (int)floorf(cz / 17), seed + 21);
    float foot = basaltFoot(cx, cz), hangs = -foot;
    foot -= hangs * 0.30f * (rnd(stand, 1) - 0.45f) + 9.5f * (sq(rnd(h, 4)) - 0.35f) * sat(hangs / 26);
    // Its end is not cut straight: it lies aslant, or a corner has gone.
    foot += ((x - cx) * (rnd(h, 5) - 0.5f) + (z - cz) * (rnd(h, 6) - 0.5f)) * 1.1f + small.y * 1.4f;
    // Joints across it, a man's height apart, where its corners have come off.
    float ring = p.y / 3.1f + rnd(h, 7) * 9, cut = fabsf(ring - floorf(ring) - 0.5f) * 2;
    float side0 = edge + 0.24f + 0.5f * sq(sat((cut - 0.72f) / 0.28f)) * rnd(mixh(h, (int)floorf(ring + 0.5f)), 1) + 0.9f * sq(sat(1 - (p.y - foot) / 2.4f));
    f = fminf(f, smax(side0, foot - p.y, 0.9f));
  }
  // Where it cooled in a hurry there are no columns: lumps, rounded where they broke, one hanging from the other.
  float lumps0 = basaltFoot(p.x + 5 * small.x, p.z + 5 * small.z);
  float rough = facets(mul(p, 1 / 9.0f), seed + 31) * 6.5f + facets(mul(p, 1 / 4.0f), seed + 32) * 2.4f + noise1(mul(p, 1 / 13.0f), seed + 33) * 6;
  float g = smax(way + 13 * side + 0.32f * fmaxf(-p.y - 3, 0) * smoothstep(-34, 0, way) - 2.4f + 0.5f * rough, (lumps0 - p.y) * 0.8f + rough * 0.8f, 5);
  float order = soft(v3(p.x / 34, p.y / 60, p.z / 34), seed + 41) + 0.10f * small.y;
  float t = smoothstep(0.42f, 0.49f, order);
  // Right under the rim it is all rubble: columns begin some metres down.
  t *= smoothstep(-1, -5, p.y + 5 * small.z);
  f = mix(g, f, t);
  f += (facets(mul(p, 1 / 2.1f), seed + 34) * 0.75f + facets(mul(p, 1 / 1.0f), seed + 35) * 0.22f) * mix(1, 0.32f, t);
  // It reaches up under the land that lies on it, and along the rim it stands up ragged and hides where that ends.
  float up = mix(fmaxf(fminf(land, 6), -3) + 2.2f + 3.4f * small.y + 0.5f * rough - 0.25f * fmaxf(way, 0), land - 3.5f, smoothstep(-2.5f, -9, way));
  f = smax(f, (p.y - up) * 0.8f, 1.2f);
  // Whatever has fallen off, the edge of the land has stone behind and under it; that ends ragged, and high up where columns are.
  float keep = smax(way + 0.9f + 13 * side - 0.5f * p.y * (p.y < 0) + 0.25f * fabsf(rough) * smoothstep(0, -4, p.y), -(10 - 5.5f * t + 9 * small.y + 6 * slow.x) - p.y + 0.8f * rough, 2);
  f = fminf(f, fmaxf(keep, p.y - land + 0.9f));
  o.f = f; o.depth = -f;
  o.column = id; o.block = mixh(id, (int)floorf(p.y / 9)); o.slab = t > 0.5f ? h1(id) : cellHash((int)floorf(p.x / 14), (int)floorf(p.y / 14), (int)floorf(p.z / 14), seed);
  o.fresh = t * (rnd(id, 8) > 0.6f) * 0.6f;
  o.broken = mix(0.9f, 0.4f, t);
  return o;
}
/** A loose piece: a stone, not a crate. */
static float egg[3];
static Stone cobbleAt(V3 p) {
  Stone o = { 0, 0, 0.6f, 0, 0.3f, h1(seed), h1(seed + 1), h1(seed + 2), 0, 0 };
  float r = fminf(egg[0], fminf(egg[1], egg[2]));
  o.f = (len3(v3(p.x / egg[0], p.y / egg[1], p.z / egg[2])) - 1) * r + facets(mul(p, 1 / (1.5f * r)), seed + 3) * 0.75f * r + facets(mul(p, 1 / (0.62f * r)), seed + 4) * 0.22f * r + noise1(mul(p, 1 / (0.9f * r)), seed + 5) * 0.22f * r;
  o.depth = -o.f;
  return o;
}

static Stone stoneAt(V3 p) {
  if (isIce) return iceAt(p);
  if (egg[0] > 0) return cobbleAt(p);
  if (chart) {
    Stone o = basaltAt(p);
    for (int i = 0; i < nBites; i++) {
      const Bite* b = &bites[i];
      float x = p.x - b->x, z = p.z - b->z;
      float k = fminf(b->a, fminf(b->b, b->c));
      float g = (len3(v3((x * b->cs + z * b->sn) / b->a, (p.y - b->y) / b->b, (-x * b->sn + z * b->cs) / b->c)) - 1) * k + facets(mul(p, 1 / 8.0f), seed + 81) * 5 + facets(mul(p, 1 / 3.0f), seed + 82) * 1.6f;
      if (-g > o.f) { o.f = -g; o.fresh = 0.8f; }
    }
    return o;
  }
  V2 soil = soilAt(p.x, p.z);
  Stone o = rockAt(p, soil);
  float amount = 0.25f + 0.9f * o.broken, rot = smoothstep(0.42f, 0.62f, soft(mul(p, 1 / (11 * S)), seed + 23));
  float d = facets(mul(p, 1 / (4.4f * S)), seed + 20);
  o.f += d * 0.34f * S * amount;
  if (cell < 0.8f * S) o.f += facets(add(mul(p, 1 / (1.35f * S)), v3(d, d, d)), seed + 21) * S * amount * fmaxf(0.22f * rot, 0.42f * o.rim);
  for (int i = 0; i < nBites; i++) {
    const Bite* b = &bites[i];
    float x = p.x - b->x, z = p.z - b->z, y = p.y - b->y;
    V3 q = v3((x * b->cs + z * b->sn) / b->a, y / b->b, (-x * b->sn + z * b->cs) / b->c);
    float k = fminf(b->a, fminf(b->b, b->c));
    float g = (len3(q) - 1) * k + (facets(mul(p, 1 / (6 * S)), seed + 81) * 3.4f + facets(mul(p, 1 / (2.4f * S)), seed + 82) * 1.2f) * S * sat(k / (7 * S));
    if (-g > o.f) { o.f = -g; o.fresh = 1; }
  }
  // The sod: a blanket of earth, torn off ragged a little beyond the stone.
  if (soil.x > -9000) {
    float e = soil.y + noise1(v3(p.x / 2.3f, p.y / 2.3f, p.z / 2.3f), seed + 33) * 1.5f * sqrtf(S) - 0.9f * S;
    float deep = mix(0.7f, 2.2f, smoothstep(0, -5 * S, e)) * sqrtf(S) + noise1(v3(p.x / 1.4f, 2, p.z / 1.4f), seed + 34) * 0.9f;
    float g = fmaxf(fmaxf(p.y - soil.x, soil.x - deep - p.y), e);
    // It lies on stone everywhere: where that has broken away, so has the earth.
    if (g < o.f && g < 1.5f) g = fmaxf(g, rockAt(v3(p.x, fminf(p.y, soil.x) - 2.4f * sqrtf(S), p.z), soil).f + 0.3f);
    if (g < o.f) { o.f = g; o.ground = 1; }
  }
  return o;
}
static inline float field(V3 p) { return stoneAt(p).f; }

// ---- reading what is wanted
static void readSpec(const char* file) {
  FILE* f = fopen(file, "r");
  if (!f) { fprintf(stderr, "cannot read %s\n", file); exit(1); }
  char key[32];
  while (fscanf(f, "%31s", key) == 1) {
    float v[24]; int n = 0;
    while (n < 24 && fscanf(f, "%f", &v[n]) == 1) n++;
    if (!strcmp(key, "seed")) seed = (u32)v[0];
    else if (!strcmp(key, "frozen")) isIce = v[0] > 0;
    else if (!strcmp(key, "chart")) {
      nChart = (int)v[0]; chartCell = v[1];
      size_t all = (size_t)nChart * nChart * 3;
      chart = malloc(all * 4);
      FILE* g = fopen("node_modules/.island/rim.f32", "rb");
      if (!g || fread(chart, 4, all, g) != all) { fprintf(stderr, "no rim: run scripts/stage/island/rim.py\n"); exit(1); }
      fclose(g);
    }
    else if (!strcmp(key, "scale")) S = v[0];
    else if (!strcmp(key, "cell")) cell = v[0];
    else if (!strcmp(key, "turn")) { cs0 = cosf(v[0]); sn0 = sinf(v[0]); }
    else if (!strcmp(key, "lean")) { leanX = v[0]; leanZ = v[1]; }
    else if (!strcmp(key, "tiers")) tiers = v[0];
    else if (!strcmp(key, "hills")) hills = v[0];
    else if (!strcmp(key, "wander")) wander = v[0];
    else if (!strcmp(key, "ragged")) ragged = v[0];
    else if (!strcmp(key, "tone")) { warm = v[0]; light = v[1]; }
    else if (!strcmp(key, "box")) { for (int i = 0; i < 3; i++) { lo[i] = v[i]; hi[i] = v[3 + i]; } }
    else if (!strcmp(key, "lump")) {
      Lump l = { (int)v[0], (int)v[1], v[2], v[3], v[4], v[5], v[6], cosf(v[7]), sinf(v[7]), v[8], v[9], v[10], v[11], v[12], v[13], v[14], v[15], v[16], v[17], v[18], v[19] };
      lumps[nLumps++] = l;
    } else if (!strcmp(key, "bite")) { Bite b = { v[0], v[1], v[2], v[3], v[4], v[5], cosf(v[6]), sinf(v[6]) }; bites[nBites++] = b; }
    else if (!strcmp(key, "seat")) { Seat b = { v[0], v[1], v[2], v[3] }; seats[nSeats++] = b; }
    else if (!strcmp(key, "peak")) { Peak b = { v[0], v[1], v[2], v[3] }; peaks[nPeaks++] = b; }
    else if (!strcmp(key, "egg")) { for (int i = 0; i < 3; i++) egg[i] = v[i]; }
    else if (!strcmp(key, "pool")) { Pool b = { v[0], v[1], v[2], v[3], v[4], v[5] }; pools[nPools++] = b; }
    if (nLumps >= MOST || nBites >= MOST || nSeats >= MOST || nPools >= MOST || nPeaks >= MOST) { fprintf(stderr, "too much in %s\n", file); exit(1); }
  }
  fclose(f);
}
static void put(FILE* f, const void* p, size_t size, size_t n) { if (fwrite(p, size, n, f) != n) { fprintf(stderr, "cannot write\n"); exit(1); } }

// ---- dual contouring, as rock/mesh.wgsl
static void mesh(const char* out) {
  int nx = (int)ceilf((hi[0] - lo[0]) / cell), ny = (int)ceilf((hi[1] - lo[1]) / cell), nz = (int)ceilf((hi[2] - lo[2]) / cell);
  size_t X = nx + 1, Y = ny + 1, Z = nz + 1;
  float* v = malloc(X * Y * Z * sizeof(float));
#define AT(x, y, z) ((size_t)(x) + X * ((size_t)(y) + Y * (size_t)(z)))
#define SPOT(x, y, z) v3(lo[0] + (x) * cell, lo[1] + (y) * cell, lo[2] + (z) * cell)
#pragma omp parallel for schedule(dynamic, 1) collapse(2)
  for (int z = 0; z < (int)Z; z++) for (int y = 0; y < (int)Y; y++) for (int x = 0; x < (int)X; x++)
    v[AT(x, y, z)] = x == 0 || y == 0 || z == 0 || x == nx || y == ny || z == nz ? 1 : field(SPOT(x, y, z));
  int* id = malloc(X * Y * Z * sizeof(int));
  memset(id, 255, X * Y * Z * sizeof(int));
  int n = 0;
  for (int z = 0; z < nz; z++) for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) {
    int in = 0;
    for (int k = 0; k < 8; k++) in += v[AT(x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2))] < 0;
    if (in && in < 8) id[AT(x, y, z)] = n++;
  }
  V3* P = malloc((size_t)n * sizeof(V3));
#pragma omp parallel for schedule(dynamic, 1) collapse(2)
  for (int z = 0; z < nz; z++) for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) {
    int me = id[AT(x, y, z)];
    if (me < 0) continue;
    V3 mass = v3(0, 0, 0), Q[12], N[12]; int k = 0;
    for (int e = 0; e < 12; e++) {
      int axis = e >> 2, u = e & 1, w = (e >> 1) & 1;
      int a[3] = { 0, 0, 0 };
      a[(axis + 1) % 3] = u; a[(axis + 2) % 3] = w;
      int b[3] = { a[0], a[1], a[2] }; b[axis] = 1;
      int sa = v[AT(x + a[0], y + a[1], z + a[2])] < 0, sb = v[AT(x + b[0], y + b[1], z + b[2])] < 0;
      if (sa == sb) continue;
      float l = 0, h = 1;
      V3 dir = v3((float)(b[0] - a[0]), (float)(b[1] - a[1]), (float)(b[2] - a[2]));
      for (int i = 0; i < 8; i++) {
        float m = 0.5f * (l + h);
        int s0 = field(SPOT(x + a[0] + dir.x * m, y + a[1] + dir.y * m, z + a[2] + dir.z * m)) < 0;
        if (s0 == sa) l = m; else h = m;
      }
      float m = 0.5f * (l + h);
      V3 q = v3(a[0] + dir.x * m, a[1] + dir.y * m, a[2] + dir.z * m), at = SPOT(x + q.x, y + q.y, z + q.z), g = v3(0, 0, 0);
      static const int T[4][3] = { { 1, -1, -1 }, { -1, -1, 1 }, { -1, 1, -1 }, { 1, 1, 1 } };
      for (int i = 0; i < 4; i++) {
        V3 way = v3((float)T[i][0], (float)T[i][1], (float)T[i][2]);
        g = add(g, mul(way, field(add(at, mul(way, cell * 0.22f)))));
      }
      Q[k] = q; N[k] = unit(g); mass = add(mass, q); k++;
    }
    mass = mul(mass, 1.0f / k);
    // A weak pull to the middle keeps flat cells from sliding.
    float A[6] = { 0.045f * k, 0, 0, 0.045f * k, 0, 0.045f * k }; V3 R = v3(0, 0, 0);
    for (int i = 0; i < k; i++) {
      V3 m = N[i];
      A[0] += m.x * m.x; A[1] += m.x * m.y; A[2] += m.x * m.z; A[3] += m.y * m.y; A[4] += m.y * m.z; A[5] += m.z * m.z;
      R = add(R, mul(m, dot3(m, add(Q[i], mul(mass, -1)))));
    }
    float c00 = A[3] * A[5] - A[4] * A[4], c01 = A[2] * A[4] - A[1] * A[5], c02 = A[1] * A[4] - A[2] * A[3];
    float det = A[0] * c00 + A[1] * c01 + A[2] * c02;
    V3 d = v3(0, 0, 0);
    if (fabsf(det) > 1e-7f)
      d = v3((c00 * R.x + c01 * R.y + c02 * R.z) / det, (c01 * R.x + (A[0] * A[5] - A[2] * A[2]) * R.y + (A[1] * A[2] - A[0] * A[4]) * R.z) / det,
             (c02 * R.x + (A[1] * A[2] - A[0] * A[4]) * R.y + (A[0] * A[3] - A[1] * A[1]) * R.z) / det);
    V3 q = add(mass, d);
    P[me] = SPOT(x + clampf(q.x, 0.02f, 0.98f), y + clampf(q.y, 0.02f, 0.98f), z + clampf(q.z, 0.02f, 0.98f));
  }
  size_t room = (size_t)n * 3 + 16, nq = 0;
  int* quads = malloc(room * 4 * sizeof(int));
  for (int z = 1; z < nz; z++) for (int y = 1; y < ny; y++) for (int x = 1; x < nx; x++) {
    int here = v[AT(x, y, z)] < 0;
    for (int axis = 0; axis < 3; axis++) {
      int s[3] = { 0, 0, 0 }; s[axis] = 1;
      if (here == (v[AT(x + s[0], y + s[1], z + s[2])] < 0)) continue;
      int du[3] = { 0, 0, 0 }, dw[3] = { 0, 0, 0 }; du[(axis + 1) % 3] = 1; dw[(axis + 2) % 3] = 1;
      int q[4] = { id[AT(x - du[0] - dw[0], y - du[1] - dw[1], z - du[2] - dw[2])], id[AT(x - dw[0], y - dw[1], z - dw[2])], id[AT(x, y, z)], id[AT(x - du[0], y - du[1], z - du[2])] };
      if (nq >= room) { fprintf(stderr, "too many faces\n"); exit(1); }
      for (int k = 0; k < 4; k++) quads[nq * 4 + k] = here ? q[k] : q[3 - k];
      nq++;
    }
  }
  FILE* f = fopen(out, "wb");
  u32 head[2] = { (u32)n, (u32)nq };
  put(f, head, 4, 2); put(f, P, sizeof(V3), n); put(f, quads, 16, nq);
  fclose(f);
  fprintf(stderr, "%d x %d x %d cells, %d points, %zu faces\n", nx, ny, nz, n, nq);
}

// ---- weather, as rock/masks.wgsl. Points come as x y z nx ny nz.
static inline uint8_t byte(float x) { return (uint8_t)(sat(x) * 255 + 0.5f); }
/** Twelve bytes a point: shelter, wear, growth, water | tone r g b, grain | what it is, way to the rim, how far down, light in its joints. */
static void mask(const char* in, const char* out) {
  FILE* f = fopen(in, "rb");
  if (!f) { fprintf(stderr, "cannot read %s\n", in); exit(1); }
  fseek(f, 0, SEEK_END); int n = (int)(ftell(f) / 24); fseek(f, 0, SEEK_SET);
  float* v = malloc((size_t)n * 24);
  if (fread(v, 24, n, f) != (size_t)n) { fprintf(stderr, "cannot read %s\n", in); exit(1); }
  fclose(f);
  uint8_t* made = calloc(n, 12);
  const float s = S;
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < n; i++) {
    V3 p = v3(v[i * 6], v[i * 6 + 1], v[i * 6 + 2]), nn = unit(v3(v[i * 6 + 3], v[i * 6 + 4], v[i * 6 + 5]));
    float sg = nn.z >= 0 ? 1.0f : -1.0f, a0 = -1 / (sg + nn.z), b0 = nn.x * nn.y * a0;
    V3 tx = v3(1 + sg * nn.x * nn.x * a0, sg * b0, -sg * nn.x), ty = v3(b0, sg + nn.y * nn.y * a0, -nn.y);
    V3 start = add(p, mul(nn, fmaxf(0.12f, cell * 0.35f)));
    float spin = rnd(cellHash((int)floorf(p.x * 7), (int)floorf(p.y * 7), (int)floorf(p.z * 7), 5), 1);
    float open = 0, wide = 0;
    for (int k = 0; k < 48; k++) {
      float r = sqrtf((k + 0.5f) / 48), a = (k * 0.61803399f + spin) * 6.2831853f;
      V3 d = add(add(mul(tx, r * cosf(a)), mul(ty, r * sinf(a))), mul(nn, sqrtf(fmaxf(0, 1 - r * r))));
      float t = fmaxf(0.2f, cell * 0.5f) * (0.6f + 0.8f * rnd(k + 7, (u32)i));
      float got = 1, far = 1;
      for (; t < 60 * s; t *= t < 16 * s ? 1.62f : 1.35f) if (field(add(start, mul(d, t))) < 0) { if (t < 16 * s) got = sat(t / (16 * s)); far = sat(t / (60 * s)); break; }
      open += got; wide += far;
    }
    open /= 48; wide /= 48;
    float solid = 0, ball = fmaxf(0.55f, cell * 1.4f);
    for (int k = 0; k < 24; k++) {
      u32 h = cellHash(k, 3, 9, 77);
      V3 d = unit(v3(rnd(h, 1) * 2 - 1 + 1e-4f, rnd(h, 2) * 2 - 1 + 1e-4f, rnd(h, 3) * 2 - 1 + 1e-4f));
      solid += field(add(p, mul(d, ball * cbrtf(rnd(h, 4))))) < 0;
    }
    solid /= 24;
    float above = 60, l0 = hypotf(nn.x, nn.z) + 1e-4f;
    float ox = nn.x / l0 * (0.35f + cell * 0.5f) * 1.4f, oz = nn.z / l0 * (0.35f + cell * 0.5f) * 1.4f;
    for (float y = 1; y < 70; y *= 1.22f) if (field(v3(p.x - ox, p.y + y, p.z - oz)) > 0) { above = y; break; }
    Stone st = stoneAt(add(p, mul(nn, -fmaxf(0.1f, cell * 0.2f))));
    V2 soil = soilAt(p.x, p.z);
    float wear = 0.8f * smoothstep(0.42f, 0.14f, solid), cr = smoothstep(0.55f, 0.85f, solid);
    float seep = soft(v3(p.x / (9 * s), p.y * 0.35f / (9 * s), p.z / (9 * s)), 301), sheer = smoothstep(0.62f, 0.25f, fabsf(nn.y));
    float wet = sheer * smoothstep(0.36f, 0.60f, seep + 0.10f * cr) * mix(0.25f, 1, expf(-above / (22 * s)));
    wet = fmaxf(wet, cr * 0.35f * smoothstep(0.5f, 0.2f, open));
    float shade = sat(0.35f + 0.65f * (nn.x * 0.55f + nn.z * 0.83f));
    float level = smoothstep(0.55f, 0.86f, nn.y);
    float damp = soft(mul(p, 1 / (9 * s)), 303) * 0.65f + soft(mul(p, 1 / (2.6f * s)), 304) * 0.35f;
    float grow = level * smoothstep(0.42f, 0.66f, damp + 0.16f * solid) + cr * 0.55f * smoothstep(-0.35f, 0.4f, nn.y) * smoothstep(0.35f, 0.6f, damp);
    grow += 0.30f * sheer * shade * smoothstep(0.58f, 0.78f, damp) + 0.25f * wet * smoothstep(0.5f, 0.7f, damp);
    // Green runs down from the sod over the first metres of the wall.
    float drip = smoothstep(16 * s, 1 * s, soil.x - p.y) * smoothstep(0.42f, 0.62f, soft(v3(p.x / (2.4f * s), p.y * 0.12f / (2.4f * s), p.z / (2.4f * s)), 313) + 0.25f * smoothstep(6 * s, 0, soil.x - p.y));
    grow = fmaxf(grow, 0.75f * drip * smoothstep(-0.5f, 0.1f, nn.y));
    // Little grows where neither rain nor sun comes.
    grow *= mix(1, 0.25f, smoothstep(0.25f, 0.6f, st.down));
    float tone = (rnd(st.column, 51) - 0.5f) * 0.12f + (rnd(st.block, 52) - 0.5f) * 0.12f + noise1(mul(p, 1 / (24 * s)), 305) * 0.55f;
    float iron = smoothstep(0.55f, 0.85f, soft(mul(p, 1 / (17 * s)), 306) * 0.7f + rnd(st.column, 53) * 0.35f) * 0.5f;
    V3 t = mul(v3(mix(1, 1.17f, iron), mix(1, 0.97f, iron), mix(1, 0.76f, iron)), (1 + tone) * mix(1, 1.16f, wear) * (1 + 0.30f * smoothstep(0.80f, 0.93f, rnd(st.block, 54)) * (1 - sat(grow))));
    float had = 1 + (rnd(st.slab, 81) - 0.5f) * 0.24f, dark = 1 - 0.22f * smoothstep(0.45f, 0.75f, soft(v3(p.x / (5.5f * s), p.y * 0.22f / (5.5f * s), p.z / (5.5f * s)), 309));
    float k = st.fresh * (1 - 0.5f * sat(grow));
    t.x *= had * mix(0.72f * dark, 1.46f, k); t.y *= had * mix(0.73f * dark, 1.38f, k); t.z *= had * mix(0.73f * dark, 1.27f, k);
    float hue = sat(fabsf(warm));
    t.x *= (1 + light) * mix(1, warm > 0 ? 1.12f : 0.90f, hue); t.y *= (1 + light) * mix(1, warm > 0 ? 0.98f : 0.97f, hue); t.z *= (1 + light) * mix(1, warm > 0 ? 0.82f : 1.08f, hue);
    // Earth has been washed down over the stone under the sod.
    float earth = smoothstep(7 * s, 0.5f * s, soil.x - p.y + 3 * s * noise1(mul(p, 1 / (3 * s)), 315)) * (st.ground || soil.x < -9000 ? 0 : 1) * smoothstep(0.7f, 0.2f, nn.y);
    t = lerp3(t, v3(0.62f, 0.47f, 0.33f), 0.6f * earth);
    // Below there is only what the white cloud throws back, and the bake knows brown land there: a little of the blue again.
    float hang = smoothstep(0.3f, -0.3f, nn.y);
    t.x *= mix(1, 0.93f, hang); t.z *= mix(1, 1.10f, hang);
    if (st.ground) {
      float g = 1 + noise1(mul(p, 1 / 9.0f), 307) * 0.35f;
      // Where the sod is torn one sees black earth.
      g *= mix(0.42f, 1, smoothstep(0.25f, 0.75f, nn.y));
      t = v3(g, g * 0.97f, g * 0.92f);
      grow = smoothstep(0.35f, 0.7f, nn.y); wet = 0; wear = 0;
    }
    // How much of the ice's side this is; on the burning side nothing grows, and its stone is black.
    float cold = chart ? chartAt(2, p.x, p.z) : 0;
    if (chart) {
      grow = 0; wear = 0; wet = 0;
      float ash = (1 + 0.55f * (rnd(st.column, 57) - 0.45f) * (st.broken < 0.65f)) * (0.36f + 0.16f * sat(0.5f + noise1(mul(p, 1 / (19 * s)), 311)) + 0.10f * st.fresh) * mix(1, 0.72f, cold), l = (t.x + t.y + t.z) / 3;
      t = lerp3(v3(l, l, l), t, 0.35f);
      t = v3(t.x * ash * mix(1.03f, 0.86f, cold), t.y * ash * 0.98f, t.z * ash * mix(0.97f, 1.22f, cold));
    }
    if (isIce) {
      // Cloudy blue where it is thick and in the shade, pale where its ribs stand out, clear and bright at its thin edges
      // and ends. The streaks run the way the water did. The snow of the land has slid over the top and down the ribs.
      // These are times the material's own colour.
      float cloud = noise1(v3(p.x / 12, p.y / 21, p.z / 12), 317);
      float run = noise1(v3((p.x + noise1(mul(p, 1 / 9.0f), 318)) / 1.9f, p.y / 26, p.z / 1.9f), 321) + 0.6f * noise1(v3(p.x / 4.3f, p.y / 40, p.z / 4.3f), 322);
      float deep = sat(0.45f + 1.3f * cloud + 1.1f * (0.6f - open) + 0.5f * (solid - 0.5f) - 0.6f * run + 0.5f * smoothstep(0, -34, p.y));
      t = lerp3(v3(1.02f, 1.24f, 1.32f), v3(0.04f, 0.40f, 0.92f), deep);
      float white = smoothstep(0.22f, 0.70f, run) * 0.7f;
      white = fmaxf(white, 0.85f * smoothstep(0.40f, 0.18f, solid));
      t = lerp3(t, v3(1.75f, 1.75f, 1.68f), white);
      float land = fminf(chartAt(0, p.x, p.z), 22);
      float reach = 3.0f + 14 * sat(noise1(v3(p.x / 4.2f, 7, p.z / 4.2f), 323) * 1.6f + 0.25f);
      float snow = smoothstep(-reach, -1.5f, p.y - land + 1.5f * noise1(mul(p, 1 / 2.5f), 324));
      t = lerp3(t, v3(1.72f, 1.34f, 1.17f), snow);
      grow = (0.35f + 0.65f * smoothstep(0.35f, 0.05f, solid)) * (1 - snow);
      open = mix(mix(0.50f, 1, open), 1, 0.5f * snow);
    }
    // Which way the whole wall runs (surface.ts lays the grain of the stone along it).
    float e = 3.5f * s, gx = lumpAt(p.x + e, p.z, p.y, p.y, 0.5f, 0.3f, 0, 0, 1, -1e4f).d - lumpAt(p.x - e, p.z, p.y, p.y, 0.5f, 0.3f, 0, 0, 1, -1e4f).d;
    float gz = lumpAt(p.x, p.z + e, p.y, p.y, 0.5f, 0.3f, 0, 0, 1, -1e4f).d - lumpAt(p.x, p.z - e, p.y, p.y, 0.5f, 0.3f, 0, 0, 1, -1e4f).d;
    if (chart) { gx = chartAt(1, p.x + 4, p.z) - chartAt(1, p.x - 4, p.z); gz = chartAt(1, p.x, p.z + 4) - chartAt(1, p.x, p.z - 4); }
    uint8_t* o = made + (size_t)i * 12;
    // Its light is asked from the open air it hangs in, which knows nothing of the island itself: so its own shade, and
    // that under it only the glow of the cloud is left, are all told here.
    o[0] = byte(open * 1.12f * mix(0.42f, 0.80f, smoothstep(0.15f, 0.85f, wide)) * mix(0.74f, 1, smoothstep(-0.7f, 0.1f, nn.y))); o[1] = byte(wear); o[2] = byte(grow); o[3] = byte(wet);
    o[4] = byte(t.x * 0.5f); o[5] = byte(t.y * 0.5f); o[6] = byte(t.z * 0.5f);
    float turn = atan2f(gz, gx) / 3.14159265f + 1;
    o[7] = gx * gx + gz * gz < 1e-6f ? 128 : (uint8_t)((u32)((turn - floorf(turn)) * 64) & 63u);
    o[8] = isIce ? 2 : (uint8_t)st.ground;
    o[9] = (uint8_t)clampf(128 + soil.y * 4, 0, 255);
    o[10] = byte(st.down);
    // Where the stone is torn deepest, below the waist, and only in some stretches: there its joints show the qi.
    o[11] = byte(smoothstep(0.62f, 0.30f, open) * smoothstep(0.16f, 0.34f, st.down) * smoothstep(0.42f, 0.62f, soft(mul(p, 1 / (17 * s)), 319)));
    // In the burning island it says where heat is near; the shader draws its cracks.
    if (chart) o[11] = byte(0.52f * smoothstep(0.48f, 0.72f, soft(mul(p, 1 / (24 * s)), 319)) * smoothstep(0.35f, 0.1f, cold) * mix(1, 0.6f, open) * smoothstep(4, -8, p.y));
  }
  f = fopen(out, "wb");
  put(f, made, 12, n);
  fclose(f);
}

int main(int argc, char** argv) {
  if (argc < 4) return 64;
  readSpec(argv[2]);
  if (!strcmp(argv[1], "mesh")) mesh(argv[3]);
  else mask(argv[3], argv[4]);
  return 0;
}
