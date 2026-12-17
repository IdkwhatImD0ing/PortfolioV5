/**
 * The long marble flights between the peaks. The baked stair carries the traffic surface, walls
 * and corbelled piers. Fit a carved coping, drip ledge, stone posts and lanterns to the walls,
 * and band the piers just below the corbels. See scripts/bridge-paths.mjs for the measured curves.
 *
 * All the stonework of an area is a single static, indexed mesh. Its colours hold the low sun
 * and the occlusion under the projecting edges. The regular baked shader supplies the rest
 * (including the changing light and height fog), with no new textures or per-frame updates.
 */
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Sphere, type Object3D } from "three";
import paths from "@/lib/sect/bridge-paths.json";
import { type DetailUniforms, prepareBakedMaterial } from "./materials";

type Section = { rev: string; paths: number[][][]; piers: number[][] };
type Point = { x: number; y: number; z: number; nx: number; nz: number };
type Tint = readonly [number, number, number];

// Linear colours. Divide by the material gain when writing to the normalized attribute so
// paper windows can exceed white and pick up the same bloom as the gate's lights.
const GAIN = 3;
const limestone: Tint = [0.49, 0.44, 0.34];
const granite: Tint = [0.23, 0.215, 0.185];
const jade: Tint = [0.065, 0.105, 0.105];
const recess: Tint = [0.026, 0.031, 0.033];
const gilt: Tint = [0.72, 0.39, 0.115];
const lamp: Tint = [2.45, 0.94, 0.27];
const bronze: Tint = [0.39, 0.283, 0.152];
const marble: Tint = [0.68, 0.54, 0.39];

// Cross-section relative to the highest inner corner of the wall. The original coping runs
// from (0,0) to (0.4,-0.6), the soffit is 2.6 m down. The bevels on the two lips turn toward
// the sky. Their undersides turn back into the marble, leaving a band of original stone visible.
type Profile = [offset: number, elevation: number, tint: Tint, light: number][];
const coping: Profile = [
  [0.07, -0.27, recess, 0.4],
  [-0.08, -0.17, granite, 0.62],
  [-0.08, 0.05, limestone, 0.94],
  [0.05, 0.115, limestone, 1.2],
  [0.48, 0.025, granite, 1.1],
  [0.56, -0.10, granite, 0.74],
  [0.55, -0.18, gilt, 0.81],
  [0.47, -0.23, recess, 0.36],
  [0.47, -0.68, jade, 0.74],
  [0.56, -0.73, limestone, 1.0],
  [0.56, -0.88, granite, 0.53],
  [0.33, -1.01, recess, 0.22],
];
const ledge: Profile = [
  [0.32, -1.82, granite, 0.7],
  [0.63, -1.96, limestone, 1.06],
  [0.63, -2.12, granite, 0.68],
  [0.53, -2.19, recess, 0.32],
  [0.53, -2.46, jade, 0.82],
  [0.46, -2.65, granite, 0.4],
  [-0.15, -2.68, recess, 0.37],
  [-0.15, -2.44, recess, 0.3],
];
const cheek: Profile = [
  [-0.08, -1.62, granite, 0.54],
  [-0.08, -0.16, limestone, 0.76],
  ...coping.slice(2, -1),
  [0.48, -0.98, granite, 0.6],
  [0.48, -1.84, limestone, 0.76],
  ...ledge.slice(1),
];
// At long range the fine bevels would be subpixel. The stand-in follows the same bends and
// catches the same light with a single silhouette, without individual posts or lights.
const distant: Profile = [
  [-0.08, -0.92, granite, 0.6],
  [-0.08, 0.07, limestone, 1.0],
  [0.55, 0.03, granite, 0.75],
  [0.56, -0.65, jade, 0.63],
  [0.56, -1.43, limestone, 0.85],
  [0.56, -2.68, recess, 0.42],
];

function point([x, y, z, angle]: number[]): Point {
  const a = angle * Math.PI / 180;
  return { x: x / 100, y: y / 100, z: z / 100, nx: Math.cos(a), nz: Math.sin(a) };
}

