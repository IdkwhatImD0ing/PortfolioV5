import { seededRandom } from "@/lib/sect/travel";
import { centre, shoulder, step, yaw } from "../scripture-plan";
import { azalea, crown, ginkgo, jade, tuft, willow } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";
import { limestone } from "./garden-stone";
import { trainedPine } from "./lawn-pines";

const c = Math.cos(yaw), s = Math.sin(yaw);
const point = (x: number, z: number, y = 164.923) => ({
  x:centre.x+c*x+s*z, y, z:centre.z-s*x+c*z,
});

const moss: Tint = [.119,.116,.092];
const ash: Tint = [.298,.273,.225];
const edge: Tint = [.491,.457,.376];
const evergreen: Tint = [.046,.093,.044];
const blossom: Tint = [.671,.316,.249];

// On the packed library island the octagons end 55 cm above the
// lawn. Use the apothem of the lip and leave one whole side open
// where the flight of stairs projects another 1.32 m into the path.
const courts = [
  { x:-24.5,z:-2.5,r:3.54,door:0,walk:[-19.693,-12.96] },
  { x:22.5,z:18,r:3.725,door:4,walk:[4.01,17.509] },
];

function curb(
  m: GardenMesh, low: boolean, x: number, z: number, angle: number,
  a: number, b: number, octagon: number, light: number,
) {
  const dx = Math.cos(angle), dz = Math.sin(angle);
  const top = octagon ? 165.517 : 165.177;
  const start = m.count;
  function course(t: number, inset: number) {
    const side = Math.sign(t);
    function v(out: number, y: number, col: Tint, gain: number, ny: number, damp: number) {
      const u = out-inset;
      // Mitre the joints on the splayed faces of each landing.
      const along = t*(octagon ? 1+u/octagon : 1);
      const p = point(x+dx*u-dz*along,z+dz*u+dx*along,y);
      const nx = dx-dz*side*inset*26, nz = dz+dx*side*inset*26;
      m.vertex(p.x,p.y,p.z,col,light*gain,c*nx+s*nz,ny,c*nz-s*nx,damp);
    }
    v(.109,164.766,moss,.33,-.4,.96);
    if (!low) {
      v(.107,top-.167,moss,.96,.32,.83);
      v(.085,top-.142,ash,.54,.02,.72);
      v(.081,top-.105,ash,.65,-.44,.60);
    }
    v(.134,top-.069,ash,.91,-.15,.50);
    v(.133,top-.021,edge,.95,.21,.42);
    v(.112,top,edge,1.01,3.41,.36);
    v(-.016,top,edge,.76,7.11,.51);
  }
  course(a+.004,.023);
  const n = m.count-start;
  if (!low) {
    course(a+.023,0);
    course(b-.023,0);
  }
  course(b-.004,.023);
  // The paving closes the back and the lawn closes the underside.
  for (let i=start; i<m.count-n; i+=n) for (let j=i; j<i+n-1; ++j) {
    m.index.push(j,j+1,j+n,j+n,j+1,j+n+1);
  }
}

// Stone, clipped evergreen and spreading azalea. Leave the lawns
// between groups exposed. The open patches frame the little stairs
// and keep the standing lamps readable on the walk beside the pond.
const beds = [
  [-27.31,-7.38,1.34],[-24.96,-8.56,1.12],[-21.14,-7.12,.90],
  [-18.27,-5.72,1.14],[-15.81,-6.32,1.39],[-14.23,-5.11,.63],
  [-28.31,1.35,1.09],[-25.42,2.08,.88],[-22.68,2.38,1.12],
  [-20.89,1.26,.91],[-18.73,.58,.72],[-15.32,1.64,1.29],[-14.74,3.58,.83],
  [26.4,13.76,1.34],[22.35,12.75,1.08],[19.67,13.68,.87],
  [17.42,14.88,.96],[14.32,13.54,1.56],[12.42,12.74,1.29],
  [10.46,14.71,1.07],[7.3,14.69,.76],[5.14,14.56,.71],
  [26.61,22.41,1.47],[23,22.79,.83],[20.78,22.74,.76],
  [18.81,21.93,1.22],[17.17,20.74,.69],[13.46,21.64,1.22],
  [11.18,22.67,1.41],[8.31,21.06,.84],[14.62,25.1,.76],
];

export function* readingCourts(stone: GardenMesh, leaves: GardenMesh, low: boolean) {
  const form = seededRandom(5841), leaf = seededRandom(3541);
  for (const { x,z,r,door,walk:[from,to] } of courts) {
    for (let k=0; k<8; ++k) {
      if (k===door) continue;
      const a = k*step, span = shoulder*r;
      for (let j=-1; j<1; j++) {
        curb(stone,low,x+r*Math.cos(a),z+r*Math.sin(a),a,j*span,(j+1)*span,r,.79+.23*form());
      }
    }
    yield;
    for (const hand of [-1,1]) {
      const n = Math.ceil((to-from)/1.38);
      for (let j=0; j<n; ++j) {
        curb(stone,low,(from+to)*.5,z+hand*1.5,hand*Math.PI*.5,
          (j/n-.5)*(to-from),((j+1)/n-.5)*(to-from),0,.85+.28*form());
      }
      yield;
      for (let j=0; j<n*(low ? 2:4); ++j) {
        const u = from+.39+form()*(to-from-.78), v = z+hand*(1.71+.53*form()**2);
        const p = point(u,v);
        tuft(leaves,p,.26+.31*form(),low ? 5:9,j%4 ? willow:ginkgo,leaf,j%4!==0);
        if (j%4===1) limestone(stone,{
          ...p, yaw:.21*form()-yaw, long:.25, short:.13, top:.24,
        },p.y,low,form,.91);
        if (j%12===11) yield;
      }
    }
  }
  for (const [i,[x,z,size]] of beds.entries()) {
    const form = seededRandom(14413+i*277);
    const chip = seededRandom(9171+i*331);
    const p = point(x,z);
    const seam = .34+form()*1.53;
    const pillar = i===4 || i===17 || i===27;
    const top = size*(pillar ? 1.24:.32+.41*form());
    limestone(stone,{
      ...p,yaw:seam-yaw,long:.61*size,short:.376*size,top,
    },p.y,low || (!pillar && size<1.22),chip,.98);
    for (let j=0; j<(low ? 2:4); ++j) {
      const a = 2.39996*j+seam, d = (.61+.47*form())*size;
      const q = point(x+d*Math.cos(a),z+d*Math.sin(a));
      const radius = size*(.39+.32*form());
      const bloom = j===1 && i%3!==2;
      crown(leaves,q,radius,radius*(.85+.35*form()),j%2 ? jade:evergreen,low || j>=3,leaf,
        bloom ? i%4 ? azalea:blossom : undefined,j%3===0);
      if (j===0 || (!low && j===3)) limestone(stone,{
        ...q,yaw:seam-yaw+.44,long:.362*size,short:.211*size,top:.24*size,
      },q.y,true,chip,.94);
    }
    yield;
  }
  for (const [x,z,h,lean,a,id] of [[-17.12,-8.15,5.3,2.31,2.99,522],[13.38,11.23,5.88,2.51,.51,371]]) {
    const p = point(x,z);
    yield* trainedPine(stone,leaves,low,p.x,p.y,p.z,h,lean,a-yaw,id);
  }
}
