/**
 * Joinery fitted to the existing Cycles bake. Units are metres, Y up. Each set
 * streams and disposes with its area as one indexed batch. No new texture,
 * material program, world search or per-frame work.
 */
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Sphere, type Object3D } from "three";
import { weatherStone } from "./bridges";
import { type DetailUniforms, prepareBakedMaterial } from "./materials";

type Tint = readonly [number, number, number];
const cut: Tint = [0.49, 0.43, 0.34];
const stone: Tint = [0.33, 0.295, 0.239];
const damp: Tint = [0.155, 0.147, 0.129];
const seam: Tint = [0.055, 0.047, 0.038];
const heartwood: Tint = [0.148, 0.054, 0.026];
const oxblood: Tint = [0.155, 0.028, 0.012];
const timber: Tint = [0.044, 0.016, 0.011];
const brass: Tint = [0.377, 0.185, 0.047];
const teal: Tint = [0.051, 0.104, 0.096];

class Workshop {
  pos: number[] = [];
  rgb: number[] = [];
  index: number[] = [];
  x = 0;
  y = 0;
  z = 0;
  c = 1;
  s = 0;

  // Local axes across the bay, upwards, and out from the wall.
  bay(x: number, y: number, z: number, yaw = 0) {
    this.x = x; this.y = y; this.z = z;
    this.c = Math.cos(yaw); this.s = Math.sin(yaw);
  }

  // Axis relative to the area's Blender origin. d is positive towards
  // the arriving visitor, the opposite sign to Blender's local Y.
  place(anchor: readonly [number, number, number, number], u: number, h: number, d: number, turn = 0) {
    const [x, y, z, yaw] = anchor;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    this.bay(x + u * c + d * s, y + h, z - u * s + d * c, yaw + turn);
  }

  vertex(u: number, h: number, d: number, tint: Tint, light: number) {
    this.pos.push(this.x + u * this.c + d * this.s, this.y + h, this.z - u * this.s + d * this.c);
    const gain = 65535 * light;
    this.rgb.push(Math.round(tint[0] * gain), Math.round(tint[1] * gain), Math.round(tint[2] * gain));
  }

  connect(n: number) {
    const row = this.pos.length / 3 - n * 2;
    for (let i = 0; i < n; i++) {
      const a = row + i, b = row + (i + 1) % n;
      this.index.push(a, a + n, b, b, a + n, b + n);
    }
  }

  // A course is a rectangular section through the moulding, ordered
  // bottom to top. Darken the recessed arrises and underside of the beam.
  course(u: number, h: number, d: number, halfW: number, halfD: number, tint: Tint, light: number) {
    this.vertex(u - halfW, h, d - halfD, tint, light * 0.85);
    this.vertex(u + halfW, h, d - halfD, tint, light * 0.74);
    this.vertex(u + halfW, h, d + halfD, tint, light * 0.93);
    this.vertex(u - halfW, h, d + halfD, tint, light * 1.08);
  }

  cap() {
    const a = this.pos.length / 3 - 4;
    this.index.push(a, a + 2, a + 1, a, a + 3, a + 2);
  }

  beam(x: number, y: number, z: number, w: number, h: number, d: number, tint: Tint, light: number) {
    const a = this.pos.length / 3;
    this.course(x, y - 0.5 * h, z, 0.5 * w, 0.5 * d, tint, light * 0.56);
    this.index.push(a, a + 1, a + 2, a, a + 2, a + 3);
    this.course(x, y + 0.5 * h, z, 0.5 * w, 0.5 * d, tint, light * 1.16);
    this.connect(4);
    this.cap();
  }

