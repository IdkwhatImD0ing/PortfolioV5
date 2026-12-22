import { seededRandom } from "@/lib/sect/travel";
import { azalea, jade, sprig, TAU, tuft, willow, type Root } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";
import type { walks } from "./garden-path";
import { trainedPine } from "./lawn-pines";

const limestone: readonly Tint[] = [
  [.401,.343,.241], [.244,.258,.178], [.407,.317,.183],
  [.292,.249,.162], [.341,.269,.171], [.439,.374,.257],
];
const evergreen: readonly Tint[] = [
  [.102,.19,.079], [.094,.137,.054], [.197,.245,.091],
  [.155,.183,.081], [.079,.153,.115], [.099,.127,.077],
];
const osmanthus: Tint = [.81,.733,.47];
const moss: readonly Tint[] = [
  [.158,.157,.031], [.116,.107,.021], [.217,.203,.042],
  [.179,.152,.035], [.138,.143,.044], [.134,.115,.031],
];
const soil: Tint = [.153,.108,.035];
const lawn = 249.97;
const clamp = (x: number) => Math.min(1, Math.max(0,x));

/** Split limestone, from fragments at the toe of a bed to the tall
 * fins emerging through the turf. Let the bedding planes slope and
 * erode one side of the joint more than the other. */
export function gardenFin(
  stone: GardenMesh, low: boolean, seed: number, foot: Root,
  length: number, breadth: number, up: number, yaw: number, rake: number, depth: number,
  inward = 0,
) {
  const random = seededRandom(seed);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const tint = limestone[Math.floor(random()*limestone.length)];
  const dip = random()*.48-.24, phase = random()*TAU;
  const neck = .37+.21*random();
  const spread = .42+.34*random();
  const small = Math.max(length,up)<1.24;
  const sides = small ? low ? 5 : 6 : low ? 7 : 10;
  const seam = .18 + .23*random();
  const pitch = (.17+.26*random())*(random()<.5 ? 1 : -1);
  // Most stones break up vertically. A bedding joint crosses a few
  // of the larger fins and deepens towards the weathered side.
  const split = !small && seed%4===0;
  const spire = !small && !split && (up>1.61*length || seed%5===2);
  const lean = (random()-.5)*.36;
  const root = (random()-.5)*.24;
  const bury = inward/Math.max(.01,Math.hypot(foot.x-185,foot.z+1335));
  const rows = [
    [-depth,.81,.32,-.61], [0,1,.57,-.06], [neck-.14,1.03,.88,.08],
    [neck-.045,.92,.84,.42], [neck,.67,.39,-.28], [neck+.06,1,.73,-.54],
    [.82,.84,.91,.22], [.95,spread,1.04,.76], [1,spread*.58,1.05,1.91],
  ];
  const keep = small ? [0,1,6,8] : split ? low ? [0,1,2,4,6,8] : [0,1,2,3,4,5,6,7,8]
    : low ? [0,1,5,6,8] : [0,1,2,5,6,7,8];
  for (let j=0; j<keep.length; ++j) {
    const layer = keep[j];
    const [h,r,light,ny] = rows[layer], start = stone.count;
    const k = Math.max(0,h);
    const slit = Math.max(0,1-3.2*Math.abs(k-neck));
    for (let i=0; i<sides; ++i) {
      const a = (i+.18*Math.sin(i*2.79+phase))*TAU/sides;
      const x = Math.cos(a), z = Math.sin(a);
      const shape = Math.pow(x**6+z**6,-1/6);
      const fault = Math.max(0,Math.cos(3*a+phase))**6;
      const cut = split ? .5+.5*Math.cos(a+phase) : 0;
      const notch = 1-fault*(seam+.37*slit);
      const eroded = split && layer===4 ? .94-.42*cut : r;
      const taper = spire ? 1-.48*k : 1+root*k;
      const edge = 1+.19*Math.sin(a*2+phase+1.71*k)+.13*Math.sin(5*a+.66*phase);
      const radius = eroded*taper*notch*shape*edge*(.88+.22*random());
      const u = length*(radius*x+k*(rake+.11*Math.sin(phase+4*k)));
      const v = breadth*(radius*z+k*(dip+lean*Math.sin(3.14*k)));
      const height = h<0 ? h : up*k + Math.min(up,1.31*length)*k
        *(pitch*x+.11*z+.11*Math.sin(a*2+phase)+.047*Math.cos(4*a+phase));
      const nx = x*breadth/length;
      const cover = k>.29 && Math.sin(a*2+phase+k*3.9)>.63 && Math.cos(a+phase)>.02;
      const lift = !split && layer===5 ? .21 : ny;
      const retreat = h<0 ? bury : 0;
      stone.vertex(foot.x+c*u-s*v+(185-foot.x)*retreat,foot.y+height,
        foot.z+s*u+c*v+(-1335-foot.z)*retreat,cover ? moss[seed%6] : tint,
        light*notch*(.67+.51*random()),nx*c-z*s,lift,nx*s+z*c,.49);
    }
    if (j) stone.join(start-sides,start,sides);
  }
  const u = length*(rake+.11*Math.sin(phase+4)), v = breadth*dip;
  const cap = stone.vertex(foot.x+c*u-s*v,foot.y+up,foot.z+s*u+c*v,tint,1,
    -pitch*c,1,-pitch*s,.62);
  for (let i=0; i<sides; ++i) stone.index.push(cap-sides+i,cap,cap-sides+(i+1)%sides);
}

