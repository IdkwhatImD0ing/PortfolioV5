/**
 * Sandstone beds below the Cloud Bridge. The cuts share two families of
 * fractures. Vertical joints run through successive strata, while weak layers
 * part and undercut some of the harder shelves. The sun and horizon of every
 * vertex are measured offline by the causeway geology and spire bakes.
 *
 * The first point is the centre of the cap. Dimensions are half-width along
 * strike, half-depth across it, vertical drop, heading from +Z in degrees,
 * total outward advance from cap to foot, number of ribs and layers, and
 * the loss in radius under a hanging shelf (zero on an attached cliff).
 */
export type Bed = readonly [
  x: number, y: number, z: number, width: number, depth: number, drop: number,
  heading: number, advance: number, ribs: number, layers: number, taper?: number,
];

export const SHELF: readonly Bed[] = [
  // The broken lip below the two pines. Drift down and out from the
  // original 28 m contour into the forest at the foot of the bench.
  [-64.1,31.2,-79.9,3.8,2.7,9.4,-43,2.9,3,3],
  [-61.7,32.3,-76.7,3.3,2.8,13.1,-27,3.7,4,4],
  [-58.4,29.7,-74.3,3.7,2.7,12.6,-16,2.9,2,4],
  [-55.7,31.2,-75.9,2.3,2.5,8.8,18,3.2,2,3],
  [-53.4,29.4,-74.6,3.1,2.7,13.5,15,3.8,3,4],
  [-50.5,30.2,-75.7,2.4,2.5,11.4,23,2.6,2,3],
  [-47.4,31.4,-77.2,3.6,2.4,14.7,21,3.4,3,4],
  [-44.2,29.1,-77.9,2.4,2.2,13.1,31,3.8,2,3],
  // The terrace's western stones sit on the grass. A shoulder of intact
  // bedrock takes the other two corners where the slope drops twelve metres.
  [-40.8,28.5,-78.5,3.5,2.5,15.4,21,4.2,3,4],
  [-38.1,27.6,-80.5,2.3,2.7,13.9,44,4.1,2,3],
  [-36.9,29.2,-82.3,2.6,2.2,15.6,65,5,3,4],
  [-35.9,28.1,-86.5,3.8,2.5,13.9,74,5.1,2,3],
  [-34.7,28.7,-90.8,2.8,2.7,14.2,67,4.4,3,4],
  [-31.9,31.2,-94.7,4.3,2.8,16.8,44,4.8,3,4],
  [-30.6,30.3,-99.9,4.7,2.8,16.3,73,4.7,3,4],
  [-29.4,33.4,-106.8,4.2,3.1,18.9,86,5.8,2,4],
  // Lower tongues project between the joints, burying the toes of the
  // higher beds. Leave the notch to the left of the pavilion in shade.
  [-65.1,23.8,-75.4,3.2,2.5,11,-25,3.1,2,3],
  [-62.4,28.7,-72.2,2.6,2.1,10.9,-28,2.7,3,3],
  [-61.5,22.7,-71.8,3.9,2.9,12.7,-18,3.2,2,3],
  [-57.7,25.4,-71.6,3.3,2.5,16.4,-6,3.4,2,4],
  [-54.3,23.6,-70.4,2.9,2.1,14.7,13,3.4,2,3],
  [-49.4,22.6,-72.6,4.3,2.4,13.2,25,3.6,3,3],
  [-45.9,24.5,-74.7,3.7,2.1,14.5,29,4.1,3,4],
  [-42.4,21.6,-75.8,2.7,2.5,13,22,3.1,2,3],
  [-38.4,22.8,-75.7,2.2,2.7,14.6,41,4.5,2,3],
  [-34.9,19.6,-79.7,4.3,3.3,13.3,58,3.8,2,3],
  [-32.2,20.8,-85.3,3.4,2.8,15.6,82,4.3,2,4],
  [-29.5,20.2,-91.9,4.2,2.5,14.6,61,3.5,2,4],
  // Broken ribs on the wooded shelf stand at a shallow angle to the rim.
  [-58.7,30.7,-78.6,1.9,1.3,2.8,-31,.43,2,2],
  [-54.9,30.1,-80.9,1.5,1.2,2,-13,.36,1,2],
  [-50.2,30.9,-80.1,2.8,1.1,3.5,-24,.7,2,2],
  [-46.1,29.7,-81.3,1.6,1,2.6,-32,.16,2,1],
  [-43.5,28.9,-83.6,1.4,.89,1.8,16,.5,1,1],
  [-60.5,31.4,-84.4,1.94,1.5,3.05,-32,.81,2,2],
  [-57.7,31.3,-86.3,2.63,1.3,2.6,-19,.48,2,2],
  [-53.9,32,-88.2,2.4,1.5,3.6,-17,.84,2,2],
  [-51.2,30.6,-87.5,1.3,1.1,1.5,-33,.64,1,1],
  [-47.3,31.3,-90.9,2.3,1,2.6,-21,.35,2,2],
  [-43.7,29.6,-88.9,1.2,1.16,1.7,31,.41,2,1],
  [-63.2,33.7,-96.3,3.4,1.7,4.1,-29,1.1,3,2],
  [-58.4,32,-97.2,1.7,1.12,2.88,-18,.6,1,2],
  [-55.4,31.9,-96.7,1.12,.87,1.66,-11,.3,1,1],
  [-50.1,31.7,-95.4,1.98,1.4,2.13,-37,.26,2,1],
  [-46.9,32.9,-97.6,3.08,1.63,3.7,-32,.88,2,2],
  [-59.6,35.2,-106.1,3.34,1.74,4.7,-21,1.24,3,2],
  [-64.9,34.2,-108.9,1.92,1.28,3.51,21,.72,2,2],
  [-68.3,35.8,-111.4,2.41,1.32,3.73,-36,.85,2,2],
  [-69.7,34.8,-102.6,1.88,1.38,4.1,-42,.98,2,2],
  [-72.3,34.7,-99.1,2.27,1.17,3.25,-21,.7,2,2],
  [-73.7,32.9,-96.8,1.31,1.2,2.6,2,.42,1,2],
  [-72.3,32.1,-91.5,1.73,1.07,2.8,-37,.66,2,1],
  [-60.3,31.6,-91.6,1.1,.88,1.8,-31,.45,1,2],
  [-56.6,30.8,-90.5,.86,.81,1.77,-13,.37,1,1],
  [-51.2,29.6,-83.3,.85,.91,1.34,17,.31,1,2],
  [-47.2,29.5,-83.9,1.17,.86,1.81,4,.23,2,1],
  [-46.1,29.7,-82.4,.93,.95,1.59,22,.16,2,1],
  [-45.8,29.1,-79.9,.97,1.23,1.99,14,.41,1,1],
  [-51.6,29.7,-77.4,1.43,.87,1.88,-37,.76,2,1],
  [-37.7,31.6,-95.3,1.18,1.04,2.36,-24,.29,2,2],
  [-33.4,32.1,-102.1,2.35,1.42,3.71,-34,.69,2,2],
];

