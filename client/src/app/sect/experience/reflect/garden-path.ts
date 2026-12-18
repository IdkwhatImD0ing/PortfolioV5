import { BufferAttribute, Vector3, type Mesh, type MeshBasicMaterial, type Object3D } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { mirrorSteps } from "../balustrade-landing";
import { landingFootprint } from "../footgate-poses";
import type { Garden, GardenMesh, Tint } from "./garden-mesh";

type Edge = [Vector3, Vector3];
type Face = [Vector3, Vector3, Vector3];
type Random = () => number;

function wear(material: MeshBasicMaterial) {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.customProgramCacheKey = () => key() + "|terrace-verge";
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.vertexShader = "attribute vec2 terraceVerge; varying vec2 vVerge;\n" + shader.vertexShader.replace(
      "#include <project_vertex>", "#include <project_vertex>\n vVerge = terraceVerge;",
    );
    shader.fragmentShader = "varying vec2 vVerge;\n" + shader.fragmentShader.replace(
      "#include <opaque_fragment>", /* glsl */ `
      {
        // Mud tracked in from the edge, up to the bleached middle of the
        // walk. Use the existing wet-rock noise and keep the slab relief.
        float margin = (1.-abs(vVerge.x))*vVerge.y;
        float dirt = texture2D(tWetNoise, vSectWorld.xz * .41).r;
        float stain = texture2D(tWetNoise, vSectWorld.xz * .069).r;
        float edge = 1. - smoothstep(.03,.78,margin+.50*(dirt-.44)+.46*(stain-.51));
        float marks = smoothstep(.33,.79,.38*dirt+.62*stain);
        vec3 worn = mix(vec3(.83,.82,.79),vec3(1.,1.,1.),marks);
        worn *= mix(vec3(1.),mix(vec3(.33,.28,.24),vec3(.71,.74,.59),marks),edge);
        outgoingLight *= mix(vec3(1.),worn,step(.4,vVerge.y));
      }
      #include <opaque_fragment>`,
    );
  };
}

/** The exporter includes stair faces, landings and overlapping path ends
 * in the same primitive. Trace only the long outer rims of the flat walks. */
export function walks(root: Object3D, id: Garden) {
  const level = id === "mirror" ? 70.12 : 250.10;
  const edges = new Map<string, Edge>();
  const tops: Face[] = [];
  const key = (p: Vector3) => [p.x, p.y, p.z].map(n => Math.round(n * 1000)).join(",");
  const prepared = new Set<MeshBasicMaterial>();
  root.traverse((obj) => {
    const m = obj as Mesh;
    if (!m.isMesh || !/detail\.?paving/i.test(m.userData.name || m.name)) return;
    const { index, attributes: { position } } = m.geometry;
    if (!index || !position) return;
    const margin = new Float32Array(position.count * 2);
    m.updateWorldMatrix(true, false);
    const world = (i: number) => new Vector3().fromBufferAttribute(position, index.getX(i)).applyMatrix4(m.matrixWorld);
    let known = false;
    for (let i = 0; i < index.count; i += 3) {
      const p: Face = [world(i), world(i + 1), world(i + 2)];
      if (p.some(v => Math.abs(v.y - level) > 0.05)) continue;
      tops.push(p);
      for (let j = 0; j < 3; j++) {
        const a = p[j], b = p[(j + 1) % 3];
        const pair = [key(a), key(b)].sort().join("|");
        if (!edges.delete(pair)) edges.set(pair, [a, b]);
      }
      // A mitred quad is exported as 012,023. Carry its signed transverse
      // coordinate and half width to shade the old paving right to the join.
      if (i + 5 >= index.count || index.getX(i) !== index.getX(i + 3) || index.getX(i + 2) !== index.getX(i + 4)) continue;
      const d = world(i + 5);
      if (Math.abs(d.y - level) > 0.05) continue;
      const left = p[0].distanceTo(p[1]) * 0.5, right = p[2].distanceTo(d) * 0.5;
      for (const j of [0, 1, 2, 5]) {
        const at = index.getX(i + j) * 2;
        margin[at] = j === 0 || j === 5 ? -1 : 1;
        margin[at + 1] = j < 2 ? left : right;
      }
      known = true;
    }
    if (!known || Array.isArray(m.material) || m.geometry.hasAttribute("terraceVerge")) return;
    const mat = m.material as MeshBasicMaterial;
    if (!mat.isMeshBasicMaterial || !mat.customProgramCacheKey().startsWith("sect|")) return;
    m.geometry.setAttribute("terraceVerge", new BufferAttribute(margin, 2));
    if (!prepared.has(mat)) {
      prepared.add(mat);
      wear(mat);
    }
  });
  // The Abode's end landing is 20 cm lower than the walk. Its upper
  // faces are outside the strip selection above.
  const landing = id === "abode" ? landingFootprint(id) : undefined;
  const steps = id === "mirror" ? mirrorSteps() : undefined;
  const inside = (x: number, z: number) => {
    if (landing?.(x, level, z) || steps?.(x,z)) return true;
    for (const [a, b, c] of tops) {
      if ((b.x - a.x) * (z - a.z) > (b.z - a.z) * (x - a.x)) continue;
      if ((c.x - b.x) * (z - b.z) > (c.z - b.z) * (x - b.x)) continue;
      if ((a.x - c.x) * (z - c.z) <= (a.z - c.z) * (x - c.x)) return true;
    }
    return false;
  };
  return { edges: Array.from(edges.values()), inside };
}

