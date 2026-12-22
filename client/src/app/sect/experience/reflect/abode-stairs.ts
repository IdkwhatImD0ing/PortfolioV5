import { seededRandom } from "@/lib/sect/travel";
import { granite, marble, mortar, slate, type AbodeFrame, type Finish } from "./abode-frame";

const axis = -22.895;
const walls = [
  [9.22, 15.20, 6.28, 3.26],
  [15.20, 17.18, 3.24, 3.24],
  [17.18, 23.15, 3.28, .26],
];

/** A quoin or a face stone. Clip the upper edge against the exact rake
 * of the stair. Return the bed joints into the wall under each bevel. */
function block(
  m: AbodeFrame, material: Finish, side: number, z: number, end: number,
  bottom: number, left: number, right: number, width: number, level: number,
) {
  const first = m.count;
  const chamfer = Math.min(.029, (end-z)*.22, (Math.min(left,right)-bottom)*.32);
  const ring = (depth: number, trim: number, gain: number) => {
    const x = axis + side*depth;
    const rise = (right-left)*trim/(end-z);
    m.point(x,bottom+trim,z+trim,material,level*gain*.78);
    m.point(x,bottom+trim,end-trim,material,level*gain*.74);
    m.point(x,right-trim-rise,end-trim,material,level*gain);
    m.point(x,left-trim+rise,z+trim,material,level*gain*1.04);
  };
  ring(1.76,0,.48);
  ring(width-chamfer,0,.83);
  ring(width,chamfer,1.03);
  m.join(first,first+4,4);
  m.join(first+4,first+8,4);
  m.cap(first+8,4);
}

/** Two 18-riser flights, separated by the two-metre landing. The old
 * steps still define the stair and the rail sockets. Mount the facing
 * in front of their unbroken triangular side plates. */
export function* steps(m: AbodeFrame, low: boolean) {
  const random = seededRandom(1513);
  for (const side of [-1,1]) {
    for (const [index,[z0,z1,h0,h1]] of walls.entries()) {
      const slope = (h1-h0)/(z1-z0);
      const y = (z: number) => h0 + (z-z0)*slope;
      const x = axis + side*1.737;
      block(m,mortar,side,z0,z1,-.21,h0-.095,h1-.095,1.829,.97);
      // Alternate the leading half-bond. The lowest course is broader
      // and darkened by moisture rising from the lawn.
      let foot = -.16;
      for (let j = 0; foot < h0-.16; ++j) {
        const height = j === 0 ? .69 : .413 + random()*.073;
        const stop = slope ? Math.min(z1,z0+(foot+.187-h0)/slope) : z1;
        let z = z0;
        while (z < stop-.032) {
          let end = z + (z===z0 && j%2 ? .55 : 1.12) + .63*random();
          if (end > stop-.43) end = stop;
          const size = height-.021;
          const a = Math.min(foot+size,y(z)-.128), b = Math.min(foot+size,y(end)-.128);
          const width = 1.881 + .061*random() + (j===0 ? .069 : 0);
          const type = j > 0 && random()>.13 ? granite : slate;
          if (Math.min(a,b)>foot+.03) block(m,type,side,z+.013,end-.013,foot,a,b,width,.79+.48*random());
          z=end;
        }
        foot+=height;
        yield;
      }
      // Bullnose cap split into manageable slabs. A recessed drip below
      // the lip casts a continuous shadow around the landing.
      const n = index === 1 ? 2 : 5;
      for (let j = 0; j < n; ++j) {
        const span = (z1-z0)/n;
        const z = z0+(j+.5)*span;
        m.box(slate,x,y(z)-.204,z,.539,.073,span-.009,.011,slope);
        m.box(marble,x,y(z)-.092,z,.603,.186,span-.012,.033,slope);
      }
    }
    // Piers below the corner posts and a splayed foot at the bottom.
    for (const [z,height,width] of [[9.51,5.76,.72],[15.24,2.81,.55],[17.13,2.81,.53],[22.71,.28,.65]]) {
      const x = axis + side*1.824;
      m.box(slate,x,.19,z,.75,.61,width+.29,.057);
      m.box(granite,x,.51,z,.694,.159,width+.21,.034);
      if (height<1) continue;
      const count = Math.ceil((height-.59)/.74);
      const up = (height-.59)/count;
      for (let k=0; k<count; ++k) {
        m.box(granite,x,.59+(k+.5)*up,z,.47,up-.014,width,.038);
      }
      m.box(slate,x,height+.048,z,.548,.095,width+.09,.016);
      m.box(marble,x,height+.172,z,.713,.163,width+.17,.043);
    }
    if (!low) {
      for (const [z,y] of [[11.16,2.94],[13.86,1.74],[18.26,1.44],[20.61,.74]]) {
        const x = axis + side*1.957;
        m.box(slate,x,y,z,.109,.31,.417,.03);
        m.box(mortar,x+side*.059,y,z,.014,.143,.227,0,0,0,.19);
        m.box(granite,x+side*.046,y-.159,z,.241,.064,.492,.016);
      }
    }
    yield;
  }
  for (const [start,height] of [[9.257,6.0],[17.197,3.0]]) {
    for (let i = 0; i < 18; ++i) {
      const z = start+(i+.5)*.33;
      const y = height-i/6;
      const cut = (i%2 ? .45 : -.45) + random()*.36;
      for (const [left,right] of [[-1.32,cut],[cut,1.32]]) {
        m.box(marble,axis+(left+right)*.5,y-.062,z,right-left-.007,.174,.347,.019,0,0,.94);
      }
      if (i%5===0) yield;
    }
  }
  for (let i=0; i<4; ++i) m.box(granite,axis,2.95,15.45+i*.5,2.64,.146,.497,.019);
}
