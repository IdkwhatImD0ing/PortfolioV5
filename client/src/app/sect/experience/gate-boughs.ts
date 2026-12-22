import { BufferAttribute, Matrix4, type Mesh, Vector3 } from "three";
import { seededRandom } from "@/lib/sect/travel";

const LOWER = [1, 2, 20, 19, 29, 3];
const UPPER = [8, 7, 18, 17, 16, 10];
const STRIDE = 64368, VERTICES = 13176;
const PLUME = [0, 1, 2, 1, 0, 3, 4, 1, 2, 5, 2, 4, 5, 4, 6];

// Meshopt shuffled the knees at each foot independently. Walk the
// triangles outward from the intact 12-sided top ring, one ring at a
// time. A ring's vertices are exactly one edge from the preceding one.
function ringOrder(ix: ArrayLike<number>, t: number) {
  const first = t * VERTICES, at = t * STRIDE;
  const head = new Int16Array(408).fill(-1), next = new Int16Array(2436);
  for (let i = 0; i < next.length; i++) {
    const k = ix[at + i] - first;
    if (k < 0 || k >= 408) return;
    next[i] = head[k];
    head[k] = i;
  }
  const queue = new Uint16Array(408), visited = new Uint8Array(408);
  visited.fill(1, 396);
  for (let i = 0; i < 12; i++) queue[i] = 396 + i;
  let end = 12;
  for (let i = 0; i < 396; i++) {
    for (let j = head[queue[i]]; j !== -1; j = next[j]) {
      const face = at + j - j % 3;
      for (let corner = 0; corner < 3; corner++) {
        const k = ix[face + corner] - first;
        if (visited[k]) continue;
        queue[end++] = k;
        visited[k] = 1;
      }
    }
    if (i % 12 === 11 && end !== i + 13) return;
  }
  return queue.reverse();
}

// The exposed eastern pine grows out over the drop. Open the gaps above
// its two longest leaders and restrict upright growth above the crown.
// Used by both the woody branch geometry and the packed fringe sockets.
export function shapeGateBough(p: Vector3) {
  if (p.x < 29 || p.x > 53 || p.z < 25 || p.z > 49 || p.y < 40) return;
  const dx = p.x - 38.1, dz = p.z - 37.8;
  const reach = Math.min(1, Math.max(0, (Math.sqrt(dx * dx + dz * dz) - 1.7) * .41));
  const high = Math.min(1, Math.max(0, (p.y - 48) * .29));
  p.x += reach * dx * ((dx > 0 ? .69 : .34) - .17 * high);
  p.z += reach * dz * .18;
  p.y -= .43 * reach * Math.sin((p.y - 44) * 1.57) + .61 * Math.max(0, p.y - 51.57);
}

/** Recover exactly the 242 closed tufts per tree. Check the topology
 * against all eight trees before touching the index. A revised bake can
 * still use the original canopy, even when its vertex ordering changes. */
export function gatePlumes(m: Mesh) {
  const ix = m.geometry.index?.array;
  if (!ix || ix.length < 8 * STRIDE || typeof m.userData.pineSprays !== "string" ||
      m.geometry.attributes.position.count < VERTICES * 8 || !m.geometry.attributes.color) return;
  const starts: number[] = [];
  for (let i = 2436; i <= STRIDE - 180; i += 3) {
    const k = ix[i];
    if (ix[i + 3] !== k + 1 || ix[i + 179] !== k + 32 || ix[i + 175] !== k + 37) continue;
    if (!PLUME.every((v, j) => ix[i + j] === k + v)) continue;
    starts.push(i);
    i += 177;
  }
  if (starts.length !== 242) return;
  const orders: Uint16Array[] = [];
  for (let t = 0; t < 8; t++) {
    const offset = t * STRIDE, k = t * VERTICES;
    if (ix[offset] !== k || ix[offset + 3] !== k + 2 || ix[offset + 2436] !== k + 408) return;
    const order = ringOrder(ix, t);
    if (!order) return;
    orders.push(order);
    for (const i of starts) {
      if (ix[offset + i] !== ix[i] + k || ix[offset + i + 179] !== ix[i] + k + 32) return;
    }
  }
  return { starts, orders };
}

/** Keep the real root flares, major limbs and 1,568 secondary branches.
 * Replace the featureless tubes and solid plumes in their own draw.
 * The Cycles-lit fringe remains on the original sockets in needles.ts. */
