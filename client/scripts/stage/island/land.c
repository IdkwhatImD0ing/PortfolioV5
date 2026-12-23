// The slow loops of land.py: rivers that cut, slopes that slide, single drops of rain, and the way lava finds down.
// Built there with: gcc -O3 -march=native -fopenmp -shared -fPIC land.c -o land.so -lm
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

static inline uint32_t next(uint32_t *s) {
  uint32_t x = *s;
  x ^= x << 13; x ^= x >> 17; x ^= x << 5;
  return *s = x;
}
static inline float unit(uint32_t *s) { return (next(s) >> 8) * (1.0f / 16777216.0f); }

static const int DX[8] = {1, 1, 0, -1, -1, -1, 0, 1};
static const int DY[8] = {0, 1, 1, 1, 0, -1, -1, -1};

/** Order of the cells by height, lowest first. */
static void order(const float *h, int n, uint32_t *idx) {
  float lo = 1e30f, hi = -1e30f;
  for (int i = 0; i < n; i++) { if (h[i] < lo) lo = h[i]; if (h[i] > hi) hi = h[i]; }
  uint32_t *key = malloc(4u * n), *tmp = malloc(4u * n);
  float k = 16777215.0f / (hi - lo + 1e-9f);
  for (int i = 0; i < n; i++) { key[i] = (uint32_t)((h[i] - lo) * k); idx[i] = i; }
  for (int pass = 0; pass < 2; pass++) {
    uint32_t count[4097] = {0};
    for (int i = 0; i < n; i++) count[((key[i] >> (12 * pass)) & 4095) + 1]++;
    for (int i = 0; i < 4096; i++) count[i + 1] += count[i];
    for (int i = 0; i < n; i++) tmp[count[(key[idx[i]] >> (12 * pass)) & 4095]++] = idx[i];
    memcpy(idx, tmp, 4u * n);
  }
  free(key); free(tmp);
}

/** Running water: it cuts by how much of it there is and how steep it runs. `soft` says how easily each cell gives. */
void rivers(float *h, const float *soft, int n, float dx, float kdt, float m, int steps, uint32_t seed, float *area) {
  int nn = n * n;
  uint32_t *idx = malloc(4u * nn);
  int *to = malloc(4u * nn);
  float *len = malloc(4u * nn);
  for (int s = 0; s < steps; s++) {
    order(h, nn, idx);
#pragma omp parallel for num_threads(10)
    for (int y = 0; y < n; y++) {
      uint32_t r = seed * 2654435761u + y * 7919u + s * 104729u + 1u;
      for (int x = 0; x < n; x++) {
        int i = y * n + x;
        to[i] = i;
        if (!x || !y || x == n - 1 || y == n - 1) continue;
        // One of the ways down, the steeper the likelier: over the steps the grid's own eight directions blur out.
        float w[8], sum = 0;
        for (int d = 0; d < 8; d++) {
          float drop = (h[i] - h[i + DY[d] * n + DX[d]]) * ((d & 1) ? 0.70710678f : 1.0f);
          w[d] = drop > 0 ? drop * drop * drop * drop : 0;
          sum += w[d];
        }
        if (sum <= 0) continue;
        float pick = unit(&r) * sum;
        for (int d = 0; d < 8; d++) {
          if (w[d] <= 0) continue;
          pick -= w[d];
          to[i] = i + DY[d] * n + DX[d];
          len[i] = (d & 1) ? 1.41421356f * dx : dx;
          if (pick <= 0) break;
        }
      }
    }
    for (int i = 0; i < nn; i++) area[i] = dx * dx;
    for (int k = nn - 1; k >= 0; k--) { int i = idx[k]; if (to[i] != i) area[to[i]] += area[i]; }
    for (int k = 0; k < nn; k++) {
      int i = idx[k];
      if (to[i] == i) continue;
      float f = kdt * soft[i] * powf(area[i], m) / len[i];
      h[i] = (h[i] + f * h[to[i]]) / (1 + f);
    }
  }
  free(idx); free(to); free(len);
}

/** What stands steeper than it can hold slides down to its neighbours. `hold` = steepest slope of each cell. */
void slides(float *h, const float *hold, int n, float dx, int steps, float rate, float *moved) {
  float *d = malloc(4u * n * n);
  for (int s = 0; s < steps; s++) {
    memset(d, 0, 4u * n * n);
    for (int y = 1; y < n - 1; y++) for (int x = 1; x < n - 1; x++) {
      int i = y * n + x;
      float over[8], sum = 0, most = 0;
      for (int k = 0; k < 8; k++) {
        float l = (k & 1) ? 1.41421356f * dx : dx;
        float e = h[i] - h[i + DY[k] * n + DX[k]] - hold[i] * l;
        over[k] = e > 0 ? e : 0;
        sum += over[k];
        if (e > most) most = e;
      }
      if (sum <= 0) continue;
      float give = most * 0.5f * rate;
      d[i] -= give;
      for (int k = 0; k < 8; k++) if (over[k] > 0) d[i + DY[k] * n + DX[k]] += give * over[k] / sum;
    }
    for (int i = 0; i < n * n; i++) { h[i] += d[i]; if (d[i] > 0) moved[i] += d[i]; }
  }
  free(d);
}