class Stonework {
  positions: number[] = [];
  colours: number[] = [];
  indices: number[] = [];

  /** Local axes: outward, up, along. The last axis is perpendicular to the other two. */
  vertex(p: Point, u: number, h: number, v: number, tint: Tint, light: number) {
    this.positions.push(p.x + p.nx * u - p.nz * v, p.y + h, p.z + p.nz * u + p.nx * v);
    const k = (65535 / GAIN) * light;
    this.colours.push(Math.round(tint[0] * k), Math.round(tint[1] * k), Math.round(tint[2] * k));
  }

  /** Stitch two consecutive cross-sections (or two horizontal courses). */
  join(start: number, count: number, closed: boolean) {
    for (let i = 0; i < (closed ? count : count - 1); i++) {
      const a = start + i;
      const b = start + ((i + 1) % count);
      this.indices.push(a, a + count, b + count, a, b + count, b);
    }
  }

  /** A square or rectangular post. Heights, half-widths and light are per course. */
  column(p: Point, offset: number, courses: [number, number, number, Tint, number][]) {
    let first = true;
    for (const [h, x, z, tint, light] of courses) {
      const start = this.positions.length / 3;
      // The two sides looking away from the bake's western sun share the cooler shadow.
      const sun = -0.94 * p.nx + 0.31 * p.nz;
      const along = 0.94 * p.nz + 0.31 * p.nx;
      const k = tint === lamp ? 0 : light * 0.23;
      this.vertex(p, offset - x, h, -z, tint, light - k * (sun + along));
      this.vertex(p, offset + x, h, -z, tint, light + k * (sun - along));
      this.vertex(p, offset + x, h, z, tint, light + k * (sun + along));
      this.vertex(p, offset - x, h, z, tint, light - k * (sun - along));
      if (!first) this.join(start - 4, 4, true);
      else this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
      first = false;
    }
    const a = this.positions.length / 3 - 4;
    this.indices.push(a, a + 2, a + 1, a, a + 3, a + 2);
  }

  post(p: Point, lit: boolean) {
    this.column(p, 0.26, [
      [-2.52, 0.36, 0.17, recess, 0.48],
      [-2.01, 0.43, 0.24, granite, 0.66],
      [-1.84, 0.38, 0.18, limestone, 0.92],
      [-0.31, 0.36, 0.16, granite, 0.7],
      [0.24, 0.34, 0.22, limestone, 0.94],
      [0.3, 0.39, 0.28, recess, 0.58],
      [0.44, 0.39, 0.28, jade, 1.1],
      [0.53, 0.23, 0.15, limestone, 1.05],
    ]);
    if (lit) {
      // A gilt foot, paper light box, overhanging tiled cap and a little pagoda finial.
      this.column(p, 0.26, [
        [0.49, 0.23, 0.23, jade, 0.61],
        [0.66, 0.18, 0.18, gilt, 0.89],
        [0.74, 0.20, 0.20, recess, 0.47],
        [0.78, 0.20, 0.20, lamp, 1],
        [1.19, 0.23, 0.23, lamp, 1],
        [1.23, 0.23, 0.23, recess, 0.4],
        [1.31, 0.45, 0.45, jade, 0.48],
        [1.36, 0.45, 0.45, gilt, 0.94],
        [1.40, 0.34, 0.34, jade, 1.1],
        [1.59, 0.09, 0.09, jade, 0.68],
        [1.77, 0.02, 0.02, gilt, 1.3],
      ]);
    }
  }

  wall(path: number[][], proxy: boolean, approach = false) {
    const points = path.map(point);
    const [a, b] = points;
    // One winding for the swept profile on both sides of the stair.
    if ((b.z - a.z) * a.nx - (b.x - a.x) * a.nz < 0) points.reverse();
    for (const profile of proxy ? [distant] : approach ? [cheek] : [coping, ledge]) {
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        const weather = 0.88 + 0.12 * Math.sin(p.x * 4.7 + p.z * 2.1);
        const sun = 0.73 + 0.55 * Math.max(0, -0.94 * p.nx + 0.31 * p.nz);
        const start = this.positions.length / 3;
        for (const [u, h, tint, light] of profile) this.vertex(p, u, h, 0, tint, light * weather * sun);
        if (i) this.join(start - profile.length, profile.length, false);
      }
    }
    if (proxy) return;

