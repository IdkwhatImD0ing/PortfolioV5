import { seededRandom } from "@/lib/sect/travel";
import { gardenFin, gardenSpray } from "./abode-rockery";
import { plum, type Root } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";
import { trainedPine } from "./lawn-pines";

// Horizontal sections through the rock, 1.9 metres under the lawn.
// Follow the fluting of the old buttresses to meet the cliff in the
// hollows. Angles from +Z, increasing towards +X. Leave the stair
// landing in the opening between the two banks.
const west = [
  [-119,54],[-110,58.5],[-101,54],[-93,57.5],[-87,57],[-81,58.5],
  [-74,60],[-67,65.5],[-61,65],[-55.55,57.5],
];
const east = [
  [-43.4,53.5],[-40,63.5],[-35,67],[-30,65.5],[-25,59],[-20,56.5],
  [-15,61],[-10,61.5],[-5,55],[0,60.5],[5,57.5],[10,54],[15,54.5],
  [20,54.5],[25,63],[30,65.5],[35,61],[40,59.5],[45,59],[50,61.5],
  [55,57],[60,59.5],[65,64.5],[72,61.5],
];
const rad = Math.PI/180;
const bind = (x: number) => Math.min(1,Math.max(0,x));
const turf: Tint = [.156,.151,.037];
const grass: Tint = [.175,.167,.044];
const brush: Tint = [.124,.132,.049];
const lime: Tint = [.348,.292,.199];
const seam: Tint = [.223,.195,.127];
const ochre: Tint = [.334,.271,.151];
const silver: Tint = [.411,.361,.278];

const point = (t: number, r: number, h: number) => ({
  x:185+Math.sin(rad*t)*r, y:250+h, z:-1335+Math.cos(rad*t)*r,
});

function section(bank: number[][], t: number) {
  let i = 1;
  while (i<bank.length-1 && t>bank[i][0]) i++;
  const [a,r] = bank[i-1], [b,s] = bank[i];
  const end = Math.min(t-bank[0][0],bank[bank.length-1][0]-t);
  const fade = bind(end*(bank===west && t> -64 ? .8 : .29));
  const wave = Math.sin(t*.279)*Math.sin(t*.141+.527);
  const notch = Math.cos(t*1.33-.74)*Math.sin(t*.721);
  const lift = .64+.83*wave+.31*notch+.52*Math.sin(t*.424+1.2);
  const reach = r+(s-r)*(t-a)/(b-a);
  const depth = reach+.37+1.13*notch+.51*Math.sin(t*1.94);
  // The tallest three caps of the old stone stand proud of the
  // shoulder. The grass climbs each cap before turning underneath.
  const crest = 3.8*bind(1-((t+68)/8.2)**2) + .87*bind(1-((t+58.8)/4.2)**2)
    + 3.69*bind(1-((t+35.4)/11.6)**2)
    + 3.13*bind(1-((t-26.1)/9.8)**2)+1.19*bind(1-((t-48.3)/9.8)**2);
  // The east cornice has a second lip above the measured section.
  // Rise through the turf and wrap the exposed nose of that ledge.
  const cornice = bind(1-((t-27.7)/4.7)**2);
  return {
    outer: 53.3+Math.max(.26,depth-54.72)*fade+1.94*bind(1-((t-27.4)/5.6)**2),
    hill: .13+Math.max(0,lift)*fade,
    wave, notch, fade, crest: crest*fade+2.05*cornice,
  };
}

