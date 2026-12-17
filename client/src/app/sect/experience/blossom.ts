import {
  BufferGeometry, DataTexture, DoubleSide, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshBasicMaterial, Uint8BufferAttribute, Vector3,
} from "three";
import { seededRandom } from "@/lib/sect/travel";
import { prepareBakedMaterial } from "./materials";

// A small sprig with a broken outline. Pack white into the unused upper left
// corner so the wood can use this same texture and stay in the same draw.
function blossomMap() {
  const data = new Uint8Array(128 * 128 * 4);
  // The transparent texels contribute RGB to distant mip levels. Keep the
  // unpremultiplied edge pale so small blossoms don't acquire a black rim.
  data.fill(212);
  for (let i = 3; i < data.length; i += 4) data[i] = 0;
  const random = seededRandom(178);
  function dot(cx: number, cy: number, r: number, value: number) {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(127, cy + r); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(127, cx + r); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
        const k = (x + y * 128) * 4;
        data[k] = data[k + 1] = data[k + 2] = value;
        data[k + 3] = 255;
      }
    }
  }
  dot(9, 119, 16, 255);
  // Buds on a fan of secondary stems. Leave the dark pockets between
  // sprays open so the silhouette survives a side view of the crown.
  for (let i = 0; i < 92; i++) {
    const stem = i % 5 - 2;
    const a = random() * Math.PI * 2, along = Math.sqrt(random());
    const x = 64 + 17 * stem * along + 8 * Math.cos(a);
    const y = 12 + (58 - 13 * Math.abs(stem)) * along + 6 * Math.sin(a);
    const size = 1.2 + 3.7 * random(), value = 120 + 135 * random();
    for (let j = 0; j < 5; j++) {
      const b = a + j * Math.PI * 0.4;
      dot(x + size * Math.cos(b), y + size * Math.sin(b), 0.84 * size, value);
    }
    dot(x, y, size * 0.5, 70);
  }
  const map = new DataTexture(data, 128, 128);
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** Flowering plums framing the gate's petal drift. The trunks follow the bank.
 * Forks rise away from the path, then split into lighter, drooping sprays.
 * All three trees, including both sides of the fine petals, share one draw. */
