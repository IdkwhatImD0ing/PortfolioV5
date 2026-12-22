/**
 * Four low reliefs cut into the long stair panels. The motifs echo the
 * entrance stones. Tools and carving heights are in metres. R stores the
 * cavity response, GB are two signed surface slopes. No image inputs.
 * node scripts/causeway-relief.mjs [optional preview .webp]
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");

const width = 512, scale = 3, n = width * scale;
const size = n / 4, radius = n / 4;
const carved = new Float32Array(n * n);
const rgb = Buffer.alloc(n * n * 3);
const clamp = t => Math.max(0, Math.min(1, t));
const mix = (x, y, t) => x + t * (y - x);
const upper = (x, y, r) => {
  const h = clamp(.5 + .5 * (y - x) / r);
  return mix(x, y, h) + r * h * (1 - h);
};
const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
const TAU = Math.PI * 2;

function panel(index) {
  const offset = index * size;
  function carve(x0, y0, x1, y1, f) {
    const a = Math.max(0, Math.floor(n / 2 + x0 * radius));
    const b = Math.min(n, Math.ceil(n / 2 + x1 * radius));
    const c = Math.max(0, Math.floor(size / 2 - y1 * radius));
    const d = Math.min(size, Math.ceil(size / 2 - y0 * radius));
    for (let j = c; j < d; j++) {
      const y = (size / 2 - j - .5) / radius;
      let p = n * (j + offset) + a;
      for (let i = a; i < b; i++, p++) {
        const x = (i + .5 - n / 2) / radius;
        carved[p] = f(x, y, carved[p]);
      }
    }
  }

  // A recessed field and two stepped beads with diagonal corner returns.
  carve(-2, -.5, 2, .5, (x, y) => {
    x = Math.abs(x); y = Math.abs(y);
    const r = Math.max(x - 1.69, y - .365, (x + y - 1.96) * .707);
    return .037 * smooth((r + .004) / .034)
      + .024 * Math.exp(-(((r + .026) / .016) ** 2))
      - .015 * Math.exp(-(((r - .048) / .012) ** 2));
  });

  // Tapered sweeps of a round-nosed chisel along Catmull-Rom strokes.
  function trail(points, gain, base = 0) {
    const at = j => points[Math.max(0, Math.min(points.length - 1, j))];
    let prev = points[0];
    for (let i = 0; i < points.length - 1; i++) {
      const u = at(i - 1), a = at(i), b = at(i + 1), v = at(i + 2);
      const steps = Math.max(7, Math.ceil(78 * Math.hypot(a[0] - b[0], a[1] - b[1])));
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const next = a.map((s, q) => {
          const h = .5 * (b[q] - u[q]), j = .5 * (v[q] - a[q]);
          return mix(s, b[q], smooth(t)) + t * (1 - t) * mix(h, -j, t);
        });
        const [x0, y0, w0] = prev, [x1, y1, w1] = next;
        const dx = x1 - x0, dy = y1 - y0;
        const norm = 1 / Math.max(.0000001, dx * dx + dy * dy);
        const r = Math.max(w0, w1) + .008;
        carve(Math.min(x0, x1) - r, Math.min(y0, y1) - r,
          Math.max(x0, x1) + r, Math.max(y0, y1) + r, (x, y, z) => {
            const s = clamp(((x - x0) * dx + (y - y0) * dy) * norm);
            const d = Math.hypot(x - x0 - s * dx, y - y0 - s * dy);
            const w = Math.max(.001, mix(w0, w1, s));
            if (d >= w) return z;
            const cut = gain * Math.sqrt((w + d) * (w - d));
            return Math.max(z, base + cut);
          });
        prev = next;
      }
    }
  }
  const circle = (x, y, r, w, h = 0) => trail(Array.from({ length: 33 }, (_, i) => {
    const a = TAU * i / 32;
    return [x + r * Math.cos(a), y + r * Math.sin(a), w];
  }), 1, h);

  // Paired clouds. Their direction follows the motif on the boss.
  for (const hand of [-1, 1]) {
    const path = (points, gain = .94, base = 0) => trail(
      points.map(([x, y, w]) => [hand * x, y * (index === 3 ? hand : 1), w]), gain, base);
    if (index === 2) {
      path([[.27, -.18, .018], [.54, -.13, .059], [.76, .142, .048], [.90, .214, .047],
        [1.14, -.012, .092], [1.31, -.09, .053], [1.61, -.137, .009]]);
      path([[.54, -.19, .018], [.86, -.08, .038], [1, .072, .019]], .75);
      path([[1.1, -.207, .015], [1.26, -.166, .039], [1.49, .068, .056], [1.61, .102, .009]]);
      path([[.32, .18, .009], [.545, .132, .043], [.61, .18, .034], [.562, .221, .014]]);
      path([[1.13, .13, .011], [1.25, .143, .042], [1.346, .245, .017]]);
    } else {
      path([[.286, -.155, .011], [.57, -.091, .054], [.72, .12, .061], [.84, .173, .064],
        [1.01, .075, .063], [1.153, -.079, .063], [1.336, -.088, .052],
        [1.392, .023, .049], [1.31, .11, .041], [1.222, .095, .032], [1.238, .022, .013]]);
      path([[.42, .187, .013], [.57, .214, .046], [.611, .115, .05],
        [.52, .037, .045], [.434, .055, .026], [.441, .119, .011]], .83);
      path([[.50, -.23, .01], [.764, -.105, .039], [.872, .009, .054],
        [.969, -.052, .05], [.905, -.132, .038], [.842, -.086, .011]]);
      path([[1.006, -.115, .014], [1.155, -.212, .05], [1.415, -.179, .033],
        [1.542, -.013, .044], [1.598, .158, .009]]);
      path([[.967, .18, .009], [1.15, .246, .055], [1.406, .207, .051],
        [1.498, .144, .032], [1.501, .077, .011]]);
    }
  }
  circle(0, 0, .281, .023, .017);
  circle(0, 0, .246, .016, .019);
  if (index === 1) {
    // Crescent and one cold star.
    carve(-.24, -.24, .24, .24, (x, y, z) => {
      const h = Math.min(.207 - Math.hypot(x, y), Math.hypot(x - .087, y - .067) - .159);
      return Math.max(z, .066 * smooth(h / .056) + .008 * smooth(h / .16));
    });
    for (let i = 0; i < 4; i++) {
      const t = i * TAU / 4;
      trail([[.07, .061, .034], [.07 + .101 * Math.cos(t), .061 + .101 * Math.sin(t), .001]], 1.25);
    }
  } else {
    const lobes = [8, 0, 6, 12][index];
    for (let k = 0; k < lobes; k++) {
      const t = TAU * k / lobes;
      const petal = [[.068, -.014, .015], [.132, .01, .124 * Math.sin(Math.PI / lobes)],
        [.224, .006, .007]];
      trail(petal.map(([x, y, w]) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t), w]),
        .9, .011);
    }
    circle(0, 0, .066, .018, .028);
    carve(-.062, -.062, .062, .062, (x, y, z) => upper(z, .86 * Math.sqrt(Math.max(0, .0038 - x*x - y*y)), .003));
  }
}

for (let i = 0; i < 4; i++) panel(i);

for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
  const p = j * n + i;
  const at = (x, y) => carved[Math.max(0, Math.min(n - 1, i + x)) + n * Math.max(0, Math.min(n - 1, j + y))];
  const dx = (at(-2, 0) - at(2, 0)) * radius / 4;
  const dy = (at(0, 2) - at(0, -2)) * radius / 4;
  const slope = 1 / Math.sqrt(1 + dx * dx + dy * dy);
  let shadow = 0;
  for (const ring of [5, 14, 38]) {
    for (const [x, y] of [[ring, 0],[-ring, 0],[0, ring],[0, -ring]]) {
      shadow += clamp((at(x, y) - carved[p]) * radius / ring);
    }
  }
  const cavity = .45 + 2.8 * carved[p] - .088 * shadow;
  rgb[3 * p] = Math.round(255 * clamp(cavity));
  rgb[3 * p + 1] = Math.round(127.5 + 127.5 * dx * slope);
  rgb[3 * p + 2] = Math.round(127.5 + 127.5 * dy * slope);
}
const bytes = await sharp(rgb, { raw: { width: n, height: n, channels: 3 } }).resize(width)
  .webp({ quality: 94, smartSubsample: true, effort: 6 }).toBuffer();
const file = new URL("../public/sect/fx/causeway-relief.webp", import.meta.url);
writeFileSync(process.argv[2] ?? file, bytes);
console.log(bytes.byteLength, createHash("sha256").update(bytes).digest("hex").slice(0, 12));