  // Splayed corbel below a crossing arm. Its chamfered end carries the
  // cantilever beyond the post line. The top beds into the soffit beam.
  bracket(x: number, y: number, d: number, size: number, light: number) {
    this.beam(x, y + 0.072 * size, d, 0.316 * size, 0.19 * size, 0.421 * size, timber, light);
    this.course(x, y + 0.14 * size, d, 0.156 * size, 0.196 * size, timber, light);
    this.course(x, y + 0.28 * size, d + 0.08 * size, 0.229 * size, 0.282 * size, heartwood, light);
    this.connect(4);
    this.course(x, y + 0.38 * size, d + 0.12 * size, 0.29 * size, 0.34 * size, teal, light);
    this.connect(4);
    this.cap();
    this.beam(x, y + 0.445 * size, d + 0.303 * size, 0.265 * size, 0.204 * size, 1.003 * size, oxblood, light);
    this.beam(x, y + 0.617 * size, d + 0.47 * size, 0.992 * size, 0.191 * size, 0.213 * size, teal, light);
    for (const sign of [-1, 1]) {
      this.beam(x + sign * 0.383 * size, y + 0.802 * size, d + 0.412 * size, 0.178 * size,
        0.214 * size, 0.885 * size, heartwood, light);
    }
    this.beam(x, y + 0.445 * size, d + 0.822 * size, 0.154 * size, 0.116 * size, 0.055 * size, brass, 0.8 * light);
  }

  // Projecting lip and individually jointed blocks on the exposed sides of
  // a xumizuo platform. Keep the stairs and upper paving completely clear.
  apron(x: number, d: number, width: number, h: number, light: number) {
    const blocks = Math.max(1, Math.round(width / 1.68));
    const pitch = width / blocks;
    this.beam(x, 0.049 * h, d + 0.061, width, 0.16 * h, 0.273, damp, light * 0.71);
    this.beam(x, 0.153 * h, d + 0.056, width, 0.056 * h, 0.296, stone, light);
    this.beam(x, 0.689 * h, d + 0.048, width, 0.061 * h, 0.256, damp, light * 0.8);
    for (let i = 0; i < blocks; i++) {
      const u = x + (i + 0.5) * pitch - width * 0.5;
      const tone = light * (0.97 + 0.09 * Math.cos(7.1 * u + 1.32 * d));
      this.beam(u, 0.468 * h, d + 0.017, pitch - 0.021, 0.477 * h, 0.179, stone, tone);
      this.beam(u, 0.837 * h, d + 0.053, pitch - 0.014, 0.186 * h, 0.211, cut, tone);
    }
  }

  finish(name: string, detail?: DetailUniforms | null) {
    const geometry = new BufferGeometry();
    geometry.setIndex(this.index);
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(this.pos), 3));
    geometry.setAttribute("color", new BufferAttribute(new Uint16Array(this.rgb), 3, true));
    geometry.computeBoundingBox();
    geometry.boundingSphere = geometry.boundingBox!.getBoundingSphere(new Sphere());
    const material = new MeshBasicMaterial({ name, vertexColors: true });
    prepareBakedMaterial(material);
    if (detail) weatherStone(material, detail);
    const mesh = new Mesh(geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.name = name;
    return mesh;
  }
}

// arch._p_drum_stone has its axis across the bay. The projecting half of
// each baogushi is visible in profile as the visitor passes the column.
function drum(w: Workshop, side: number, low: boolean) {
  const n = low ? 16 : 40;
  const moulding: [number, number, Tint, number, number][] = [
    [0.80, 0.116, stone, 0.65, 0],
    [0.78, 0.214, stone, 0.82, 0],
    [0.708, 0.238, cut, 1.0, 0],
    [0.67, 0.222, damp, 0.8, 0],
    [0.602, 0.214, damp, 0.68, 0],
    [0.545, 0.242, stone, 0.84, 0.097],
    [0.455, 0.292, cut, 0.92, 0.109],
    [0.29, 0.244, stone, 0.79, 0.045],
    [0.245, 0.224, damp, 0.63, 0],
    [0.215, 0.305, cut, 1.0, 0],
    [0.146, 0.351, stone, 1.0, 0],
  ];
  for (let i = 0; i < moulding.length; i++) {
    const [r, u, colour, light, lobes] = moulding[i];
    for (let j = 0; j < n; j++) {
      const theta = side * 2 * Math.PI * j / n;
      const lobe = lobes * (0.5 + 0.5 * Math.cos(8 * theta));
      const radius = r - lobe;
      const y = radius * Math.sin(theta);
      w.vertex(side * (u - 0.38 * lobe), 1.734 + y, 0.9881 + radius * Math.cos(theta), colour,
        light * (0.86 + y * 0.2 - 1.62 * lobe - side * 0.12));
    }
    if (i) w.connect(n);
  }
  const hub = w.pos.length / 3;
  w.vertex(0.387 * side, 1.734, 0.9881, cut, 0.85);
  for (let i = 0; i < n; i++) w.index.push(hub - n + i, hub, hub - n + (i + 1) % n);
}

