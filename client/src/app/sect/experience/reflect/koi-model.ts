import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial } from "three";
import { seededRandom } from "@/lib/sect/travel";

type Radiance = readonly [number, number, number];

/** The area reflected between the shore rocks and the plume is often
 * only 120 x 40 texels. Keep the moving water itself, but represent the
 * rock profile, pavilion soffit, columns and shore in one small mesh.
 * The frame here is that of the pour, with y relative to the pool. */
export function poolBackdrop() {
  const positions: number[] = [], rgb: number[] = [], indices: number[] = [];
  const random = seededRandom(372);
  const stone: Radiance = [.018,.025,.034], moss: Radiance = [.017,.029,.023];
  const post: Radiance = [.116,.019,.013], underside: Radiance = [.018,.012,.011];
  const dark: Radiance = [.006,.008,.011], lamp: Radiance = [1.41,.46,.13];
  function put(a: number, h: number, o: number, tint: Radiance, gain: number) {
    positions.push(214.082+.75939988*a-.65062418*o,249.82+h,-1346.046+.65062418*a+.75939988*o);
    rgb.push(tint[0]*gain,tint[1]*gain,tint[2]*gain);
    return positions.length/3 - 1;
  }
  function strip(i: number, width: number) {
    indices.push(i-width-1,i-width,i,i-width-1,i,i-1);
  }

  // Sight lines through the glassy intervals meet the cliff behind the
  // falling streams. The right shoulder runs out almost to the pool rim.
  const wall = [[-29,1.9],[-17,1.3],[-9,1.2],[-5.2,2.1],[-3.1,.18],[3.1,.13],[6,2.7],[9,4.1],[19,7.9]];
  for (let k=0; k<6; ++k) {
    for (let i=0; i<wall.length; ++i) {
      const [a,o] = wall[i];
      const h = [-1,3,7,13,22,48][k];
      const l = put(a,h,o+.64*random(),stone,.46+.67*random());
      if (i && k) strip(l,wall.length);
    }
  }
  // The buried bank and occasional taller rocks above it.
  const steps = 94;
  for (let i=0; i<=steps; ++i) {
    const t = (i%steps)*Math.PI*2/steps;
    const r = 6.35 + .26*Math.sin(t*2.1+.2) + .23*Math.sin(t*7.1-1.3);
    const rock = .14+.57*Math.pow(.5+.5*Math.sin(15*t+1.1),3.);
    for (let j=0; j<3; ++j) {
      const d = r + [-.49,.21,1.26][j];
      const h = j===0 ? -.23 : j===1 ? rock : .46;
      const q = put(.04+Math.cos(t)*d,h,8.95+Math.sin(t)*d,j===2 ? moss : stone,.33+.62*j);
      if (i && j) strip(q,3);
    }
  }

  function block(a: number, y: number, o: number, w: number, dy: number, d: number, color: Radiance) {
    const start = positions.length/3;
    for (let ring=0; ring<=1; ++ring) {
      for (let i=0; i<4; ++i) {
        const x = i===1 || i===2 ? 1 : -1;
        const z = i>1 ? 1 : -1;
        put(a+x*w,y+dy*ring,o+z*d,color,1.+.31*x+.12*z);
        if (!ring) continue;
        const j = (i+1)%4;
        indices.push(start+i,start+j,start+j+4,start+i,start+j+4,start+i+4);
      }
      const base = start+4*ring;
      indices.push(base,base+1,base+2,base,base+2,base+3);
    }
  }
  block(-15.21,5.81,5.43,9.3,.69,4.07,underside);
  block(-10.68,9.79,5.39,5.27,.74,4.27,dark);
  for (const a of [-12.43,-8.94]) {
    for (const o of [3.46,7.43]) block(a,-.26,o,.21,6.24,.21,post);
  }
  for (const a of [-14.7,-6.7]) {
    block(a,6.49,8.84,.16,3.52,.16,post);
    block(a,9.28,9.11,.21,.42,.21,lamp);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position",new BufferAttribute(new Float32Array(positions),3));
  geometry.setAttribute("color",new BufferAttribute(new Float32Array(rgb),3));
  geometry.setIndex(indices);
  const material = new MeshBasicMaterial({ vertexColors:true, side:DoubleSide, fog:false, toneMapped:false });
  const mesh = new Mesh(geometry,material);
  mesh.name = "sect.koi.backdrop";
  mesh.matrixAutoUpdate = mesh.frustumCulled = false;
  return mesh;
}
