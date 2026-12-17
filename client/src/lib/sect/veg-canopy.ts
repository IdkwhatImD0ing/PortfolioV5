/**
 * A patch of mountain forest for the distant shells. Each bough carries fans
 * of leaves. A depth buffer keeps the exposed fan on top where they overlap.
 * R stores exposure, G stores cover and BA the surface slope. Rasterizing
 * over the seams lets the GPU average whole fans as they recede.
 */
export const CANOPY_SIZE = 256;

export function* canopyTileSteps(): Generator<void, Uint8Array, void> {
  const n = CANOPY_SIZE;
  const tile = new Uint8Array(n * n * 4);
  const depth = new Float32Array(n * n);
  let seed = 0x94d7a4ef;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // The interior is shaded even in spaces too deep to see an individual leaf.
  for (let i = 0; i < tile.length; i += 4) {
    tile[i] = 33;
    tile[i + 1] = 24;
    tile[i + 2] = tile[i + 3] = 128;
  }
  function leaf(x: number, y: number, a: number, z: number, exposure: number, gx: number, gy: number) {
    // About 5–11 cm long over a 4.5 m patch.
    const len = 2.8 + random() * 3.6, width = 0.7 + random() * 0.88;
    const c = Math.cos(a), s = Math.sin(a);
    const right = Math.ceil(Math.max(x, x + len * c) + width);
    const top = Math.ceil(Math.max(y, y + len * s) + width);
    const left = Math.floor(Math.min(x, x + len * c) - width);
    const bottom = Math.floor(Math.min(y, y + len * s) - width);
    for (let j = bottom; j < top; j++) {
      for (let i = left; i < right; i++) {
        const u = i + 0.5 - x, v = j + 0.5 - y;
        const t = (u * c + v * s) / len, b = (v * c - u * s) / width;
        if (t < 0 || t > 1 || Math.abs(b) > 4 * t * (1 - t)) continue;
        const p = ((j & (n - 1)) * n) + (i & (n - 1));
        const h = z + t * 0.1;
        if (h <= depth[p]) continue;
        depth[p] = h;
        const k = p * 4;
        const fold = b > 0 ? 33 : -33;
        tile[k] = Math.min(241, exposure * (0.84 + t * 0.32) + fold * 0.28);
        tile[k + 1] = 191 + 56 * t;
        tile[k + 2] = 128 + gx - s * fold;
        tile[k + 3] = 128 + gy + c * fold;
      }
    }
  }

  for (let i = 0; i < 124; i++) {
    if (i % 4 === 0) yield;
    const x = random() * n, y = random() * n;
    const a = random() * Math.PI * 2, z = random();
    const reach = 9 + random() * 19;
    // Spread the shoots around a short woody axis. A long, sparse
    // herringbone arrangement stays visible as a stamp at distance.
    for (let j = 0; j < 14; j++) {
      const t = j / 14, side = j % 2 ? 1 : -1;
      const turn = a + t * 37.7 + side * random() * 1.05;
      const spread = (0.02 + random() * 0.71) * reach;
      const c = Math.cos(turn), s = Math.sin(turn);
      const fx = x + Math.cos(a) * t * 0.38 * reach + c * spread;
      const fy = y + Math.sin(a) * t * 0.38 * reach + s * spread;
      const h = 0.1 + z * 0.58 + random() * 0.31 + 0.22 * t;
      for (let k = 0; k < 11; k++) {
        const off = random() * 6.5;
        const dir = turn + (random() - 0.5) * 3.9;
        leaf(fx + c * off, fy + s * off, dir, h + random() * 0.08, 35.5 + h * 91 + random() * 62, -c * 72, -s * 72);
      }
    }
  }
  return tile;
}
