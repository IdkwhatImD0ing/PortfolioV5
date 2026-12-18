import { seededRandom } from "@/lib/sect/travel";
import { crown, jade, sprig, willow, type Random, type Root } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";
import { limestone } from "./garden-stone";
import { trainedPine } from "./lawn-pines";

const radians = Math.PI/180;
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const mix = (a: number, b: number, t: number) => a+(b-a)*t;
const fracture = (t: number) => 4*Math.abs(t-Math.floor(t)-.5)-1;

// Under the Moon-Gazing Summit the original hill is roughly conical
// but swells at each of the two saddles. Radii measured horizontally
// from the pavilion at 10 m intervals, starting at elevation 250 m.
// Angles run around the hill from the south, not the camera.
const stations = [
  [-72,83,64,57,52,48,46,44,41], [-48,93,74,65,54,48,46,43,40],
  [-26,85,72,61,53,48,45,43,40], [-8,86,70,60,53,48,45,43,40],
  [8,92,81,68,54,48,45,43,40], [18,92,84,71,54,48,45,43,40],
  [29,87,75,64,54,48,45,43,40], [48,88,74,62,55,49,46,43,40],
  [63,98,79,68,59,52,47,43,40], [78,94,78,68,59,51,47,43,40],
  [98,87,77,59,51,48,45,43,40], [128,92,83,66,52,48,45,43,40],
];
// The long, freestanding pillar across the valley carries a much
// smaller pavilion. Its exposed face is a little over 180 m tall.
const east = [
  [-156,54,37,35,32,29,27,25,22,18,14], [-141,41,32,29,27,26,24,22,18,15,13],
  [-111,38,29,26,24,22,20,18,16,14,12], [-81,35,26,24,23,21,20,17,13,10,9],
  [-51,31,29,27,24,22,19,15,13,10,9], [-36,37,29,27,25,23,19,16,13,11,10],
  [-21,38,35,32,29,26,22,17,14,11,10], [-6,39,36,32,28,26,24,20,16,13,12],
  [9,42,39,37,32,29,26,23,20,16,14], [24,43,40,38,36,35,32,24,21,18,16],
  [39,43,41,39,37,31,27,25,22,19,18], [69,45,43,40,37,34,30,27,23,20,19],
  [89,46,44,42,41,39,33,28,24,21,20],
];
const slate: Tint[] = [
  [.176,.171,.172], [.194,.182,.17], [.143,.149,.153],
  [.162,.164,.156], [.196,.191,.177], [.129,.136,.148],
];

function section(a: number, y: number, distant: boolean) {
  const rows = distant ? east : stations;
  let j = 1;
  while (j<rows.length-1 && rows[j][0]<a) ++j;
  const t = distant ? (y-240)*.05 : (y-250)*.1;
  const i = Math.max(0,Math.min(distant ? 8 : 6,Math.floor(t)));
  const u = rows[j-1], v = rows[j];
  const k = clamp((a-u[0])/(v[0]-u[0]));
  return mix(mix(u[i+1],v[i+1],k),mix(u[i+2],v[i+2],k),t-i);
}

interface Column {
  left: number;
  right: number;
  bottom: number;
  top: number;
  depth: number;
  lean: number;
  seed: number;
}

interface Crack extends Root {
  theta: number;
  reach: number;
}

// Long ribs of the hill survive the erosion of the horizontal seams.
// Run bedding planes across several ribs. The top and bottom weather
// back into the old ledges and the forest respectively.
function* joints(distant: boolean) {
  const rim = distant
    ? [-159,-147,-129,-111,-104,-89,-83,-71,-56,-44,-38,-22,-11,4,14,29,39,57,64,75,91]
    : [-59,-51,-45,-39,-34,-31,-23,-18,-11,-7,-5,2,8,11,15,21,28,32,36,42,
    47,50,56,59,67,74,79,88,92,102,111,116,124];
  const beds = distant
    ? [228,242,254,269,279,293,307,321,336,345,365,374,382,398,404,414]
    : [247,253,263,270,277,283,287,294,297,303,309,313,317];
  const random = seededRandom(distant ? 1798 : 3764);
  for (let j=1; j<rim.length; ++j) {
    const depth = distant ? 2.95+4.1*random() : 1.96+3.93*random(), lean = random()-.42;
    let bottom = beds[0];
    for (let i=1; i<beds.length; ++i) {
      if (i<beds.length-1 && beds[i]-bottom<16 && random()<.47) continue;
      const top = beds[i]-1.1+2.2*random();
      const b: Column = {
        left:rim[j-1], right:rim[j], bottom, top, lean,
        depth:depth*(.65+.56*random()), seed:137*i+537*j,
      };
      yield b;
      bottom = top;
    }
  }
}