/** A dense root and a handful of long, light-catching shoots. Plants
 * on the hanging shelves have longer pendant sprays than the lawn. */
export function gardenSpray(
  mesh: GardenMesh, low: boolean, seed: number, root: Root, width: number,
  height: number, direction: number, trail: number, bloom?: Tint,
) {
  const random = seededRandom(seed);
  const color = evergreen[Math.floor(random()*evergreen.length)];
  const count = width<.85 ? low ? 6 : 11 : low ? 13 : 24;
  const c = Math.cos(direction), s = Math.sin(direction);
  for (let i=0; i<count; ++i) {
    const a = 2.39996*i + direction + .36*random();
    const t = (i+random())/count, r = Math.sqrt(1-t*t);
    const outward = Math.max(0,Math.cos(a-direction));
    const run = width*r*(.59+.56*random())*(.8+.45*outward);
    const drop = (1-t)**2*trail*outward;
    const high = height*t*(.82+.39*random())-drop;
    const p = {
      x: root.x+Math.cos(a)*run*.26+c*width*t*.17,
      y: root.y+height*(.11+.24*t),
      z: root.z+Math.sin(a)*run*.26+s*width*t*.17,
    };
    const flower = bloom && i%7===2;
    const tile = flower ? 12+(seed&1) : drop>.35 ? 14 : (seed%3===1 ? 4 : 0)+i%3;
    const sun = Math.max(0.,-.68*Math.cos(a)+.25*Math.sin(a));
    const gain = (.64+.64*t+.46*sun)*(.77+.42*random());
    sprig(mesh,p,a,run*.87,high*.78,tile,flower ? bloom : color,gain,.56,random,flower ? .85 : .46);
  }
}

// Position, major and minor radii, height, heading. Keep one long
// opening on either side of the path. The two lower runs curl back
// around the blossom trees, leaving the axial view into the cave.
const islands = [
  [144.7,-1346.8,6.53,3.27,1.19,1.24],
  [146.8,-1339.4,9.62,5.46,2.05,1.21],
  [145.2,-1328.8,8.41,4.12,1.43,1.93],
  [150.7,-1344.4,5.87,2.82,.71,.54],
  [151.9,-1333.2,5.61,2.39,.85,.71],
  [149.1,-1318.1,4.71,2.31,.64,.57],
  [163.3,-1303.7,6.89,3.24,.84,-.87],
  [171.9,-1305.1,7.84,3.68,1.12,.29],
  [179.8,-1301.3,7.69,4.21,1.41,.78],
  [180.7,-1294.7,7.64,2.62,.89,-.13],
  [187.8,-1304.9,6.03,3.17,.61,-.63],
  [201.4,-1310.8,9.69,3.98,1.16,-.46],
  [211.7,-1308.7,8.36,4.1,1.93,.61],
  [217.9,-1312.6,10.41,5.63,2.48,-1.29],
  [222.4,-1324.3,9.57,5.47,1.69,-1.18],
  [214.6,-1325.2,6.44,2.48,.78,.66],
  [197.4,-1325.7,5.91,2.45,.57,-.65],
  [181.7,-1320.3,4.87,2.23,.58,-.23],
  [174.3,-1327.2,3.49,1.35,.46,-.96],
] as const;
type Island = typeof islands[number];