// One continuous fold from the orchard floor through both cut edges,
// out to the top of the cliff and back inside its vertical faces.
// The inner rail is at R48.5 and the old turf ends abruptly at R49.3.
function* bankMesh(stone: GardenMesh, low: boolean, bank: number[][]) {
  const begin = bank[0][0], end = bank[bank.length-1][0];
  const cols = Math.ceil((end-begin)/(low ? 2.17 : 1.27));
  const random = seededRandom(bank===west ? 914 : 314);
  const layers = low ? [0,2,3,4,5,6,7,9,11,13] : [0,1,2,3,4,5,6,7,8,9,10,11,12,13];
  const land: { t:number; edge:Root[] }[] = [];
  for (let i=0; i<=cols; ++i) {
    const j = i===0 || i===cols ? 0 : .42*(random()-.5);
    const t = begin+(end-begin)*(i+j)/cols;
    const { outer:o, hill:h, wave:w, notch:n, fade, crest } = section(bank,t);
    const part = o-51.6;
    const u = Math.sin(t*rad), v = Math.cos(t*rad);
    const grassTone = w>.32 ? grass : n<-.25 ? brush : turf;
    const rock = w>.51 ? silver : w<-.42 ? ochre : lime;
    const face = .88+.22*n-.16*Math.abs(w);
    // Radius, height above datum, radial and up components of normal,
    // albedo, local exposure, influence of the crag and moss layers.
    const rows: [number,number,number,number,Tint,number,number][] = [
      [47.05,-.71,-.21,1,turf,.59,.21],
      [48.39,-.21-.03*n,-.31,1,brush,.69,.21],
      [49.01,-.054+.043*n,-.14,1,grassTone,.81,.14],
      [50.24,.11+.13*h,-.33,1,grassTone,.95,.23],
      [51.6,h+.17*crest,-.29,1,turf,.96,.26],
      [51.6+part*.4,.8*h+.21*w+.74*crest,-.31,1,grassTone,.95,.32],
      [51.6+part*.82,.36*h+.37*n+crest,.41,1,turf,.91,.31],
      [o,-.79+.57*n+.71*crest,.92,.66,ochre,.94,.36],
      [o-.12,-1.96+.52*w+.37*crest,1,.16,rock,face,.33],
      [o-.41+.51*n,-3.9+1.16*w,1,.07,rock,face,.33],
      [o-1.64,-4.76+.93*w,1,-.41,seam,.68*face,.31],
      [o-2.13+n,-6.32+.91*n,1,-.15,rock,face,.33],
      [o-3.32+1.41*w,-11+1.8*n,1,.11,rock,face,.29],
      [50,-21.2+2.7*w,1,-.57,seam,.51,.46],
    ];
    const first = stone.count;
    const edge: Root[] = [];
    for (const k of layers) {
      const [r,y,nr,ny,tint,light,mix] = rows[k];
      const cut = bind((k-2)*.17);
      const lean = cut*(.64*n+.57*w+.63*(random()-.5));
      const p = point(t,r+cut*.57*(random()-.5),y-(1-fade)*(1+cut*4)+cut*(random()-.5)*.5);
      const side = (.13+.21*cut)*(random()-.5);
      p.x += v*lean;
      p.z -= u*lean;
      stone.vertex(p.x,p.y,p.z,tint,light*(.81+.37*random()),
        u*nr+v*side,ny,v*nr-u*side,mix);
      if (k>=3 && k<=7) edge.push(p);
    }
    land.push({ t,edge });
    if (i) for (let k=1; k<layers.length; ++k) {
      const b = first+k, a = b-layers.length;
      stone.index.push(a-1,a,b-1,b-1,a,b);
    }
    if (i%6===3) yield;
  }
  // The shelf recedes by as much as ten metres over three degrees at
  // the stair. Seat plants in their actual triangles in each tier.
  return (angle: number, row: number) => {
    const t = Math.max(begin+3.24,Math.min(end-3.24,angle));
    let i = 1;
    while (i<cols && land[i].t<t) i++;
    const left = land[i-1], right = land[i];
    const k = Math.floor(row);
    const x = (t-left.t)/(right.t-left.t), y = row-k;
    const a = x+y<=1 ? left.edge[k] : right.edge[k+1];
    const b = right.edge[k], c = left.edge[k+1];
    const u = x+y<=1 ? x : 1-y, v = x+y<=1 ? y : 1-x;
    return {
      x:a.x+(b.x-a.x)*u+(c.x-a.x)*v,
      y:a.y+(b.y-a.y)*u+(c.y-a.y)*v,
      z:a.z+(b.z-a.z)*u+(c.z-a.z)*v,
    };
  };
}