function gate(w: Workshop, low: boolean) {
  const outer = 14.898, inner = outer * 0.45;
  const middle = inner + (outer - inner) / 1.82;
  // The blocks go 30 cm into the plaza. Stop the coping just below the
  // lacquer, leaving the bronze collar's original seating line intact.
  const courses: [number, number, Tint, number][] = [
    [-0.085, 1.157, damp, 0.31], [0.058, 1.157, damp, 0.52],
    [0.159, 1.148, stone, 0.8], [0.202, 1.108, cut, 1.06],
    [0.228, 1.012, stone, 0.85], [0.285, 0.975, damp, 0.66],
    [0.372, 0.975, stone, 0.88], [0.412, 0.936, cut, 1.02],
    [0.44, 0.886, stone, 0.81],
    [1.63, 0.88, damp, 0.54], [1.704, 0.961, stone, 0.66],
    [1.763, 0.971, stone, 0.88], [1.805, 0.942, damp, 0.48],
    [1.835, 0.946, seam, 0.78], [1.927, 1.048, stone, 0.77],
    [2.023, 1.048, cut, 0.96], [2.07, 0.977, cut, 1.08],
    [2.077, 0.854, stone, 0.61],
  ];
  for (const sign of [-1, 1]) for (const radius of [inner, middle, outer]) {
    const x = sign * radius;
    w.bay(x, 40, 12);
    for (let i = 0; i < courses.length; i++) {
      const [y, half, colour, light] = courses[i];
      w.course(0, y, 0, half, half, colour, light);
      if (i && i !== 9) w.connect(4);
    }
    // Turn down the inner edge behind the gilded bead.
    w.course(0, 2.007, 0, 0.794, 0.794, seam, 0.66);
    w.connect(4);
    for (const direction of [0, Math.PI]) {
      w.bay(x, 40, 12, direction);
      for (const side of [-1, 1]) {
        drum(w, side, low);
        w.beam(side * 0.76, 1.053, 0.919, 0.097, 1.236, 0.136, stone, 0.9);
        w.beam(side * 0.484, 0.514, 0.918, 0.498, 0.106, 0.137, stone, 0.85);
        w.beam(side * 0.484, 1.553, 0.918, 0.498, 0.106, 0.137, stone, 0.75);
      }
      w.beam(0, 0.058, 1.702, 0.69, 0.235, 1.351, damp, 0.83);
      w.beam(0, 0.211, 1.695, 0.62, 0.094, 1.27, stone, 0.94);
      w.beam(0, 0.665, 1.495, 0.533, 0.094, 1.59, stone, 0.85);
    }
  }

  // Octagonal foot, drip edge and copper reflector of each visible shi deng.
  // Match the 3.2 m lamps to props._build_stone_lantern's 2.44 m profile.
  // The openings and light sources are in the original chamber.
  const lamp: [number, number, Tint, number][][] = [
    [[0.478, -0.009, seam, 0.43], [0.463, 0.038, damp, 0.63], [0.444, 0.067, stone, 0.89],
      [0.429, 0.101, stone, 0.94], [0.373, 0.112, cut, 0.93]],
    [[0.292, 1.267, teal, 0.57], [0.343, 1.301, brass, 0.85], [0.329, 1.327, brass, 1.24],
      [0.264, 1.338, damp, 1.12]],
    [[0.267, 1.823, [0.62, 0.292, 0.092], 1.22], [0.329, 1.866, brass, 0.66],
      [0.327, 1.901, teal, 0.59]],
  ];
  const scale = 3.2 / 2.44;
  for (const side of [-1, 1]) for (let i = -3; i < 6; i++) {
    if (i < 0) w.bay(side * 8, 40, [20, -2, -14][i + 3]);
    else w.bay(side * 8.5, 40 - 4.32 * (i + 1), 52.38 + i * 7.48);
    for (const ring of lamp) for (let j = 0; j < ring.length; j++) {
      const [ap, h, tint, light] = ring[j], r = ap * scale / Math.cos(Math.PI / 8);
      for (let k = 0; k < 8; k++) {
        const a = Math.PI * (2 * k + 1) / 8;
        w.vertex(r * Math.cos(a), h * scale, r * Math.sin(a), tint, light * (1 - 0.21 * Math.cos(a)));
      }
      if (j) w.connect(8);
    }
  }
}

