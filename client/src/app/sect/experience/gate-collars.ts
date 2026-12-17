import { BufferGeometry, Float32BufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, Uint8BufferAttribute } from "three";
import { prepareBakedMaterial } from "./materials";

// gate.py's 34 × 24 m five-bay paifang. Mirror the spacing in arch.py's
// paifang() and fit the two collars to _p_column's tapered 16-sided shaft.
const radius = 0.018 * 34 + 0.05;
const halfSpan = 17 - radius - 0.06 * 24;
const centre = halfSpan * 0.45;
const shoulder = centre + (halfSpan - centre) / 1.82;
const shafts = [-halfSpan, -shoulder, -centre, centre, shoulder, halfSpan];
const segments = 48;

// Linear vertex colour under the shared metal shader. The dark recesses hold
// the patina and contact shadow between successive rolled edges.
type Tint = readonly [number, number, number];
const gilt: Tint = [209, 117, 32];
const copper: Tint = [118, 47, 13];
const jade: Tint = [11, 35, 32];
const dark: Tint = [7, 5, 3];
type Ring = [height: number, radius: number, colour: Tint, scallop?: number];

// Lower lotus moulding, with twelve pointed petals above the stone drums.
// The outer and inner rows of each rim move together to keep its bevel.
const foot: Ring[] = [
  [2.035, 0.616, dark], [2.04, 0.801, dark], [2.09, 0.829, copper],
  [2.15, 0.829, gilt], [2.21, 0.763, gilt], [2.24, 0.734, dark],
  [2.33, 0.713, jade], [2.39, 0.736, copper], [2.415, 0.756, gilt],
  [2.45, 0.742, gilt], [2.48, 0.707, dark], [2.60, 0.703, jade],
  [2.67, 0.716, jade, 0.10], [2.69, 0.736, copper, 0.17],
  [2.74, 0.747, gilt, 0.19], [2.78, 0.704, gilt, 0.19],
  [2.81, 0.686, dark, 0.19], [2.87, 0.684, jade, 0.16],
  [3.06, 0.686, jade], [3.08, 0.715, copper], [3.12, 0.721, gilt],
  [3.155, 0.694, gilt], [3.19, 0.621, dark],
];

// Below the first beam on each shaft, a finer double band with a flared lip.
const neck: Ring[] = [
  [-0.54, 0.589, dark], [-0.52, 0.681, copper], [-0.47, 0.692, gilt],
  [-0.45, 0.671, gilt], [-0.42, 0.661, dark], [-0.33, 0.666, jade],
  [-0.30, 0.686, copper, 0.07], [-0.26, 0.693, gilt, 0.07],
  [-0.23, 0.672, jade, 0.07], [-0.13, 0.679, jade],
  [-0.10, 0.728, copper], [-0.055, 0.747, gilt], [-0.03, 0.703, gilt],
  [0, 0.601, dark],
];

function cast(rings: Ring[], material: MeshBasicMaterial, upper: boolean) {
  const position: number[] = [], colour: number[] = [], index: number[] = [];
  for (const [y, r, tint, scallop = 0] of rings) {
    const start = position.length / 3;
    for (let i = 0; i < segments; i++) {
      const theta = i * (2 * Math.PI / segments);
      const x = Math.sin(theta), z = Math.cos(theta);
      const petal = (1 + Math.cos(12 * theta)) * 0.5;
      const raised = r + scallop * petal * 0.16;
      position.push(x * raised, y + scallop * petal, z * raised);
      const light = (0.39 + 0.61 * Math.max(0, -x * 0.95 + z * 0.31)) * (1 - scallop * (1 - petal));
      colour.push(Math.round(tint[0] * light), Math.round(tint[1] * light), Math.round(tint[2] * light));
      if (start) {
        const u = start + i, v = start + (i + 1) % segments;
        index.push(u - segments, v - segments, u, v - segments, v, u);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new Uint8BufferAttribute(colour, 3, true));
  geometry.setIndex(index);
  const mesh = new InstancedMesh(geometry, material, shafts.length);
  mesh.name = upper ? "gate.collar.neck" : "gate.collar.foot";
  const matrix = new Matrix4();
  shafts.forEach((x, i) => {
    const beam = 24 * (Math.abs(x) === centre ? 0.48 : 0.37);
    mesh.setMatrixAt(i, matrix.makeTranslation(x, 40 + (upper ? beam : 0), 12));
  });
  // disposeObjects owns the chunk's geometries. Each collar also owns its instance buffer.
  geometry.addEventListener("dispose", () => mesh.dispose());
  return mesh;
}

export function gateCollars() {
  const material = new MeshBasicMaterial({ name: "gate.bronze", vertexColors: true });
  material.userData.sectSurface = "metal";
  prepareBakedMaterial(material);
  return [cast(foot, material, false), cast(neck, material, true)];
}
