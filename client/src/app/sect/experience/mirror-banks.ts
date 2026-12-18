import { Mesh, type Object3D } from "three";

// Two coarse relief sheets cross the western edge of Mirror. At z=+78
// a square raised border lies on top of the complete stone in far.c12.
// At z=-230 the 7.5 m cells run out past the slope, with detached teeth
// hanging in front of it. The second sheet joins the upland at z=-305.
// Ranges are triangle offsets. Neither sheet shares a vertex with the
// trees, pond or surrounding terrain. The proxy splits at the cell line.
type Chart = {
  name: string; vertices: number; indices: number; hash: number;
  slope: [number, number][]; border: [number, number][];
};
const banks: Record<"mirror" | "global", Chart[]> = {
  mirror: [{
    name: "mirror.baked.A0.detail.ground.c1", vertices: 19909, indices: 85125, hash: 4166625465,
    slope: [[14928,15332],[15456,15560]], border: [[14822,14830],[14832,14928],[15332,15456]],
  }],
  global: [
    { name: "proxy.mirror.c2", vertices: 11055, indices: 44907, hash: 2553882241,
      slope: [[14959,14969]], border: [] },
    { name: "proxy.mirror.c3", vertices: 13178, indices: 49050, hash: 107221025,
      slope: [[11780,11788],[12419,12425]], border: [[12425,12439],[13423,13435]] },
  ],
};

function groundChart(root: Object3D, chart: Chart) {
  const mesh = root.getObjectByName(chart.name.replaceAll(".", "")) ?? root.getObjectByName(chart.name);
  if (!(mesh instanceof Mesh)) return;
  const p = mesh.geometry.attributes.position, index = mesh.geometry.index;
  if (index?.count !== chart.indices || p?.count !== chart.vertices || !p.normalized ||
      !("isInterleavedBufferAttribute" in p) || p.data.stride !== 4 || p.offset !== 0 ||
      !(p.array instanceof Int16Array)) return;
  let h = 0x811c9dc5;
  for (const [a,b] of [...chart.slope, ...chart.border]) {
    for (let j = 3*a; j < 3*b; j++) {
      const i = index.array[j];
      h = Math.imul(h ^ i, 0x1000193);
      for (let k = 0; k < 3; k++) h = Math.imul(h ^ p.array[i*4+k], 0x1000193);
    }
  }
  if ((h >>> 0) !== chart.hash) return;
  return { p, index, origin: mesh.position, scale: mesh.scale };
}

function bankFit(root: Object3D, chart: Chart) {
  const checked = groundChart(root, chart);
  if (!checked) return;
  const { p, index, origin, scale } = checked;
  return () => {
    const moved = new Set<number>();
    for (const [a,b] of chart.slope) {
      for (let j = 3*a; j < 3*b; j++) {
        const i = index.array[j];
        if (moved.has(i)) continue;
        moved.add(i);
        const x = origin.x + scale.x*p.getX(i), z = origin.z + scale.z*p.getZ(i);
        // Keep the two shared boundaries pinned. Ease the lip back into
        // the bank along the grade measured between far.c12 and Mirror.
        if (z <= -304 || x >= -283) continue;
        const w = Math.min(1, (z+304)/40) * Math.min(1, (-x-283)/40);
        // The smaller proxy chart ends at -260.247. Ease the contour
        // into that shared edge within its signed 16-bit coordinate range.
        const retreat = Math.min(.32*(z+304), .65*Math.max(0, z+260.2));
        // The far ridge curves inward at its western tip.
        const u = x+(8+.17*Math.max(0,-412-x))*w, v = z-retreat*w;
        const y = origin.y + scale.y*p.getY(i);
        const grade = Math.max(-4, .26*(-v-228) + .06*(u+390) - 3.6);
        p.setXYZ(i, (u-origin.x)/scale.x, (y + (grade-y)*w - origin.y)/scale.y, (v-origin.z)/scale.z);
      }
    }
    for (const [a,b] of chart.border) index.array.fill(0,3*a,3*b);
    if (chart.border.length) index.needsUpdate = true;
    p.needsUpdate = true;
  };
}

export function settleMirrorBanks(
  root: Object3D, id: "mirror" | "global", rev?: Readonly<Record<string, string>>,
) {
  if (rev?.["backdrop.glb.gz"] !== "b9cf5644c6db8fb6" ||
      rev["mirror.glb.gz"] !== "0824c1bcdb5dea2e" || rev["low/mirror.glb.gz"] !== "ec48abc02476a314" ||
      (typeof window !== "undefined" && /[?&]mirrorBanks=0\b/.test(window.location?.search ?? ""))) return;
  const fits = banks[id].map(chart => bankFit(root, chart));
  if (fits.every(fit => fit !== undefined)) for (const fit of fits) fit();
}

// The same ground grid meets the south wall of the Arena. Three of
// its open cells rise as much as 23 m above the bank. Each stands on a
// single triangle at the edge, visible through the notch from Mirror.
const arena: Record<"arena" | "global", Chart> = {
  arena: { name: "arena.baked.A0.detail.ground.c0", vertices: 9472, indices: 36546, hash: 1604798549,
    slope: [[3862,3876],[3902,3903]], border: [] },
  global: { name: "proxy.arena.c1", vertices: 14218, indices: 53544, hash: 2933938203,
    slope: [[9220,9221],[9234,9236]], border: [] },
};

export function settleArenaBank(
  root: Object3D, id: "arena" | "global", rev?: Readonly<Record<string, string>>,
) {
  if (rev?.["backdrop.glb.gz"] !== "b9cf5644c6db8fb6" ||
      rev["arena.glb.gz"] !== "4e9ebc053dc0e7c1" || rev["low/arena.glb.gz"] !== "fefe0e30782d3e6c" ||
      (typeof window !== "undefined" && /[?&]arenaBank=0\b/.test(window.location?.search ?? ""))) return;
  const chart = arena[id], checked = groundChart(root, chart);
  if (!checked) return;
  const { p, index, origin, scale } = checked;
  // Extrapolate the 54–57 m slope of the intact grid on both tiers.
  // Only change height, including both copies of each split edge.
  for (const [a,b] of chart.slope) {
    for (let j = 3*a; j < 3*b; j++) {
      const i = index.array[j];
      if (origin.y + scale.y*p.getY(i) <= 56.5) continue;
      const x = origin.x + scale.x*p.getX(i), z = origin.z + scale.z*p.getZ(i);
      const y = 55.4 - .19*(z+355) + .02*(x+267);
      p.setY(i, (y-origin.y)/scale.y);
    }
  }
  p.needsUpdate = true;
}
