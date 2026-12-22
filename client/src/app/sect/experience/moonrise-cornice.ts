import { InstancedMesh, Matrix4, type Material } from "three";
import {
  Workshop, type Knot, type Pigment, brass, bronze, gold, indigo, green, ink, rosso,
} from "./footgate-shop";

const blue: Pigment = [5,27,55,0];
const celadon: Pigment = [18,76,58,0];
const silver: Pigment = [136,142,159,1];
const gilt: Pigment = [196,129,39,1];
const aim = Math.atan2(185,165);
const arc = Math.PI/4;

// The gongs hang just outside the drip edge. Two straps tuck into
// the underside of the bronze scroll, with an open flared skirt,
// clapper and leaf vane below.
function windBell(s: Workshop) {
  const size = s.low ? 7:12;
  const r = 6.913;
  s.place(0,0,0,arc*.5);
  s.sweep([
    [0,13.458,r,.025],[0,13.56,r,.025],
    [0,13.678,6.848,.028],[0,13.77,6.633,.043],[0,13.785,6.41,.048],
  ],4,bronze,1,[1,0,0]);
  s.turn(0,13.202,r,[
    [.116,-.078,.45],[.177,-.107,.65],[.198,-.087],[.137,.002],
    [.118,.136],[.081,.18],[.047,.188],[.043,.261],[0,.267],
  ],size,brass);
  s.turn(0,13.202,r,[[.174,-.086],[.194,-.071],[.169,-.037]],size,silver);
  s.turn(0,13.102,r,[[.026,-.527],[.026,-.152],[.064,-.071],[.038,.025]],5,bronze);
  const a = 12.656;
  for (const side of [-1,1]) {
    const rise = side*.032;
    s.face([0,a-.407,r],[.135*side,a-.174,r+rise],
      [0,a+.011,r],[-.135*side,a-.174,r-rise],side>0?celadon:green,1.16);
  }
  if (!s.low) {
    s.turn(0,13.203,r,[[.114,.073],[.131,.093],[.123,.114]],size,gilt);
    s.sweep([[-.012,12.652,r,.018],[0,a-.191,r-.055,.016],[0,a-.407,r,.007]],4,gilt);
  }
}

// The original upper drum is a continuous glazed ring. The ends of
// these four cantilevers cross the ring on each sector, supporting the
// flared eave. The lower pendants sit between the lower bracket pairs.
function eaveBlocks(s: Workshop) {
  for (const upper of [true,false]) {
    const h = upper ? 12.79:9.33;
    const z = upper ? 4.76:6.71;
    const span = upper ? .712:1.02;
    const n = s.low ? 1:2;
    for (let k=-n; k<n; k++) {
      const a = arc*.5*(k+.5)/n;
      s.place(0,0,0,a);
      const heel = z+(upper ? -.09:.08)+.5*(k+.5)**2*(upper ? -.022:.074);
      const pad = z+(upper ? .41:.478);
      const end = z+span;
      s.block(0,h+.08,heel,.298,.174,.396,indigo,.75,s.low?0:.026);
      s.block(0,h+.223,z+.258,.216,.151,.912,green,.88,s.low?0:.026);
      s.block(0,h+.377,pad,.541,.166,.261,blue,.95,s.low?0:.023);
      s.block(0,h+.523,end-.372,.17,.183,.756,indigo,.85,s.low?0:.018);
      s.block(0,h+.512,end,.19,.179,.077,celadon);
      if (s.low) continue;
      s.block(0,h+.214,z+.731,.229,.141,.076,celadon,.91,.017);
      s.block(0,h+.387,pad+.143,.498,.03,.052,brass);
      s.turn(0,h+.513,end+.03,[[.066,0],[.057,.026],[0,.032]],6,gold,true);
      const up = upper ? .363:.298;
      s.block(0,h+.526+up*.5,end-.341,.283,up,.235,blue,.72);
    }
  }
}