function block(mesh: GardenMesh, b: Column, low: boolean, growth: Crack[], distant: boolean) {
  const { left, right, bottom, top, depth, lean } = b;
  const random = seededRandom(b.seed);
  const count = low ? 5 : 7;
  const rows = (low ? 4 : 6)+Math.floor((top-bottom)/(distant ? 7 : low ? 6 : 4));
  const stone = slate[Math.floor(random()*slate.length)];
  const value = .86+.31*random();
  const slant = random()-.52;
  const weather = .37*random();
  const lip = 1.03+random()*.48;
  for (let i=0; i<rows; ++i) {
    const v = i===0 ? 0 : i===rows-1 ? 1 : .049+.902*(i-1)/(rows-3);
    for (let j=0; j<count; ++j) {
      const u = j===0 ? 0 : j===count-1 ? 1 : .07+.86*(j-1)/(count-3);
      const corner = Math.abs(2*u-1)*Math.abs(2*v-1);
      const edge = i===0 || j===0 || i===rows-1 || j===count-1;
      const q = mix(left,right,u)+.24*(random()-.5)+.86*(u-.5)+.51*slant*(v-.5);
      const h = mix(bottom,top,v)+.29*(random()-.5)+.51*(v-.5)+1.88*lean*(u-.5);
      const joint = h+1.02*fracture(.051*q+.017*h)+1.43*fracture(.029*q-.013*h)+.29*fracture(.22*q-.033*h);
      // Keep fractured peaks underneath the paving, even where
      // two seams align at the last step and lift the front arris.
      // The taller pillar has several folded beds crossing the same
      // succession of joints. Shear all neighbouring columns together
      // before chipping individual corners. Intermittent bridges of
      // intact rock interrupt the long vertical cuts in its close flank.
      const eastFace = distant ? clamp((h-230)/31)*clamp((413-h)/32) : 0;
      const y = distant
        ? joint+eastFace*(3.27*fracture(.016*q-.003*h)+1.06*fracture(.066*q+.011*h))
        : Math.min(joint,319.11);
      const shear = distant
        ? eastFace*(4.2*fracture(.017*h+.003*q)+1.24*fracture(.044*h-.019*q)+.53*fracture(.103*h+.019*q))
        : 0;
      const a = q+1.03*fracture(.041*h-.019*q)+.38*fracture(.065*h+.083*q)+.13*(h-282)+shear;
      const intact = distant
        ? clamp(.61+.76*fracture(.018*q-.031*h)+.41*fracture(.087*q+.024*h))
        : 0;
      const rim = edge ? .39+.31*intact : corner>.57 ? .77 : 1;
      const theta = a*radians;
      const rise = distant
        ? clamp((y-232)*.061)*clamp((413-y)*.12)
        : clamp((y-248)*.081)*clamp((320-y)*.15);
      const ridge = 1.48*fracture(.033*a+.004*y)+.92*fracture(.084*a+.013*y);
      const lift = depth*(1+.46*slant*(u-.5)+.47*lean*(v-.5));
      const chip = .45*(random()-.5)+.28*fracture(.26*a-.15*y);
      const rock = distant ? .95*fracture(.14*q+.029*h)+1.36*fracture(.063*q-.036*h) : 0;
      const swell = lift*(edge ? .08+.65*intact : lip-.26*corner)+ridge+chip+rock;
      const cut = edge ? 1.28*rise*(1.-intact) : 0;
      // The final flight crosses the rim close to 48 degrees. Keep
      // ledges below the underside of the bridge and the circular rail.
      const stair = distant || y<298 || a<41 || a>55 ? 120 : 41.62+(318-y)*.849;
      const far = distant ? 1.68 : 0;
      const cap = distant ? 120 : 39.11+(320-y)*1.85;
      const radius = Math.min(stair,cap,section(a,y,distant)+mix(-2.46,swell+far-cut,rise));
      const x = Math.sin(theta), z = Math.cos(theta);
      const push = slant*(1.58*u-.87);
      const sky = clamp((.69+.32*v+.12*ridge)*rim);
      const light = value*(.79+.28*random())*(.69+.31*sky);
      const wx = x*radius+(distant ? 195 : 0), wz = z*radius-(distant ? 1649 : 1500);
      const k = mesh.vertex(wx,y,wz,stone,light,
        x+z*push, .17+.42*v, z-x*push,sky,weather);
      if (i && j) {
        const above = k-count;
        if ((i+j)%2) mesh.index.push(above-1,above,k-1,k-1,above,k);
        else mesh.index.push(above-1,above,k,above-1,k,k-1);
      }
      // Root a tuft in the actual top arris. Keep the path, lamps and
      // gateway clear even when the camera looks steeply down the flank.
      const exposed = distant
        ? y>271 && y<393 && a<43 && (b.seed%13===0 || (a>-73 && y<352 && b.seed%4===2))
        : y<305 && y>257 && Math.abs(a-51)>10 && b.seed%5<2;
      if (exposed && i===rows-2 && j===(count>>1) && swell>1.8) {
        growth.push({ x:wx-x*.14, y:y-.41, z:wz-z*.14,
          theta:Math.PI*.5-theta, reach:Math.min(3.4,.43*(right-left)) });
      }
    }
  }
}