const flagstone: Tint[] = [
  [0.32, 0.29, 0.23], [0.30, 0.28, 0.25], [0.43, 0.39, 0.32],
  [0.21, 0.20, 0.17], [0.24, 0.21, 0.17], [0.36, 0.33, 0.29],
];
const earth: Tint = [0.146, 0.108, 0.065];

interface Run {
  x: number; y: number; z: number; tx: number; tz: number;
}

/** Slivers of older, darker stone set into a bank of earth. Their split
 * ends, small bevels and battered outer faces expose the soil beneath. */
function coping(mesh: GardenMesh, r: Run, len: number, random: Random, low: boolean) {
  const { x, y, z, tx, tz } = r;
  const cut = 0.022 + random() * 0.033;
  const half = len * 0.5 - 0.008;
  const width = 0.102 + 0.094 * random();
  const height = 0.024 + 0.044 * random();
  const tilt = 0.22 * (random() - 0.52);
  const color = flagstone[Math.floor(random() * flagstone.length)];
  const shape = [
    [-half + cut * 1.7, -width], [half - cut, -width * 0.9],
    [half, -width + cut], [half, width - cut * 1.4],
    [half - cut, width], [-half + cut, 0.83 * width],
    [-half, width - cut * 1.7], [-half, -width + cut * 1.8],
  ];
  const ring = (h: number, inset: number, light: number, up: number) => {
    const start = mesh.count;
    for (const [a, b] of shape) {
      const sx = Math.sign(a), sz = Math.sign(b);
      const u = a - inset * sx, v = b - inset * sz + 0.036;
      const inv = 0.16 * sx;
      mesh.vertex(
        x + tx * u - tz * v, y + h + tilt * b + (random() - 0.5) * 0.012, z + tz * u + tx * v,
        color, light * (0.85 + 0.24 * random()), tx * inv - tz * sz, up, tz * inv + tx * sz,
      );
    }
    return start;
  };
  const bottom = ring(-0.21, -0.015, 0.26, 0.01);
  const top = ring(height - (low ? 0 : cut * 0.65), 0, 0.82, 0.55);
  mesh.join(bottom, top, 8);
  const end = low ? top : ring(height, cut * 0.61, 1.10, 2.7);
  if (!low) mesh.join(top, end, 8);
  const center = mesh.vertex(x - tz * 0.04, y + height, z + tx * 0.04, color, 1, 0, 1, 0);
  for (let i = 0; i < 8; ++i) mesh.index.push(end + i, center, end + (i + 1) % 8);
}

