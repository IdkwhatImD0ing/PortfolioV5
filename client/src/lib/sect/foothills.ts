/**
 * Granite shoulders surfacing in the low stratus. In the two Huangshan
 * photographs a crest can all but disappear in the cloud only to emerge
 * again on the other side of a gorge. Keep these on the ground. Only the
 * sect and its satellites should be floating.
 *
 * Cross-sections run between two fixed points in the basin. Each station
 * gives along-axis fraction, lateral offset, crest above the datum in
 * metres, and half width. The offsets split longer ridges into smaller
 * promontories. All four sides run down below the opaque cloud sea.
 */
type Spur = {
  line: [number,number,number,number];
  stations: [number,number,number,number][];
  scale: number;
};

const SPURS: Spur[] = [
  {
    line: [-286,110,-534,-67],
    stations: [
      [0,0,-82,43],[.14,8,-29,67],[.27,19,-18,92],[.35,19,-7,82],
      [.41,16,-14,84],[.52,-4,-24,61],[.68,-20,-40,75],[.75,-17,-34,72],
      [.86,-9,-45,57],[1,-6,-82,38],
    ], scale:.65,
  },
  {
    line: [-770,-382,-430,-82],
    stations: [
      [0,0,-78,94],[.14,11,6,111],[.24,23,26,142],[.32,31,18,126],
      [.39,36,-8,133],[.47,35,-27,113],[.53,29,-22,98],[.58,25,-8,86],[.71,2,-23,92],
      [.81,-21,-22,82],[1,-27,-84,50],
    ], scale: .97,
  },
  {
    line: [-455,438,-956,86],
    stations: [
      [0,0,-87,47],[.13,-8,-13,90],[.2,-17,7,110],[.32,-9,21,139],
      [.45,-18,34,161],[.52,-34,23,128],[.6,-41,13,115],[.7,-24,9,102],
      [.8,33,-10,92],[.89,24,-19,77],[1,20,-75,53],
    ], scale: .93,
  },
  {
    line: [-1046,-523,-794,364],
    stations: [
      [0,0,-90,93],[.09,-28,-19,138],[.16,-39,1,139],[.22,-46,17,155],[.29,-41,38,138],
      [.34,-43,61,131],[.4,-15,41,116],[.48,-10,-4,132],[.55,-25,21,141],
      [.62,-16,-12,129],[.7,25,17,125],[.81,47,58,171],[.87,48,64,159],
      [.93,42,20,114],[1,39,-90,65],
    ], scale: 1.12,
  },
  {
    line: [-626,-408,-952,-892],
    stations: [
      [0,0,-87,60],[.15,5,-23,88],[.26,31,-29,96],[.37,56,11,108],[.43,68,14,98],
      [.56,51,-16,94],[.7,29,12,125],[.77,23,4,91],[.91,32,-38,78],[1,40,-86,48],
    ], scale:.96,
  },
];

// Concentrate the triangles on the skyline. The outermost samples
// always lie below the cloud deck, including where two spurs meet.
const section = [
  -1, -.80, -.65, -.52, -.39, -.28, -.19, -.127, -.081, -.044, -.018,
  0, .021, .045, .075, .116, .172, .248, .347, .46, .58, .73, 1,
];

const blend = (a: number, b: number, f: number) => a + f * (b - a);
const ease = (x: number) => x * x * (3 - 2 * x);