type Point = [number, number];

function split(poly: Point[], x: number, z: number, offset: number) {
  const a: Point[] = [], b: Point[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const left = p[0] * x + p[1] * z - offset;
    const right = q[0] * x + q[1] * z - offset;
    (left < 0 ? a : b).push(p);
    if ((left < 0) !== (right < 0)) {
      const t = left / (left - right);
      const joint: Point = [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
      a.push(joint);
      b.push(joint);
    }
  }
  return [a, b];
}

function sequence(start: number) {
  let seed = start;
  return (min: number, max: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return min + (max - min) * seed / 4294967296;
  };
}

/** Same generator for the CPU ray pass and the streamed scene. Keep principal
 * joints and vegetation contacts fixed on Low, omitting smaller flaked edges. */
export function cutBeds(beds: readonly Bed[], low: boolean) {
  const cuts = cutBedsSliced(beds, low);
  for (;;) {
    const step = cuts.next();
    if (step.done) return step.value;
  }
}

/** Light samples give the streaming path an exact vertex count and one
 * allocation per attribute. During the offline light pass use a bound per
 * bed. Each planar cut adds at most four perimeter points across both sides. */
export function* cutBedsSliced(beds: readonly Bed[], reduced: boolean, count?: number) {
  const capacity = count ?? Math.min(65535, beds.reduce((n, row) => {
    const ribs = row[8], layers = row[9];
    const perimeter = (8 + 4 * (ribs - 1)) * (reduced ? 1 : 2);
    return n + perimeter * (1 + layers * (reduced ? 3 : 4)) + 2 * ribs;
  }, 0));
  const position = new Float32Array(3 * capacity), color = new Uint8Array(3 * capacity);
  const index = new Uint16Array(6 * capacity);
  let vertexCount = 0, cursor = 0;
  function face(a: number, b: number, c: number) {
    index[cursor++] = a;
    index[cursor++] = b;
    index[cursor++] = c;
  }
  for (const [x, y, z, width, depth, drop, heading, advance, ribs, layers, taper] of beds) {
    // A broad shelf at the far edge of the world never gets close enough
    // to resolve the extra chips. Spend those vertices on the nearest fins.
    const low = reduced || (!!taper && width >= 9);
    const tower = drop > 30;
    const seed = Math.round(27351 * x + 1981 * y + 461 * z);
    const rand = sequence(seed);
    const turn = Math.PI * heading / 180, c = Math.cos(turn), s = Math.sin(turn);
    const pitch = tower ? rand(-.11,.19) : rand(-.19, .27);
    const dip = tower ? rand(-.15,.09) : rand(-.26, .13);
    const aspect = Math.min(width, depth);
    const drift = rand(-.37, .27) * width;
    const outer: Point[] = [
      [rand(-.86,-.61), -.91], [rand(.37,.84), -1], [.89, rand(-.91,-.52)],
      [1, rand(.24,.7)], [rand(.42,.79), .89], [rand(-.83,-.31), 1],
      [-1, rand(.45,.82)], [-.96, rand(-.84,-.29)],
    ];
    // A group of subparallel fractures held in common by every layer below.
    const columns: Point[][] = [];
    const strike = rand(-.32, .32);
    let left = outer;
    for (let j = 1; j < ribs; j++) {
      const at = 2 * (j + rand(-.17, .17)) / ribs - 1;
      const [a, b] = split(left, 1, strike + rand(-.085, .085), at);
      columns.push(a);
      left = b;
    }
    columns.push(left);
    const courses = [0];
    for (let j = 0; j < layers; j++) courses.push(courses[j] + (tower ? rand(.24,1.86) : rand(.55, 1.57)));
    for (let j = 1; j <= layers; j++) courses[j] /= courses[layers];
    for (let j = 0; j < ribs; j++) {
      const points = columns[j];
      const r = sequence(seed ^ (779 * j + 13));
      const wear = sequence(seed ^ (4217 * j + 971));
      let mx = 0, mz = 0;
      for (const [u,v] of points) { mx += u; mz += v; }
      mx /= points.length;
      mz /= points.length;
      const cross: Point[] = [];
      for (let k = 0; k < points.length; k++) {
        const p = points[k], q = points[(k + 1) % points.length];
        cross.push(p);
        const u = q[0] - p[0], v = q[1] - p[1];
        if (!low && (u * width) ** 2 + (v * depth) ** 2 > (tower ? 66 : 2.8)) {
          const t = wear(.29,.71);
          cross.push([p[0] + u * t, p[1] + v * t]);
        }
      }
      const sides = cross.length;
      const lean = r(-.13,.16) * width;
      const step = (tower ? r(-.4,.28) : r(-.13,.12)) * drop / layers;
      const hue = r(-.15,.12);
      const light = r(.83,1.14);
      const seep = r(.02,.34);
      const broken = tower ? r(.034,.09) : r(.094,.26);
      const rough = aspect * (tower ? r(.026,.061) : r(.023,.071));
      const ridge = tower ? r(-.19,.26) : 0;
      const voids = tower ? r(.01,.055) : 0;

      function vertex(u: number, v: number, t: number, inset: number, shade: number, moss: number) {
        const a = mx + (u - mx) * (1 - inset);
        const b = mz + (v - mz) * (1 - inset);
        const slip = Math.sin(t * drop * 1.17 + u * 4 + z);
        const fault = Math.sin(b * 5 + t * drop * .56 + x);
        let dx = a * width + t * (drift + lean) + fault * rough;
        let dz = (b + ridge * (1 - t * .62)) * depth + advance * t + slip * rough;
        if (tower) {
          dx += rough * (2.6 * Math.sin(t * drop * .093 + z) + 1.4 * Math.sin(u * 6 + v * 4 + t * drop * .16));
          dz += rough * (2.5 * Math.sin(t * drop * .112 + x) + 2.2 * Math.sin(u * 14 - v * 3 + t * drop * .079));
        }
        if (taper) {
          const shrink = taper * t * (.28 + .72*t);
          dx += (drift * .67 - dx) * shrink;
          dz += (advance - dz) * shrink;
        }
        const dy = -drop * t + step * (1 - t) + pitch * dx + dip * b * depth + rough * (.74 * slip + fault * .37);
        const k = light * shade;
        const i = 3 * vertexCount++;
        position[i] = x + c * dx + s * dz;
        position[i + 1] = y + dy;
        position[i + 2] = z - s * dx + c * dz;
        color[i] = Math.round(76 * (1 + hue) * k * (1 - .39 * moss));
        color[i + 1] = Math.round(70 * k * (1 - .11 * moss));
        color[i + 2] = Math.round(64 * (1 - hue) * k * (1 - .64 * moss));
      }

      let prev = -1;
      function ring(t: number, inset: number, value: number, moss: number) {
        const start = vertexCount;
        for (let i = 0; i < sides; i++) {
          const [u,v] = cross[i];
          const grain = tower ? voids + wear(-.041,.046) : wear(-.042,.048);
          vertex(u, v, t, inset + grain, value * wear(.92,1.04), moss);
          const next = (i + 1) % sides;
          if (prev < 0) face(start - 1, start + next, start + i);
          else {
            face(prev + i, prev + next, start + next);
            face(prev + i, start + next, start + i);
          }
        }
        prev = start;
      }
      vertex(mx, mz, 0, 0, 1.05, .41 + seep);
      for (let i = 0; i < layers; i++) {
        const top = courses[i], thickness = courses[i + 1] - top;
        if (tower) {
          const notch = r(0, 1) < .24;
          const setback = notch ? r(.07,.21) : r(-.043,.058);
          const line = r(.88,1.08);
          if (!low || !i || notch) ring(top, setback + broken, i === 0 ? 1 : .35, i ? seep : .45 + seep);
          ring(top + thickness * r(.021,.116), setback, line * 1.07, i ? seep : .4 + seep);
          const slope = r(-.06,.06);
          if (!low && thickness * drop > 10) ring(top + thickness * .58, setback - slope, line, seep * .72);
          const base = top + thickness * r(.84,.97);
          if (!low || !i || notch || thickness * drop > 10) ring(base, setback + slope, .84 * line, seep * .76);
          continue;
        }
        const split = i ? r(-.12,.19) : r(-.024,.093);
        const flake = r(.04,.22), tint = r(.84,1.11);
        const moss = i ? seep : .36 + seep;
        ring(top, split + broken, i === 0 ? 1 : .39, moss);
        ring(top + thickness * flake, split, tint * 1.08, moss * .76);
        const middle = top + thickness * r(.26,.58), flank = split + r(-.13,.14);
        if (!low) ring(middle, flank, tint, seep * .58);
        ring(top + thickness * r(.79,.96), split + r(-.12,.14), .88 * tint, seep * .61);
      }
      ring(1, .03, .45, seep);
      const centre = vertexCount;
      vertex(mx, mz, 1, 0, .31, 0);
      for (let i = 0; i < sides; i++) face(centre, prev + i, prev + (i + 1) % sides);
    }
    yield;
  }
  if (vertexCount > capacity || vertexCount > 65535) throw Error("Check sandstone bake before packing the indices");
  return {
    position: position.subarray(0, vertexCount * 3),
    color: color.subarray(0, vertexCount * 3),
    index: index.subarray(0, cursor),
  };
}
