import { seededRandom } from "@/lib/sect/travel";
import type { GardenMesh, Tint } from "./garden-mesh";
import { bay, cut, grey, heart, parapet, polar, RAD, slab, slate } from "./arena-stonework";

// The 48 two-degree segments on arena.py's eastern tier terminate at
// the island rim. The radius of its last course is irregular. Measured
// from both shipped meshes in the XZ plane after their 45° rotation.
const back = [
  46.165,46.165,46.165,44.705,44.705,44.503,44.503,44.503,44.503,
  44.335,44.335,44.335,44.335,44.335,44.335,44.53,44.53,44.53,44.53,
  45.481,45.481,45.481,46.395,46.395,46.395,46.395,46.395,46.907,46.907,
  46.826,46.826,46.826,46.826,46.826,46.826,47,47,47,47,46.816,46.816,
  46.816,46.816,46.816,46.816,46.839,46.839,46.839,45.716,
];
const aisles = [-93,-76,-45,-14,3];
const seat: Tint = [.229,.117,.058];
const salt: Tint = [.356,.355,.34];
const warm: Tint = [.384,.339,.286];

function strip(mesh: GardenMesh, first: number, n: number, runs: number) {
  for (let i=first; i<first+runs*n; i+=n) {
    for (let j=i; j<i+n-1; j++) mesh.index.push(j,j+1,j+n,j+1,j+n,j+n+1);
  }
}

/** The exported rises are 850 mm high with a 1.30 m tread. Add a second
 * course against the front. This leaves 437 mm from footrest to seat,
 * a little over 400 mm of seat depth and a half metre behind the seat. */
function bench(
  m: GardenMesh, row: number, start: number, end: number, low: boolean, rand: () => number,
) {
  const r = 34.8+row*1.3, y = 119.65+row*.85;
  const colour = rand()<.44 ? salt : warm;
  const stone = .79+.31*rand(), wood = .73+.45*rand();
  const first = m.count;
  const tooth = .026+.017*rand();
  const chip = Math.min(.03,.009+.022*rand());
  function section(a: number, joint: number, crown: number) {
    const { vertex } = bay(m,a);
    const bevel = joint*tooth;
    const gain = (1.-.5*joint)*stone;
    function edge(d: number, h: number, tint: Tint, light: number, up: number, wet: number) {
      vertex(r+d,0,y+h,tint,gain*light,-1,0,up,wet);
    }
    if (!row) {
      edge(-.856,-.075,slate,.33,-.24,.76);
      edge(-.856,.013,slate,.56,6,.58);
      edge(-.488,.014,grey,.53,6,.66);
    } else edge(-.488,-.021,slate,.35,.23,.68);
    edge(-.488+bevel,.092,grey,.73,.15,.62);
    edge(-.481+bevel,.296,colour,.74,.06,.57);
    if (!low) {
      edge(-.469+bevel,.333,slate,.66,-.42,.55);
      edge(-.523+bevel,.359,grey,.79,-.07,.44);
    }
    edge(-.523+bevel,.415,cut,.91,.23,.39);
    edge(-.498+bevel,.448-.014*joint,colour,1.11,6,.33);
    edge(-.133,.448-.014*joint,colour,.72,6,.27);
    edge(-.066+bevel,.491,slate,.6,.39,.34);
    edge(-.063+bevel,.727,grey,.7,.09,.28);
    if (!low) {
      edge(-.143+bevel,.764,slate,.39,-.67,.32);
      edge(-.16+bevel,.798,heart,.67,.12,.13);
    }
    const top = .888-.02*joint+crown;
    const board = row<3;
    edge(-.16+bevel,.84,board ? heart : grey,.86,.01,.13);
    edge(-.127+bevel,top,board ? seat : cut,board ? wood : 1.05,6,.14);
    edge(.272,top,board ? seat : cut,board ? wood*.91 : .94,7,.11);
    edge(.303,top-.016,grey,.62,.91,.21);
    edge(.756,top-.013,colour,.8,6,.21);
    edge(.796,top-.028,slate,.41,6,.59);
  }
  section(start,1,0);
  const n = m.count-first;
  if (!low) {
    section(start+chip/(r*RAD),0,-.006*rand());
    section(end-(.055-chip)/(r*RAD),0,-.006*rand());
  } else section(.5*(start+end),0,0);
  section(end,1,0);
  strip(m,first,n,low ? 2 : 3);
}

/** Weather-darkened end masonry. Maintain the line of the side wall
 * into the existing curb below and take a parapet around the drop. */