export function foothills(seededRandom: (seed: number) => () => number) {
  const random = seededRandom(29713);
  const lattice = Float32Array.from({ length: 2048 }, () => random() - .5);
  const sample = (a: number, b: number) => {
    const x = Math.floor(a), y = Math.floor(b);
    const i = x + y * 119, dx = ease(a - x);
    return blend(
      blend(lattice[i & 2047], lattice[(i + 1) & 2047], dx),
      blend(lattice[(i + 119) & 2047], lattice[(i + 120) & 2047], dx),
      ease(b - y),
    );
  };
  const sizes = SPURS.map(({ line: [x, z, a, b], scale }) => Math.ceil(Math.hypot(a - x, b - z) / (2.1 * scale)));
  const stride = section.length;
  const count = sizes.reduce((n, k) => n + (k + 1) * stride, 0);
  if (count > 0x10000) throw new Error("Too many foothill vertices");
  const positions = new Float32Array(3 * count);
  const shape = new Float32Array(2 * count);
  const weathering = new Float32Array(2 * count);
  const indices = new Uint16Array(6 * (stride - 1) * (count / stride - SPURS.length));

  let vertex = 0, at = 0;
  for (let k = 0; k < SPURS.length; k++) {
    const { line: [x0, z0, x1, z1], stations, scale } = SPURS[k];
    const n = sizes[k], dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
    const acrossX = -dz / len, acrossZ = dx / len;
    let key = 1;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      while (u > stations[key][0]) key++;
      const a = stations[key - 1], b = stations[key];
      const t = (u - a[0]) / (b[0] - a[0]);
      const p = .53 * t + .47 * ease(t);
      const axis = blend(a[1], b[1], p);
      const height = blend(a[2], b[2], p);
      const radius = blend(a[3], b[3], p);
      const s = k * 277 + u * len / scale;
      const edge = Math.min(1, Math.min(u, 1 - u) * 12);
      const wander = 13 * sample(.024 * s, 7) + 5 * sample(.084 * s, 160);
      const reach = .98 + .27 * sample(.027 * s, -15);
      for (let j = 0; j < stride; j++) {
        const z = section[j], down = Math.abs(z);
        const side = z * radius * reach * (z > 0 ? 1.08 : .89);
        const x = axis + wander + side;
        const r = side / scale;
        // The two slopes drain independently. Warp smaller cuts around
        // shoulders so that their tributaries meet in sheltered ravines.
        const bend = 21 * sample(.017 * s, .024 * r) + 8 * sample(.045 * s, .043 * r);
        const d = s + bend + r * (.07 + .68 * sample(.011 * s, .008 * r));
        const fork = sample(d * .033, r * .016);
        const split = sample(d * .071, r * .033);
        const branch = .84 * fork + .39 * split;
        const cut = Math.max(0, 1 - 4.1 * Math.abs(branch - .016));
        const block = sample(.072 * s, .082 * r);
        const rocks = sample(.193 * s, .166 * r);
        const spine = side + scale * 19 * sample(.03 * s, .013 * r + 61);
        const width = Math.min(1, Math.abs(spine) / radius);
        const shelf = sample(.012 * d, .012 * r + 86);
        const drop = Math.min(1, width * (.95 + .57 * shelf));
        const slope = drop * (1.12 - .39 * drop * drop);
        const bare = 22 * shelf + 16 * fork + 11 * block + 6 * rocks;
        const gully = (3 + 24 * Math.min(1, down * 3)) * cut;
        const cap = height + scale * (bare - gully + 4 * (random() - .5)) * edge;
        const deep = ease(Math.max(0, (down - .52) / .48));
        const y = blend(cap, -90, blend(slope, 1, deep));

        const v = vertex++;
        positions[3*v] = x0 + u * dx + acrossX * x;
        positions[3*v + 1] = y;
        positions[3*v + 2] = z0 + u * dz + acrossZ * x;
        shape[2*v] = -1;
        shape[2*v + 1] = 1 - down;
        weathering[2*v] = cut;
        weathering[2*v + 1] = Math.min(1, Math.max(0, .44 + .57 * shelf + .5 * block + .33 * split));
        if (i === n || j === stride - 1) continue;
        indices[at++] = v;
        indices[at++] = v + 1;
        indices[at++] = v + stride;
        indices[at++] = v + stride;
        indices[at++] = v + 1;
        indices[at++] = v + stride + 1;
      }
    }
  }
  return { positions, shape, weathering, indices };
}
