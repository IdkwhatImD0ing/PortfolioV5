import { BufferAttribute, BufferGeometry, Matrix4 } from "three";

// arch.paifang's six tapering columns, in world metres.
const radius = .018 * 34 + .05;
const halfSpan = 17 - radius - .06 * 24;
const centre = halfSpan * .45;
const shoulder = centre + (halfSpan - centre) / 1.82;
const shafts = [-halfSpan, -shoulder, -centre, centre, shoulder, halfSpan];

export function gateCollarMatrices(upper: boolean) {
  return shafts.map(x => {
    const beam = 24 * (Math.abs(x) === centre ? .48 : .37);
    return new Matrix4().makeTranslation(x, 40 + (upper ? beam : 0), 12);
  });
}

// Linear reflectance and the material tag used by the joinery shader.
// Each row describes the start of a strip in the turned section, ending
// at the radius/height in the next row. Do not blend across inlay seams.
type Finish = readonly [number, number, number, number];
const gilt: Finish = [224, 127, 29, 1], copper: Finish = [98, 32, 9, 1];
const enamel: Finish = [7, 36, 39, 6], dark: Finish = [7, 6, 4, 0];
type Ring = [height: number, radius: number, finish: Finish, ao: number, rise?: number, swell?: number];
const foot: Ring[] = [
  [2.021, .608, dark, .55], [2.052, .788, copper, .72],
  [2.097, .832, gilt, 1.03], [2.161, .819, copper, .83],
  [2.215, .739, enamel, .85], [2.34, .724, gilt, .89],
  [2.383, .766, copper, .92], [2.448, .756, dark, .68],
  [2.475, .705, enamel, .83], [2.581, .713, copper, .79, .226, .023],
  [2.621, .762, gilt, 1.04, .226, .027], [2.686, .702, enamel, .83, .226, .009],
  [3.035, .692, copper, .79], [3.103, .752, gilt, 1.04],
  [3.165, .619, dark, .65],
];
const neck: Ring[] = [
  [-.55, .586, dark, .6], [-.536, .676, copper, .91],
  [-.496, .708, gilt, 1.05], [-.447, .671, enamel, .85],
  [-.35, .682, copper, .74, .096, .014], [-.321, .706, gilt, 1.08, .096, .023],
  [-.279, .671, enamel, .88, .096, .014], [-.115, .681, copper, .78],
  [-.079, .736, gilt, 1.02], [-.036, .731, copper, .89], [0, .599, dark, .62],
];

// Six angular samples per petal, with the true surface normal across
// the flanks of the scallops. The two layers of a gold edge rise and
// taper together. 72 * 24 * 2 * 6 = 20,736 triangles for all 12 collars.
export function getGateCollarGeometry(upper: boolean) {
  const rings = upper ? neck : foot;
  const steps = 72, count = (rings.length - 1) * (steps + 1) * 2;
  const pos = new Float32Array(count * 3), nrm = new Float32Array(count * 3);
  const colour = new Uint8Array(count * 3), bay = new Float32Array(count * 4);
  const ix = new Uint16Array((rings.length - 1) * steps * 6);
  let p = 0, idx = 0;
  for (let j = 0; j + 1 < rings.length; j++) {
    const [y, radius, finish, ao, a = 0, b = 0] = rings[j];
    const [endY, endR, , , c = 0, d = 0] = rings[j + 1];
    for (let i = 0; i <= steps; i++) {
      const theta = i * Math.PI * 2 / steps;
      const x = Math.sin(theta), z = Math.cos(theta);
      const petal = .5 + .5 * Math.cos(12 * theta), derivative = -6 * Math.sin(12 * theta);
      const height = endY - y + (c-a) * petal, taper = endR - radius + (d-b) * petal;
      for (let k = 0; k < 2; k++, p++) {
        const r = radius + b*petal + k*taper;
        const h = y + a*petal + k*height;
        const bend = derivative * ((k ? c : a)*taper - (k ? d : b)*height) / r;
        const inv = 1 / Math.sqrt(height*height + taper*taper + bend*bend);
        pos.set([x*r, h, z*r], p*3);
        nrm.set([(x*height+z*bend)*inv, -taper*inv, (z*height-x*bend)*inv], p*3);
        colour[p*3] = finish[0]; colour[p*3+1] = finish[1]; colour[p*3+2] = finish[2];
        const contact = finish === enamel ? .78 + .22 * (k ? 1-petal : petal) : 1;
        bay.set([12*i/steps, k, finish[3], ao*contact], p*4);
      }
      if (i) {
        ix[idx++] = p-4; ix[idx++] = p-2; ix[idx++] = p-1;
        ix[idx++] = p-4; ix[idx++] = p-1; ix[idx++] = p-3;
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("normal", new BufferAttribute(nrm, 3));
  g.setAttribute("color", new BufferAttribute(colour, 3, true));
  g.setAttribute("bay", new BufferAttribute(bay, 4));
  g.setIndex(new BufferAttribute(ix, 1));
  return g;
}