/** Drops of rain, one after the other: each runs down with some of its way kept, takes ground along and leaves it where it slows. */
void rain(float *h, const float *soft, int n, float dx, int drops, int life, float keep, float take, float leave, float carry, int brush, uint32_t seed, float *laid, float *ran) {
  uint32_t r = seed | 1u;
  int side = 2 * brush + 1;
  float *w = malloc(4u * side * side), sum = 0;
  for (int y = -brush; y <= brush; y++) for (int x = -brush; x <= brush; x++) {
    float k = brush + 0.5f - sqrtf(x * x + y * y);
    w[(y + brush) * side + x + brush] = k > 0 ? k : 0;
    sum += k > 0 ? k : 0;
  }
  for (int k = 0; k < side * side; k++) w[k] /= sum;
  int edge = brush + 2;
  for (int k = 0; k < drops; k++) {
    float x = edge + unit(&r) * (n - 2 * edge - 1), y = edge + unit(&r) * (n - 2 * edge - 1);
    float vx = 0, vy = 0, speed = 1, water = 1, load = 0;
    for (int s = 0; s < life; s++) {
      int ix = (int)x, iy = (int)y;
      float fx = x - ix, fy = y - iy;
      int i = iy * n + ix;
      float a = h[i], b = h[i + 1], c = h[i + n], d = h[i + n + 1];
      float gx = (b - a) * (1 - fy) + (d - c) * fy, gy = (c - a) * (1 - fx) + (d - b) * fx;
      float here = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
      vx = vx * keep - gx * (1 - keep);
      vy = vy * keep - gy * (1 - keep);
      float l = sqrtf(vx * vx + vy * vy);
      if (l < 1e-9f) break;
      vx /= l; vy /= l;
      x += vx; y += vy;
      if (x < edge || y < edge || x >= n - edge - 1 || y >= n - edge - 1) break;
      int jx = (int)x, jy = (int)y;
      float ux = x - jx, uy = y - jy;
      int j = jy * n + jx;
      float there = h[j] * (1 - ux) * (1 - uy) + h[j + 1] * ux * (1 - uy) + h[j + n] * (1 - ux) * uy + h[j + n + 1] * ux * uy;
      float fall = here - there;
      ran[i] += water;
      float can = fmaxf(fall / dx, 0.02f) * speed * water * carry;
      if (fall < 0 || load > can) {
        float put = fall < 0 ? fminf(-fall, load) : (load - can) * leave;
        load -= put;
        h[i] += put * (1 - fx) * (1 - fy); h[i + 1] += put * fx * (1 - fy);
        h[i + n] += put * (1 - fx) * fy; h[i + n + 1] += put * fx * fy;
        laid[i] += put;
      } else {
        float dig = fminf((can - load) * take * soft[i], fall);
        for (int q = -brush; q <= brush; q++) for (int p = -brush; p <= brush; p++) h[i + q * n + p] -= dig * w[(q + brush) * side + p + brush];
        load += dig;
      }
      speed = sqrtf(fmaxf(0.05f, speed * speed * 0.9f + fall / dx * 0.6f));
      if (speed > 3) speed = 3;
      water *= 0.985f;
    }
  }
  free(w);
}

/** The way something heavy flows down from (x, y): downhill, with some of its way kept. Returns how many steps it took. */
int flows(const float *h, int n, float x, float y, float keep, float step, int most, float low, float *out) {
  float vx = 0, vy = 0;
  int k = 0;
  for (; k < most; k++) {
    int ix = (int)x, iy = (int)y;
    if (ix < 2 || iy < 2 || ix > n - 4 || iy > n - 4) break;
    float fx = x - ix, fy = y - iy;
    int i = iy * n + ix;
    float gx = (h[i + 1] - h[i]) * (1 - fy) + (h[i + n + 1] - h[i + n]) * fy;
    float gy = (h[i + n] - h[i]) * (1 - fx) + (h[i + n + 1] - h[i + 1]) * fx;
    float g = sqrtf(gx * gx + gy * gy) + 1e-9f;
    vx = vx * keep - gx / g * (1 - keep);
    vy = vy * keep - gy / g * (1 - keep);
    float l = sqrtf(vx * vx + vy * vy) + 1e-9f;
    vx /= l; vy /= l;
    out[k * 2] = x; out[k * 2 + 1] = y;
    x += vx * step; y += vy * step;
    if (h[i] < low) { k++; break; }
  }
  return k;
}