// arch.pagoda in the library's local frame. The ground floor has an
// additional 0.6 m above its door, then levels repeat at 5.5 m intervals.
const heads = [3.24, 2.69, 2.74, 2.80, 2.85, 2.91, 2.84];
function library(w: Workshop, low: boolean) {
  const yaw = Math.atan2(-275, 140);
  const cx = 125 - 8 * Math.sin(yaw), cz = -765 - 8 * Math.cos(yaw);
  for (let k = 0; k < 7; k++) {
    const r = 7 * (1 - 0.065 * k), ap = r * Math.cos(Math.PI / 8);
    const post = 0.028 * r + 0.17, run = 2 * r * Math.sin(Math.PI / 8);
    const arch = heads[k], floor = 166.75 + k * 5.5 + (k ? 0.6 : 0);
    const lit = k % 2 === 1;
    for (let i = 0; i < 8; i++) {
      const door = i === 0, angle = yaw + i * Math.PI / 4;
      w.bay(cx, floor, cz, angle);
      const half = (run - 2 * post) * (door ? 0.31 : 0.28);
      const sill = door ? 0 : (arch - 0.15) * 0.22;
      const h = (arch - 0.15) * (door ? 0.82 : 0.62);
      const top = sill + h;
      const outer = ap + post * 0.85;
      const light = 0.83 - Math.sin(angle) * 0.31;
      // A deep stepped reveal. The head projects over the jamb and a
      // second, narrow timber catches a strip of warm light from the room.
      w.beam(0, top + 0.089, outer, 2 * half + 0.56, 0.189, 0.287, timber, light);
      w.beam(0, top + 0.19, outer + 0.027, 2 * half + 0.706, 0.081, 0.372, heartwood, light);
      w.beam(0, sill + 0.025, outer, 2 * half + 0.515, 0.144, 0.294, heartwood, light);
      for (const side of [-1, 1]) {
        w.beam(side * (half + 0.072), sill + h * 0.5, outer, 0.165, h, 0.177, heartwood, light);
        w.beam(side * (half - 0.031), sill + h * 0.5, ap + 0.118, 0.075, h, 0.295, timber, light);
      }
      // Floors 2, 4 and 6 were exported with their leaves removed. Keep
      // the open centre of each bay and the bookcases behind the mullions.
      if (lit) {
        const bars = low ? 4 : 6;
        for (let j = 1; j < bars; j++) {
          w.beam(half * (2 * j / bars - 1), sill + h * 0.5, ap,
            j === bars / 2 ? 0.109 : 0.056, h, 0.118, timber, 1.46);
        }
        for (const part of [0.24, 0.74, 0.87]) {
          w.beam(0, sill + h * part, ap + 0.012, 2 * half, 0.058, 0.135, heartwood, 0.84);
        }
      }
      // The band below the eaves is a stack of interlocking arms. The
      // green crosspieces carry the roof out beyond the line of the posts.
      const length = run + 0.335;
      w.beam(0, arch + 0.22, ap + 0.41, length, 0.257, 0.356, timber, light);
      w.beam(0, arch + 0.403, ap + 0.58, length + 0.12, 0.109, 0.343, teal, light * 0.68);
      const arms = k < 3 ? 4 : 3;
      for (let j = 0; j < arms; j++) {
        const u = ((j + 0.5) / arms - 0.5) * (length + 0.3);
        w.beam(u, arch + 0.49, ap + 0.626, 0.222, 0.247, 0.952, heartwood, light);
        w.beam(u, arch + 0.708, ap + 0.914, 0.724, 0.194, 0.235, teal, light * 0.87);
        w.beam(u, arch + 0.895, ap + 0.77, 0.197, 0.187, 1.043, heartwood, light);
      }
      if (!k) continue;
      // Balcony fascias, copper drip rail and exposed joist ends.
      const edge = ap + 1.1, lengthDeck = edge * 2 * Math.tan(Math.PI / 8);
      w.beam(0, -0.19, edge, lengthDeck, 0.415, 0.147, oxblood, light);
      w.beam(0, -0.382, edge, lengthDeck + 0.08, 0.094, 0.234, timber, light);
      w.beam(0, -0.02, edge, lengthDeck + 0.1, 0.058, 0.281, brass, light * 0.77);
      for (let j = 0; j < arms; j++) {
        const u = ((j + 0.5) / arms - 0.5) * lengthDeck;
        w.beam(u, -0.279, edge, 0.18, 0.332, 0.432, heartwood, 1.1 * light);
      }
    }
  }
}

