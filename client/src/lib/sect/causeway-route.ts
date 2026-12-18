/** Measured rail curves, shared by the lighting bake and the stone cutter.
 * X points away from the stair, Z along the coping. All distances in metres. */
export type RailPoint = { x: number; y: number; z: number; nx: number; nz: number };
export type RailCurve = ReturnType<typeof railCurve>;

export function railPoint([x, y, z, angle]: number[]): RailPoint {
  const a = angle * Math.PI / 180;
  return { x: x / 100, y: y / 100, z: z / 100, nx: Math.cos(a), nz: Math.sin(a) };
}

export function railCurve(path: number[][], approach = false) {
  const points = path.map(railPoint);
  const [a, b] = points;
  // Both walls have the same winding when seen from the planting beds.
  if ((b.z - a.z) * a.nx - (b.x - a.x) * a.nz < 0) points.reverse();
  const stations = [0];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const p = points[i], q = points[i - 1];
    length += Math.hypot(p.x - q.x, p.z - q.z);
    stations.push(length);
  }
  const bays = approach ? 24 : Math.max(1, Math.round(length / 4.4));
  const span = (length - .24) / bays;
  let j = 1;
  function at(d: number): RailPoint {
    while (j < points.length - 1 && stations[j] < d) j++;
    while (j > 1 && stations[j - 1] > d) j--;
    const p = points[j - 1], q = points[j];
    const t = (d - stations[j - 1]) / (stations[j] - stations[j - 1]);
    const u = p.nx + (q.nx - p.nx) * t, v = p.nz + (q.nz - p.nz) * t;
    const len = Math.hypot(u, v);
    return {
      x: p.x + (q.x - p.x) * t,
      y: p.y + (q.y - p.y) * t,
      z: p.z + (q.z - p.z) * t,
      nx: u / len, nz: v / len,
    };
  }
  return { points, stations, length, bays, span, at };
}

/** The twelve flights of the broad entrance stair in areas/gate.py. */
export function entranceWall(side: number) {
  const path: number[][] = [];
  const edge = (y: number, z: number) => path.push([side * 978, y, z, side > 0 ? 0 : 180]);
  for (let i = 0; i < 12; i++) {
    edge(4088 - 432 * i, 4600 + 748 * i);
    edge(3656 - 432 * i, 5128 + 748 * i);
  }
  edge(4088 - 432 * 12, 13756);
  return path;
}

// Sample more densely at the wall's foot and in the two footpaths.
export const STEP_CUTS = [-1, -.87, -.45, 0, .45, .87, 1];

// Sample at the forecourt edge and below each balustrade. Keep the
// lamp bases at |x| = 8.5 on the original marble with its baked shadows.
export const LANDING_CUTS = [-6.72, -6.29, -5.45, -4.45, -3.3, -2.49, -2.17, -1.09,
  0, 1.09, 2.17, 2.49, 3.3, 4.45, 5.45, 6.29, 6.72];
export const APRON_CUTS = [-1.36, -.9, .9, 1.36];

/** Set out the stone aprons below the lanterns and the landing between
 * successive flights. Called in the same order by the sky bake and the mesh. */
export function* stairAprons(flight: number) {
  const drop = flight ? .3 : .6;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      for (const offset of [0, .06, .94, 1]) {
        if (i && !offset) continue;
        const t = (i + offset) / 4;
        const joint = offset === 0 || offset === 1;
        const h = -drop - t * (4.62 - drop) + (joint ? .05 : .09);
        yield { x: 8.37 * side, h, z: 5.28 * t, joint, side, first: t === 0, course: i };
      }
    }
  }
  if (flight === 11) return;
  for (let i = 0; i <= 2; i++) {
    yield { x: 0, h: -4.304, z: 5.28 + 1.1 * i, joint: false, side: 0, first: i === 0, course: i };
  }
}

// The area bake in sect/bake_craft.py has a broad second source above
// the low sun. Its shadow clears one coping and reaches across the stair.
export function stairKey(id: string) {
  const [az, el, size] = id === "summit" ? [45, 22, 3]
    : id === "abode" ? [252, 28, 40] : [258, 27, 8];
  const r = Math.PI / 180;
  return {
    x: Math.sin(az * r) * Math.cos(el * r),
    y: Math.sin(el * r),
    z: -Math.cos(az * r) * Math.cos(el * r),
    radius: size * .5 * r,
  };
}
