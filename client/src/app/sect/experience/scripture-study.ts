import { type Pigment, type Ring, tau, Workshop } from "./footgate-shop";
import { bark, bronze, cedar, cinnabar, earth, enamel, gilt, jade, key,
  lip, pages, patina, shade, step, upright, walnut } from "./scripture-plan";

const slate: Pigment = [9,23,26,3];
const blue: Pigment = [6,19,24,1];
const foot: Pigment = [12,8,6,1];
const ink: Pigment = [8,14,11,0];

// Cross-section of the west study. t=0 is the drip line, t=1 the
// shoulder of the bronze finial. Keep the scale of the terminal tile
// constant at the eave, tapering the trough toward the centre.
const radius = (t: number)=>4.327-4.04*t;
const height = (t: number)=>2.091+1.65*t+1.38*t*t+.682*t*t*t;

function* canopy(w: Workshop) {
  const runs = w.low ? 64:88, rows = w.low ? 6:8;
  // Width across one roll, crown above the trough, transverse slope
  // and sky access. Opposing edges of adjacent troughs meet exactly.
  const rib = w.low ? [
    [-.5,0,0,.78],[-.22,.018,.95,.74],[0,.087,0,1],[.22,.018,-.95,.74],[.5,0,0,.78],
  ] : [
    [-.5,0,0,.86],[-.245,.009,.27,.63],[-.15,.068,1.21,.91],
    [0,.086,0,1.04],[.15,.068,-1.21,.91],[.245,.009,-.27,.63],[.5,0,0,.86],
  ];
  for (let i=0; i<runs; ++i) {
    const age = .916+.052*Math.sin(i*2.114)+.075*Math.cos(i*4.341);
    const angle = i*tau/runs;
    let last = 0;
    for (let j=0; j<=rows; ++j) {
      const t = j/rows, r = radius(t);
      const y = height(t), slope = (1.65+2.76*t+2.046*t*t)/4.04;
      const taper = Math.sqrt(r/4.327);
      let begin = 0;
      for (const [u,h,d,ao] of rib) {
        const a = angle+u*tau/runs, c = Math.cos(a), s = Math.sin(a);
        const across = d/Math.max(.57,taper);
        const id = w.point(r*s,y+h*taper,r*c,
          s*slope-c*across,1,c*slope+s*across,slate,ao*age,u,t*(14+3.2*t));
        if (u===-.5) begin=id;
        else if (j>0) {
          const prev = last+id-begin;
          w.quad(prev-1,prev,id,id-1);
        }
      }
      last = begin;
    }
    w.place(0,0,0,angle);
    w.turn(0,2.08,4.31,[[.077,-.048,.57],[.082,.045],[0,.046,.76]],
      w.low ? 6:8,lip,true);
    if ((i&1)===0) {
      w.block(0,1.894,4.121,.131,.135,.389,blue,.89);
      if (!w.low) w.block(0,1.892,4.326,.093,.088,.025,bronze,.84);
    }
    if (i%8===7) yield;
    w.place();
  }
  // Return the fascia into the dark coffered ceiling. The outer roll
  // overhangs it just enough to cast a thin shadow on the red paint.
  w.turn(0,0,0,[[0,2.06],[2.44,2.061,.38],[3.24,2.018,.41],[4.29,1.887,.57],
    [4.32,1.952,.74],[4.33,2.049],[4.33,2.099]],runs,earth);
  w.turn(0,0,0,[[4.32,1.981],[4.342,1.989],[4.342,2.011],[4.322,2.024]],runs,bronze);
  w.turn(0,0,0,[[4.319,2.046,.67],[4.349,2.065],[4.345,2.11],[4.311,2.112]],runs,blue);
  yield;
}

function crown(w: Workshop) {
  // A ridged glazed seat under a double gourd. The throat, bead and
  // pointed tip are separate turned profiles with a rolled rim.
  const n = w.low ? 12:20;
  w.turn(0,0,0,[[.686,5.292,.48],[.712,5.41],[.602,5.563],[.553,5.736],[.56,5.81]],n,jade);
  const shell: Ring[] = [
    [.566,5.677,.57],[.637,5.738],[.634,5.804],[.49,5.917],[.244,5.981],
    [.231,6.021,.65],[.344,6.104],[.451,6.232],[.476,6.365],
    [.402,6.532],[.201,6.708],[.186,6.78,.74],[.252,6.861],
    [.251,6.957],[.195,7.062],[.087,7.163],[0,7.581],
  ];
  w.turn(0,0,0,shell,n,bronze);
  for (const [y,r] of [[5.74,.653],[6.031,.268],[6.712,.222],[7.133,.139]]) {
    w.turn(0,y,0,[[r-.055,-.047,.5],[r,-.021],[r,.016],[r-.043,.047]],n,gilt);
  }
  if (w.low) return;
  for (let i=0; i<16; ++i) {
    w.place(0,0,0,i*tau/16);
    w.sweep([[0,5.365,.692,.032],[0,5.545,.621,.029],[0,5.714,.556,.026]],
      4,lip,.92,[1,0,0]);
  }
  w.place();
}

