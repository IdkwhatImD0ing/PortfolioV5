import { apron, foot, pier, roundel } from "./footgate-geometry";
import { roofSection } from "./footgate-roof";
import {
  brass, bronze, celadon, clay, gold, green, indigo, ink, iron, rosso, wood,
  type Knot, type Pigment, Workshop,
} from "./footgate-shop";

/** Measurements of the library's three-bay paifang. In this frame the
 * three lacquered title characters sit at z=.303, centred at y=6.57. */
export const archiveGate = { x:87.125568, y:164.75, z:-745.718471, yaw:Math.atan2(-275,140) };
export const archiveLamp = [1.764,4.812,.363] as const;
const post = 2.567;
const plank: Pigment = [14,35,42,5];
const cuff: Pigment = [15,39,37,9];
const silk: Pigment = [254,146,36,10];
const ash: Pigment = [86,81,71,3];

function capitals(w: Workshop, x: number, half: number, h: number, length: number, count: number) {
  const gap = 2*half/count;
  w.block(x,h+.201,0,2*half+.538,.418,.431,wood,.49);
  w.block(x,h+.123,0,2*half+.662,.112,.667,green,.71);
  for (const side of [-1,1]) {
    w.block(x,h+.449,.701*side,length,.155,.229,wood,.67);
    if (!w.low) w.block(x,h+.405,.804*side,length,.036,.059,bronze,.75);
  }
  for (let i=0; i<=count; i++) {
    const u = x+i*gap-half;
    w.block(u,h+.084,0,.295,.176,.722,rosso,.78,.013);
    w.block(u,h+.213,0,.211,.204,1.12,wood,.72,.024);
    for (const side of [-1,1]) {
      w.block(u,h+.256,.506*side,.63*gap,.127,.21,cuff,.84,.014);
      w.block(u,h+.365,.598*side,.145,.161,.669,rosso,.83,.02);
      w.block(u,h+.361,.941*side,.176,.184,.087,indigo,.79,.019);
      w.block(u,h+.369,.991*side,.091,.108,.03,brass,.94);
      if (!w.low) for (const d of [-1,1]) {
        w.block(u+d*.215*gap,h+.381,.526*side,.111,.131,.214,indigo,.91,.018);
      }
    }
  }
}

function lintel(w: Workshop, x: number, y: number, width: number, h: number) {
  w.block(x,y,0,width,h,.50,wood,.93,.04);
  for (const s of [-1,1]) {
    w.block(x,y,.255*s,width+.114,h*.645,.054,green,.93);
    for (const u of [-1,1]) {
      w.block(x,y+.322*h*u,.284*s,width+.128,.029,.041,brass,.88);
    }
    w.block(x+s*(width*.5-.224),y,0,.129,1.076*h,.592,indigo,.94,.023);
    w.block(x+s*(width*.5-.137),y,0,.064,h*.923,.601,bronze,.82);
  }
  // A gold boss protects the end tenons on the two visible faces.
  const n = width>4 ? 4:2;
  for (const side of [0,Math.PI]) {
    w.place(x,y,0,side);
    for (let k=0; k<=n; k++) {
      const a = (k/n-.5)*(width-.927);
      w.block(a,0,.309,.232,.754*h,.084,iron,.81,.014);
      w.turn(a,0,.339,[[.087,-.009],[.091,.037],[.051,.064],[0,.079]],w.low ? 6:12,brass,true);
    }
  }
  w.place();
}

// Flanking pairs of painted boards. Each contains a separate, raised
// openwork plant growing out of the outer corner of the plaque frame.
function fronds(w: Workshop, s: number, rear: boolean) {
  const x = rear ? -s:s;
  const z = .178;
  const tendril = (path: Knot[], c: Pigment)=>{
    const knots: Knot[] = path.map(([a,b,u,r])=>[x*a,6.57+b,z+u,r]);
    w.sweep(knots,w.low ? 5:8,c,.94);
  };
  tendril([[1.077,-.24,.012,.013],[1.238,-.237,.023,.032],[1.451,-.084,.028,.058],
    [1.557,.098,.028,.052],[1.66,.167,.037,.063],[1.781,.156,.052,.043],
    [1.909,.231,.037,.044],[2.022,.217,.044,.041],[2.101,.108,.033,.031],
    [2.043,.034,.032,.023],[2.002,.085,.037,.009]],brass);
  tendril([[1.158,.168,.046,.011],[1.226,.251,.031,.035],[1.342,.211,.018,.049],
    [1.405,.04,.021,.037],[1.584,-.117,.074,.064],[1.784,-.202,.081,.044],
    [1.947,-.16,.074,.046],[1.966,-.078,.066,.024],[1.921,-.044,.063,.011]],celadon);
  for (const u of [1.247,2.086]) {
    w.turn(x*u,6.57,z,[[.061,-.02],[.063,.026],[.051,.042],[0,.068]],w.low ? 6:10,gold,true);
  }
}