function mission(w: Workshop) {
  const anchor = [-150, 140, -625, Math.atan2(115, 140)] as const;
  w.place(anchor, 0, 0, 30);
  // Carried above the seven work tablets. Keep the name plaque clear in
  // the middle. Mortises align with the spaces between the hanging cords.
  for (const side of [-1, 1]) {
    w.beam(7.61 * side, 7.261, 0.528, 11.32, 0.152, 0.205, timber, 0.93);
    w.beam(7.61 * side, 7.375, 0.563, 11.32, 0.067, 0.247, teal, 1.03);
    w.beam(7.61 * side, 7.796, 0.659, 11.32, 0.169, 0.516, timber, 1.1);
    for (let i = 0; i < 7; i++) w.bracket(side * (2.563 + i * 1.647), 7.366, 0.559, 1.07, 0.98);
    w.apron(side * 12.54, 2.01, 2.877, 1, 0.96);
    w.beam(side * 12.5, 1.09, 0, 1.405, 0.201, 1.405, damp, 1.05);
    w.beam(side * 12.5, 1.213, 0, 1.271, 0.095, 1.271, stone, 1.1);
    w.beam(side * 12.5, 1.301, 0, 1.113, 0.089, 1.113, cut, 0.83);
  }
  w.beam(0, 8.265, 1.283, 26.14, 0.258, 0.357, teal, 0.81);
  w.beam(0, 8.375, 1.381, 26.36, 0.094, 0.298, heartwood, 1.03);

  // The wide shallow steps are single 21 m prisms in the bake. Fit cut
  // blocks with staggered head joints and a cool shadow beneath each nose.
  for (let i = 0; i < 6; i++) {
    const height = 1 - i / 6, d = 2 + 0.33 * (i + 1);
    for (let j = 0; j < 8; j++) {
      const l = Math.max(-10.5, -10.5 + (j - (i % 2) / 2) * 3);
      const r = Math.min(10.5, -10.5 + (j + 1 - (i % 2) / 2) * 3);
      if (r <= l) continue;
      const x = 0.5 * (l + r);
      const tone = 0.9 + 0.07 * Math.sin(12.6 * i + 4 * x);
      w.beam(x, height - 0.112, d, r - l - 0.026, 0.101, 0.045, stone, tone * 0.71);
      w.beam(x, height - 0.034, d, r - l - 0.021, 0.066, 0.081, cut, tone * 1.13);
    }
  }
}