// Accents as the road rises into view. A few short heads stay clear
// of the rail. Taller ribs grow out of the ravines below the turf.
const ribs = [
  [-112,3.21,1.81,2.26,.44],[-104,2.34,2.17,1.61,.25],
  [-96,4.31,2.6,2.86,-.33],[-88,2.87,1.69,1.34,.36],
  [-82,3.27,2.28,2.12,-.23],[-78,1.62,2.28,4.14,-.43],
  [-70,3.31,2.42,2.61,.3],[-66,3.14,2.28,1.43,-.61],
  [-60,2.24,1.81,3.68,-.14],
  [-39.4,2.43,2.24,2.18,.23],[-36,3.54,3.26,1.46,.31],
  [-31,4.29,2.73,3.17,-.39],[-27,2.16,2.31,1.56,.34],
  [-19,3.62,2.69,2.23,-.31],[-14,1.66,1.89,3.64,-.27],
  [-10,3.52,3.14,1.91,.38],[-3,2.62,1.93,1.57,.26],
  [3,3.27,2.81,2.31,-.34],[11,2.78,1.87,1.61,.43],
  [18,2.47,1.83,2.27,-.21],[24,3.18,2.42,1.77,.21],
  [31,3.81,2.68,3.83,.27],[35,2.73,2.27,2.42,-.14],
  [39,2.14,1.68,1.37,.38],[47,4.68,2.54,2.11,-.32],
  [55,2.21,2.17,3.46,.41],[59,3.84,2.61,1.88,.29],
  [66,3.47,2.38,2.12,-.46],
];

export function* abodeVerge(stone: GardenMesh, leaves: GardenMesh, low: boolean) {
  const left = yield* bankMesh(stone,low,west);
  const right = yield* bankMesh(stone,low,east);
  for (const [i,[t,length,breadth,up,lean]] of ribs.entries()) {
    const bank = t<-50 ? west : east;
    const { outer, hill, crest } = section(bank,t);
    const p = point(t,Math.max(52.21,outer-2.38),-.91+.55*hill+.71*crest);
    const yaw = -t*rad;
    gardenFin(stone,low,451+719*i,p,length,breadth,up+.49,yaw+lean*.63,lean,
      4.2+up,3.72+.55*breadth);
    yield;
    const random = seededRandom(331+21*i);
    const seat = t<-50 ? left : right;
    const count = 3+(i%3);
    for (let j=0; j<count; ++j) {
      const lip = j===1 || j===3;
      const offset = (.61*length+.64+.91*random())*(j===1 ? 1 : -1);
      const a = lip ? t+offset : t-2.21+4.42*random();
      const q = seat(a,lip ? 2.81+.64*random() : .39+1.33*random());
      q.y -= .085;
      const k = (.89+random()*.88)*(i%3===0 ? 1.61 : 1.28);
      const flower = j===0 && i%6===1 ? plum : undefined;
      gardenSpray(leaves,low,3214+84*i+j,q,k,k*(.63+random()*.67),yaw+1.48,
        lip ? 2.32+4.6*random() : .39,flower);
      if (lip && i%4!==0) {
        const overhang = seat(a+.94,3.74);
        gardenSpray(leaves,low,7583+84*i+j,overhang,k*1.16,k*.79,yaw+1.77,5.49);
      }
      if (j===0 && i%3!==1) gardenFin(stone,low,73*i+841,q,.98,.73,.81,yaw,.13,1.61);
    }
    yield;
  }
  // Ferns spilling over three places where the lip meets a ravine.
  for (const [i,t] of [-64.9,-61.8,-40.2,-27.6,-13.8,22.5,25.2,31.7].entries()) {
    const seat = t<-50 ? left : right;
    const p = seat(t,3.31);
    gardenSpray(leaves,low,3031+i*271,p,1.74,1.71,1.57-t*rad,3.91);
    yield;
  }
  for (const [t,h,reach,turn,seed] of [[-72.4,9.87,4.16,-.42,729],[42.7,8.34,4.8,.19,419]]) {
    const p = (t<0 ? left : right)(t,1.39);
    yield* trainedPine(stone,leaves,low,p.x,p.y-.14,p.z,h,reach,Math.PI*.5-t*rad+turn,seed);
  }
}
