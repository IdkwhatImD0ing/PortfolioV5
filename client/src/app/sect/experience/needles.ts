import {
  BufferAttribute, BufferGeometry, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshBasicMaterial, type Object3D, Vector3,
} from "three";
import { seededRandom } from "@/lib/sect/travel";
import { WIND_GLSL } from "@/lib/sect/wind";
import { prepareBakedMaterial } from "./materials";

// A tapering shoot, its lateral twigs and their short fans of needles.
// The opaque core survives minification while individual tips break up the rim.
function drawSpray() {
  const bytes = new Uint8Array(128 * 128 * 4).fill(210);
  for (let i = 3; i < bytes.length; i += 4) bytes[i] = 0;
  const random = seededRandom(317);
  const line = (x: number, y: number, dx: number, dy: number, radius: number, value: number) => {
    const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
    for (let i = 0; i <= n; i++) {
      const u = i / n, cx = x + u * dx, cy = y + u * dy;
      const r = radius * (1 - 0.55 * u);
      for (let b = Math.max(0, Math.ceil(cy - r)); b <= Math.min(127, cy + r); b++) {
        for (let a = Math.max(0, Math.ceil(cx - r)); a <= Math.min(127, cx + r); a++) {
          if ((a - cx) ** 2 + (b - cy) ** 2 > r * r) continue;
          const k = (a + b * 128) * 4;
          bytes[k] = bytes[k + 1] = bytes[k + 2] = value;
          bytes[k + 3] = 255;
        }
      }
    }
  };
  line(64, 0, -4, 116, 3, 126);
  for (let i = 0; i < 16; i++) {
    const x = 64 - i * 0.2, y = 4 + i * 6.45;
    const dx = (i % 2 ? 1 : -1) * (0.64 + 0.4 * random()) * (46 - 0.154 * i * i);
    const dy = 9 + 17 * random() - i * 0.35;
    line(x, y, dx, dy, 2.25, 155);
    for (let j = 0; j < 22; j++) {
      const u = random(), angle = Math.atan2(dy, dx) + (random() - 0.5) * 2.5;
      const length = (8 + 11 * random()) * (1 - 0.016 * i);
      line(x + u * dx, y + u * dy, length * Math.cos(angle), length * Math.sin(angle), 1.22, 151 + random() * 104);
    }
  }
  return bytes;
}

