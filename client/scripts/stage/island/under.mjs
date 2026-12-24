// What hangs under the Ice-Fire Island since it floats: broken basalt with heat in its joints under the volcano, blue ice
// under the glacier, and lava that runs over the rim in threads. Made as the other floating islands are (isles/body.c), but
// along the rim that rim.py has drawn. Metres from the crater: x right, z towards the visitor, y over the cut.
import { stone } from "../isles/stone.mjs";
import { chance, materialId, Mesh } from "../plants/lib.mjs";

const CHART = [1024, 0.45];
const STONE = {
  chart: CHART, seed: 3307, scale: 1.45, cell: 0.72, error: 0.5, turn: -0.3, tone: [0, 0], lumps: [],
  box: [[-168, -96, -158], [112, 14, 140]],
  // Where it hangs deepest: middle, half its width, metres more than round about.
  peaks: [[-50, 36, 44, 34], [-20, 26, 28, 18], [-2, 64, 25, 22], [-90, 10, 32, 24], [-28, -34, 44, 28], [-78, 66, 23, 22], [6, 6, 32, 20]],
  bites: [{ at: [-64, -24, 88], half: [17, 11, 15], turn: 0.3 }, { at: [-112, -14, 20], half: [15, 9, 20], turn: 0.2 }, { at: [-32, -26, 92], half: [11, 8, 9], turn: 0 }],
};
const ICE = { chart: CHART, ice: true, seed: 911, scale: 1.2, cell: 0.42, error: 0.2, box: [[-8, -74, -150], [118, 14, 128]], lumps: [] };

/** A thread of lava from the rim at `from`, as long as `long`, r thick where it starts. It clings to the wall, then falls free. */
function thread(m, wall, from, along, r, long, lod, rng) {
  const [dx, dz] = along;
  const pts = [];
  let out = -4;
  for (let y = 4; y > -long; y -= lod ? 3 : 1.5) {
    const hit = wall(from[0] - dx * 30, from[1] - dz * 30, y, dx, dz);
    // It never runs back up under a roof of stone.
    out = Math.max(out, hit === null ? out : hit - 30);
    pts.push([from[0] + dx * (out + 0.2 * r) + rng.bell(0.12), Math.min(y, 1.5 + (y < 3 ? 0 : 1)), from[1] + dz * (out + 0.2 * r) + rng.bell(0.12)]);
  }
  m.tube(pts, (t) => Math.max(0.02, r * Math.min(1, 0.35 + t * 7) * (0.22 + 0.78 * (1 - t) ** 2.4) * Math.min(1, (1 - t) * 9) * (1 + 0.3 * Math.sin(t * 31 + r * 9))), lod ? 4 : 8, { material: materialId("molten"), repeat: 1, tint: () => [1, 1, 1], masks: () => [1, 0, 0, 0] });
}

/** { stone, ice, lava }: three meshes for the pack, in metres from the crater. rim: what rim.py has found. */
export function under(rim) {
  const rock = stone("icefire-under", {}, STONE);
  const ice = stone("icefire-ice", { levels: 5 }, ICE);
  const { P, I } = rock.top;
  /** How far the outermost stone lies from a place, looking level along (dx, dz). */
  const wall = (x, z, y, dx, dz) => {
    let best = null;
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
      if (Math.min(P[a + 1], P[b + 1], P[c + 1]) > y || Math.max(P[a + 1], P[b + 1], P[c + 1]) < y) continue;
      const s = [a, b, c].map((k) => (P[k] - x) * dz - (P[k + 2] - z) * dx);
      if (Math.min(...s) > 0 || Math.max(...s) < 0) continue;
      // Where the level line at y through the face crosses the ray.
      const cut = [];
      for (const [p, q] of [[a, b], [b, c], [c, a]]) {
        const [h0, h1] = [P[p + 1] - y, P[q + 1] - y];
        if (h0 * h1 > 0 || h0 === h1) continue;
        const k = h0 / (h0 - h1);
        const [u, v] = [P[p] + (P[q] - P[p]) * k - x, P[p + 2] + (P[q + 2] - P[p + 2]) * k - z];
        cut.push([u * dz - v * dx, u * dx + v * dz]);
      }
      if (cut.length < 2 || cut[0][0] * cut[1][0] > 0) continue;
      const k = cut[0][0] / (cut[0][0] - cut[1][0] || 1);
      const far = cut[0][1] + (cut[1][1] - cut[0][1]) * k;
      if (far > 0 && (best === null || far > best)) best = far;
    }
    return best;
  };
  const lava = new Mesh("icefire-lava");
  [0, 0.4].forEach((error, lod) => {
    const rng = chance(77);
    lava.level(lod, error);
    for (const [r, t, , heat] of rim.lava.filter((p) => p[3] > 0.3)) {
      const l = Math.hypot(r, t);
      const [dx, dz] = [r / l, t / l];
      const n = heat > 0.7 ? 5 : 3;
      for (let k = 0; k < n; k++) {
        const side = (k - (n - 1) / 2) * 1.5 + rng.bell(0.4);
        const main = k === n >> 1;
        thread(lava, wall, [r + dz * side, t - dx * side], [dx, dz], (main ? 1.15 : rng.range(0.3, 0.6)) * (0.5 + 0.5 * heat), (main ? 52 : rng.range(9, 30)) * (0.4 + 0.6 * heat), lod, rng);
      }
    }
  });
  return { stone: rock.mesh, ice: ice.mesh, lava: lava.wood({}) };
}