export function* gateBoughs(
  m: Mesh, { starts, orders }: NonNullable<ReturnType<typeof gatePlumes>>, low: boolean,
  wood: number[], bark: number[], faces: number[],
  limb: (path: Vector3[], radius: number, end: number, sides: number) => void,
  shoot: (p: Vector3, a: number, rise: number, size: number, sun: number) => void,
) {
  const { position, color } = m.geometry.attributes;
  const ix = m.geometry.index!.array;
  const rng = seededRandom(41331);
  const grain = seededRandom(597);
  const world = (p: Vector3, i: number) => p.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld);
  const point = new Vector3(), base = new Vector3(), end = new Vector3(), upper = new Vector3();
  const tangent = new Vector3(), across = new Vector3(), side = new Vector3(), radial = new Vector3();
  const rings = Array.from({ length: 34 }, () => new Vector3());
  const line = rings.map(() => new Vector3());
  const sides = low ? 16 : 31;
  let write = 0;
  for (let t = 0; t < 8; t++) {
    yield;
    const first = t * VERTICES, start = t * STRIDE;
    if (t === 2) {
      const inverse = new Matrix4().copy(m.matrixWorld).invert();
      for (let i = first + 1010; i < first + VERTICES; i++) {
        if ((i & 1023) === 0) yield;
        shapeGateBough(world(point, i));
        point.applyMatrix4(inverse);
        position.setXYZ(i, point.x, point.y, point.z);
      }
    }
    // Recover the actual centreline, including the elbows near the bank.
    for (let j = 0; j < rings.length; j++) {
      const centre = rings[j].set(0, 0, 0);
      for (let k = 12 * j; k < 12 * j + 12; k++) centre.add(world(point, first + orders[t][k]));
      centre.multiplyScalar(1 / 12);
    }
    for (let j = 0; j < rings.length; j++) {
      line[j].addVectors(rings[Math.max(0, j - 1)], rings[Math.min(33, j + 1)]).multiplyScalar(.19)
        .addScaledVector(rings[j], .62);
    }
    across.set(0, 0, 1);
    let previous = -1;
    for (let j = 0; j < rings.length; j++) {
      const centre = line[j];
      tangent.subVectors(line[Math.min(j + 1, 33)], line[Math.max(0, j - 1)]).normalize();
      side.crossVectors(tangent, across).normalize();
      across.crossVectors(side, tangent).normalize();
      let width = 0, light = 0;
      for (let k = 12 * j; k < 12 * j + 12; k++) {
        const v = first + orders[t][k];
        width += world(point, v).distanceTo(rings[j]);
        light += color.getX(v);
      }
      width *= .089;
      light = Math.min(1.85, .44 + light * .93);
      const offset = wood.length / 3;
      for (let i = 0; i < sides; i++) {
        const phase = i * 6.283185 / sides + .051 * Math.sin(.31 * j + .7 * i) + .009 * j;
        radial.copy(across).multiplyScalar(Math.cos(phase)).addScaledVector(side, Math.sin(phase));
        const knot = .5 + .5 * Math.sin(i * 3.74 + j * .89);
        const split = Math.sin(2.53 * i + .41 * j + Math.sin(.89 * i - .72 * j)) < -.65;
        const r = width * (split ? .9 + .09 * knot : .94 + .11 * knot + .07 * rng());
        point.copy(centre).addScaledVector(radial, r).addScaledVector(tangent, (.5 - rng()) * width * .18);
        wood.push(point.x, point.y, point.z);
        const sun = Math.max(0, radial.z * .72 + radial.x * .49 + radial.y * .5);
        const shade = light * (.57 + sun) * (split ? .46 : .54 + .6 * rng());
        const lichen = knot > .87 && radial.y > -.15 ? shade * 8 : 0;
        bark.push(3 + shade * 20 + lichen, 2 + shade * 12 + lichen, 2 + shade * 7 + lichen * .55);
        if (previous >= 0) {
          // A branch collar can occupy the buffer between trunk rings.
          // Connect to the actual preceding ring, never to the collar.
          const next = (i + 1) % sides;
          faces.push(previous + i, previous + next, offset + i, offset + i, previous + next, offset + next);
        }
      }
      if (!low && j > 3 && j < 20) {
        // Small lifting scales of old bark. Embed each heel in the
        // previous ring, then raise the lip off the current one.
        for (let b = 0; b < 3; b++) {
          const i = Math.floor(grain() * sides), a = 3 * (previous + i), c = 3 * (offset + i);
          const n = 3 * (offset + (i + 1) % sides), k = wood.length / 3;
          const r = .038 + grain() * .12, d = grain() * .43;
          for (let axis = 0; axis < 3; axis++) {
            wood.push(wood[a + axis] + d * (wood[c + axis] - wood[a + axis]));
          }
          for (let axis = 0; axis < 3; axis++) {
            wood.push(wood[c + axis] + r * (wood[c + axis] - centre.getComponent(axis)));
          }
          wood.push(wood[n], wood[n + 1], wood[n + 2]);
          const v = light * (5 + grain() * 27);
          bark.push(4, 3, 2, v * 1.45, v, v * .68, v * .52, v * .38, v * .28);
          faces.push(k, k + 1, k + 2);
        }
      }
      previous = offset;
      if (j >= 5 && j <= 21 && (j + t) % 4 === 0) {
        const p = centre.clone().addScaledVector(radial, width * 1.79);
        const twig = p.clone().addScaledVector(tangent, width * .74).addScaledVector(side, width);
        limb([centre, p, twig], width * .36, .018, 6);
      }
    }

    if (t === 2) {
      // The outermost leader follows the wind. An older bare fork
      // hangs below the line of upright candles along the final arm.
      const heel = new Vector3(44.51, 47.63, 39.17), elbow = new Vector3(47.87, 47.06, 40.91);
      const tip = new Vector3(51.92, 47.63, 41.69);
      limb([line[21], new Vector3(41.25, 48.16, 39.23), heel, elbow, new Vector3(49.61, 47.41, 41.84), tip], .197, .034, 8);
      limb([elbow, new Vector3(48.76, 46.62, 41.59), new Vector3(49.59, 46.78, 41.71)], .081, .011, 5);
      for (let i = 0; i < 7; i++) {
        const start = elbow.clone().lerp(tip, i / 7);
        const bud = start.clone().add(new Vector3(.32 + rng(), .36 + .47 * rng(), (i % 2 ? -.93 : .97) * rng()));
        limb([start, bud], .048, .018, 4);
        for (let k = 0; k < (low ? 8 : 20); k++) {
          shoot(bud, rng() * 5.6 - 2.8, .08 + .69 * rng(), .57 + .58 * rng(), .44 + .48 * rng());
        }
      }
    }
    // The bottom and top central vertices are 0 and 9. Three rising
    // secondary forks replace each 60-face solid, preserving negative
    // space beneath the canopy. Reuse scratch vectors even on phones.
    let read = start + 2436;
    for (let i = 0; i < starts.length; i++) {
      if ((i & 31) === 0) yield;
      const at = start + starts[i], k = ix[at];
      ix.copyWithin(write, read, at);
      write += at - read;
      read = at + 180;
      world(base, k).lerp(world(upper, k + 9), .32);
      for (let j = i & 1; j < 6; j += 2) {
        const lo = k + LOWER[j], hi = k + UPPER[j];
        world(end, lo).lerp(world(upper, hi), .44);
        tangent.subVectors(end, base);
        const a = Math.atan2(tangent.z, tangent.x);
        const size = Math.min(t === 2 ? 1.12 : 1.41, .29 + tangent.length() * (t === 2 ? .66 : .83));
        const light = Math.min(1.06, .26 + color.getY(hi) * 2.16 + color.getY(lo) * 1.01);
        const dx = Math.cos(a), dz = Math.sin(a);
        const w = size * .038, v = wood.length / 3;
        point.copy(base).lerp(end, .58);
        point.y -= size * .09;
        wood.push(base.x - dz * w, base.y, base.z + dx * w,
          base.x + dz * w, base.y, base.z - dx * w, base.x, base.y + w, base.z,
          point.x, point.y, point.z, point.x, point.y + w, point.z, end.x, end.y, end.z);
        bark.push(4, 3, 2, 5, 3, 2, 10, 7, 4, 5, 4, 2, 15, 11, 5, 12, 8, 3);
        faces.push(v, v + 1, v + 3, v, v + 3, v + 4, v + 1, v + 2, v + 4,
          v + 2, v, v + 4, v + 1, v + 4, v + 3, v + 3, v + 4, v + 5);
        shoot(point, a, .15 + rng() * (t === 2 ? .45 : .81), size * 1.23, light);
        if (!low) {
          shoot(end, a + .58 + rng() * .72, .19 + rng() * .8, size * .87, light);
          shoot(point, a - .87 - rng() * .74, rng() * .68, size, light * .76);
        }
      }
    }
    ix.copyWithin(write, read, start + STRIDE);
    write += start + STRIDE - read;
  }
  ix.copyWithin(write, 8 * STRIDE);
  m.geometry.setIndex(new BufferAttribute(ix.subarray(0, write + ix.length - 8 * STRIDE), 1));
}