// Rasterise once. Each streamed grove owns its texture and can free it
// independently, without dropping another grove's copy from the GPU.
let spray: Uint8Array<ArrayBuffer> | undefined;
function needleMap() {
  const map = new DataTexture(spray ??= drawSpray(), 128, 128);
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** Blender supplies world-space branch bases, tips and local Cycles light.
 * A single fixed mesh follows the canopy from both sides of the flight. */
export function addNeedles(root: Object3D, time: { value: number }, low: boolean) {
  let encoded = "";
  root.traverse(o => {
    if (typeof o.userData.pineSprays === "string") {
      encoded = o.userData.pineSprays;
      delete o.userData.pineSprays;
    }
  });
  if (!encoded) return;
  const raw = atob(encoded);
  const stride = low ? 32 : 16;
  const sockets = Math.ceil(raw.length / stride);
  if (raw.length % 16 || sockets > 16384) return;
  // Fork into two young shoots at each mature spray. Cap the vertex
  // count so a denser Blender canopy still fits in one 16-bit draw.
  const count = low ? sockets : Math.min(16384, sockets * 3);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const xyz = new Float32Array(count * 12), rgb = new Uint8Array(count * 12);
  const uv = new Uint8Array(count * 8), index = new Uint16Array(count * 6);
  const base = new Vector3(), axis = new Vector3(), side = new Vector3(), branch = new Vector3();
  const facing = new Vector3(0.05, 0.18, 1);
  const random = seededRandom(4567);
  for (let i = 0; i < count; i++) {
    const spread = random();
    const fork = Math.floor(i / sockets);
    const k = stride * (i % sockets);
    for (let j = 0; j < 3; ++j) {
      base.setComponent(j, view.getInt16(k + 2 * j, true) / 256);
      axis.setComponent(j, view.getInt16(k + 6 + 2 * j, true) / 4096);
    }
    let length = axis.length();
    const seed = (bytes[k + 15] / 255) ** 2;
    axis.normalize();
    side.crossVectors(axis, facing);
    if (side.lengthSq() < 0.001) side.set(1, 0, 0).cross(axis);
    side.normalize().applyAxisAngle(axis, (seed - 0.5) * 1.6);
    if (fork) {
      // Grow from a common stem, with opposing forks at different depths.
      // The off-axis fork preserves volume on a sideways flight.
      const hand = fork === 1 ? -1 : 1;
      base.addScaledVector(axis, (0.22 + 0.21 * seed * hand) * length);
      branch.copy(side).applyAxisAngle(axis, 1.12 * (seed - 0.5) + hand * 0.43);
      axis.addScaledVector(branch, hand * (0.58 + seed)).normalize();
      // New growth turns up out of the dense cushions. Stagger the angle
      // and length so their outline stays broken between larger whorls.
      axis.y += -.17 + .62 * spread + .46 * (hand < 0 ? seed : 1 - seed);
      axis.normalize();
      side.crossVectors(axis, facing);
      if (side.lengthSq() < 0.001) side.set(1, 0, 0).cross(axis);
      side.normalize().applyAxisAngle(axis, hand * (0.24 + 1.03 * spread));
      length *= .69 + .46 * random() + hand * (seed - .5) * .51;
    }
    side.multiplyScalar(((fork ? .22 : .32) + .13 * random()) * length);
    for (let v = 0; v < 4; ++v) {
      const tip = v >> 1, right = v & 1, vert = i * 4 + v;
      for (let j = 0; j < 3; ++j) {
        xyz[vert * 3 + j] = base.getComponent(j) + (tip * 1.3 - 0.18) * length * axis.getComponent(j)
          + (right * 2 - 1) * side.getComponent(j);
        const light = (bytes[k + 12 + j] / 255) ** 2;
        const bud = fork ? (j === 1 ? 0.048 : j === 0 ? 0.029 : 0.012) : (j === 1 ? 0.025 : 0.009);
        const lit = light * (0.92 + tip * (0.56 + 0.45 * seed)) + tip * bud;
        rgb[vert * 3 + j] = Math.min(255, Math.round(255 * lit));
      }
      uv[vert * 2] = (seed < 0.5 ? right : 1 - right) * 255;
      uv[vert * 2 + 1] = tip * 255;
    }
    const a = i * 4;
    index.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], i * 6);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(xyz, 3));
  geometry.setAttribute("color", new BufferAttribute(rgb, 3, true));
  geometry.setAttribute("uv", new BufferAttribute(uv, 2, true));
  geometry.setIndex(new BufferAttribute(index, 1));
  const mesh = new Mesh(geometry, needleMaterial(time));
  mesh.name = "gate.needles";
  root.add(mesh);
  return mesh;
}

export function needleMaterial(time: { value: number }) {
  const material = new MeshBasicMaterial({
    name: "pine.needles", vertexColors: true, side: DoubleSide, map: needleMap(), alphaTest: 0.47,
  });
  prepareBakedMaterial(material);
  const patch = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    patch.call(material, shader, renderer);
    shader.uniforms.uNeedleTime = time;
    shader.vertexShader = WIND_GLSL + "uniform float uNeedleTime;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       float gust = sectGust(position, uNeedleTime - .08);
       float flutter = 4.62 * uNeedleTime + dot(position, vec3(.45, .3, .14));
       transformed.xz += uv.y * (vec2(-.013, .081) * gust
         + vec2(.028, .016) * (.26 + gust) * sin(flutter));`,
    );
  };
  material.customProgramCacheKey = () => key + "|sprays";
  return material;
}