function steles(w: Workshop) {
  const anchor = [5, 185, -905, Math.atan2(120, 140)] as const;
  const bases: [number, Tint, number][] = [
    [-0.038, seam, 0.6], [0.022, damp, 0.53], [0.043, stone, 0.71], [0.062, cut, 0.84],
  ];
  // Original bixi slabs are just 7 cm tall per four metres of inscription.
  // A low battered shoe shows their thickness against the light court.
  for (let row = 0; row < 6; row++) {
    const master = row === 5;
    const scale = master ? 2 : (5 + 0.5 * row) / 4;
    const width = scale * (master ? 1.3 : 1);
    const depth = scale * (master ? 1.1 : 1);
    for (const x of master ? [0] : [-19, -12, 12, 19]) {
      w.place(anchor, x, master ? 2.1 : 0.5, master ? -22.4 : 27 - row * 8, -Math.sign(x) * Math.PI / 6);
      for (let i = 0; i < bases.length; i++) {
        const [h, tint, light] = bases[i], taper = 0.107 - 0.022 * i;
        w.course(0, h * scale, 0, width * (1.05 + taper), depth * (1.75 + taper), tint, light);
        if (i) w.connect(4);
      }
      // Return the bevel into the original dark stone without covering it.
      w.course(0, 0.039 * scale, 0, 1.022 * width, 1.718 * depth, damp, 0.77);
      w.connect(4);
    }
  }
  for (let i = 0; i < 4; i++) {
    w.place(anchor, 0, 2.1, -22, i * Math.PI / 2);
    const d = 6.5 * Math.SQRT1_2;
    for (let j = -3; j <= 3; j++) w.bracket(j * d / 3, 8.624, d + 0.315, 1.24, 0.8);
    w.beam(0, 9.688, d + 1.25, d * 2 + 2.53, 0.256, 0.283, timber, 0.94);
  }
}

function forge(w: Workshop) {
  const anchor = [115, 95, -335, Math.atan2(-210, 150)] as const;
  const ap = 8.5 * Math.cos(Math.PI / 8), half = 8.5 * Math.sin(Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    w.place(anchor, 0, 0, 9, i * Math.PI / 4);
    if (i % 4) w.apron(0, ap, 2 * half + 0.05, 1.2, 1.04);
    else for (const side of [-1, 1]) w.apron(side * (half + 2.01) * 0.5, ap, half - 2, 1.2, 0.96);
  }
  // Three stone sockets set into the hearth, based on _ding_round's hoof
  // radius. Dark iron rims face the heat, the outer granite stays cool.
  for (let i = 0; i < 3; i++) {
    const turn = Math.PI / 2 + i * 2 * Math.PI / 3;
    w.place(anchor, 2.16 * Math.cos(turn), 1.2, 9 - 2.16 * Math.sin(turn), turn);
    const seat: [number, number, Tint, number][] = [
      [1.084, -0.037, seam, 0.77], [1.031, 0.045, damp, 0.65], [0.95, 0.089, stone, 0.83],
      [0.859, 0.116, damp, 0.82], [0.735, 0.115, seam, 0.88], [0.69, 0.174, brass, 0.77],
      [0.645, 0.185, brass, 1.04], [0.579, 0.148, seam, 0.72],
    ];
    for (let j = 0; j < seat.length; j++) {
      const [r, h, tint, light] = seat[j];
      for (let v = 0; v < 20; v++) {
        const a = v * Math.PI / 10;
        w.vertex(r * Math.cos(a), h, r * Math.sin(a), tint, light);
      }
      if (j) w.connect(20);
    }
  }
  w.place(anchor, 0, 0, -24);
  for (let i = -9; i <= 9; i++) w.bracket(1.78 * i, 7.687, 9.171, 1.56, 1.16);
  w.beam(0, 9.057, 10.357, 34.00, 0.23, 0.49, timber, 1.07);
  for (const side of [-1, 1]) w.apron(side * 11.532, 10.848, 13.547, 1.5, 1);
}

export function addArchitecturalDetail(root: Object3D, area: string, detail?: DetailUniforms | null) {
  const workshop = new Workshop();
  switch (area) {
    case "gate": gate(workshop, !detail); break;
    case "library": library(workshop, !detail); break;
    case "mission": mission(workshop); break;
    case "forge": forge(workshop); break;
    case "steles": steles(workshop); break;
    default: return;
  }
  root.add(workshop.finish(`sect.joinery.${area}`, area === "library" ? null : detail));
}
