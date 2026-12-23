// What other parts need to know about the mountains: how high the ground is, and where plants can hold on.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { inTheWay, packBodies } from "./bodies.mjs";
import { FLOOR } from "./stops.mjs";

const { HEIGHTS } = await import(pathToFileURL(path.resolve("src/stage/passes/air/standin.ts")).href);
const L = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);

/** Room for people and what they built: every cut floor, and the ways along it. */
function built(list) {
  const seats = list.flatMap((b) => b.cuts.filter((c) => c.kind === 1).map((c) => [...c.a, ...c.b, c.p[0]]));
  return (x, y, z) => seats.some(([cx, cz, ex, ez, ux, uz, r, , top]) => {
    if (y < top - 1.5 || y > top + 30) return false;
    const [dx, dz] = [x - cx, z - cz];
    const e = [Math.abs(dx * ux + dz * uz) - ex + r, Math.abs(-dx * uz + dz * ux) - ez + r];
    return Math.hypot(Math.max(e[0], 0), Math.max(e[1], 0)) + Math.min(Math.max(...e), 0) - r < 0.4;
  });
}

/** `parts` = the bodies that were just made, `copies` = where the family stands. */
export async function extras({ gpu, OUT, say, P, N, I, seen, who, masks, list, parts, copies }) {
  const { size, texel, x: X0, z: Z0, step, base } = HEIGHTS;
  const topsOf = async (bodies) => {
    const d = packBodies(bodies);
    for (const k of ["bodies", "prims", "cuts", "reach"]) gpu.give(k, d[k]);
    await gpu.call("setup");
    await gpu.call("tops", { key: "land", low: [X0, Z0], step: texel, size, top: 480, bottom: base });
    return gpu.take("land-tops", Float32Array);
  };
  // Twice: the rock the first stretch sees, and what the later flight sees.
  const before = await topsOf(list.filter((b) => !b.stop));
  const now = list.filter((b) => !b.until && !b.ghost);
  const tops = await topsOf(now);
  const land = Float32Array.from({ length: size * size }, (_, i) => tops[i * 2]);
  // The family: every triangle that looks up, dropped onto the map.
  const near = (b) => copies.filter((c) => c.kind === b.id);
  for (const p of parts.filter((x) => x.body.near)) {
    const { P: Q, I: J } = p.mesh;
    const o = p.body.origin;
    for (const { matrix: m } of near(p.body)) {
      const X = new Float32Array(Q.length);
      for (let i = 0; i < Q.length; i += 3) {
        const [x, y, z] = [Q[i] - o[0], Q[i + 1] - o[1], Q[i + 2] - o[2]];
        X[i] = (m[0] * x + m[1] * y + m[2] * z + m[3] - X0) / texel - 0.5;
        X[i + 1] = m[4] * x + m[5] * y + m[6] * z + m[7];
        X[i + 2] = (m[8] * x + m[9] * y + m[10] * z + m[11] - Z0) / texel - 0.5;
      }
      for (let t = 0; t < J.length; t += 3) {
        const [a, b, c] = [J[t] * 3, J[t + 1] * 3, J[t + 2] * 3];
        const area = (X[b] - X[a]) * (X[c + 2] - X[a + 2]) - (X[b + 2] - X[a + 2]) * (X[c] - X[a]);
        if (Math.abs(area) < 1e-9) continue;
        const [x0, x1] = [Math.max(0, Math.ceil(Math.min(X[a], X[b], X[c]))), Math.min(size - 1, Math.floor(Math.max(X[a], X[b], X[c])))];
        const [z0, z1] = [Math.max(0, Math.ceil(Math.min(X[a + 2], X[b + 2], X[c + 2]))), Math.min(size - 1, Math.floor(Math.max(X[a + 2], X[b + 2], X[c + 2])))];
        for (let j = z0; j <= z1; j++)
          for (let i = x0; i <= x1; i++) {
            const u = ((X[b] - i) * (X[c + 2] - j) - (X[b + 2] - j) * (X[c] - i)) / area;
            const v = ((X[c] - i) * (X[a + 2] - j) - (X[c + 2] - j) * (X[a] - i)) / area;
            if (u < 0 || v < 0 || u + v > 1) continue;
            const y = u * X[a + 1] + v * X[b + 1] + (1 - u - v) * X[c + 1];
            if (y > land[j * size + i]) land[j * size + i] = y;
          }
      }
    }
  }
  // Fine steps only where something may be planted by it: the rest squeezes better in quarter metres.
  const words = new Uint16Array(size * size * 2);
  for (let i = 0; i < size * size; i++) {
    const fine = Z0 + (Math.floor(i / size) + 0.5) * texel > -300;
    [before[i * 2], land[i]].forEach((h, k) => {
      const y = fine ? h : Math.round(h * 4) / 4;
      words[k * size * size + i] = Math.max(0, Math.min(65535, Math.round((y - base) / step)));
    });
  }
  const packed = gzipSync(Buffer.from(words.buffer), { level: 9 });
  fs.writeFileSync(path.join(OUT, "height.bin"), packed);
  say(`height.bin written, ${(packed.length / 1e3).toFixed(0)} kB`);

  // Places for roots: level spots on ledges, rims and in cracks, spread out so that no two sit together.
  const picks = [];
  const taken = new Map();
  const room = (x, y, z, r) => {
    const c = 6;
    const [i, j, k] = [Math.floor(x / c), Math.floor(y / c), Math.floor(z / c)];
    const n = Math.ceil(r / c);
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (let d = -n; d <= n; d++) for (const q of taken.get(`${i + a},${j + b},${k + d}`) ?? []) if (Math.hypot(q[0] - x, q[1] - y, q[2] - z) < r) return false;
    return true;
  };
  const area = new Float32Array(P.length / 3);
  for (let t = 0; t < I.length / 3; t++) {
    if (!seen[t]) continue;
    const [a, b, c] = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]];
    const u = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]);
    const v = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (n[1] / (Math.hypot(...n) || 1) > 0.6) for (const q of [a, b, c]) area[q] += Math.hypot(...n) / 6;
  }
  const order = [];
  for (let i = 0; i < area.length; i++) if (masks[i * 4] || masks[i * 4 + 1]) order.push(i);
  let s = 12345;
  const roll = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const count = { ledge: 0, edge: 0, crack: 0, ground: 0 };
  const paved = built(list);
  const home = new Map();
  for (const v of order) {
    const b = list[who[v]];
    const [x, y, z] = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
    const n = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]];
    const [open, wear, grow] = [masks[v * 4] / 255, masks[v * 4 + 1] / 255, masks[v * 4 + 2] / 255];
    if (paved(x, y, z) || (b.near && y < 12)) continue;
    if (b.material === "marble" || b.material === "basalt") continue;
    let kind = null;
    if (b.ground) continue;
    if (wear > 0.25 && n[1] > 0.3 && n[1] < 0.93) kind = "edge";
    else if (n[1] > 0.66 && area[v] > 0.025) kind = "ledge";
    else if (open < 0.62 && n[1] > -0.12 && grow > 0.14) kind = "crack";
    if (!kind) continue;
    const size = Math.min(8, 0.35 + Math.sqrt(area[v]) * 2.2);
    if (!room(x, y, z, kind === "crack" ? 2.8 : 2.2)) continue;
    const key = `${Math.floor(x / 6)},${Math.floor(y / 6)},${Math.floor(z / 6)}`;
    if (!taken.has(key)) taken.set(key, []);
    taken.get(key).push([x, y, z]);
    picks.push([x, y, z, ...n].map((q, i) => Number(q.toFixed(i < 3 ? 2 : 3))).concat([kind, Number(size.toFixed(2)), b.stop]));
    if (b.near) {
      if (!home.has(b.id)) home.set(b.id, []);
      home.get(b.id).push(picks.pop());
      continue;
    }
    count[kind]++;
  }
  // The family's places, wherever the flight comes near enough to see a plant there.
  const flight = JSON.parse(fs.readFileSync("public/sect/stage/camera.json", "utf8")).frames.filter((_, i) => i > 215 && i % 4 === 0).map((f) => f.p);
  for (const b of list.filter((x) => x.near))
    for (const c of near(b)) {
      const m = c.matrix;
      if (c.foot || !flight.some((p) => Math.hypot(p[0] - c.at[0], p[2] - c.at[1]) < 230 + c.r)) continue;
      for (const q of home.get(b.id) ?? []) {
        const [x, y, z] = [q[0] - b.origin[0], q[1] - b.origin[1], q[2] - b.origin[2]];
        const at = [0, 1, 2].map((k) => m[k * 4] * x + m[k * 4 + 1] * y + m[k * 4 + 2] * z + m[k * 4 + 3]);
        if (at[1] < L.seaTop(at[0], at[2]) + 4) continue;
        const n = [0, 1, 2].map((k) => (m[k * 4] * q[3] + m[k * 4 + 1] * q[4] + m[k * 4 + 2] * q[5]) / c.s);
        picks.push([...at.map((v) => Number(v.toFixed(2))), ...n.map((v) => Number(v.toFixed(3))), q[6], Number((q[7] * c.s).toFixed(2)), "range"]);
        count[q[6]]++;
      }
    }
  // Soil: every two metres, from the height map's grid.
  const top = (i, j) => tops[(j * size + i) * 2];
  for (let j = 1; j < size - 1; j++)
    for (let i = 1; i < size - 1; i++) {
      const on = now[tops[(j * size + i) * 2 + 1]];
      if (!on?.ground || !on.stop) continue;
      const [x, y, z] = [X0 + (i + 0.5) * texel, top(i, j), Z0 + (j + 0.5) * texel];
      if (paved(x, y + FLOOR, z)) continue;
      // Not in a pond.
      if (y < L.stopOf(on.stop).at[1] - 0.9) continue;
      const g = [top(i - 1, j) - top(i + 1, j), 2 * texel, top(i, j - 1) - top(i, j + 1)];
      const l = Math.hypot(...g);
      if (g[1] / l < 0.8) continue;
      picks.push([x, y, z, ...g.map((v) => v / l)].map((v, k) => Number(v.toFixed(k < 3 ? 2 : 3))).concat(["ground", 2, on.stop]));
      count.ground++;
    }
  // The first stretch's places stay as rock.mjs left them (eight words each; the later ones name their stop as well).
  const file = path.join(OUT, "roots.json");
  const old = (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : []).filter((q) => q.length === 8 && !inTheWay(q[0], q[1], q[2]) && Math.hypot(q[0] - 56, q[2] + 252) > 34 && Math.hypot(q[0] - 115, q[2] + 335) > 78);
  fs.writeFileSync(file, "[\n" + [...old, ...picks].map((p) => JSON.stringify(p)).join(",\n") + "\n]\n");
  say(`roots.json: ${old.length} places of the first stretch, ${picks.length} later ones`, JSON.stringify(count));
}
