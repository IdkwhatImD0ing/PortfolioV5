/**
 * Offline lookup for the portfolio sky. Coordinates are east, south and up,
 * in 10 m cells. Red stores skylight, green opacity, blue direct light, all
 * premultiplied. The page supplies the light colours at the current stop.
 * Run with Node from client after install. Uses Next's WebP encoder.
 */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const size = 768, levels = 61, plane = size * size;
const width = 4096, height = 896;
const clamp = x => Math.min(1, Math.max(0, x));
const smooth = t => t * t * (3 - 2 * t);
const mix = (x, y, t) => x + (y - x) * t;
let seed = 28539;
function random() {
  seed = Math.imul(seed, 1664525) + 1013904223 | 0;
  return (seed >>> 0) / 4294967296;
}

// Periodic cellular lobes, mixed with smooth noise on the same lattice.
// The tile repeats horizontally. The volume is vertically bounded.
function noiseField(n) {
  const cells = Float32Array.from({ length: n ** 3 * 4 }, random);
  function cell(x, y, z) {
    return 4 * ((x + n) % n + n * ((y + n) % n + n * (z % n)));
  }
  return (x, y, z) => {
    x *= n; y *= n; z = n + z * n;
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    const fx = x - i, fy = y - j, fz = z - k;
    let sum = 0, d = 1.1;
    for (let c = 0; c < 2; c++) for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
      const u = cell(i + a, j + b, k + c);
      const dx = fx - a + (cells[u] - .5) * .9;
      const dy = fy - b + (cells[u+1] - .5) * .9;
      const dz = fz - c + (cells[u+2] - .5) * .9;
      d = Math.min(d, dx*dx + dy*dy + dz*dz);
      sum += cells[u+3] * (a ? smooth(fx) : 1-smooth(fx)) * (b ? smooth(fy) : 1-smooth(fy)) * (c ? smooth(fz) : 1-smooth(fz));
    }
    return .62 * sum + .38 * (1 - Math.sqrt(d));
  };
}
const mass = new Uint8Array(plane * levels);
const irradiance = new Uint8Array(plane * levels);
const ambient = new Uint8Array(plane * levels);
const bank = noiseField(6), roll = noiseField(15), billow = noiseField(36), fleck = noiseField(89);
for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
  const u = x / size, v = y / size;
  const a = roll(u,v,.25), b = billow(u,v,.36);
  const shape = .56 * bank(u,v,.066) + .30 * a + .14 * b;
  const base = 5 + a * 6 + b * 3;
  const crown = 14 + 38 * smooth(clamp((shape - .37) * 2.85));
  const weather = .44 * (shape - .5);
  if (shape < .285) continue;
  for (let z = Math.floor(base); z < crown; z++) {
    const h = (z-base) / Math.max(1, crown-base);
    const edge = .145 * (Math.max(0,1-h*6) + h*h*h);
    const w = z * 1.44 / size;
    // Wind shear and billow erosion. Both perturbations wrap with the volume.
    const fine = fleck(u,v,w);
    const fine2 = fleck(u*2,v*2,w*2);
    const twist = (fine-.5)*.022 + (fine2-.5)*.008;
    const p = u + z * .00083 + twist, q = v - z * .0002 - twist * .42;
    const value = weather + .31 * roll(p,q,w+.25) + .30 * billow(p,q,w+.36) +
      .22 * fine + .115 * fine2 + .055 * fleck(p*5,q*5,w*5) - edge;
    mass[z*plane+y*size+x] = Math.round(255 * smooth(clamp(11 * (value - .515))));
  }
}
console.log("Cloud density ready");
function sample(grid, x, y, z) {
  x = (x + 4*size) % size; y = (y + 4*size) % size;
  const i = Math.floor(x), j = Math.floor(y);
  const u = x-i, v = y-j;
  const at = z * plane + j*size + i;
  const bx = i === size-1 ? 1-size : 1, by = j === size-1 ? size-plane : size;
  return mix(mix(grid[at], grid[at+bx], u), mix(grid[at+by], grid[at+by+bx], u), v);
}
// March toward the low sun. Denser cores still get some light from the
// broader scattering lobe. The sky contribution falls with overhead mass.
const depth = new Float32Array(plane);
for (let z = levels-1; z >= 0; z--) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
  const pos = y*size+x, at = z*plane+pos;
  if (!mass[at]) continue;
  const half = mass[at] / 510;
  ambient[at] = 255 * Math.exp(-.124 * (depth[pos]+half));
  depth[pos] += 2 * half;
  let tau = half;
  for (let s = 1; s <= 84 && tau < 24; s += s < 12 ? 1 : 3) {
    const k = z + Math.round(s * .16);
    if (k >= levels) break;
    tau += sample(mass,x-.94*s,y+.306*s,k) * (s < 12 ? 1 : 3) / 255;
  }
  irradiance[at] = 255 * (.65*Math.exp(-.39*tau) + .35*Math.exp(-.12*tau));
}
console.log("Cloud shadows ready");
const field = Buffer.alloc(width * height * 3);
for (let j = 0; j < height; j++) {
  const theta = Math.PI * 2 * (j+.5) / width;
  const slope = 1 / Math.tan(theta), step = .235 / Math.sin(theta);
  if (theta < .057) continue;
  for (let i = 0; i < width; i++) {
    const az = ((i+.5)/width - .5) * 2 * Math.PI;
    const dx = Math.cos(az) * slope, dy = Math.sin(az) * slope;
    let transmission = 1, light = 0, sky = 0;
    const sub = slope > 5 ? 3 : slope > 2 ? 2 : 1;
    for (let z = 4; z < levels-1 && transmission > .004; z++) {
      for (let t = 0; t < sub; t++) {
        const h = 88 + z + (t+.5)/sub-.5;
        const x = 318 + h*dx, y = 460 + h*dy;
        const rho = sample(mass, x, y, z) / 255;
        if (rho < .002) continue;
        const weight = (1 - Math.exp(-step*rho/sub))*transmission;
        light += sample(irradiance, x, y, z) * weight;
        sky += sample(ambient, x, y, z) * weight;
        transmission -= weight;
      }
    }
    const at = 3*(i+j*width);
    field[at] = Math.round(sky);
    field[at+1] = Math.round(255*(1-transmission));
    field[at+2] = Math.round(light);
  }
}
const path = fileURLToPath(new URL("../public/sect/fx/cumulus.webp", import.meta.url));
const result = await sharp(field, { raw: { width, height, channels: 3 } })
  .webp({quality: 92, effort: 5, smartSubsample: true}).toFile(path);
console.log(path, result.size);