function rail(w: Workshop) {
  // A low reading bench, slatted back and small end returns. The
  // opening toward the path never receives a bench or a bottom rail.
  w.block(0,-.665,2.45,1.86,.101,.489,cedar,.95,w.low ? 0:.021);
  w.block(0,-.766,2.601,1.87,.136,.104,earth,.87);
  w.block(0,-.537,2.677,1.86,.069,.087,blue,.91);
  w.block(0,-.191,2.687,1.87,.086,.103,earth);
  w.block(0,-.111,2.687,1.91,.069,.144,walnut,1,w.low ? 0:.021);
  for (const d of [-1,1]) {
    w.block(.719*d,-.962,2.48,.12,.38,.325,earth,.78);
    w.block(.719*d,-.394,2.67,.081,.492,.087,cinnabar);
    if (!w.low) w.block(.719*d,-.074,2.679,.095,.021,.112,bronze);
  }
  const count = w.low ? 3:5;
  for (let j=0; j<count; ++j) {
    const x = 1.4*((j+.5)/count-.5);
    w.block(x,-.366,2.671,.046,.308,.048,walnut);
    if (!w.low) w.block(x,-.297,2.671,.163,.052,.058,bronze,.79);
  }
}

function bay(w: Workshop, j: number) {
  w.place(0,0,0,j*step);
  if (j) rail(w);
  w.block(0,1.815,2.575,2.181,.331,.338,key);
  w.block(0,1.593,2.576,2.166,.135,.282,earth,.88);
  w.block(0,1.675,2.762,1.924,.042,.071,bronze);
  w.block(0,1.946,2.754,1.921,.057,.069,jade);
  if (!w.low) for (const d of [-1,1]) {
    w.block(d*.773,1.421,2.579,.401,.234,.204,blue);
    w.block(d*.803,1.264,2.579,.233,.104,.173,walnut);
    w.block(d*.762,1.448,2.693,.262,.036,.061,gilt,.86);
  }
  // The measured column footprint lies at 22.5° to the face. Keep
  // the original bronze shoe that sits on the marble drum.
  w.place(0,0,0,(j+.5)*step);
  const segs = w.low ? 9:14;
  w.turn(0,0,2.8,[[.193,-.876,.53],[.187,-.654],[.168,1.349],[.184,1.892,.55]],segs,upright);
  w.turn(0,0,2.8,[[.209,-.882],[.217,-.836],[.195,-.778],[.184,-.719]],segs,foot);
  w.turn(0,0,2.8,[[.196,-.794],[.204,-.761],[.183,-.73]],segs,bronze);
  w.turn(0,0,2.8,[[.165,1.156],[.194,1.209],[.193,1.334]],segs,blue);
  w.turn(0,0,2.8,[[.185,1.183],[.201,1.212],[.193,1.236]],segs,gilt);
  w.block(0,1.432,2.8,.439,.243,.423,enamel,.86);
  w.block(0,1.632,2.922,.627,.163,.719,earth,.9);
  w.block(0,1.81,3.018,.244,.184,1.414,blue,.79);
  w.block(0,1.854,3.086,.747,.122,.211,jade,.72);
  if (!w.low) w.block(0,1.645,3.298,.412,.063,.039,bronze);
  if (j%2===0) {
    // Silk lanterns hang under the eave, outside the walking line.
    w.turn(0,0,3.653,[[.022,1.37],[.022,1.79]],6,patina);
    w.turn(0,0,3.653,[[.084,1.336],[.181,1.391],[.195,1.448],[.033,1.502]],8,bronze);
    w.turn(0,0,3.653,[[.107,.94],[.171,1.012],[.193,1.192],[.166,1.336],[.116,1.388]],10,shade);
    w.turn(0,0,3.653,[[.021,.749],[.037,.866],[.124,.906],[.145,.97],[.107,.994]],8,bronze);
  }
  w.place();
}

function desk(w: Workshop) {
  w.place(0,0,-.41,.27);
  w.block(0,-.34,0,1.674,.106,.862,walnut,1,.027);
  w.block(0,-.449,0,1.552,.158,.733,bark,.74);
  for (const x of [-.684,.684]) for (const z of [-.285,.285]) {
    w.block(x,-.79,z,.124,.724,.124,earth,.76);
  }
  // Bound books, open paper and inkstone under the roof.
  for (let i=0; i<3; i++) {
    w.block(.526,-.252+i*.08,.018,.341,.064,.517,pages);
    w.block(.526,-.211+i*.08,.018,.357,.017,.528,i===1 ? earth:blue);
  }
  w.block(-.287,-.281,-.077,.737,.017,.463,pages);
  w.block(-.556,-.249,.264,.22,.081,.111,ink);
  w.place();
}

export function* studyGeometry(low: boolean) {
  const w = new Workshop(low,low ? 13500:23800,low ? 14200:24600);
  yield* canopy(w);
  crown(w);
  yield;
  for (let j=0; j<8; ++j) {
    bay(w,j);
    yield;
  }
  desk(w);
  return w.finish();
}