/** Loose flakes in the verge. A buried foot, four points on the broken
 * rim and a tilted top suffice at this scale. */
function chip(mesh: GardenMesh, p: Run, half: number, footing: number, random: Random) {
  const yaw = Math.atan2(p.tz, p.tx) + 1.37 * random() - 0.69;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const other = half * (0.42 + 0.4 * random()), h = half * (0.29 + 0.44 * random());
  const color = flagstone[Math.floor(random() * flagstone.length)];
  const first = mesh.count;
  for (let j = 0; j < 4; ++j) {
    const a = (j === 0 || j === 3 ? -1 : 1), b = j < 2 ? -1 : 1;
    const u = a * half * (0.62 + random() * 0.31);
    const v = b * other * (0.61 + random() * 0.41);
    mesh.vertex(p.x + c * u - s * v, footing + h * random() * 0.65, p.z + s * u + c * v,
      color, 0.37 + 0.48 * random(), a * c - b * s, 0.34, a * s + b * c);
  }
  const core = mesh.vertex(p.x, footing + h, p.z, color, 0.81, 0, 1, 0);
  const root = mesh.vertex(p.x, footing - half * 0.64, p.z, color, 0.26, 0, -1, 0);
  for (let j = 0; j < 4; ++j) {
    const a = first + j, b = first + ((j + 1) & 3);
    mesh.index.push(a, core, b, a, b, root);
  }
}

export function* pathSides(mesh: GardenMesh, paths: ReturnType<typeof walks>, id: Garden, low: boolean) {
  const random = seededRandom(id === "mirror" ? 5291 : 9124);
  for (const [a, b] of paths.edges) {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 3.5) continue;
    const tx = (b.x - a.x) / len, tz = (b.z - a.z) / len;
    const point = (s: number, d = 0) => ({
      x: a.x + tx * s - tz * d, y: a.y + (b.y - a.y) * s / len, z: a.z + tz * s + tx * d, tx, tz,
    });
    const open = (s: number) => {
      const p = point(s, 0.14);
      return !paths.inside(p.x, p.z);
    };
    const count = Math.ceil(len / (low ? 0.45 : 0.23));
    for (let i = 0; i <= count; i++) {
      const s = len * i / count;
      const light = 0.72 + random() * 0.5;
      const add = (d: number, h: number, shade: number, slope: number) => {
        const p = point(s, d);
        return mesh.vertex(p.x, p.y + h, p.z, earth, light * shade, -tz * slope, 1, tx * slope);
      };
      const n = add(-0.095, -0.04, 0.36, -0.2);
      add(0.09 + random() * 0.07, -0.025 - random() * 0.032, 0.76, 0.18);
      add(0.31 + random() * 0.23, -0.064 - random() * 0.093, 0.91, 0.33);
      add(0.68 + random() * 0.27, -0.73, 0.59, 1.2);
      if (i && open(s - len * 0.5 / count)) {
        for (let j = n; j < n + 3; j++) mesh.index.push(j - 4, j - 3, j, j, j - 3, j + 1);
      }
    }
    yield;
    for (let start = 0; start < len - 0.28;) {
      const span = Math.min(len - start, (low ? 0.69 : 0.39) + random() * 0.64);
      const s = start + span * 0.5;
      start += span;
      if (!open(s - span * 0.42) || !open(s + span * 0.42)) continue;
      const p = point(s);
      const gap = 0.61 * Math.sin(p.x * 0.84 + p.z * 0.32) + 0.47 * Math.cos(p.z * 0.71);
      if (gap + random() > -0.19) coping(mesh, p, span, random, low);
      const count = low ? 1 : 2 + Math.floor(3 * random());
      for (let i = 0; i < count; ++i) {
        const d = 0.18 + random() * 0.21;
        const q = point(s + (random() - 0.5) * span, d);
        const long = (i === 0 && gap < 0 ? 0.15 : 0.027) + random() * 0.13;
        chip(mesh, q, long, q.y - 0.051 - d * 0.11, random);
      }
      yield;
    }
  }
}
