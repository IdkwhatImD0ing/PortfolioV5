import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, Sphere, type Texture, Vector3,
} from "three";
import { jointRelief, karstRelief, type Crag } from "@/lib/sect/karst";
import { seededRandom } from "@/lib/sect/travel";
import { backdropTile, packedAtlasEnabled } from "./island-atlas";
import { cragTransform, islandCrowns, pendantShape } from "./island-joints";
import { quartzLight, quartzShading, quartzSurface } from "./island-quartz";
import { hasLedgeTrees, modeledLedgeTree } from "./ledge-trees";
import { sandstone } from "./sandstone";
import { getNoiseTexture, type DetailUniforms, patchMaterial, SECT_PULL } from "./materials";
import { drawable, type LoadedSet } from "./assets";

// A broken cap, recessed seams and a splayed foot. Alternate narrow and broad
// beds, keeping faults aligned down the face and letting strata overhang them.
const BEDS = [
  [0, 0.35], [0.016, 0.91], [0.047, 0.94], [0.155, 0.95], [0.17, 0.89],
  [0.19, 0.99], [0.34, 1], [0.36, 0.88], [0.385, 0.98], [0.58, 1.05],
  [0.62, 0.95], [0.66, 1.1], [0.84, 1.16], [1, 1.32],
] as const;

