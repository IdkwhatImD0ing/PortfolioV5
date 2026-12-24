// Lists the triangles of the views that textures.py draws into the strip along the top of a sheet, and tells the
// builders where each view ended up and how large it is in metres.
import fs from "node:fs";

/** The strip is two rows of sixteen squares this wide. */
export const CELL = 128;
const PER_ROW = 16;
const VIEWS = { side: [[1, 0, 0], [0, 1, 0]], front: [[0, 0, 1], [0, 1, 0]], top: [[1, 0, 0], [0, 0, -1]] };
const dot = (a, i, b) => a[i] * b[0] + a[i + 1] * b[1] + a[i + 2] * b[2];
const file = (layer) => `out/plants/far-${layer}.json`;

/**
 * items: [{ id, mesh, tall }]. Side and front share a square and the view from above has the next one; what is tall
 * (a whole tree) gets a square for its side alone.
 */
export function writeFar(layer, items) {
  const out = [];
  let cell = 0;
  for (const { id, mesh, tall } of items) {
    const tris = mesh.levels[0];
    for (const [view, [x, y]] of Object.entries(VIEWS)) {
      if (tall && view !== "side") continue;
      const box = [Infinity, Infinity, -Infinity, -Infinity];
      for (const i of tris) {
        const [a, b] = [dot(mesh.p, i * 3, x), dot(mesh.p, i * 3, y)];
        box[0] = Math.min(box[0], a);
        box[1] = Math.min(box[1], b);
        box[2] = Math.max(box[2], a);
        box[3] = Math.max(box[3], b);
      }
      const c = cell + (view === "top" ? 1 : 0);
      const at = [(c % PER_ROW) * CELL + 2, Math.floor(c / PER_ROW) * CELL + 2 + (view === "front" ? CELL / 2 : 0)];
      const size = [CELL - 4, (tall || view === "top" ? CELL : CELL / 2) - 4];
      const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
      const corners = [];
      for (const i of tris) corners.push(dot(mesh.p, i * 3, x), dot(mesh.p, i * 3, y), dot(mesh.p, i * 3, z), mesh.uv[i * 2], mesh.uv[i * 2 + 1], mesh.t[i * 4] / 128, mesh.t[i * 4 + 1] / 128, mesh.t[i * 4 + 2] / 128, mesh.k[i * 4] / 255);
      out.push({ id, view, at, size, box: box.map((v) => Number(v.toFixed(4))), corners: corners.map((v) => Number(v.toFixed(5))) });
    }
    cell += tall ? 1 : 2;
  }
  if (cell > PER_ROW * 2) throw new Error(`${cell} far pictures do not fit the strip of ${layer}`);
  fs.writeFileSync(file(layer), JSON.stringify(out));
  known.delete(layer);
  return out.length;
}

const known = new Map();
/** Where a thing's far pictures are, or nothing before they are drawn. */
export function farOf(layer, id) {
  if (!known.has(layer)) known.set(layer, fs.existsSync(file(layer)) ? JSON.parse(fs.readFileSync(file(layer), "utf8")) : []);
  const mine = known.get(layer).filter((v) => v.id === id);
  return mine.length ? Object.fromEntries(mine.map((v) => [v.view, v])) : undefined;
}
/** The last two squares of the needles' strip hold bark, for trunks that are drawn with the leaves. */
export const BARK_PATCH = [30 * CELL - PER_ROW * CELL + 4, CELL + 4, CELL * 2 - 8, CELL - 8];