function railSide(w: Workshop, x: number, rear: boolean) {
  const base = 4.948;
  w.place(x,base,0,rear ? Math.PI:0);
  for (let j=-3; j<=3; j++) {
    const u = j*.245;
    for (const d of [-1,1]) {
      const mid = u-.119*d;
      w.sweep([[mid,-.244,.133,.018],[u,-.012,.133,.021],[mid,.237,.133,.018]],4,brass,.88);
    }
  }
  for (const v of [-.241,.241]) w.block(0,v,.109,1.967,.038,.077,celadon,.89);
  w.place();
}

function* beams(w: Workshop) {
  w.block(0,6.57,0,4.869,1.007,.249,plank,.87,.029);
  // The stock sign's rear plane begins at .193. Seat it in shadow.
  w.block(0,6.57,.029,2.278,.914,.367,ink,.77,.033);
  for (const y of [6.126,7.018]) w.block(0,y,.214,2.25,.053,.07,brass,.84);
  lintel(w,0,5.9175,6.146,.315);
  lintel(w,0,7.2675,6.146,.405);
  capitals(w,0,post,7.47,6.337,6);
  yield;
  for (const s of [-1,1]) {
    const x = s*1.5*post;
    w.block(x,4.95,0,2.47,.662,.197,plank,.89,.024);
    lintel(w,x,4.4775,3.151,.315);
    lintel(w,x,5.4675,3.151,.405);
    capitals(w,x,post*.44,5.67,3.616,3);
    for (const rear of [false,true]) {
      yield;
      railSide(w,x,rear);
      const angle = rear ? Math.PI:0;
      w.fit([x,4.949,rear ? -.05:.05],[.391,.387,.372],()=>{
        w.place(0,-6.49,0,angle);
        roundel(w);
      });
      w.place(0,0,0,angle);
      fronds(w,s,rear);
      w.place();
      // Curved sparrow braces housed in the inner and outer columns.
      w.fit([0,1.405,0],[.593,.749,.807],()=>{
        w.place(0,0,0,angle);
        apron(w,s,!rear);
      });
      for (const d of [-1,1]) {
        w.fit([x,1.736,0],[.296,.447,.739],()=>{
          w.place(0,0,0,angle);
          apron(w,d,!rear);
        });
      }
    }
  }
  w.fit([0,6.571,-.03],[.652,.664,.567],()=>{
    w.place(0,-6.49,0,Math.PI);
    roundel(w);
  });
}

function studyLamp(w: Workshop, d: number) {
  const x = d*archiveLamp[0], y = archiveLamp[1], z = archiveLamp[2];
  const n = w.low ? 10:18;
  w.block(x,y+.772,z-.123,.084,.161,.441,bronze,.73,.018);
  w.turn(x,y,z,[[.043,.662],[.061,.687],[.042,.707]],n,brass);
  w.turn(x,y,z,[[.018,.216],[.018,.773]],6,iron);
  w.turn(x,y,z,[[.146,.218],[.264,.234],[.252,.298],[.139,.341],[.065,.433],[0,.459]],n,bronze);
  w.turn(x,y,z,[[.174,-.273],[.234,-.175],[.259,.012],[.247,.164],[.179,.241]],n,silk);
  w.turn(x,y,z,[[0,-.397],[.118,-.368],[.226,-.319],[.213,-.254],[.179,-.242]],n,brass);
  w.turn(x,y,z,[[0,-.825],[.071,-.833],[.037,-.561],[.056,-.47],[.028,-.341]],7,rosso);
  w.turn(x,y,z,[[.042,-.55],[.068,-.515],[.049,-.485]],7,brass);
}

const chalk: Pigment = [144,133,113,8];
const edge: Pigment = [117,107,93,8];

/** The existing mortar bed is the 12 x 8 m rectangle between the last
 * bridge tread and the first of three risers. Lay thin, eased stones
 * directly on the bed. The perimeter course returns under the rails. */