// Use the same surface for the turf, the stones and the plant roots.
function seat(m: Island, angle: number, r: number) {
  const [x,z,length,width,h,yaw] = m;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const lobe = .13*Math.sin(angle*3+x)+.09*Math.cos(angle*5+z)+.076*Math.cos(7*angle+z*.5);
  const u = length*r*(1+lobe)*Math.cos(angle);
  const v = width*r*(1+lobe)*Math.sin(angle);
  const lift = (1-r*r)*(1-r*.41) + r*lobe*.49;
  return { x:x+c*u-s*v, y:lawn+lift*h-.27*r**6, z:z+s*u+c*v };
}

function mound(stone: GardenMesh, m: Island, low: boolean, seed: number) {
  const count = low ? 16 : 22;
  const random = seededRandom(seed+221);
  const top = moss[seed%moss.length];
  const center = stone.vertex(m[0],lawn+m[4],m[1],top,1,0,1,0,.17);
  const levels = low ? [.34,.68,.88,1.09] : [.25,.52,.73,.89,1.09];
  for (let j=0; j<levels.length; ++j) {
    const r = levels[j], start = stone.count;
    for (let i=0; i<count; ++i) {
      const a = TAU*i/count;
      const p = seat(m,a,r);
      const shade = (.69+.37*random())*(.69+.45*clamp((1.14-r)*1.91));
      const slope = 1.89*r*m[4]/m[3];
      const u = Math.cos(a)*slope*m[3]/m[2], v = Math.sin(a)*slope;
      const c = Math.cos(m[5]), s = Math.sin(m[5]);
      const color = r>.75 && random()<.18 ? soil : random()<.31 ? moss[(seed+i)%6] : top;
      stone.vertex(p.x,p.y+.079*r*(random()-.5),p.z,color,shade,c*u-s*v,1,s*u+c*v,.15);
    }
    for (let i=0; i<count; ++i) {
      const a = start+i, b = start+(i+1)%count;
      if (j) stone.index.push(a,a-count,b,b,a-count,b-count);
      else stone.index.push(a,center,b);
    }
  }
}

// The tall stones occur in unequal groups. Smaller offsets lean back
// into the principal fin. Keep their seams low under the tree trunks.
const stones = [
  [0,1.73,.45,2.41,1.41,2.72,.69,-.28],
  [1,2.51,.51,2.28,1.31,4.35,.41,.33],
  [1,3.13,.67,1.21,.88,2.53,.06,-.37],
  [1,1.72,.36,2.43,1.46,1.84,.47,.31],
  [2,.61,.38,2.46,1.18,3.69,-.79,-.24],
  [2,1.34,.58,1.44,.81,2.59,-.67,.4],
  [3,.16,.33,1.52,1.02,1.96,.46,-.32],
  [4,.81,.51,1.74,1.06,1.43,.29,.27],
  [5,3.11,.26,1.61,.68,1.87,.9,.34],
  [6,1.07,.31,1.41,.94,1.73,-.32,.18],
  [7,5.91,.44,2.73,1.15,2.6,.26,-.42],
  [7,.27,.76,1.41,.9,1.68,.21,.36],
  [8,2.69,.56,1.56,1.09,3.82,.91,-.21],
  [8,1.93,.68,.97,.81,2.07,.26,.41],
  [8,5.36,.47,2.18,1.48,1.64,1.1,-.31],
  [9,.78,.39,1.79,.87,1.98,.1,.16],
  [10,1.33,.56,1.46,.82,1.22,-.4,-.23],
  [11,2.91,.41,2.59,1.61,2.62,-.3,.35],
  [11,3.42,.77,1.51,1.06,1.68,-.3,-.21],
  [12,1.19,.34,2.98,1.84,3.43,.36,-.42],
  [12,2.21,.54,1.21,.83,1.94,.17,.22],
  [13,2.66,.55,2.21,1.38,5.44,-.9,.42],
  [13,1.52,.61,1.48,1.21,3.61,-.76,-.43],
  [13,.81,.18,1.12,.81,2.12,-1.21,.31],
  [14,4.14,.48,3.26,1.32,2.59,1.17,.26],
  [14,.17,.62,2.23,.83,3.51,1.17,-.36],
  [15,3.53,.22,1.71,.84,2.37,.67,.41],
  [16,1.42,.66,.96,.72,1.22,.11,.31],
  [17,3.56,.42,1.61,.74,1.48,-.51,-.14],
] as const;

