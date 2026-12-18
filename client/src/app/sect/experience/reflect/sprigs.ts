import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from "three";
import { seededRandom } from "@/lib/sect/travel";

// The two terraces can share pixels while either is loaded. Each owns
// its GPU texture, which can be released on the normal chunk lifetime.
let shared: WeakRef<Uint8Array> | undefined;
const width = 512, tile = width / 4;

function makeSprigs(pixels: Uint8Array) {
  const atlas = new DataTexture(pixels, width, width);
  atlas.name = "sect.garden.sprigs";
  atlas.magFilter = LinearFilter;
  atlas.minFilter = LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.needsUpdate = true;
  return atlas;
}

/** Cutouts for small twigs only. Every twig grows from an actual branch
 * or a tussock root. The whole shrub has thickness from either camera. */
export function* gardenSprigs() {
  const previous = shared?.deref();
  if (previous) return makeSprigs(previous);
  const pixels = new Uint8Array(width * width * 4);
  pixels.fill(144);
  for (let k = 3; k < pixels.length; k += 4) pixels[k] = 0;
  const random = seededRandom(1734);
  for (let face = 0; face < 16; ++face) {
    const ox = tile * (face % 4), oy = tile * (face >> 2);
    function ink(x: number, y: number, r: number, g: number, b: number) {
      if (x < 2 || x >= 126 || y < 1 || y >= 126) return;
      const at = 4 * ((y + oy) * width + x + ox);
      pixels[at] = Math.min(255, r);
      pixels[at + 1] = Math.min(255, g);
      pixels[at + 2] = Math.min(255, b);
      pixels[at + 3] = 255;
    }
    function stem(x: number, y: number, dx: number, dy: number, radius: number) {
      const steps = Math.ceil(Math.sqrt(dx * dx + dy * dy));
      for (let k = 0; k <= steps; ++k) {
        const t = k / steps, u = x + t * dx, v = y + t * dy;
        const size = radius * (1 - 0.62 * t);
        for (let j = Math.floor(v - size); j <= v + size; ++j) {
          for (let i = Math.floor(u - size); i <= u + size; ++i) {
            if ((i - u) ** 2 + (j - v) ** 2 < size * size + 0.69) ink(i, j, 91 + 20 * t, 72 + 36 * t, 47 + 33 * t);
          }
        }
      }
    }
    function leaf(x: number, y: number, dx: number, dy: number, half: number, tone: number, petal = false) {
      const length = Math.max(0.1, Math.sqrt(dx * dx + dy * dy));
      const u = dx / length, v = dy / length;
      const bend = (random() - 0.5) * half;
      const limit = half * 1.52;
      const x0 = Math.floor(Math.min(x, x + dx) - limit), x1 = Math.max(x, x + dx) + limit;
      const y0 = Math.floor(Math.min(y, y + dy) - limit), y1 = Math.max(y, y + dy) + limit;
      // Restrict each scanline to the tilted leaf's bounding strip.
      const reach = limit / Math.max(1e-6, Math.abs(v));
      for (let j = y0; j <= y1; ++j) {
        const center = v ? x + (j - y) * u / v : x;
        const end = Math.min(125, x1, center + reach);
        for (let i = Math.max(2, x0, Math.floor(center - reach)); i <= end; ++i) {
          const t = ((i - x) * u + (j - y) * v) / length;
          if (t < 0 || t > 1) continue;
          const q = 4 * t * (1 - t);
          const side = ((i - x) * v - (j - y) * u + q * bend) / half;
          if (side * side > q * (0.33 + 0.67 * q)) continue;
          const value = tone * (0.74 + 0.36 * t + (side > 0 ? 0.14 : 0) + (Math.abs(side) < 0.085 ? 0.12 : 0));
          if (petal) ink(i, j, 1.09 * value, 0.69 * value, 0.74 * value);
          else ink(i, j, value, 1.02 * value, 0.90 * value);
        }
      }
    }
    if (face < 7 || face === 14) {
      // Four broadleaf shoots, three bamboo tips and a trailing vine.
      const lance = face >= 4 && face < 7;
      const drift = random() * 22 - 11;
      stem(64, 0, drift, 108, 2.1);
      const pairs = face === 14 ? 12 : 7;
      for (let k = 0; k < pairs; ++k) {
        const t = (k + 1.2) / (pairs + 1.6);
        const sign = k % 2 ? 1 : -1;
        const x = 64 + drift * t, y = 108 * t;
        const run = sign * (0.53 + 0.47 * random()) * (1 - 0.42 * t) * (face === 14 ? 25 : 51);
        const rise = 13 + (1 - t) * (18 + 17 * random());
        stem(x, y, run, rise, 1.16);
        const count = lance ? 5 : 8;
        for (let i = 0; i < count; ++i) {
          const s = 0.17 + 0.86 * random();
          const b = (i % 2 ? 1 : -1) * (0.36 + random() * 0.8);
          const angle = Math.atan2(rise, run) + b;
          const len = (lance ? 23 : 14) * (0.85 + 0.45 * random());
          const light = 93 + random() * 108 + 34 * t;
          leaf(x + s * run, y + s * rise, Math.cos(angle) * len, Math.sin(angle) * len, lance ? 2.5 : 5.3, light);
        }
      }
      leaf(64 + drift, 102, drift, 21, 4.5, 226);
    } else if (face < 9) {
      // Fiddlehead and mature frond with individual paired pinnae.
      const side = face === 7 ? 1 : -1;
      let x = 64;
      for (let j = 0; j < 17; j++) {
        const t = j / 17;
        const u = 64 + side * t * (23 - 36 * t);
        stem(x, j * 6.66, u - x, 7, 1.4 - 0.53 * t);
        x = u;
        for (const sign of [-1, 1]) {
          const a = (1 - t) * (0.38 + t * 1.52);
          const scale = (0.72 + 0.28 * random()) * a;
          leaf(x, j * 6.66, sign * 81 * scale, 14 + 14 * scale, 2.3 + 2.51 * scale, 147 + 67 * random());
        }
      }
      leaf(x, 108, -side * 6, 16, 3.2, 226);
    } else if (face < 12) {
      // Individual iris and sedge leaves, opening from a common root.
      for (let i = 0; i < (face === 10 ? 13 : 21); ++i) {
        const s = 2 * random() - 1;
        const len = 65 + random() * 55 - 25 * Math.abs(s);
        leaf(64 + 12 * s, -8, 51 * s, len, 1.8 + random() * 1.92, 95 + 144 * random());
      }
    } else if (face < 14) {
      // Flowering tips. The branch colour comes from the vertex.
      stem(64, 0, -5, 106, 2.1);
      for (let j = 0; j < 6; ++j) {
        const y = 15 + 14 * j, dx = (j % 2 ? 1 : -1) * (17 + 25 * random());
        stem(62, y, dx, 22, 1.4);
        for (let i = 0; i < 7; ++i) {
          const cx = 62 + dx + 21 * (random() - 0.5), cy = y + 21 + 21 * (random() - 0.5);
          const radius = 3.6 + random() * 5.9;
          for (let k = 0; k < 5; ++k) {
            const a = i + k * Math.PI * 0.4;
            leaf(cx, cy, radius * Math.cos(a), radius * Math.sin(a), 2.6, 124 + 128 * random(), true);
          }
        }
      }
    } else {
      // Short paired needles growing from a set of woody candles.
      const lean = 14 * random() - 7;
      stem(64, 0, lean, 102, 2.41);
      for (let k = 0; k < 10; k++) {
        const y = 19 + k * 8.6, x = 64 + lean * y / 102;
        const a = (k % 2 ? 1 : -1) * (1.26 - k * 0.12);
        const len = 23 + 14 * random(), dx = Math.sin(a) * len, dy = Math.cos(a) * len;
        stem(x, y, dx, dy, 1.8);
        for (let j = 0; j < 30; j++) {
          const t = random(), angle = a + (1.48 - 0.51 * t) * (2 * random() - 1);
          const run = (11 + random() * 11) * (1 - 0.12 * k / 10);
          leaf(x + t * dx, y + t * dy, Math.sin(angle) * run, Math.cos(angle) * run, 1.27, 111 + random() * 124);
        }
      }
    }
    yield;
  }
  if (typeof WeakRef !== "undefined") shared = new WeakRef(pixels);
  return makeSprigs(pixels);
}
