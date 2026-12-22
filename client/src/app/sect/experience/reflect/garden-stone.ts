import { pondStones, type WaterStone } from "@/lib/sect/pond-stones";
import { BANK } from "@/lib/sect/still-pond";
import { seededRandom } from "@/lib/sect/travel";
import type { Garden, GardenMesh, Tint } from "./garden-mesh";

type Random = () => number;

const beds: Tint[] = [
  [0.29, 0.264, 0.208], [0.316, 0.244, 0.164], [0.201, 0.183, 0.151],
  [0.214, 0.208, 0.193], [0.144, 0.126, 0.106], [0.239, 0.181, 0.124],
];

/** Weathered limestone with battered shoulders. A sloping cleavage plane
 * breaks up the outline. Fissures line up between the base and the cap. */
export function limestone(
  mesh: GardenMesh, stone: WaterStone, base: number, low: boolean, random: Random, wet = 1,
) {
  const { x, z, long, short, yaw, top } = stone;
  const small = long < 0.44;
  const sides = small ? (low ? 5 : 7) : (low ? 9 : 15);
  const tint = beds[Math.floor(random() * beds.length)];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const lean = (random() - 0.5) * 0.72, bank = random() * 0.32 - 0.16;
  const pitch = random() * 0.25 - 0.125;
  const fault = 0.25 + random() * 0.31;
  const phase = random() * Math.PI * 2;
  const crown = 0.47 + 0.36 * random();
  const depth = Math.max(0.21, short * 0.76);
  const profile = small || low ? [
    [-depth, 0.86, 0.34, -0.41], [0, 1, 0.75, 0.01], [top * 0.61, 0.87, 0.91, 0.34],
    [top * 0.89, crown, 1, 0.89], [top, crown * 0.58, 1.02, 2.25],
  ] : [
    // Height, radius, open sky, upward lean of the surface normal.
    [-depth, 0.79, 0.18, -0.52], [-0.02, 0.95, 0.47, -0.17],
    [top * (fault - 0.09), 1.02, 0.91, 0.13], [top * (fault - 0.02), 0.86, 0.61, 0.81],
    [top * (fault + 0.01), 0.67, 0.24, -0.56], [top * (fault + 0.10), 1.01, 0.75, -0.63],
    [top * 0.81, (crown + 1.09) * 0.5, 0.98, 0.35],
    [top * 0.95, crown, 1.06, 0.96], [top, crown * 0.64, 1.0, 2.31],
  ];
  const angles = Array.from({ length: sides }, (_, i) => {
    const a = (i + 0.47 * random()) * 2 * Math.PI / sides;
    const px = Math.cos(a), pz = Math.sin(a);
    const shape = 1 / Math.pow(px ** 6 + pz ** 6, 1 / 6);
    const crack = random() < 0.19 ? 0.18 + 0.15 * random() : 0;
    return {
      u: px * shape, v: pz * shape, span: 0.9 + 0.13 * random() + 0.063 * Math.cos(a * 3 + phase),
      split: Math.sin(2 * a + phase), light: 0.84 + 0.28 * random(), crack,
    };
  });
  for (const [k, [y, radius, open, ny]] of profile.entries()) {
    const h = Math.max(y / top, 0);
    const start = mesh.count;
    for (const { u, v, span, split, light, crack } of angles) {
      const bite = Math.max(0, 1 - 2 * Math.abs(h - fault));
      const r = radius * (span - crack * (0.39 + 0.67 * bite) + random() * 0.066 + split * bite * 0.055);
      const a = long * (r * u + lean * h * h);
      const b = short * (r * v + bank * h);
      const warp = (pitch * u + bank * v + 0.061 * split + 0.058 * random()) * top * Math.min(h * 2.3, 1);
      const t = u * short / long;
      mesh.vertex(
        x + a * c - b * s, base + y + warp, z + a * s + b * c,
        tint, open * light * (1 - 1.5 * crack * bite),
        t * c - v * s, ny, t * s + v * c, wet,
      );
    }
    if (k) mesh.join(start - sides, start, sides);
  }
  const center = mesh.vertex(
    x + lean * long * c - bank * short * s, base + top * 1.04, z + lean * long * s + bank * short * c,
    tint, 0.89 + 0.28 * random(), -pitch * c, 1, -bank * s, wet,
  );
  const first = center - sides;
  for (let i = 0; i < sides; i++) mesh.index.push(first + i, center, first + (i + 1) % sides);
}

/** Three tilted courses of rubble, mostly below the grass and earth. */
export function* shorelineRocks(mesh: GardenMesh, id: Garden, low: boolean) {
  const mirror = id === "mirror";
  const origin = mirror ? BANK : { x: 208.28, z: -1339.23 };
  const level = mirror ? 69.82 : 249.82;
  const random = seededRandom(12539);
  const stones = mirror ? pondStones() : [
    [0.05, 0.73], [0.24, 1.06], [0.48, 0.57], [0.96, 0.56], [1.14, 0.73],
    [1.58, 0.91], [1.97, 1.14], [2.27, 0.51], [2.48, 0.58], [2.64, 0.84],
    [3.19, 0.89], [3.47, 0.74], [3.98, 0.52], [4.22, 0.71], [4.59, 1.09],
  ].map(([a, top]) => {
    const r = 6.49 + 0.22 * Math.sin(a * 2) + 0.12 * Math.sin(a * 5);
    return {
      x: origin.x + r * Math.cos(a), z: origin.z + r * Math.sin(a),
      long: 0.74 + 0.4 * random(), short: 0.49 + 0.29 * random(), yaw: a + 1 + random(), top,
    };
  });
  for (const rock of stones) {
    limestone(mesh, rock, level, low, random);
    const a = Math.atan2(rock.z - origin.z, rock.x - origin.x);
    const dx = Math.cos(a), dz = Math.sin(a);
    if (rock.top > 0.46) for (let i = 0; i < (low ? 3 : 8); ++i) {
      const spread = (0.48 + random() * 0.83) * rock.long * (random() > 0.48 ? 1 : -1);
      const retreat = (random() * 2.1 - 0.33) * rock.short;
      const long = (i === 0 ? 0.63 : 0.12 + 0.29 * random()) * rock.long;
      const x = rock.x + dx * retreat - dz * spread;
      const z = rock.z + dz * retreat + dx * spread;
      limestone(mesh, {
        x, z, long, short: long * (0.46 + 0.39 * random()), yaw: rock.yaw + 0.76 * (random() - 0.5),
        top: long * (0.26 + 0.64 * random()),
      }, level + Math.max(-0.13, Math.min(0.19, retreat * 0.16)), true, random);
    }
    yield;
  }
}