export function gatePlums(low: boolean) {
  const random = seededRandom(89665);
  const xyz: number[] = [], rgb: number[] = [], uv: number[] = [], indices: number[] = [];
  const tau = Math.PI * 2;
  const axis = new Vector3(), right = new Vector3(), up = new Vector3();
  const branch = (start: Vector3, tip: Vector3, radius: number, taper: number) => {
    axis.subVectors(tip, start).normalize();
    right.set(0, 0, 1).cross(axis).normalize();
    up.crossVectors(right, axis);
    const offset = xyz.length / 3, sides = radius < 0.08 ? 3 : 6;
    for (let i = 0; i < sides; ++i) {
      const a = tau * i / sides;
      const x = Math.cos(a), y = Math.sin(a);
      const dx = x * right.x + y * up.x, dy = x * right.y + y * up.y, dz = x * right.z + y * up.z;
      const lit = Math.max(0, -0.92 * dx + 0.35 * dy + 0.26 * dz) ** 2;
      for (const end of [false, true]) {
        const point = end ? tip : start;
        const r = radius * (end ? taper : 1);
        const overlap = r * (end ? 0.35 : -0.55);
        xyz.push(point.x + dx * r + axis.x * overlap, point.y + dy * r + axis.y * overlap, point.z + dz * r + axis.z * overlap);
        rgb.push(8 + 48 * lit, 4 + 24 * lit, 4 + 14 * lit);
        uv.push(0.07, 0.93);
      }
      const u = offset + 2 * i, v = offset + 2 * ((i + 1) % sides);
      indices.push(u, u + 1, v, v, u + 1, v + 1);
    }
  };
  // Keep the branching pattern identical across tiers. Smaller, more numerous
  // florets on desktop, with the same total projected area on a phone.
  const bloom = seededRandom(92);
  function spray(p: Vector3, size: number, exposure: number) {
    const count = low ? 26 : 60;
    for (let i = 0; i < count; i++) {
      const a = bloom() * tau, r = Math.sqrt(bloom());
      const dx = Math.sin(a) * r, dz = Math.cos(a) * r;
      const dy = (bloom() - 0.48) * (1 - 0.38 * r) - 0.35 * r * r;
      const x = p.x + size * dx, y = p.y + size * dy, z = p.z + size * dz;
      const w = size * (0.20 + bloom() * 0.31) * (low ? 1.55 : 1) * (1 - r * 0.32);
      const az = bloom() * tau;
      const sx = Math.sin(az) * w, sz = Math.cos(az) * w;
      const light = Math.min(1, exposure * (0.42 + bloom() * 0.5 + 0.7 * dy - 0.27 * dx + dz * 0.16));
      const warm = Math.max(0,light);
      const v = xyz.length / 3;
      const tilt = 1.1 * (bloom() - 0.5) * w;
      xyz.push(x - sx, y - w * 0.54 + tilt, z - sz, x + sx, y - w * 0.42 - tilt, z + sz, x + sz * 0.8, y + w, z - sx * 0.8);
      uv.push(0, 0, 1, 0, 0.5, 1);
      for (const b of [0.6, 0.88, 1.13]) {
        const k = Math.min(1, warm * b);
        // Overcast sky in the bush, transmitted light at the outer tips.
        rgb.push(24 + 225 * k, 6 + 114 * k * k, 10 + 108 * k * k);
      }
      indices.push(v, v + 1, v + 2);
    }
  }
  function tree(x: number, ground: number, z: number, s: number, lean: number) {
    const foot = new Vector3(x, ground - 1.5, z);
    const joint = new Vector3(x - lean * 0.8, ground + s * 1.8, z + 0.33);
    const crown = new Vector3(x + lean * 0.55, ground + s * 3.6, z);
    branch(foot, joint, s * 0.45, 0.71);
    branch(joint, crown, s * 0.33, 0.73);
    for (let i = 0; i < 7; i++) {
      const origin = i < 2 ? joint : crown;
      const angle = i * 2.4 + lean;
      const reach = s * (1.94 - i * 0.16);
      const elbow = origin.clone().add(new Vector3(Math.cos(angle) * reach, (0.36 + i * 0.34) * s, Math.sin(angle) * reach));
      branch(origin, elbow, 0.21 * s, 0.55);
      for (let j = -1; j <= 1; j++) {
        const a = angle + j * 0.79 + 0.32 * random();
        const run = s * (1.03 + 1.22 * random());
        const fork = elbow.clone().add(new Vector3(Math.cos(a) * run, s * (0.25 + random() * 1.7), Math.sin(a) * run));
        branch(elbow, fork, s * 0.092, 0.49);
        const light = (0.48 + .24 * random() + i * .062) * (1.-.35*Math.cos(a));
        for (let k = 0; k < 4; k++) {
          const b = a + (k - 1.5) * 1.04;
          const run = s * (0.51 + 0.94 * random());
          const tip = fork.clone().add(new Vector3(Math.cos(b) * run, s * (random() * 1.58 - 0.51), Math.sin(b) * run));
          branch(fork, tip, s * 0.04, 0.23);
          spray(tip, s * (0.55 + 0.61 * random()), light);
        }
      }
    }
  }
  tree(-25.8, 39.8, 36, 1.32, 1);
  tree(23.4, 39.8, 39, 1.04, -1.2);
  tree(-16, 19.4, 66, 0.95, -1);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new Uint8BufferAttribute(rgb, 3, true));
  geometry.setIndex(indices);
  const material = new MeshBasicMaterial({
    name: "plum.blossom", vertexColors: true, side: DoubleSide, map: blossomMap(), alphaTest: 0.34,
  });
  prepareBakedMaterial(material);
  const mesh = new Mesh(geometry, material);
  mesh.name = "gate.plums";
  return mesh;
}
