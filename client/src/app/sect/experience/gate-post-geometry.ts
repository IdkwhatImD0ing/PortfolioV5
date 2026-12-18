/**
 * The six painted skins follow _p_column in arch.py. Starting behind the foot
 * mount keeps the base stone untouched. This mesh goes to Cycles as well as
 * WebGL. Each post unwraps into one strip with its only join at the rear.
 */
import { BufferAttribute, BufferGeometry } from "three";

const edge = 17 - .662 - 1.44;
const inner = edge * .45;
const middle = inner + (edge - inner)/1.82;
export const GATE_POSTS = [
  [-edge, 13.08], [-middle, 15.72], [-inner, 20.52],
  [inner, 20.52], [middle, 15.72], [edge, 13.08],
] as const;
export const FOOT_Y = 42.58;
const tau = 2*Math.PI;

export function gatePostGeometry() {
  const sectors = 96, rings = 18;
  const vertexCount = (sectors+1)*(rings+1)*GATE_POSTS.length;
  const position = new Float32Array(3*vertexCount);
  const uv = new Float32Array(2*vertexCount);
  const normal = new Float32Array(3*vertexCount);
  const index = new Uint16Array(6*sectors*rings*GATE_POSTS.length);
  let v = 0, t = 0;
  GATE_POSTS.forEach(([axis, height], j) => {
    for (let row=0;row<=rings;row++) {
      const y = (40+height) * (1-row/rings) + FOOT_Y * (row/rings);
      const h = (y-40.401) / (height-.401);
      // 7 mm above the corners of the old 16-sided timber core. The
      // extra relief is smaller than the lips on the cap and base rings.
      const radius = .662*(1-.07*h+.015*Math.sin(Math.PI*h))+.007;
      const slope = .662*(.07-.015*Math.PI*Math.cos(Math.PI*h))/(height-.401);
      const inv = 1/Math.sqrt(1+slope*slope);
      for (let i=0;i<=sectors;i++,v++) {
        const a = ((i%sectors)/sectors-.25)*tau;
        const c=Math.cos(a),s=Math.sin(a);
        position.set([axis+c*radius, y, 12+s*radius], 3*v);
        normal.set([c*inv, slope*inv, s*inv], 3*v);
        uv.set([(j+i/sectors)/GATE_POSTS.length, row/rings], 2*v);
        if (i<sectors && row<rings) {
          const k = v+sectors+1;
          index.set([v,v+1,k,k,v+1,k+1], t);
          t+=6;
        }
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(position,3));
  g.setAttribute("normal", new BufferAttribute(normal,3));
  g.setAttribute("uv", new BufferAttribute(uv,2));
  g.setIndex(new BufferAttribute(index,1));
  return g;
}