function landing(w: Workshop) {
  // Fill joints continuously across the middle of the bright bed, so
  // its original colour never sparkles through in the moonlit setup.
  w.block(0,-.01,2.5,11.996,.034,7.996,ash,.48);
  const stone = (x: number, u: number, z: number, v: number, c: Pigment, i: number)=>{
    const tint = .92 + .073*Math.sin(6.876*i) + .084*Math.sin(3.2*i-.12);
    const y = .025+.004*Math.sin(8.178*i-1.24);
    const a = .013+.003*Math.cos(i*14.8);
    const h = .003;
    const l = x+a, r = u-a, b = z+a, f = v-a;
    w.face([x,h,v],[u,h,v],[r,y,f],[l,y,f],c,.48*tint,tint);
    w.face([u,h,z],[x,h,z],[l,y,b],[r,y,b],c,.41*tint,tint);
    w.face([x,h,z],[x,h,v],[l,y,f],[l,y,b],c,.61*tint,tint);
    w.face([u,h,v],[u,h,z],[r,y,b],[r,y,f],c,.55*tint,tint);
    w.face([l,y,f],[r,y,f],[r,y,b],[l,y,b],c,tint);
  };
  for (let j=0; j<10; j++) {
    const d = j*.8-1.5;
    for (let i=-4; i<=4; i++) {
      const x = (i-(j%2)*.5)*1.38;
      const a = Math.max(-5.52,x-.69), b = Math.min(5.52,x+.69);
      if (b-a>.1) stone(a+.003,b-.003,d+.004,d+.796,chalk,i+j*11);
    }
  }
  for (let j=0; j<6; j++) {
    const d = j*(8/6)-1.5;
    stone(-5.996,-5.524,d+.004,d+1.329,edge,j-4);
    stone(5.524,5.996,d+.004,d+1.329,edge,j+9);
  }
}

export function* paifangFrame(low: boolean) {
  const w = new Workshop(low,low ? 24900:36200,low ? 25000:41100);
  w.block(0,-.23,2.495,12.032,.407,8.011,ash,.68);
  for (const s of [-1,1]) {
    for (const j of [1,2]) {
      const x = s*post*j;
      w.fit([x,-.041,0],[.818,.881,.791],()=>foot(w,0,true));
      const h = j===1 ? 1.01:.748;
      w.fit([x,.843-h,0],[.846,h,.846],()=>pier(w,0,true));
      yield;
    }
    studyLamp(w,s);
  }
  landing(w);
  yield;
  yield* beams(w);
  yield;
  return w.finish();
}

/** Paired guardian fish, each on an upswept arris. They sit above
 * the outer wall, clear of the curled end and the copper windbell. */
function guardian(w: Workshop, half: number, x: number, z: number) {
  const ridge = (half-6)*.28;
  const d = 1.151;
  const y = 9.136-1.262*d+.294*d*d+.708*(d/1.68)**4+.085*((ridge+d)/(ridge+1.68))**4;
  w.place((ridge+d)*x,y+.237,d*z,Math.atan2(x,z));
  const n = w.low ? 5:9;
  w.sweep([[0,.042,-.325,.058],[0,.078,-.214,.083],[0,.143,-.106,.125],
    [0,.219,.075,.148],[0,.239,.179,.105],[0,.278,.257,.03]],n,clay,1.22,[1,0,0]);
  w.sweep([[0,.192,.019,.086],[0,.325,-.016,.09],[0,.42,-.108,.069],
    [0,.472,-.23,.015]],n,celadon,1.04,[1,0,0]);
  for (const s of [-1,1]) {
    w.sweep([[s*.071,.127,-.088,.059],[s*.103,.202,-.145,.047],[s*.172,.32,-.261,.01]],
      n,celadon,.93,[1,0,0]);
    w.sweep([[s*.112,.254,.107,.043],[s*.154,.269,.112,.019]],6,gold,.86,[0,1,0]);
    if (!w.low) w.sweep([[s*.096,.173,-.075,.026],[s*.146,.244,.003,.032],
      [s*.12,.302,.056,.024],[s*.06,.351,.106,.01]],6,celadon,1.22,[0,1,0]);
  }
}

export function* paifangTiles(low: boolean) {
  const w = new Workshop(low,low ? 17400:44900,low ? 21000:54200);
  for (const s of [-1,0,1]) {
    const half = s ? 9:16;
    const scale = s ? .691:.679;
    for (const side of [0,-1,1]) {
      w.fit([4.41*s,(s ? 6.18:7.988)-scale*7.768,0],[s ? .88:.92,scale,.822],()=>{
        roofSection(w,half,side);
        if (side) for (const x of [-1,1]) guardian(w,half,x,side);
      });
      yield;
    }
  }
  return w.finish();
}