    // Fit even bays to each complete wall so no post ever lands in a pavilion entrance.
    const distances = [0];
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      const p = points[i], q = points[i - 1];
      length += Math.hypot(p.x - q.x, p.z - q.z);
      distances.push(length);
    }
    const bays = approach ? 24 : Math.max(1, Math.round(length / 4.4));
    let j = 1;
    for (let i = 0; i <= bays; i++) {
      const d = 0.12 + (length - 0.24) * i / bays;
      while (j < points.length - 1 && distances[j] < d) j++;
      const a = points[j - 1], b = points[j];
      const t = (d - distances[j - 1]) / (distances[j] - distances[j - 1]);
      this.post({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
        nx: a.nx + (b.nx - a.nx) * t,
        nz: a.nz + (b.nz - a.nz) * t,
      }, !approach && i % 4 === 2 && i < bays && path.length > 2);
    }
  }

  /** The gate's grand stair (areas/gate.py). Follow the cheeks through all twelve flights,
   * leaving the original balustrades, banners and lanterns at 6.75, 9.5 and 8.5 m in place. */
  approach(detailed: boolean) {
    for (const side of [-1, 1]) {
      const path: number[][] = [];
      const edge = (y: number, z: number) => path.push([side * 978, y, z, side > 0 ? 0 : 180]);
      for (let i = 0; i < 12; i++) {
        edge(4088 - 432 * i, 4600 + 748 * i);
        edge(3656 - 432 * i, 5128 + 748 * i);
      }
      edge(4088 - 432 * 12, 13756);
      this.wall(path, false, true);
    }
    for (let i = 0; i < 12; i++) {
      this.medallion(i, detailed);
      this.risers(i, detailed);
    }
  }

  /** Keep the walkable part and its baked shadow. The nosing retreats along
   * the two footpaths and turns over into the old tread. Heights are relative
   * to the 180 mm riser of gate._stairway. */
  risers(flight: number, detailed: boolean) {
    const p = { x: 0, y: 40 - 4.32 * flight, z: 46 + 7.48 * flight, nx: 1, nz: 0 };
    const cuts = detailed ? [-1, -0.69, -0.32, 0, 0.32, 0.69, 1] : [-1, 1];
    for (let i = 0; i < 24; i++) {
      const h = -0.18 * i, z = (i + 1) * 0.22;
      for (const sign of [-1, 1]) {
        const phase = i * 37.651 + flight * 27.23 + sign * 2.1;
        const repair = (flight === 0 && i === 7 && sign > 0) || (flight === 2 && i === 13 && sign < 0);
        const light = repair ? 1.05 : 0.93 + 0.075 * Math.sin(phase);
        for (const t of cuts) {
          const path = t + 0.068 * Math.sin(phase * 0.51);
          const wear = repair ? 0 : 0.86 * Math.exp(-2.5 * path * path) + 0.081 * Math.cos(phase + t * 7);
          const x = 4.45 * sign + 2.05 * t;
          const face = repair ? limestone : marble;
          const k = light * (1 - 0.24 * Math.pow(t, 4));
          const lip = 0.049 - 0.024 * wear;
          this.vertex(p, x, h - 0.178, z + 0.021, limestone, k * 0.47);
          this.vertex(p, x, h - 0.068, z + 0.025, face, k * 0.86);
          this.vertex(p, x, h - 0.009 - 0.015 * wear, z + lip, face, k * (1.02 + 0.15 * wear));
          // The adaptive ladder keeps the simpler bevel when detail is disabled.
          if (detailed) this.vertex(p, x, h + 0.004, z - 0.014, face, k * (1.29 - 0.15 * wear));
          if (t !== -1) {
            const size = detailed ? 4 : 3;
            this.join(this.positions.length / 3 - 2 * size, size, false);
          }
        }
      }
    }
    // The broad strips under the lanterns follow the slope of gate._stairway's masonry.
    // Four stone courses from landing to landing, shaded into the walls on either side.
    for (const side of [-1, 1]) {
      const drop = flight ? 0.3 : 0.6;
      for (let i = 0; i < 4; i++) {
        for (const offset of [0, 0.06, 0.94, 1]) {
          if (i && !offset) continue; // Share the previous course's last edge.
          const t = (i + offset) / 4;
          const joint = offset === 0 || offset === 1;
          const y = -drop - t * (4.62 - drop) + (joint ? 0.05 : 0.09);
          const z = t * 5.28;
          const k = (joint ? 0.62 : 1) * (0.96 + 0.06 * Math.cos(flight + i * 4.1 + side));
          const x = side * 8.37;
          this.vertex(p, x - 1.36, y, z, granite, 0.85 * k);
          this.vertex(p, x - 0.90, y, z, marble, 0.93 * k);
          this.vertex(p, x + 0.90, y, z, marble, 0.83 * k);
          this.vertex(p, x + 1.36, y, z, granite, 0.7 * k);
          if (t > 0) this.join(this.positions.length / 3 - 8, 4, false);
        }
      }
    }
  }

  /** The carved yubu slab in the middle of each flight. Parameters in metres on its sloping
   * surface. The highest part of the original low-relief panel rises 18 cm above the nosing. */
  medallion(flight: number, detailed: boolean) {
    const center = { x: 0, y: 40 - 4.32 * flight - 2.07, z: 48.75 + 7.48 * flight, nx: 1, nz: 0 };
    const len = Math.hypot(0.22, 0.18);
    const cut = (u: number, v: number, h: number, tint: Tint, k: number) => {
      this.vertex(center, u, h - v * 0.18 / len, v * 0.22 / len, tint, k);
    };
    // Bevel the long field into the slab. The scalloped corners run back into a plain
    // shadow line under the gilding. Do not extend a single flat plane across the landing.
    const border: [number, number, Tint, number][] = [
      [0, -0.04, recess, 0.3],
      [0.10, 0.26, limestone, 0.91],
      [0.22, 0.32, limestone, 0.96],
      [0.28, 0.315, bronze, 1.2],
      [0.34, 0.23, granite, 0.65],
      [0.44, 0.21, limestone, 0.73],
    ];
    for (const [inset, h, tint, k] of border) {
      const x = 2.09 - inset, z = 3.27 - inset;
      const start = this.positions.length / 3;
      for (const [u, v] of [[-x + 0.31, -z], [x - 0.31, -z], [x, -z + 0.31], [x, z - 0.31],
        [x - 0.31, z], [-x + 0.31, z], [-x, z - 0.31], [-x, -z + 0.31]]) {
        cut(u, v, h, tint, k * (1 - 0.13 * u));
      }
      if (inset) this.join(start - 8, 8, true);
    }
    const end = this.positions.length / 3;
    cut(0, 0, 0.21, limestone, 0.63 + 0.08 * Math.cos(flight * 1.7));
    for (let i = 0; i < 8; i++) this.indices.push(end - 8 + i, end, end - 8 + ((i + 1) % 8));

    // Paired ruyi clouds enclosing the boss. The curve changes hand at
    // each landing. Widths taper to a cut tip and broaden into the curl.
    const turn = flight % 2 ? -1 : 1;
    const cloud = [
      [-1.54, 1.81, 0.022], [-1.33, 2.07, 0.101], [-1.06, 2.18, 0.144],
      [-0.84, 2.12, 0.163], [-0.71, 1.86, 0.147], [-0.51, 1.65, 0.136],
      [-0.21, 1.57, 0.173], [0.12, 1.71, 0.16], [0.28, 1.98, 0.138],
      [0.17, 2.19, 0.111], [-0.07, 2.17, 0.091], [-0.164, 1.99, 0.025],
    ];
    for (const sign of [-1, 1]) {
      const height = 0.96 + 0.04 * Math.sin(0.83 * flight + sign);
      const paths = [cloud, [[-0.69, 2.39, 0.021], [-0.42, 2.55, 0.103], [-0.11, 2.61, 0.124],
        [0.29, 2.49, 0.154], [0.51, 2.24, 0.146], [0.69, 1.87, 0.165], [0.94, 1.67, 0.134],
        [1.23, 1.68, 0.131], [1.41, 1.93, 0.116], [1.31, 2.24, 0.105], [1.07, 2.27, 0.074],
        [0.97, 2.06, 0.022]]];
      for (const curve of paths) for (let j = 0; j < curve.length; j++) {
        const [x, v, width] = curve[j];
        const a = curve[Math.max(j - 1, 0)], b = curve[Math.min(j + 1, curve.length - 1)];
        const dx = turn * (b[0] - a[0]), dz = b[1] - a[1];
        const scale = width / Math.hypot(dx, dz);
        const start = this.positions.length / 3;
        for (const edge of [-1, 0, 1]) {
          const u = sign * (turn * x + edge * dz * scale);
          cut(u, sign * (height * v - edge * dx * scale), edge ? 0.204 : 0.228 + width * 0.74,
            edge ? granite : marble, (edge ? 0.62 : 1.13) - 0.12 * u);
        }
        if (j) this.join(start - 3, 3, false);
      }
    }
    // Pointed lotus petals and a turned, gilded solar disk. A different
    // number of lobes and amount of surviving leaf on successive stones.
    const n = detailed ? [24, 16, 20][flight % 3] : 16;
    const sun = flight % 3 === 0;
    const relief: [number, number, Tint, number, number][] = [
      [1.32, 0.202, granite, 0.56, 0],
      [1.23, 0.314, sun ? bronze : limestone, 1.1, 0],
      [1.10, 0.267, granite, 0.67, 0],
      [1.02, 0.351, sun ? gilt : marble, 0.99, sun ? 0.31 : 0.19],
      [0.78, 0.41, sun ? bronze : limestone, 0.98, 0.26],
      [0.48, 0.31, granite, 0.65, 0.064],
      [0.391, 0.394, bronze, 1.15, 0],
    ];
    for (const [radius, h, tint, k, cutback] of relief) {
      const start = this.positions.length / 3;
      for (let j = 0; j < n; j++) {
        const a = Math.PI * 2 * j / n + flight * 0.37, u = Math.cos(a);
        const groove = cutback * (j % 2);
        const r = radius - groove;
        cut(r * u, r * Math.sin(a), h - groove * 0.25, tint, k * (0.95 - 0.34 * u - groove * 1.36));
      }
      if (radius < 1.32) this.join(start - n, n, true);
    }
    const hub = this.positions.length / 3;
    cut(0, 0, 0.49, sun ? gilt : limestone, 1.23);
    for (let i = 0; i < n; i++) this.indices.push(hub - n + i, hub, hub - n + ((i + 1) % n));
  }

  pier(data: number[]) {
    const p = point(data);
    const [, , , , width, depth, footWidth, height] = data;
    // The two collars follow the changing section of each battered pier.
    for (const drop of [0.62, 3.6]) {
      if (drop * 100 >= height) continue;
      const taper = (footWidth / width - 1) * drop * 100 / height;
      const x = width * (1 + taper) / 200, z = depth * (1 + taper) / 200;
      this.column(p, 0, [
        [-drop - 0.52, x - 0.12, z - 0.12, recess, 0.52],
        [-drop - 0.29, x + 0.23, z + 0.23, jade, 0.61],
        [-drop - 0.22, x + 0.23, z + 0.23, gilt, 0.76],
        [-drop - 0.18, x + 0.20, z + 0.20, recess, 0.48],
        [-drop + 0.17, x + 0.20, z + 0.20, granite, 0.83],
        [-drop + 0.28, x + 0.34, z + 0.34, granite, 0.96],
        [-drop + 0.42, x + 0.34, z + 0.34, limestone, 0.88],
      ]);
    }
  }
}