export function* orchardHills(
  stone: GardenMesh, leaves: GardenMesh, paths: ReturnType<typeof walks>, low: boolean,
) {
  for (const [i,m] of islands.entries()) {
    mound(stone,m,low,763+i*17);
    yield;
    // Short sedges root where the bank meets the old lawn. Keep them
    // in drifts along the shoulder, leaving some runs of earth exposed.
    const fringe = seededRandom(4187+i*197);
    for (let k=0; k<26; k+=low ? 2 : 1) {
      const a = (k+.76*fringe())*TAU/26;
      const clump = Math.sin(3*a+m[0])+.71*Math.cos(5*a+.11*m[1]);
      if (clump<-.37) continue;
      const r = .69+.115*clamp(m[4]/1.5)+.21*fringe();
      const p = seat(m,a,r);
      if (paths.inside(p.x,p.z)) continue;
      p.y = Math.max(249.86,p.y-.117);
      const size = .46+.36*fringe()+clump*.19;
      tuft(leaves,p,size,low ? 2 : 4,clump>.71 ? willow : jade,fringe,false);
    }
    yield;
    const root = seededRandom(1713+i*113), growth = seededRandom(413+i*3);
    for (let k=0; k<11; ++k) {
      const a = k*2.39996+root()*.61+i;
      const r = k<3 ? .42+.16*k : .69+.39*root();
      const p = seat(m,a,r);
      if (paths.inside(p.x,p.z)) continue;
      const scale = Math.min(m[3]*.61,1.32)*(.58+.89*root());
      const h = scale*(.52+.83*root());
      const color = k===4 && i%3===1 ? azalea : (k===2 || k===6) && i%4===0 ? osmanthus : undefined;
      const b = a+m[5];
      p.y = Math.max(249.91,p.y-.077);
      if (k<8) gardenSpray(leaves,low,971+i*269+31*k,p,scale,h,b,.22,color);
      else tuft(leaves,p,.91*scale,low ? 5 : 11,k%2 ? jade : willow,growth,true);
      if (k%3===1) gardenFin(stone,low,3037+i*331+k,p,.65*scale,.42*scale,.63*h,b,.14,.46);
      if (k===4) yield;
    }
    yield;
  }
  for (const [i,[id,angle,r,long,short,top,yaw,lean]] of stones.entries()) {
    const m = islands[id];
    gardenFin(stone,low,8761+i*241,seat(m,angle,r),long,short,top,yaw,lean,m[4]+.55);
    const scatter = seededRandom(314+i*493);
    for (let j=0; j<2; ++j) {
      const a = angle+(j===0 ? .49 : -.57);
      const p = seat(m,a,Math.min(.94,r+.23+scatter()*.16));
      if (paths.inside(p.x,p.z)) continue;
      p.y = Math.max(249.86,p.y-.14);
      tuft(leaves,p,.81+.58*scatter(),low ? 2 : 3,j===0 ? jade : willow,scatter,true);
    }
    yield;
  }
  for (const [id,a,r,h,reach,yaw,seed] of [
    [1,.63,.23,9.21,3.76,-2.58,142], [13,.23,.31,10.83,4.76,-.57,514],
    [8,.31,.41,5.48,3.19,1.92,324],
  ]) {
    const p = seat(islands[id],a,r);
    yield* trainedPine(stone,leaves,low,p.x,p.y-.12,p.z,h,reach,yaw,seed);
  }
}
