import {
  BufferAttribute, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial,
  Sphere, Vector3, type IUniform, type Object3D,
} from "three";
import { BANK, bankRadius, BLOSSOM_DROP, POND_EVENT } from "@/lib/sect/still-pond";
import { seededRandom } from "@/lib/sect/travel";
import type { PondReflection } from "../assets";
import { getNoiseTexture, prepareBakedMaterial } from "../materials";
import { boundsSliced } from "../prepare";
import { GardenIndices } from "./garden-mesh";
import { scheduleBasin } from "./pond-surface";
import { LOTUS, lotusRim, libraryWalk } from "./library-water";
import { registerShore } from "./lotus";
import { stitchLotusSoil } from "./terrace";

const TAU = Math.PI * 2;

/** The outer edge of the exported basin stands up to half a metre above
 * the lawn. Build a sloping bank from below the waterline down through
 * the lawn, with soil behind the stones rather than an open seam. */
export function* pondBankSteps(level: number, low: boolean, pool: boolean | "lotus" = false) {
  const lotus = pool === "lotus", koi = pool === true;
  const center = lotus ? LOTUS : koi ? { x: 208.28, z: -1339.23 } : BANK;
  const offset = koi ? 0.65 : 1;
  const rim = (t: number) => lotus ? lotusRim(t) : koi ? 6.49 + 0.22 * Math.sin(2 * t) + 0.12 * Math.sin(5 * t) : bankRadius(t);
  const path = (x: number, z: number) => lotus ? libraryWalk(x,z) : koi
    ? z < -1344 || (x < 201 && z < -1338)
    : (x > -97 && x < -90 && z > -170) || z < -196 || x > -78;
  const random = seededRandom(4402);
  // Most of the vertices are the small turf triangles. Write them
  // directly into packed arrays, with room to grow on a denser bank.
  let size = low ? 24576 : 49152;
  let xyz = new Float32Array(size*3), rgb = new Uint16Array(size*3);
  const index = new GardenIndices();
  let count = 0;
  const add = (x: number, y: number, z: number, r: number, g: number, b: number) => {
    if (count === size) {
      const pos = xyz, color = rgb;
      size *= 2;
      xyz = new Float32Array(size*3);
      xyz.set(pos);
      rgb = new Uint16Array(size*3);
      rgb.set(color);
    }
    const i = count*3;
    xyz[i] = x;
    xyz[i+1] = level+y;
    xyz[i+2] = z;
    rgb[i] = Math.round(r*65535);
    rgb[i+1] = Math.round(g*65535);
    rgb[i+2] = Math.round(b*65535);
    return count++;
  };
  const rings = [
    // offset from shore, height above water, roughness of contour, soil light
    [-0.91, -0.27, 0.06, 0.12], [-0.46, -0.01, 0.12, 0.23],
    [0.06, 0.12, 0.13, 0.47], [0.75, 0.21, 0.09, 0.69],
    [1.56, 0.28, 0.038, 0.83], [2.20, 0.20, 0.12, 0.91],
    [2.94, -0.05, 0.13, 0.91], [3.84, -0.56, 0.04, 0.54],
  ];
  const segments = low ? 128 : 256;
  for (let i = 0; i < segments; i++) {
    if (i%32 === 0) yield;
    const a = i * TAU / segments;
    const r = rim(a);
    const drift = 0.23 * Math.sin(7 * a) + 0.16 * Math.sin(19 * a);
    const damp = 0.88 + 0.15 * Math.sin(8 * a) + 0.08 * Math.sin(15 * a);
    for (let j = 0; j < rings.length; j++) {
      const [d, h, jitter, light] = rings[j];
      const radius = r + d * offset + (random() - 0.5) * 0.23 + (j < 4 ? drift : j > 4 ? 0.66 * drift : 0);
      let y = h + jitter * (random() - 0.5) + (j > 4 ? 0.17 * Math.sin(13 * a) + 0.12 * Math.sin(31 * a) : 0);
      if (lotus) {
        if (j>4) y -= (j-4)*.086;
        if (path(center.x + radius*Math.cos(a),center.z + radius*Math.sin(a))) y = Math.min(.205,y);
      }
      const l = damp * light * (0.71 + 0.55 * random());
      const moss = j > 4 ? 1 : j > 2 ? Math.max(0, Math.sin(a * 9.0 + d * 0.6) * 0.47 + 0.53) : 0.2;
      const v = add(center.x + radius * Math.cos(a), y, center.z + radius * Math.sin(a),
        (0.127 - 0.012 * moss) * l, (0.068 + 0.067 * moss) * l, (0.037 - 0.011 * moss) * l);
      if (j === 0) continue;
      const w = (v + rings.length) % (segments * rings.length);
      index.push(v - 1, w - 1, w, v - 1, w, v);
    }
  }
  // The lawn scatter stops outside the pond's exclusion radius. Stitch the
  // intervening turf to the slope using barycentric points on its triangles.
  const turf = seededRandom(555);
  const soilEnd = index.length;
  for (let k = 0; k < soilEnd; k += 3) {
    if (k%384 === 0) yield;
    if (k % (6 * (rings.length - 1)) < 3 * 6) continue;
    const i = index.get(k) * 3, j = index.get(k + 1) * 3, l = index.get(k + 2) * 3;
    const front = xyz[i] > center.x + 0.7 && xyz[i + 2] > center.z + 1.2;
    const tuft = (front && !koi ? 6 : 0) + (turf() < 0.67 ? 2 : 5);
    for (let n = 0; n < tuft; n++) {
      const u = Math.sqrt(turf()), v = turf() * u;
      const sample = (d: number) => xyz[i + d] * (1 - u) + xyz[j + d] * (u - v) + xyz[l + d] * v;
      const x = sample(0), y = sample(1) - level - 0.026, z = sample(2);
      if (y < -0.45 || (lotus && path(x,z))) continue;
      if (lotus) {
        // The main grass scatter excludes the whole pond bounds. Seat
        // these finer blades on the actual -0.216 m receiving field as
        // the bank dips below it. Break them into swathes across the rim.
        const root = Math.max(-.247,y);
        const wind = Math.sin(x*1.41-z*2.77)*Math.cos(x*.62+z*.94);
        const growth = .74+.35*wind+.23*Math.sin(3.91*x+2.37*z+2.3*wind);
        const h = (.12+.32*turf())*growth, w = (low ? .034 : .024)*(.64+.5*turf());
        const yaw = turf()*TAU, u = w*Math.cos(yaw), v = w*Math.sin(yaw);
        const shade = (.061+.051*turf())*(1+.29*wind);
        const tipX = x+h*(.49*turf()-.34), tipZ = z+h*(.77*turf()-.31);
        const b = add(x-u,root,z-v,.028,.032,.008);
        add(x+u,root,z+v,.036,.047,.012);
        add(tipX,root+h,tipZ,.91*shade,shade,.21*shade);
        index.push(b,b+1,b+2);
        continue;
      }
      const h = 0.12 + 0.36 * turf() + (y < -0.1 ? 0.13 : 0);
      const w = (low ? 0.063 : 0.041) * (0.57 + turf() * 0.79);
      const shade = 0.087 + 0.14 * turf();
      const bend = 0.21 * (turf() - 0.5);
      const lean = (turf() - 0.64) * w * 2.74;
      const b = add(x - w, y, z - lean, 0.032, 0.045, 0.007);
      add(x + w, y, z + lean, 0.042, 0.061, 0.013);
      add(x + bend, y + h, z + 0.03 + h * 0.23, shade * 0.93, shade, shade * 0.24);
      index.push(b, b + 1, b + 2);
    }
  }
  // Split flattish, angular edge stones. Half-sunk groups of slabs break up the
  // equal-sized round rim stones in the bake. Tilt follows the slope of the soil.
  function boulder(x: number, y: number, z: number, a: number, size: number) {
    const sides = low ? 6 : 9;
    const start = count;
    const height = size * (0.38 + random() * 0.54);
    const width = size * (0.51 + random() * 0.46);
    const warmth = random();
    const base = 0.055 + 0.094 * random();
    const pitch = (random() - 0.5) * 0.64;
    for (let i = 0; i < sides; i++) {
      const t = i * TAU / sides;
      const r = 0.82 + 0.35 * random();
      const u = r * Math.cos(t), v = r * Math.sin(t);
      const dx = Math.sin(a) * u * size + Math.cos(a) * v * width;
      const dz = -Math.cos(a) * u * size + Math.sin(a) * v * width;
      const sun = Math.max(0.0, (-0.88 * dx + 0.43 * dz) / size);
      for (let j = 0; j < 3; j++) {
        const k = j === 0 ? 0.86 : j === 1 ? 1.0 : 0.39 + random() * 0.24;
        const h = y + height * (j === 0 ? -0.96 : j === 1 ? 0.39 + random() * 0.24 + pitch * u : 0.88 + pitch * 0.5 * u);
        const shade = j === 0 ? 0.12 : j === 1 ? 0.45 + 1.0 * sun : 1.25 + 0.5 * sun;
        const l = base * shade * (h < 0.125 ? 0.48 : 1);
        const p = add(x + k * dx, h, z + k * dz, l * (0.88 + 0.34 * warmth), l, l * (1.05 - 0.35 * warmth));
        const next = start + ((i + 1) % sides) * 3 + j;
        if (j > 0) index.push(p - 1, p, next, p - 1, next, next - 1);
        if (j === 2 && i > 0 && i < sides - 1) index.push(start + 2, p, next);
      }
    }
  }
  for (let k = 0; !lotus && k < 35; k++) {
    if (k%6 === 0) yield;
    const a = random() * TAU;
    const size = 0.24 + random() ** 1.73 * 1.21;
    for (let i = 0; i < 6; i++) {
      const t = a + (random() - 0.5) * 0.23;
      const d = random() * 3.44 - 1.1;
      const x = center.x + (rim(t) + d * offset) * Math.cos(t);
      const z = center.z + (rim(t) + d * offset) * Math.sin(t);
      // Keep the bridge, walking paths and the mirror plinth clear.
      if (path(x, z)) continue;
      const s = i === 0 ? size : 0.1 + 0.57 * random() * size;
      boulder(x, d < -0.2 ? -0.06 : d < 0.6 ? 0.09 : 0.17, z, t + random() * 0.6, s * Math.sqrt(offset));
    }
  }
  // Arching blades held in clumps, with pale tips reflecting the early sky.
  const tufts = low ? 98 : 220;
  for (let i = 0; i < tufts; i++) {
    if (i%24 === 0) yield;
    const t = random() * TAU;
    const inset = random() < 0.22 ? -random() * 0.86 : 0.4 + random() * 2.97;
    const d = rim(t) + inset * offset;
    const x = center.x + d * Math.cos(t), z = center.z + d * Math.sin(t);
    if (path(x, z)) continue;
    const size = (0.68 + 0.61 * Math.cos(t * 11.0) ** 2) * (0.19 + 0.89 * random() ** 2);
    for (let k = 0; k < 14; k++) {
      const a = random() * TAU;
      const h = size * (0.41 + random() * 0.7);
      const run = size * (0.14 + random() * 0.43);
      const dx = run * Math.cos(a), dz = run * Math.sin(a);
      const w = (low ? 0.048 : 0.034) * (0.37 + size);
      const y = inset < 0 ? -0.085 : inset > 2.6 ? -0.17 : 0.12;
      const l = 0.035 + 0.2 * random();
      const p = add(x - w, y, z, 0.012, 0.017, 0.005);
      add(x + w, y, z, 0.027, 0.038, 0.009);
      add(x + dx * 0.37, y + h * 0.68, z + dz * 0.37, l * 0.47, l * 0.63, l * 0.14);
      add(x + dx * 0.37 + w, y + h * 0.68, z + dz * 0.37 + w, l * 0.8, l, l * 0.31);
      add(x + dx, y + h, z + dz, l * 1.47, l * 1.43, l * 0.56);
      index.push(p, p + 1, p + 2, p + 2, p + 1, p + 3);
      index.push(p + 2, p + 3, p + 4);
    }
  }
  // Fewer, larger exposed stones trailing into the grass on the near side.
  // Break the continuous line where the added earth meets the old lawn.
  if (!lotus) for (const a of [0.47, 0.86, 0.98, 1.11, 1.88, 2.61]) {
    const span = 0.64 + random() * 0.52;
    for (let i = 0; i < 9; i++) {
      const t = a + (random() - 0.5) * 0.19;
      const r = rim(t) + (2.2 + random() * 1.68) * offset;
      const x = center.x + r * Math.cos(t), z = center.z + r * Math.sin(t);
      if (path(x, z)) continue;
      boulder(x, -0.11, z, t + random(), (i === 0 ? 1.06 : 0.24 + random() * 0.54) * span);
    }
  }
  yield;
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(xyz.slice(0,3*count), 3));
  g.setAttribute("color", new BufferAttribute(rgb.slice(0,3*count), 3, true));
  g.setIndex(index.pack(count));
  yield* boundsSliced(g);
  const m = new MeshBasicMaterial({ name: lotus ? "sect.lotus.bank" : koi ? "sect.koi.bank" : "sect.pond.bank", vertexColors: true, side: DoubleSide });
  prepareBakedMaterial(m);
  const compile = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.customProgramCacheKey = () => key() + "|pond-bank";
  m.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.uniforms.tSilt = { value: getNoiseTexture() };
    shader.vertexShader = "varying vec3 vBank;\n" + shader.vertexShader.replace(
      "#include <project_vertex>", "#include <project_vertex>\n vBank = position;",
    );
    shader.fragmentShader = "varying vec3 vBank;\nuniform sampler2D tSilt;\n" + shader.fragmentShader.replace(
      "#include <opaque_fragment>", /* glsl */ `
      vec2 uvBank = vBank.xz + vBank.y * vec2( -0.75, 0.4 );
      float grains = texture2D( tSilt, uvBank * 2.11 ).r;
      float moss = texture2D( tSilt, uvBank * 0.14 ).r;
      outgoingLight *= mix( 0.76, 1.25, smoothstep( 0.21, 0.76, grains ) );
      outgoingLight *= mix( vec3( 0.74, 0.85, 0.47 ), vec3( 1.10, 1.03, 1.08 ), smoothstep( 0.23, 0.66, moss ) );
      #include <opaque_fragment>`,
    );
  };
  if (lotus) stitchLotusSoil(m,segments*rings.length);
  const bank = new Mesh(g, m);
  bank.name = m.name;
  return bank;
}