function scales(s: Workshop) {
  const n = s.low ? 10:18;
  s.place(0,0,0,arc*.5);
  // Three turned clamping bands over the vermilion post, with the
  // feet returning into the stone shoe at r=7 and y=3.26.
  s.turn(0,3.267,7,[
    [.344,-.126,.41],[.428,-.088,.6],[.41,-.031],[.363,.008],[.336,.158],[.315,.173],
  ],n,bronze);
  s.turn(0,3.267,7,[[.34,.081],[.374,.13],[.352,.169],[.31,.19]],n,gilt);
  s.turn(0,8.515,7,[[.299,-.314],[.355,-.284],[.365,.188],[.394,.237],[.341,.302]],n,indigo);
  for (const y of [8.221,8.667]) {
    s.turn(0,y,7,[[.335,-.056],[.399,-.021],[.395,.025],[.353,.046]],n,brass);
  }
  if (!s.low) {
    const chain: Knot[] = [];
    for (let k=0;k<=32;k++) {
      const theta = k*Math.PI/16;
      const py = 8.472+.111*Math.cos(8*theta);
      chain.push([.365*Math.sin(theta),py,7+.365*Math.cos(theta),.029]);
    }
    s.sweep(chain,4,gilt,.91,[0,1,0]);
    for (let k=0;k<8;k++) {
      s.place(7*Math.sin(arc*.5),0,7*Math.cos(arc*.5),k*arc+arc*.5);
      s.turn(0,8.41,.352,[[.063,.0],[.05,.04],[0,.058]],6,celadon,true);
    }
  }
}

// The lower beam spans are chords, not circular. Fit the curved
// shoulder to the flat inset, proud of its 6.69 m face. The return
// springs into the corners just inside the post opening.
function lintel(s: Workshop) {
  s.place();
  const h = 9.459;
  s.block(0,h,6.666,4.71,.396,.108,blue,.82,.017);
  for (const sign of [-1,1]) {
    s.block(0,h+sign*.161,6.736,4.711,.042,.059,brass,.92);
    const curl: Knot[] = [
      [.279,-.019,.024],[.529,.086,.035],[.802,.065,.05],[1.014,-.044,.061],
      [1.323,-.061,.065],[1.494,.052,.039],[1.813,.077,.027],[2.087,-.063,.023],[2.236,.011,.014],
    ].map(([x,y,r])=>[sign*x,h+y,6.721,r]);
    s.sweep(curl,4,gilt);
    s.block(sign*2.231,h,6.729,.227,.411,.103,green,1,.021);
    s.turn(sign*2.231,h,6.777,[[.101,.0],[.091,.029],[0,.048]],6,gold,true);
    if (s.low) continue;
    s.turn(sign*.58,h-.038,6.721,[[.074,0],[.061,.028],[0,.049]],6,brass,true);
    s.turn(sign*1.793,h-.039,6.721,[[.068,0],[.067,.028],[0,.049]],6,brass,true);
    s.sweep([
      [sign*2.228,8.952,6.66,.071],[sign*2.019,8.921,6.719,.075],
      [sign*1.718,8.964,6.722,.062],[sign*1.517,8.903,6.72,.04],
      [sign*.54,8.907,6.72,.033],[sign*.261,8.976,6.69,.019],
    ],5,green);
    s.sweep([[sign*2.018,8.941,6.754,.042],[sign*1.728,8.977,6.775,.034],[sign*1.527,8.946,6.732,.021]],4,gilt);
    s.block(sign*2.089,8.96,6.669,.465,.255,.091,indigo,.84,.015);
    s.block(sign*1.025,8.949,6.665,1.74,.219,.077,blue,.79);
    s.block(sign*1.154,9.125,6.688,2.337,.045,.116,rosso,.76);
  }
  s.turn(0,h,6.711,[[.251,0],[.237,.058],[0,.093]],s.low?8:14,brass,true);
  s.turn(0,h,6.778,[[.182,0],[.167,.043],[0,.046]],s.low?8:14,ink,true);
  s.turn(0,h,6.816,[[.128,0],[.111,.046],[0,.075]],s.low?8:14,silver,true);
}

export function* moonHardware(low: boolean) {
  const s = new Workshop(low,low ? 1300:4000,low ? 1250:3450);
  lintel(s);
  yield;
  scales(s);
  yield;
  eaveBlocks(s);
  yield;
  windBell(s);
  return s.finish();
}

export function socketHardware(geometry: ReturnType<Workshop["finish"]>,material: Material) {
  const mesh = new InstancedMesh(geometry,material,8);
  mesh.name = "summit.cornice";
  mesh.matrixAutoUpdate = false;
  const turn = new Matrix4();
  for (let k=0;k<8;k++) {
    turn.makeRotationY(aim+arc*k).setPosition(0,320,-1500);
    mesh.setMatrixAt(k,turn);
  }
  geometry.addEventListener("dispose",()=>mesh.dispose());
  return mesh;
}