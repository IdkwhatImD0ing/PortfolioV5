// Original mineral-paint studies for the Sun Moon Gate. Inspired by the
// graded blues and greens, gold dots and spiral-petalled flowers documented
// by Prince Gong's Palace Museum (en.pgm.org.cn/2026-02/04/c_1159054.htm).
// Rendered once, offline. No source photographs or external SVG references.
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const width = 1536, height = 768;
const ink = "#101d26", black = "#0c161c", blue = "#204d71", azure = "#287b9b";
const pale = "#90bbbd", jade = "#277664", mint = "#509d7f", celadon = "#95c599";
const gold = "#d79c43", highlight = "#f6cf73", bronze = "#89572d", red = "#9f351e";
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const path = (d, fill = "none", stroke = "none", size = 2) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${size}"/>`;
const group = (x, y, sx, sy, body) => `<g transform="translate(${x} ${y}) scale(${sx} ${sy})">${body}</g>`;
const mirror = (x, y, body) => group(x, y, 1, 1, body) + group(x, y, -1, 1, body);
const disk = (x, y, r, fill, stroke = "none", sw = 0) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;

// The brush overlaps the petal it follows. The narrower, pale lines run
// along just one side of every curve. Shut off the leaf at the dark edge.
function flower(x, y, size, cool, side = 1, stretch = 1) {
  const [ground, shade, edge] = cool ? [blue, azure, pale] : [jade, mint, celadon];
  const petal = path("M-9 -12 C-31 -27 -22 -62 -6 -61 Q8 -61 9 -48 C13 -30 0 -22 6 -11Z", shade, ink, 3)
    + path("M-8 -18 C-24 -39 -12 -55 -4 -55 Q6 -54 4 -44 C2 -31 -6 -33 -3 -19", ground, edge, 3)
    + path("M-8 -26 Q-17 -43 -7 -48 Q2 -50 -4 -42", "none", gold, 2.5)
    + disk(16, -50, 3.7, gold, ink, 1.7);
  const petals = repeat(8, i => `<g transform="rotate(${45*i + 9})">${petal}</g>`);
  const centre = disk(0, 0, 17, bronze, ink, 2.8) + disk(0, 0, 13, gold)
    + disk(0, 0, 8, red, ink, 1.6) + disk(-1, -1, 4.3, highlight);
  return group(x, y, stretch * side * size / 70, size / 70,
    disk(0, 0, 69, ground, black, 3) + disk(0, 0, 65, "none", shade, 2) + petals + centre);
}

function curl(x, y, sx, sy, cool) {
  const [base, line] = cool ? [azure, pale] : [mint, celadon];
  const brush = path("M0 0 C21 -34 77 -39 87 -9 C96 17 60 21 55 1 Q52 -10 65 -9 Q45 -13 28 -3 C16 4 3 7 0 0Z",
    base, ink, 2.4)
    + path("M0 0 C33 -18 40 -28 68 -18 C92 -10 76 15 63 4", "none", line, 2.6)
    + path("M3 0 Q36 3 45 -5 Q26 9 9 7Z", gold, ink, 1.8);
  return group(x, y, sx, sy, brush);
}

// A long inset with pointed ends and a second, hand-outlined edge.
function cartouche(x, w, cool, angle) {
  const rim = (a, h, tip, colour, edge, size) =>
    path(`M${-a-tip} 0 L${-a} ${-h} H${a} L${a+tip} 0 L${a} ${h} H${-a}Z`, colour, edge, size);
  let body = rim(w, 76, angle, cool ? jade : blue, ink, 6)
    + rim(w - 9, 71, angle - 5, cool ? jade : blue, gold, 4.8)
    + rim(w - 15, 60, angle - 12, cool ? blue : jade, ink, 5)
    + rim(w - 21, 57, angle - 15, cool ? blue : jade, cool ? pale : celadon, 2.8);
  for (const sy of [-1, 1]) {
    body += mirror(0, 0, curl(w - 9, 34 * sy, -.77, .68 * sy, !cool));
    body += mirror(0, 0, curl(w * .39, 42 * sy, .72, .52 * sy, !cool));
  }
  body += mirror(0, 0, disk(w+15, 0, 7, gold, ink, 3) + disk(w+14, -1, 2.9, highlight));
  return group(x, 96, 1, 1, body);
}

