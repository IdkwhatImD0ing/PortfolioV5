import { seededRandom } from "@/lib/sect/travel";

// Four independently grown branches. The shared depth pass reads raw alpha,
// so even small side shoots have to live in the texture, not a shader mask.
const TILE = 256;
export const SPRAY_SIZE = TILE * 2;

export function drawSprays() {
  const data = new Uint8Array(SPRAY_SIZE * SPRAY_SIZE * 4);
  for (let i = 0; i < 4; i++) drawShoot(data, i);
  return data;
}

function drawShoot(data: Uint8Array, tile: number) {
  const origin = ((tile & 1) + (tile >> 1) * SPRAY_SIZE) * TILE;
  const rng = seededRandom(317 + tile * 541);
  const rand = (a: number, b: number) => a + (b - a) * rng();

  // Scan along the major axis of a tapering stroke. Partially covered
  // texels composite over older growth. Premultiply all three channels so
  // the mip chain averages only the needles actually blocking the sky.
  function stroke(x: number, y: number, dx: number, dy: number, radius: number,
    exposure: number, green: number, tilt: number) {
    const wide = Math.abs(dx) > Math.abs(dy);
    const u = wide ? x : y, v = wide ? y : x;
    const du = wide ? dx : dy, dv = wide ? dy : dx;
    if (Math.abs(du) < 1) return;
    const scale = Math.sqrt(1 + (dv / du) ** 2);
    const end = Math.min(TILE - 1, Math.floor(Math.max(u, u + du)));
    for (let a = Math.max(0, Math.ceil(Math.min(u, u + du))); a <= end; ++a) {
      const t = (a - u) / du;
      const centre = v + dv * t;
      const r = .5 + scale * radius * (1 - t * .71);
      const light = exposure * (.61 + .39 * t);
      const stop = Math.min(TILE - 1, Math.floor(centre + r));
      for (let b = Math.max(0, Math.ceil(centre - r)); b <= stop; ++b) {
        const alpha = Math.min(1, r - Math.abs(centre - b));
        const key = (origin + (wide ? a + b * SPRAY_SIZE : b + a * SPRAY_SIZE)) * 4;
        const old = 1 - alpha, ink = 255 * alpha;
        data[key] = Math.round(data[key] * old + ink * light);
        data[key + 1] = Math.round(data[key + 1] * old + ink * green);
        data[key + 2] = Math.round(data[key + 2] * old + ink * tilt);
        data[key + 3] = Math.round(data[key + 3] * old + ink);
      }
    }
  }

  function twig(x: number, y: number, dx: number, dy: number, radius: number) {
    stroke(x, y, dx, dy, radius, rand(.28, .46), 0, .5);
  }

  // At a growing tip, bundles of two fine needles open out from a
  // short woody candle. Older needles radiate sideways, young ones
  // close around the point. Keep the air between neighbouring tufts.
  function tuft(x: number, y: number, angle: number, size: number) {
    const dx = Math.sin(angle) * 25 * size, dy = Math.cos(angle) * 20 * size;
    twig(x - dx, y - dy, dx, dy, 1.6);
    const age = rand(.56, .94), sun = rand(.52, .97);
    const n = Math.round(rand(26, 51) * size);
    for (let i = 0; i < n; ++i) {
      const base = rng(), a = angle + rand(-1.86, 1.86) * (.45 + base * .71);
      const length = size * rand(16, 35) * (1 - .28 * base);
      const light = Math.min(1, sun * rand(.72, 1.29) * (1.14 - .46 * base));
      const tone = Math.min(1, age + rand(-.1, .16));
      for (let k = 0; k < 2; ++k) {
        const theta = a + k * rand(-.24, .24);
        const s = Math.sin(theta), c = Math.cos(theta);
        const reach = length * rand(.8, 1.08);
        const px = x - base * dx, py = y - base * dy;
        // Turn stray needles inwards before they reach an atlas seam.
        const rx = Math.max(5 - px, Math.min(TILE - 6 - px, 1.26 * s * reach));
        const ry = Math.max(7 - py, Math.min(TILE - 6 - py, c * reach));
        stroke(px, py, rx, ry, rand(.56, 1.07), light, tone, .5 + .49 * s);
      }
    }
  }

  const lean = rand(-22, 22);
  let x = 128, y = 0;
  for (let i = 0; i < 5; ++i) {
    const tx = 128 + lean * (i + 1) * .2 + rand(-6, 6);
    const ty = 27 + 36 * i + rand(-7, 7);
    twig(x, y, tx - x, ty - y, 4.9 - i * .67);
    x = tx;
    y = ty;
    for (const side of [-1, 1]) {
      if (tile === i && side === (tile & 1 ? -1 : 1)) continue;
      const dx = side * rand(65, 88) * (1.07 - i * i * .025);
      const dy = rand(25, 55) - i * 2;
      const elbow = x + .57 * dx, join = y + dy * rand(.18, .56);
      twig(x, y, elbow - x, join - y, rand(1.9, 3.1));
      twig(elbow, join, x + dx - elbow, y + dy - join, 2.1);
      tuft(x + dx, y + dy, side * rand(.34, 1.31), rand(.95, 1.21));
      const off = rand(-10, 17) * side, rise = rand(23, 42);
      twig(elbow, join, off, rise, 1.7);
      tuft(elbow + off, join + rise, side * rand(-.21, .52), rand(.81, 1.18));
    }
    if (i !== 0 && i < 4) tuft(x, y, rand(-.79, .79), rand(.92, 1.12));
  }
  twig(x, y, lean * .32, 43, 2.3);
  tuft(x + lean * .32, y + 43, lean * .024, 1.17);
}
