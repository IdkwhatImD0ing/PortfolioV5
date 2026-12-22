import type { BufferGeometry } from "three";
import { brass, bronze, celadon, gold, green, iron, rosso, type Pigment, type Workshop } from "./footgate-shop";
import type { FootArea } from "./footgate-sites";

// Each compound has its own workshops. The mirror uses silvered bronze
// and jade, the hall black-blue tile and oxblood, the pagoda lime green
// glaze and gilding, the cave garden blue-green tile and russet timber.
type Tint = [number, number, number];
const palettes = {
  mirror:  [[.81,1.14,2.86], [.83,1.16,.91], [.78,.94,.96], [.92,1.25,.81]],
  mission: [[.94,.84,.69],   [.76,.49,.67],  [.78,.64,.58], [3.44,.36,.21]],
  library: [[1.07,1.12,1.1],[1.28,1.23,.87],[1,.89,.82],   [1.34,1.28,.77]],
  abode:   [[.93,1.13,1.49],[.76,.72,1.17], [.72,.87,1],   [.63,.62,.92]],
} satisfies Record<Exclude<FootArea,"gate">,[Tint,Tint,Tint,Tint]>;

export function localPigments(g: BufferGeometry, area: FootArea) {
  if (area === "gate") return;
  const [metal,tile,lacquer,paint] = palettes[area];
  const mix = [null,metal,tile,null,lacquer,paint,tile,tile,null,paint];
  const { color, inlay } = g.attributes;
  const rgb = color.array, trim = inlay.array;
  for (let i=0; i<color.count; i++) {
    const tint = mix[trim[i*4+2]];
    if (!tint) continue;
    for (let k=0; k<3; k++) rgb[i*3+k] = Math.min(255,Math.round(rgb[i*3+k]*tint[k]));
  }
}

function mirror(w: Workshop) {
  // A ring with an open sky around the suspended pearl. The two
  // counter-curves spring out of a bronze saddle on the ridge.
  w.turn(0,9.401,0,[[.271,-.019,.76],[.293,.061],[.232,.103],[.131,.129]],14,bronze);
  w.turn(0,9.96,0,[[.332,-.046],[.419,-.044],[.442,0],[.419,.044],
    [.332,.046],[.314,0],[.332,-.046]],24,brass,true);
  w.turn(0,9.96,0,[[0,-.138],[.102,-.087],[.142,.016],[.085,.108],[0,.145]],12,gold);
  w.turn(0,9.96,0,[[.024,.081],[.024,.348]],7,bronze);
  for (const s of [-1,1]) w.sweep([[.211*s,9.653,0,.067],[.423*s,9.588,0,.091],
    [.593*s,9.602,0,.083],[.737*s,9.682,0,.069],[.813*s,9.807,0,.042],
    [.828*s,9.909,0,.014]],7,celadon);
}

function mission(w: Workshop) {
  for (const s of [-1,1]) {
    w.sweep([[3.16*s,9.446,0,.075],[3.591*s,9.547,0,.119],[3.817*s,9.732,0,.077],
      [3.851*s,9.894,0,.044],[3.782*s,10.013,0,.011]],8,bronze);
    w.sweep([[3.47*s,9.483,0,.055],[3.617*s,9.726,0,.06],[3.606*s,9.851,0,.017]],6,brass);
    const x = 4.809*s;
    w.turn(x,5.692,0,[[.021,-.447],[.021,.09]],6,bronze);
    w.turn(x,5.415,0,[[.057,-.102],[.114,-.04],[.107,.037],[.055,.109]],8,brass);
    w.turn(x,5.311,0,[[.105,-.551,.68],[.079,-.105],[.049,.046]],9,rosso);
  }
}

function library(w: Workshop) {
  // The stepped drum and rings echo the pagoda spire over the archive.
  w.turn(0,9.431,0,[[.362,-.054,.62],[.342,.101],[.259,.142],[.219,.242],[.118,.341]],14,green);
  for (let i=0; i<4; i++) {
    const r = .283-.044*i;
    w.turn(0,9.656+i*.117,0,[[r*.61,-.095,.62],[r,-.016],[r-.019,.019],[r*.51,.042,.74]],14,brass);
  }
  w.turn(0,10.07,0,[[.109,-.053],[.133,.062],[.084,.161],[.013,.319]],12,gold);
}

const silk: Pigment = [255,123,41,10];
export const gardenLight = [3.093,4.55,.203] as const;
function abode(w: Workshop) {
  // Two small lamps under the open braces. The shell and spill share
  // the same local origin, even at the opposite side of the gateway.
  const [u,y,z] = gardenLight;
  for (const s of [-1,1]) {
    const x = s*u;
    w.block(x,5.308,.118,.129,.172,.286,bronze);
    w.turn(x,y,z,[[.022,.352],[.022,.77]],6,iron);
    w.turn(x,y,z,[[.227,.274,.61],[.217,.319],[.128,.381],[.035,.479]],12,bronze);
    w.turn(x,y,z,[[.18,-.302],[.216,-.262],[.257,-.153],[.272,-.031],[.267,.121],
      [.234,.221],[.183,.296]],16,silk);
    w.turn(x,y,z,[[.052,-.421,.61],[.114,-.343],[.214,-.327],[.225,-.284],[.157,-.263]],12,bronze);
    w.turn(x,y,z,[[.061,-.878,.72],[.041,-.502],[.062,-.431],[.047,-.386]],8,rosso);
    w.turn(x,y,z,[[.063,-.526],[.069,-.484]],8,brass);
  }
}

export function ornaments(w: Workshop, area: FootArea) {
  switch (area) {
    case "mirror": mirror(w); break;
    case "mission": mission(w); break;
    case "library": library(w); break;
    case "abode": abode(w); break;
  }
}
