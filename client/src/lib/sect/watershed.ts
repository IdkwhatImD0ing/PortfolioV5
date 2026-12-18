/**
 * World-space relief shared by the renderer and the cloud-light offline
 * integrator. Both must see exactly the same silhouette against the sun.
 */
// The same broad basins as the original skyline, periodic around the valley.
function contour(n: number, random: () => number) {
  const heights = new Float32Array(n);
  const start = n / 32;
  for (let i = 0; i < n; i += start) heights[i] = random();
  for (let step = start, gain = 0.69; step > 1; step /= 2, gain *= 0.63) {
    for (let i = 0; i < n; i += step) {
      heights[i + step / 2] = (heights[i] + heights[(i + step) % n]) * 0.5 + gain * (random() - 0.5);
    }
  }
  return heights;
}

// Smooth periodic fields at physical scales ranging from narrow gorges to
// entire watersheds. Samples straddle the seam, including at the largest scale.
function mean(a: Float32Array, width: number) {
  const n = a.length, result = new Float32Array(n);
  let total = 0;
  for (let i = -width; i < width; i++) total += a[(i + n) % n];
  for (let i = 0; i < n; i++) {
    total += a[(i + width) % n];
    result[i] = total / (2 * width + 1);
    total -= a[(i + n - width) % n];
  }
  return result;
}

// In the Tianzi photograph the long crests are softly wooded. The hard
// strata are exposed below the shoulder, in runs interrupted by deep cuts.
// Keep the three ranges in one draw and leave the innermost gorge open.
const rows = [0, .44, .59, .73, .84, .936, 1] as const;

// The western range stood higher than the seven-degree morning key
// across the whole first valley. The terraces and the air were lit by a
// sun behind a mountain. Two passes now cut across the outer watershed.
// Their axes are fixed in the world, including in all reflected cameras.
function westernPass(x: number, z: number) {
  if (x > -1800) return 0;
  const across = .309017*x + .951057*z;
  const saddle = (offset: number, half: number) => {
    const u = Math.min(1, Math.abs((across - offset) / half));
    return 1 - u*u*(3 - 2*u);
  };
  return 251*saddle(-30, 564) + 96*saddle(-385, 291) + 136*saddle(-848, 518);
}

export function watershed(seededRandom: (seed: number) => () => number, passes = true) {
  const n = 2048;
  const random = seededRandom(4201);
  // Put the extra two vertices where the skyline is visible. The lowest
  // slopes are under the cloud deck and need only a single long descent.
  const stride = rows.length + 2;
  const count = 3 * n * stride;
  const positions = new Float32Array(count * 3);
  const shape = new Float32Array(count * 2);
  const weathering = new Float32Array(count * 2);
  const indices = new Uint16Array(n * rows.length * 6 * 3);
  let at = 0;
  function triangle(a: number, b: number, c: number) {
    indices[at++] = a;
    indices[at++] = b;
    indices[at++] = c;
  }
  for (let k = 0; k < 3; k++) {
    const peaks = contour(n, random);
    const folds = contour(n, random);
    const detail = seededRandom(56318 + 193 * k);
    const spurs = contour(n, detail);
    const summit = mean(peaks, 5), massif = mean(summit, 19);
    const front = mean(folds, 15), valleys = mean(spurs, 29);
    const cuts = mean(spurs, 3);
    const fault = mean(contour(n, detail), 4);
    const scale = 1 + .44 * k;
    for (let i = 0; i < n; i++) {
      const angle = 2 * Math.PI * i / n;
      const sin = Math.sin(angle), cos = Math.cos(angle);
      const radius = 1370 + k * 840 + (front[i] - .5) * 332;
      const mountain = Math.max(.03, .12 * peaks[i] + .44 * summit[i] + .44 * massif[i]);
      const incision = (passes && k === 2) ? westernPass(radius*cos, (radius+660)*sin-730) : 0;
      const crest = 98 + 75 * k + (212 + 116 * k) * mountain ** 1.29 - 68 * sin - incision;
      const width = (280 + 122 * k) * (.79 + .42 * valleys[i]);
      const strike = (front[(i + 57) % n] - .5) * 31;
      const v = (n * k + i) * stride;
      const next = (n * k + (i + 1) % n) * stride;
      const tooth = (detail() - .5) * 4.6;
      for (let j = 0; j < rows.length; j++) {
        const t = rows[j], down = 1 - t;
        // Gullies fork as they descend. A channel crossing hard beds cuts
        // back into the face, leaving the shoulders on either side in light.
        const shift = Math.round(down * strike);
        const a = (n + i + shift) % n;
        const b = (n + i - Math.round(shift * .79) + 7) % n;
        const drainage = cuts[a] + down * .46 * (cuts[b] - valleys[b]);
        const hollow = Math.max(0, 1 - 5.4 * Math.abs(drainage - .49));
        const relief = (drainage - valleys[a]) * 1.8 + .37 * (spurs[a] - cuts[a]);
        const stone = Math.min(1, Math.max(0, 1.8 * fault[a] - .22));
        const bed = 3 + Math.round(2.4 * (front[b] - .1));
        const scarp = (j === bed ? .071 : j === bed - 1 ? -.062 : 0) * stone;
        const reach = down - scarp + (.085 + down * .26) * (relief - hollow * .57);
        const r = radius - width * reach - (folds[a] - front[a]) * 62 * scale;
        const shoulder = (.42 - hollow + .48 * relief) * (1 - Math.abs(t - .74));
        const y = j === 0 ? -112 : -112 + t * (crest + 112)
          + scale * (shoulder * 19 + (detail() - .5) * 5) + t * tooth;
        const p = (v + j) * 3;
        positions[p] = r * cos;
        positions[p + 1] = y;
        positions[p + 2] = (r + 660) * sin - 730;
        shape[(v + j) * 2] = k;
        shape[(v + j) * 2 + 1] = t;
        weathering[(v + j) * 2] = hollow;
        weathering[(v + j) * 2 + 1] = stone;
        if (j === rows.length - 1) continue;
        const u = v + j, w = next + j;
        if (j === rows.length - 2) {
          triangle(u, w, u + 2);
          triangle(u, u + 2, u + 1);
          triangle(u + 2, w, u + 3);
          triangle(u + 3, w, w + 1);
        } else {
          triangle(u, w, u + 1);
          triangle(w, w + 1, u + 1);
        }
      }
    }
    // Short irregular crowns between the coarser flank samples. Break
    // the crest less on bare shoulders where trees cannot gain a hold.
    for (let i = 0; i < n; i++) {
      const a = (n * k + i) * stride + rows.length - 1;
      const b = (n * k + (i + 1) % n) * stride + rows.length - 1;
      const amplitude = (4.2 - 2.1 * weathering[a * 2 + 1]) * (1 + .22 * k);
      const tuft = (detail() - .4) * amplitude;
      for (let h = 1; h <= 2; h++) {
        const v = a + h;
        const f = (h + .66 * (detail() - .5)) / 3;
        for (let c = 0; c < 3; c++) {
          positions[3*v+c] = (1-f) * positions[3*a+c] + f * positions[3*b+c];
        }
        positions[3*v+1] += .53 * tuft + (detail() - .43) * amplitude;
        shape[v * 2] = k;
        shape[v * 2 + 1] = 1;
        for (let c = 0; c < 2; c++) {
          weathering[2*v+c] = (1-f) * weathering[2*a+c] + f * weathering[2*b+c];
        }
      }
    }
  }
  return { positions, shape, weathering, indices };
}