function copse(leaves: GardenMesh, p: Crack, low: boolean, random: Random) {
  const size = p.reach*(.51+.46*random());
  const shade: Tint = [.108,.169,.076];
  for (let i=0; i<3; ++i) {
    const r = size*(1-.24*i), a = p.theta+(i%2 ? 1.44 : -1.44);
    const seat = { x:p.x+Math.cos(a)*.61*i, y:p.y-.14*i, z:p.z+Math.sin(a)*.61*i };
    const tint = [jade,willow,shade][i];
    crown(leaves,seat,r,r*(.87+.36*random()),tint,low,random,undefined,i===2);
    for (let j=0; j<3; ++j) {
      sprig(leaves,seat,p.theta-1+2*random(),r*.81,-r*(.71+random()),14,tint,.79,.48,random);
    }
  }
}

export function* carveSummit(
  stone: GardenMesh, roots: GardenMesh, leaves: GardenMesh, low: boolean,
) {
  const sprout: Crack[] = [];
  const random = seededRandom(7719);
  for (const distant of [false, true]) {
    for (const face of joints(distant)) {
      block(stone,face,low,sprout,distant);
      yield;
    }
  }
  for (const [i,p] of sprout.entries()) {
    if (p.reach>1.86 && i%6===1) {
      yield* trainedPine(roots,leaves,low,p.x,p.y,p.z,5.2+random()*4.88,2.1+random()*1.87,p.theta+.39,718+i);
    }
    copse(leaves,p,low,random);
    yield;
  }
}

/** Surveyed flat shelves outside the round platform. Shape their long
 * edges with thinner, split slabs and occasional low, wind-swept growth.
 * The masonry, rail, statue and their pick geometry stay untouched. */
export function* summitCornice(stone: GardenMesh, leaves: GardenMesh, low: boolean) {
  const form = seededRandom(6721), leaf = seededRandom(842);
  // Azimuth, radius, shelf elevation, half-width, rise, planted.
  const shelves = [
    [-31,43.7,319.14,1.69,.95,1], [-18,44.22,319.17,1.91,.84,0],
    [-16,45.02,319.88,1.28,.92,1], [-12,42.1,319.31,1.54,.81,1],
    [-5,44.49,319.21,1.46,.73,0], [-1.6,42.47,319.42,.93,.59,1],
    [.69,42.77,319.31,1.07,.48,0], [2.6,43.11,319.23,1.13,.84,1],
    [4.44,45.62,319.59,1.28,.63,0], [4.97,48.38,319.76,.91,.67,1],
    [6.62,48.41,319.69,1.34,.52,0], [8.34,48.24,319.66,.91,.48,0],
    [9.6,46.07,319.45,1.4,.87,1], [11.77,45.89,319.32,1.64,.54,0],
    [13.02,42.15,319.36,1.53,.95,1], [14.61,44.43,319.22,1.19,.53,0],
    [16.35,45.87,319.01,1.31,.97,1], [17.63,42.01,319.1,1.51,.74,0],
    [21.96,44.07,319.88,1.36,.51,0], [24.17,46.81,319.44,1.77,1.03,1],
    [26.05,43.51,319.13,1.03,.68,0], [27.86,45.88,319.13,1.49,.89,1],
  ];
  for (const [turn,r,y,span,rise,planted] of shelves) {
    const a = turn*radians, c = Math.cos(a), s = Math.sin(a);
    for (let i=0; i<(low ? 3 : 5); ++i) {
      const dx = i===0 ? 0 : span*(form()-.5)*1.89;
      const dz = i===0 ? 0 : span*(form()-.43)*1.28;
      const x = s*(r+dz)+c*dx, z = c*(r+dz)-s*dx-1500;
      const long = span*(i===0 ? 1 : .23+.32*form());
      const top = rise*(i===0 ? 1 : .27+.45*form());
      limestone(stone,{ x,z,long,short:long*(.43+.22*form()),top,yaw:-a+.29*(form()-.5) },
        y-.19,i>0 || low,form,i===0 ? .92 : .64);
    }
    if (planted) {
      const x = s*(r+.16*span), z = c*(r+.16*span)-1500;
      copse(leaves,{x,z,y:y-.13,theta:Math.PI*.5-a,reach:.74*span+.18},low,leaf);
      for (let k=0; k<(low ? 6 : 14); ++k) {
        const reach = (.22+.57*leaf())*span, shift = (leaf()-.5)*span;
        const p = {x:x+s*.31+c*shift,z:z+c*.31-s*shift,y:y+.04};
        sprig(leaves,p,Math.PI*.5-a+.77*(leaf()-.5),reach,-reach*(.9+leaf()),
          4+k%3,k%3===0 ? willow : jade,.76+.34*leaf(),.37,leaf);
      }
    }
    yield;
  }
}