function* cheek(mesh: GardenMesh, side: number, low: boolean, rand: () => number) {
  const a = side<0 ? -93 : 3;
  const rear = side<0 ? back[0] : back[48];
  const { piece, vertex } = bay(mesh,a);
  for (let row=0; row<9; ++row) {
    const i = Math.max(0,Math.floor((row-1)/2));
    const start = 34.245+1.3*i, y = 119.248+row*.425;
    const count = Math.ceil((rear-start)/(row%2 ? 1.74 : 1.43));
    const length = (rear-start)/count;
    for (let j=0; j<count; ++j) {
      const tint = rand()<.23 ? warm : rand()<.4 ? salt : grey;
      const reach = .14+.035*rand(), light = .79+.23*rand();
      // A broad flat face on the exposed end wall. Reusing the beam's
      // corner normals would put a diagonal flash across each block.
      const first = mesh.count;
      for (let i=0; i<4; ++i) {
        const east = i===1 || i===2, top = i>1;
        const r = start+(j+Number(east))*length, h = y+Number(top)*.425;
        const nr = east ? 1 : -1, up = top ? 1 : -1;
        vertex(r,side*.026,h,tint,light*.39,nr,side*.54,up,.38);
        vertex(r-.008*nr,side*(reach-.024),h-.009*up,tint,light*.59,nr,side,up*.6,.32);
        vertex(r-.031*nr,side*reach,h-.024*up,tint,light*(top ? 1 : .88),0,side,.02,.21);
      }
      for (let i=0; i<4; ++i) {
        const p = first+i*3, q = first+((i+1)%4)*3;
        mesh.index.push(p,q,p+1,p+1,q,q+1);
        mesh.index.push(p+1,q+1,p+2,p+2,q+1,q+2);
      }
      mesh.index.push(first+2,first+5,first+8,first+2,first+8,first+11);
    }
    if (row%2===0) yield;
  }
  for (let i=0; i<4; ++i) {
    const r = 34.24+i*1.3, y = 120.511+i*.85;
    piece(r+.621,side*.021,y,1.433,.44,.134,cut,.96,0,.31);
  }
  piece((rear+39.46)*.5,side*.021,123.053,rear-39.36,.424,.164,cut,.91,0,.28);
  // The two ends have a low raking wall up to the level parapet.
  const point = (r: number) => polar(a-side*.16,r);
  for (let k=0; k<3; ++k) {
    const r = 34.323+k*1.3;
    piece(r+.65,0,120.455+.85*k,1.3,.265,.966,salt,.84,.85,.29);
    parapet(mesh,point(r),point(r+1.3),120.542+.85*k,.85,false,low,.84);
  }
  yield;
  const end = rear-.38;
  for (let j=0; j<4; ++j) {
    const r = 38.223+j*(end-38.223)/4;
    parapet(mesh,point(r),point(r+(end-38.223)/4),123.092,0,j===3 && side>0,low);
  }
  yield;
}

function* steps(mesh: GardenMesh, a: number, low: boolean) {
  const { vertex, piece } = bay(mesh,a);
  for (let j=0; j<20; ++j) {
    const r = 33.5+j*.26, y = 119.65+(j+1)*.17;
    const k = mesh.count;
    function row(t: number, wear: number) {
      vertex(r-.022,t,y-.134,grey,.64,-1,0,.11,.41);
      vertex(r-.026,t,y,cut,.85,-1,0,.35,.25);
      vertex(r+.005,t,y+.031-wear,cut,.99,-1,0,5,.19);
      vertex(r+.256,t,y+.031-wear,grey,.74,-1,0,6,.25);
    }
    row(-.703,0);
    if (!low) row(0,.009);
    row(.703,0);
    strip(mesh,k,4,low ? 1 : 2);
    if (j%5===4) {
      // Continuous stringers at both sides close the ends of the seating
      // where the standing marble stair rail meets the limestone tiers.
      for (const s of [-1,1]) piece(r-.391,s*1.031,y-.538,1.342,.17,.338,grey,.71,.85,.38);
      yield;
    }
  }
}

function* promenade(m: GardenMesh, low: boolean, rand: () => number) {
  // Keep the old lighting and platform underneath. The narrow, bevelled
  // margins wrap the measured jog instead of bridging the cliff in mid-air.
  for (let j=0; j<48; ++j) {
    const a = -93+2*j, b = a+2;
    const r = back[j], s = back[j+1];
    const divisions = low ? 4 : 6;
    for (let k=0; k<divisions; ++k) {
      const inner = k/divisions, outer = (k+1)/divisions;
      const d0 = 39.13, u = r-d0, v = s-d0;
      const edge = k===divisions-1;
      const shadow = Math.min(
        Math.hypot((a+77)*.745,d0+u*inner-41.91),
        Math.hypot((a+46)*.745,d0+u*inner-42.947),
        Math.hypot((a+15)*.745,d0+u*inner-43.16),
      );
      const access = Math.min(1,.376+.154*shadow);
      slab(m,[polar(a,d0+u*inner),polar(b,d0+v*inner),polar(b,d0+v*outer),polar(a,d0+u*outer)],
        123.086,edge ? grey : rand()<.61 ? warm : salt,(.78+.22*rand())*access,edge ? .036 : .024);
    }
    if (j%2===1) {
      // Follow both short facets where a chord across two of them
      // would leave the foot of a rail outside the irregular rim.
      const start = polar(a-2+(j===1 ? .16 : 0),back[j-1]-.38);
      const end = polar(b-(j===47 ? .16 : 0),s-.38);
      if (Math.abs(r-.5*(back[j-1]+s))>.29) {
        const corner = polar(a,r-.38);
        parapet(m,start,corner,123.088,0,false,low);
        parapet(m,corner,end,123.088,0,false,low);
      } else parapet(m,start,end,123.088,0,false,low);
    }
    if (j%2===1) yield;
  }
}

export function* arenaStands(stone: GardenMesh, low: boolean) {
  const rand = seededRandom(11492);
  for (let k=0; k<4; ++k) {
    for (let i=0; i<4; ++i) {
      const r = 34.8+k*1.3;
      const clearance = 1.025/(RAD*r);
      const start = aisles[i]+(i===0 ? .08 : clearance);
      const end = aisles[i+1]-(i===3 ? .08 : clearance);
      const count = Math.ceil((end-start)*r*RAD/((low ? 2.31 : 2.05)+.28*rand()));
      for (let j=0; j<count; ++j) {
        bench(stone,k,start+(end-start)*j/count,start+(end-start)*(j+1)/count,low,rand);
        if (j%4===3) yield;
      }
      yield;
    }
  }
  for (const angle of [-76,-45,-14]) yield* steps(stone,angle,low);
  yield* promenade(stone,low,rand);
  for (const side of [-1,1]) yield* cheek(stone,side,low,rand);
}