function rockShape(sides: number, pendant = false) {
  const random = seededRandom(517);
  const points: number[] = [0, 0, 0];
  const tint: number[] = [0.13, 0.16, 0.075];
  const faces: number[] = [];
  const faults = Array.from({ length: sides }, () => random());
  // On Low keep the cap, foot and one seam. No extra draw or runtime switch.
  const beds = sides < 10 ? [0, 1, 3, 6, 7, 8, 11, 13] : BEDS.map((_, i) => i);
  for (let r = 0; r < beds.length; r++) {
    const [t, radius] = BEDS[beds[r]];
    const band = 0.84 + random() * 0.24;
    const seam = beds[r] === 4 || beds[r] === 7 || beds[r] === 10;
    for (let i = 0; i < sides; i++) {
      const a = (2 * Math.PI * i) / sides;
      const k = faults[i];
      const edge = pendant ? Math.max(.07, 1.1 - t * (.94 + k*.21))
        : 1 - Math.max(0, t-.66) ** 2 * 5.5;
      const w = edge * radius * (0.63 + k * 0.58 + (random() - 0.5) * 0.26);
      points.push(Math.cos(a) * w, -t - 0.027 * (1 - k) - Math.sin(a * 2) * 0.013, Math.sin(a) * w);
      const ao = (0.52 + k * 0.56) * band * (seam ? 0.54 : 1) * (1 - t * (pendant ? .69 : .38));
      const moss = Math.max(0, 1 - t * 14) * (0.38 + 0.6 * k);
      tint.push(ao * (0.33 - moss * 0.16), ao * (0.29 - moss * 0.08), ao * (0.26 - moss * 0.19));
      const u = 1 + r * sides + i;
      const v = 1 + r * sides + (i + 1) % sides;
      if (!r) faces.push(0, v, u);
      else faces.push(u - sides, v - sides, u, v - sides, v, u);
    }
  }
  const floor = points.length / 3;
  points.push(0, -1, 0);
  tint.push(0.05, 0.045, 0.04);
  for (let i = 0; i < sides; i++) faces.push(floor, floor - sides + i, floor - sides + (i + 1) % sides);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(tint, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

// Ordinary walls use the live sun vector. The two sectors of cut stone
// share a second program using the baked sky and sun at each corner.
function stone(detail: DetailUniforms | null, sun?: Vector3, weathered = true) {
  const mat = new MeshBasicMaterial({ vertexColors: true });
  mat.name = "sect.sandstone";
  mat.userData.detail = "rock";
  patchMaterial(mat, { lit: false, exposure: 1 });
  sandstone(mat, detail, getNoiseTexture(), SECT_PULL.uSectPullAmount, sun);
  if (!sun) quartzShading(mat);
  if (!detail && weathered) quartzSurface(mat);
  return mat;
}

// Existing Blender backdrop atlas. Two crossed, rooted profiles per pine and
// smaller, wider shrubs on the broken lips. No new foliage texture or loader.
function ledges(crags: readonly Crag[], packed: boolean, weathered: boolean, trees: boolean) {
  const random = seededRandom(35167);
  const p: number[] = [], uv: number[] = [], index: number[] = [];
  for (const c of crags) {
    const count = 2 + Math.floor(c.width * (.56 + random() * 1.27));
    const shoulder = c.lip && !c.pendant;
    for (let j = 0; j < count; j++) {
      const pine = (j === 0 && c.pine) || (shoulder && j === 2 && c.width > 3);
      const h = Math.min(c.width * 2.3, pine ? 4.1 + random() * 4.8
        : 1.15 + random() * (shoulder ? 4.5 : c.pendant ? 1.1 : 2.75));
      const radius = pine ? h * 0.65 : h * 0.73;
      const lip = c.depth * (pine ? 0.19 : 0.12 + random() * 0.54);
      const along = (random() - 0.5) * c.width * 0.88;
      const x = c.x + Math.cos(c.angle) * lip - Math.sin(c.angle) * along;
      const z = c.z + Math.sin(c.angle) * lip + Math.cos(c.angle) * along;
      const y = c.y - .019 * c.height - h * (packed && !pine ? .34 : .11);
      const start = random() * Math.PI;
      const sample = random();
      if (weathered && c.mirrorWall) continue;
      if (trees && modeledLedgeTree(x, z)) continue;
      for (let k = 0; k < 2; k++) {
        const a = start + k * (Math.PI / 2);
        const dx = Math.cos(a) * radius, dz = Math.sin(a) * radius;
        const i = p.length / 3;
        p.push(x-dx,y,z-dz, x+dx,y,z+dz, x+dx,y+h,z+dz, x-dx,y+h,z-dz);
        const cell = backdropTile(pine ? "pine" : "shrub", sample, k, packed);
        const u = (cell % 32) / 32, v = Math.floor(cell / 32) / 21;
        const pad = 1 / 2048, end = 1 / 32 - pad;
        const top = v + 1 / 1344, bottom = v + 63 / 1344;
        uv.push(u+pad,bottom, u+end,bottom, u+end,top, u+pad,top);
        index.push(i,i+1,i+2, i,i+2,i+3);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

export function makeKarst(
  sun: Vector3, detail: DetailUniforms | null, atlas: Texture | null,
  weathered = typeof window === "undefined" || !/[?&]islets=0\b/.test(window.location.search),
  trees = false,
) {
  const packed = weathered && packedAtlasEnabled();
  const group = new Group();
  group.name = "sect.karst";
  const rocks = rockShape(detail ? 15 : 9);
  const hanging = weathered ? null : rockShape(detail ? 12 : 8, true);
  const beds = weathered ? stone(detail) : null;
  const mat = stone(detail, sun, weathered);
  const leaves = new MeshBasicMaterial({ map: atlas, color: 0x91a5a2, side: DoubleSide, alphaTest: 0.33 });
  leaves.name = "trees.cards.karst";
  patchMaterial(leaves, { lit: false, exposure: 1 });
  const matrix = new Matrix4();
  const color = new Color();
  const batches = new Map<number, Crag[]>();
  for (const c of [...karstRelief(), ...jointRelief(weathered)]) {
    // Keep opposite walls of the valley in separate bounds for side views.
    // The wind-bent pines share their parent wall's foliage batch.
    const east = weathered ? c.x > 0 : c.z < -600;
    const sector = c.pendant ? (east ? 2 : 1) : Math.floor((c.z + 96) / 350);
    if (!batches.has(sector)) batches.set(sector, []);
    batches.get(sector)!.push(c);
  }
  for (const batch of batches.values()) {
    const pendant = batch[0].pendant;
    const geometry = !pendant ? rocks : hanging ?? quartzLight(pendantShape(!detail), batch[0].x > 0, batch.length);
    // Preserve the original per-sector angles and plant seeds beyond
    // the resculpted wall. Only the visible stones need GPU instances.
    const count = weathered ? batch.reduce((n, c) => n + (c.mirrorWall ? 0 : 1), 0) : batch.length;
    const mesh = new InstancedMesh(geometry, pendant && beds ? beds : mat, count);
    let instance = 0;
    batch.forEach((c, i) => {
      if (weathered && c.mirrorWall) return;
      cragTransform(matrix, c, i);
      mesh.setMatrixAt(instance, matrix);
      mesh.setColorAt(instance, color.setScalar(c.light));
      instance++;
    });
    // A sphere transformed by max scale can underbound a sheared instance.
    mesh.computeBoundingBox();
    mesh.boundingSphere = mesh.boundingBox!.getBoundingSphere(new Sphere());
    // This box contains every transformed instance. The stone shader
    // changes the light and surface normals but leaves the corners fixed.
    mesh.userData.sectKarst = true;
    group.add(mesh);
    if (atlas) {
      const grove = weathered && batch[0].pendant
        ? islandCrowns(batch, !detail, packed)
        : ledges(batch, packed, weathered, trees);
      group.add(new Mesh(grove, leaves));
    }
  }
  return {
    group,
    dispose() {
      for (const m of group.children) {
        if (m instanceof InstancedMesh) m.dispose();
        if (m instanceof Mesh && m.geometry !== rocks && m.geometry !== hanging) m.geometry.dispose();
      }
      rocks.dispose();
      hanging?.dispose();
      beds?.dispose();
      mat.dispose();
      leaves.dispose();
    },
  };
}

export function Karst({ sun, detail, backdrop }: {
  sun: Vector3; detail: DetailUniforms | null; backdrop: LoadedSet;
}) {
  const atlas = backdrop.cardMaterials.find((m) => m.name === "trees.cards.backdrop")?.map ?? null;
  const trees = hasLedgeTrees(backdrop.scenes);
  const range = useMemo(() => makeKarst(sun, detail, atlas, undefined, trees), [sun, detail, atlas, trees]);
  // The backdrop owns the atlas, including its GPU upload and retirement.
  useFrame(() => { range.group.visible = drawable(backdrop); });
  useEffect(() => () => range.dispose(), [range]);
  return <primitive object={range.group} visible={false} />;
}