/** The same stone scan the cliffs use. Derive the flat faces here instead of shipping normals,
 * with all derivative reads outside the distance fade. Paper lights keep their own colour. */
export function weatherStone(material: MeshBasicMaterial, detail: DetailUniforms) {
  const base = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    base.call(this, shader, renderer);
    const { tSectGroundNoise, tSectDetail, uSectDetailOn, uSectSun } = detail;
    Object.assign(shader.uniforms, { tSectGroundNoise, tSectDetail, uSectDetailOn, uSectSun });
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform sampler2D tSectGroundNoise;
        uniform sampler2D tSectDetail;
        uniform float uSectDetailOn;
        uniform vec3 uSectSun;
      `)
      .replace("#include <opaque_fragment>", `
        {
          vec3 n = cross( dFdx( vSectWorld ), dFdy( vSectWorld ) );
          n *= inversesqrt( max( dot( n, n ), 1e-30 ) );
          vec2 p = vSectWorld.xz + vSectWorld.y * vec2( 0.49, -0.82 );
          float grain = texture2D( tSectDetail, p * 0.22 ).r - 0.5;
          float stain = texture2D( tSectGroundNoise, p * 0.19 ).b - 0.5;
          float nearWeight = 1.0 - smoothstep( 100.0, 260.0, length( cameraPosition - vSectWorld ) );
          float light = 0.74 + 0.24 * n.y + 0.42 * max( 0.0, dot( n, uSectSun ) );
          float surface = light * ( 1.0 + 0.30 * stain + uSectDetailOn * 1.08 * grain );
          outgoingLight *= mix( 1.0, surface, nearWeight * ( 1.0 - smoothstep( 0.95, 1.7, outgoingLight.r ) ) );
        }
        #include <opaque_fragment>
      `);
  };
  material.customProgramCacheKey = () => key + "|bridge";
}

/** If another scene pack is active the extracted curves cannot be trusted. Keep its own stonework. */
export function bridgeTrim(id: string, revision?: string, proxy = false, detail?: DetailUniforms | null): Mesh<BufferGeometry, MeshBasicMaterial> | null {
  const section = (paths as Record<string, Section>)[id];
  if (!section || !revision || revision !== section.rev) return null;
  const stone = new Stonework();
  for (const path of section.paths) {
    if (!proxy || path.length > 2) stone.wall(path, proxy);
  }
  if (!proxy) for (const pier of section.piers) stone.pier(pier);
  if (id === "gate" && !proxy) stone.approach(!!detail);
  if (!stone.indices.length) return null;
  const geometry = new BufferGeometry();
  geometry.setIndex(stone.indices);
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(stone.positions), 3));
  geometry.setAttribute("color", new BufferAttribute(new Uint16Array(stone.colours), 3, true));
  // One pass over positions. Keep the box for the live shadow pass as well.
  geometry.computeBoundingBox();
  geometry.boundingSphere = geometry.boundingBox!.getBoundingSphere(new Sphere());
  const material = new MeshBasicMaterial({ name: "sect.bridge", vertexColors: true });
  material.color.setScalar(GAIN);
  prepareBakedMaterial(material);
  if (detail && !proxy) weatherStone(material, detail);
  const mesh = new Mesh(geometry, material);
  mesh.name = `sect.bridge.${id}`;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/** Let streaming and the mirror's reflection swap a bridge and its stand-in with their own area. */
export function addBridgeTrim(root: Object3D, id: string, rev: Record<string, string>, proxies: Map<string, Mesh[]>, detail?: DetailUniforms | null) {
  if (id === "global") {
    for (const [area, meshes] of proxies) {
      const mesh = bridgeTrim(area, rev[area + ".glb.gz"], true);
      if (mesh) {
        mesh.userData.proxyOf = area;
        meshes.push(mesh);
        root.add(mesh);
      }
    }
  } else {
    const mesh = bridgeTrim(id, rev[id + ".glb.gz"], false, detail);
    if (mesh) root.add(mesh);
  }
}
