import { type Knot, tau } from "./footgate-shop";
import {
  bronze, cover, enamel, gilt, jade, patina, shoulder,
  step, storeys, type Storey,
} from "./scripture-plan";
import type { Timber } from "./scripture-timber";

const peak = storeys[6].floor+storeys[6].crown;

/** Roof crests and windbells, each on the right hand hip of its bay.
 * A recurved fish fin at the tip, a scrolled back with paired eyes and
 * a little copper bell beneath. The bells are hollow, open to below. */
export function hip(w: Timber, s: Storey) {
  const z = s.eave+.409, y = s.floor+s.low+.55;
  w.place(z*shoulder,y,z,step/2);
  const n = w.low ? 5:9;
  w.sweep([
    [0,.169,-.64,.028],[0,.199,-.43,.105],[0,.258,-.25,.141],
    [0,.316,-.163,.11],[0,.354,-.083,.123],[0,.292,.037,.099],[0,.287,.159,.054],
  ],n,jade,.91,[1,0,0]);
  w.sweep([
    [0,.202,-.309,.079],[0,.314,-.352,.081],[0,.429,-.397,.056],
    [0,.483,-.473,.033],[0,.523,-.61,.004],
  ],n,cover,1.14,[1,0,0]);
  if (!w.low) for (const side of [-1,1]) {
    w.sweep([
      [side*.068,.201,-.27,.053],[side*.102,.273,-.315,.056],
      [side*.143,.342,-.446,.038],[side*.157,.347,-.573,.004],
    ],6,jade,1.09,[1,0,0]);
    w.turn(side*.101,.382,-.064,[[0,-.041],[.037,-.014],[.035,.028],[0,.049]],6,bronze);
  }
  w.turn(0,-.784,-.194,[
    [.13,.082],[.144,.097],[.151,.129],[.109,.169],[.081,.299],[.07,.341],[0,.385],
  ],n,bronze);
  w.block(0,-.268,-.194,.027,.326,.027,patina,.91);
  w.turn(0,-.793,-.194,[[0,-.08],[.039,0],[.034,.055],[.013,.114],[.013,.291]],n,gilt);
  if (w.low) return;
  w.turn(0,-.784,-.194,[[.094,.267],[.108,.271],[.105,.284],[.082,.293]],n,gilt);
  w.sweep([[0,-.858,-.194,.008],[0,-.949,-.194,.012],[0,-1.029,-.194,.004]],4,bronze,.86,[1,0,0]);
  w.face([0,-1.132,-.194],[.053,-1.021,-.181],[0,-.951,-.194],[-.053,-1.021,-.207],bronze,.83,1.03);
  w.face([-.053,-1.021,-.207],[0,-.951,-.194],[.053,-1.021,-.181],[0,-1.132,-.194],bronze,.83,.91);
}

function lotus(w: Timber, y: number, r: number, h: number, count: number, out: boolean) {
  for (let i=0; i<count; i++) {
    const a = tau*(i+(out ? 0:.5))/count;
    w.place(0,y+peak,0,a);
    let prev = 0;
    const cuts = w.low ? 3:7;
    for (let j=0; j<=cuts; j++) {
      const v = j/cuts;
      const s = Math.sin(.875*v*Math.PI+.39);
      const reach = r*(.68+.34*v);
      const width = r*(.026+.97*Math.abs(s))*Math.PI/count;
      const y = h*(out ? v*v:1-v*v);
      const n = out ? 1:-1;
      const index = w.point(-width,y,reach*.96,-.61,-n*.6,1,bronze,.64);
      w.point(0,y-h*.165*n*s,reach,0,-n*.63,1,gilt,1.03);
      w.point(width,y,reach*.96,.61,-n*.6,1,bronze,.72);
      if (j) for (let k=0; k<2; k++) {
        if (out) w.quad(prev+k,prev+k+1,index+k+1,index+k);
        else w.quad(prev+k,index+k,index+k+1,prev+k+1);
      }
      prev = index;
    }
  }
  w.place(0,peak);
}

/** Cast bronze cha with a hollow lotus base, seven stepped umbrellas
 * and a flame-shaped jewel. One piece at the apex of the upper roof. */
export function spire(w: Timber) {
  const n = w.low ? 18:37;
  w.place(0,peak);
  w.turn(0,0,0,[
    [1.16,-1.65,.65],[1.225,-1.46,.77],[1.061,-1.282,.89],[.967,-.719],
    [.859,-.546],[.827,-.273],[.873,.207],
  ],n,patina);
  w.turn(0,0,0,[
    [.865,-.361],[1.197,-.228],[1.338,-.139],[1.347,-.027],[1.314,.031],
    [1.064,.108],[.891,.223],[.87,.356],[.732,.511],[.574,.637],[.526,.771],
  ],n,bronze);
  lotus(w,-.611,1.316,.543,w.low ? 12:24,true);
  lotus(w,.03,1.207,.546,w.low ? 12:24,false);
  w.turn(0,0,0,[
    [.603,.465],[.638,.59],[.583,.721],[.349,.993],[.224,3.829],[.306,4.131],[0,4.158],
  ],n,patina);
  for (let j=0; j<7; j++) {
    const z = .934+.386*j, r = 1.142-.086*j;
    const m = .361-.013*j;
    w.turn(0,z,0,[
      [m,-.092,.49],[.617*r,-.058,.71],[r,-.012],[r+.015,.047],
      [.867*r,.091],[.684*r,.127],[m,.19,.72],
    ],n,j%3 ? bronze:gilt);
    if (!w.low) w.turn(0,z,0,[[r+.01,.012],[r+.031,.023],[r,.052]],n,gilt);
  }
  w.turn(0,0,0,[
    [.291,3.447],[.339,3.516],[.281,3.636],[.279,3.787],[.851,3.904],
    [.934,3.982],[.834,4.06],[.576,4.139],[.304,4.25],[.223,4.309],
  ],n,bronze);
  lotus(w,3.728,.916,.391,12,true);
  w.turn(0,0,0,[
    [.206,4.271],[.183,4.433],[.294,4.461],[.391,4.636],[.352,4.847],
    [.224,4.996],[.138,5.037],[.136,5.172],[.079,5.31],[0,5.857],
  ],n,gilt);
  if (!w.low) {
    // The eight bronze stays clear the skirt. Keep a catenary between
    // the sockets, with enough thickness to hold a pixel on approach.
    for (let i=0; i<8; i++) {
      w.place(0,peak,0,i*step+step/2);
      const cord: Knot[] = [];
      for (let j=0; j<=9; j++) {
        const v = j/9;
        cord.push([0,3.889-8.276*v-.289*Math.sin(Math.PI*v),.863+5.402*v,.0322]);
      }
      w.sweep(cord,6,bronze,.87,[1,0,0]);
      for (const level of [0,3.93]) {
        const radius = level ? .86:1.317;
        w.turn(0,level-.079,radius,[[0,-.185],[.071,-.046],[.073,.047],[0,.107]],7,bronze);
      }
    }
  }
  w.place(0,peak);
  w.turn(0,0,0,[[.342,4.521],[.376,4.537],[.374,4.566]],n,enamel);
}