// Nested lines that turn over the head of a beam.
function returnBand(x, y, sx, sy) {
  return group(x, y, sx, sy, path("M0 -77 L-64 0 L0 77 H25 L-43 0 L25 -77Z", azure, ink, 4)
    + path("M4 -77 L-57 0 L4 77 M19 -77 L-49 0 L19 77", "none", gold, 3)
    + path("M44 -77 L-28 0 L44 77", "none", celadon, 4)
    + path("M56 -77 L-13 0 L56 77", "none", ink, 4));
}

function register(y, body, cool) {
  const edge = (s) => group(0, 96, 1, s,
    path("M0 81 H1536", "none", ink, 9) + path("M0 81 H1536", "none", gold, 2.6)
    + path("M0 88 H1536", "none", cool ? azure : mint, 4));
  return `<svg x="0" y="${y}" width="1536" height="192" overflow="hidden">` +
    `<rect width="1536" height="192" fill="${cool ? jade : blue}"/>` + body +
    edge(-1) + edge(1) + "</svg>";
}

// First row is one half of the central beam. The two shorter double
// lintels have their own full-width panels. Last row faces the paving.
let body = register(0, returnBand(363, 96, -.84, 1) + returnBand(590, 96, .84, 1)
  + cartouche(10, 316, false, 73) + cartouche(947, 336, true, 69)
  + flower(470, 96, 66, false) + flower(1418, 96, 65, true, -1), false);
for (const row of [1, 2]) {
  const cool = row === 1, amount = cool ? 362 : 345;
  // 1536 x 192 covers a physical 4.16 x .84 (or 1.08) m face.
  // Compensate for that aspect so a rosette reads round on the wood.
  const end = returnBand(390, 96, -.94, 1) + returnBand(708, 96, 1, 1)
    + repeat(2, i => {
      const side = i ? -1 : 1;
      return curl(484, 96+side*48, -.79, -.66*side, !cool)
        + curl(590, 96+side*49, .76, -.63*side, !cool);
    })
    + flower(544, 96, cool ? 54 : 46, cool, -1, cool ? 1.65 : 2.12);
  body += register(192*row, mirror(768, 0, end) + cartouche(768, amount, cool, 83), !cool);
}
body += register(576, repeat(6, i => {
  const x = 292 * i + 12;
  return flower(x, 96, 77, i % 2 === 0, i % 2 ? -1 : 1)
    + returnBand(x + 93, 96, -1, 1) + returnBand(x + 199, 96, 1, 1)
    + curl(x + 83, 72, .92, 1, i % 2) + curl(x + 211, 120, -.92, -1, i % 2)
    + disk(x + 146, 96, 11, gold, ink, 3);
}), false);

// The fourth channel stores authored gold coverage. Its floor leaves the
// cool colours intact if an image decoder uses premultiplied alpha.
const mask = body.replace(/#[0-9a-f]{6}/g, paint =>
  paint === gold || paint === highlight ? "#ffffff" : paint === bronze ? "#999999" : "#404040");
const raster = async (markup, w, h) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width*3}" height="${height*3}" viewBox="0 0 ${width} ${height}" stroke-linejoin="round" stroke-linecap="round">${markup}</svg>`;
  return sharp(Buffer.from(svg)).resize(w, h).ensureAlpha().raw().toBuffer();
};
for (const low of [false, true]) {
  const w = low ? width/2 : width, h = low ? height/2 : height;
  const rgba = await raster(body,w,h), goldMask = await raster(mask,w,h);
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = goldMask[i - 1];
  const webp = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
    .webp({ lossless: true, effort: 5 }).toBuffer();
  const file = low ? "gate-beams-low.webp" : "gate-beams.webp";
  await writeFile(new URL("../public/sect/fx/" + file, import.meta.url), webp);
  console.log(file, webp.length, createHash("sha256").update(webp).digest("hex").slice(0, 12));
}