/** A flock of fluttering blossoms and a single larger cup landing in the ring.
 * The ripples and that cup use identical coordinates and timing. At contact
 * the petal stops tumbling and settles horizontally on the moving surface. */
function* blossomGust(tree: Mesh, time: IUniform<number>, level: number, low: boolean) {
  const random = seededRandom(179);
  const xyz: number[] = [], rgb: number[] = [], data: number[] = [], index: number[] = [];
  const pos = tree.geometry.getAttribute("position");
  const anchor = new Vector3();
  tree.updateWorldMatrix(true, false);
  const blooms = low ? 860 : 2040;
  const loose = low ? 14 : 31;
  for (let i = -blooms; i < loose; i++) {
    if (i%128 === 0) yield;
    anchor.fromBufferAttribute(pos, Math.floor(random() * pos.count)).applyMatrix4(tree.matrixWorld);
    if (i < 0 && anchor.y < 74) continue;
    const hero = i === 0;
    if (i >= 0 && anchor.y < 75) anchor.set(-93.9, 76.4, -216.5);
    if (hero) anchor.set(-94.4, 77.7, -215.6);
    const seed = random();
    const size = hero ? 0.168 : i < 0 ? (0.06 + 0.21 * random()) * (low ? 1.5 : 1.0) : 0.055 + random() * 0.056;
    const wings = i < 0 ? 5 : 7;
    const angle = random() * TAU, tilt = i < 0 ? random() * 2.6 : 0;
    const l = i < 0 ? 0.22 + random() * 0.67 : hero ? 1.75 : 1.07;
    const reach = i < 0 ? 0.81 * random() : 0;
    anchor.x += Math.cos(angle) * reach;
    anchor.z += Math.sin(angle) * reach;
    anchor.y += (random() - 0.5) * reach;
    const start = xyz.length / 3;
    for (let j = 0; j <= wings; j++) {
      const a = j * TAU / wings;
      const u = j === 0 ? 0 : Math.cos(a) * size;
      const v = j === 0 ? 0 : Math.sin(a) * size * 0.7;
      const dx = u * Math.cos(angle) + v * Math.sin(angle);
      const dz = -u * Math.sin(angle) + v * Math.cos(angle);
      xyz.push(anchor.x + dx, anchor.y + dz * Math.sin(tilt), anchor.z + dz * Math.cos(tilt));
      const b = j === 0 ? l * 0.36 : l;
      rgb.push(b, b * (0.27 + seed * 0.18), b * (0.26 + seed * 0.15));
      data.push(i < 0 ? -1 : hero ? 0 : seed + 0.01, dx, dz, seed);
      if (j > 0) index.push(start, start + j, start + 1 + (j % wings));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(xyz, 3));
  g.setAttribute("color", new Float32BufferAttribute(rgb, 3));
  g.setAttribute("gust", new Float32BufferAttribute(data, 4));
  g.setIndex(index);
  g.boundingSphere = new Sphere(new Vector3(-90, 75, -200), 35);
  const m = new MeshBasicMaterial({ name: "sect.pond.blossom", vertexColors: true, side: DoubleSide });
  prepareBakedMaterial(m);
  const compile = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.customProgramCacheKey = () => key() + "|pond-blossoms";
  m.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.uniforms.uGustTime = time;
    shader.uniforms.uPondY = { value: level };
    shader.vertexShader = /* glsl */ `
      uniform float uGustTime;
      uniform float uPondY;
      attribute vec4 gust;
      ${POND_EVENT}
    ` + shader.vertexShader.replace("#include <begin_vertex>", /* glsl */ `
      #include <begin_vertex>
      float age = pondAge( uGustTime );
      float wind = sectGust( position, uGustTime - 0.08 );
      if ( gust.x < 0.0 ) {
        float sway = sin( uGustTime * 2.5 + position.x * 0.55 + position.z * 0.8 );
        transformed.xz += vec2( -0.08, 0.41 ) * ( wind * ( 0.69 + sway * 0.32 ) + sway * 0.07 );
      } else {
        vec3 origin = position - vec3( gust.y, 0.0, gust.z );
        float loose = step( 0.001, gust.x );
        float phase = gust.w * 6.2831853;
        float flight = clamp( 1.0 + ( age - 0.83 * gust.x ) / ${BLOSSOM_DROP.contact}, 0.0, 1.0 );
        float fade = smoothstep( 0.01, 0.1, flight ) * ( 1.0 - smoothstep( mix( 3.6, -2.2, loose ), mix( 5.6, -0.28, loose ), age ) );
        float glide = sin( flight * 3.14159265 );
        vec2 landing = pondLanding( uGustTime ) + loose * vec2( 8.0 * sin( phase ), 6.0 * cos( phase ) );
        float motion = flight * ( 1.7 - 0.7 * flight );
        float flutter = age * 4.5 + phase;
        vec2 path = mix( origin.xz, landing, motion ) + glide * vec2( 1.25 * sin( flutter ) + 1.82 * cos( flutter * 0.45 ), 0.51 * cos( flutter ) );
        float y = mix( origin.y, uPondY + 0.019, flight ) + glide * ( 0.62 + 0.31 * sin( flutter * 1.71 ) );
        path += max( age, 0.0 ) * vec2( 0.065, -0.026 );
        float tilt = ( 0.9 + 0.68 * cos( flutter ) ) * ( 1.0 - smoothstep( -0.21, 0.0, age ) );
        vec3 shape = vec3( gust.y, sin( tilt ) * gust.z, cos( tilt ) * gust.z );
        transformed = vec3( path.x, y, path.y ) + fade * shape;
      }
    `);
  };
  const mesh = new Mesh(g, m);
  mesh.name = m.name;
  // The linked tree already picks. Detached petals do not intercept taps.
  mesh.raycast = () => {};
  return mesh;
}

export function* dressMirrorPondSteps(
  main: Object3D, pond: PondReflection, hotspots: ReadonlyMap<string, Mesh[]>, time: IUniform<number>, low: boolean,
) {
  for (const u of pond.uniforms) u.uWaterTime = time;
  const bank = yield* pondBankSteps(pond.level, low);
  registerShore(main, hotspots.get("mirror-pond"));
  main.add(bank);
  if (!low) scheduleBasin(main, pond, bank.material);
  const tree = hotspots.get("mirror-blossom")?.find((m) => m.geometry.getAttribute("position").count > 1000);
  if (tree) main.add(yield* blossomGust(tree, time, pond.level, low));
}

/** Synchronous preparation for isolated banks. Streamed areas drive the
 * generators from addGardenSliced, together with the planting. */
export function finishBank<T>(steps: Generator<void,T>) {
  for (;;) {
    const part = steps.next();
    if (part.done) return part.value;
  }
}

export function pondBank(level: number, low: boolean, koi = false) {
  return finishBank(pondBankSteps(level, low, koi));
}

export function dressMirrorPond(...args: Parameters<typeof dressMirrorPondSteps>) {
  finishBank(dressMirrorPondSteps(...args));
}
