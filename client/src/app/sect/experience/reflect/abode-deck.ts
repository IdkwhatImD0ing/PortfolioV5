import { seededRandom } from "@/lib/sect/travel";
import { bronze, cedar, cinnabar, ebony, gilt, granite, marble, slate, type AbodeFrame } from "./abode-frame";

// The six round columns of the older platform. The two closest to
// the stairs are partly hidden. Fit the same joints on the wall side.
const posts = [-28.89, -25.49, -20.29, -15.49, -10.695, -7.89];
export function* gallery(m: AbodeFrame, low: boolean) {
  for (const x of posts) {
    const z = 8.906;
    m.box(slate,x,.13,z,1.22,.57,1.22,.076);
    m.box(granite,x,.451,z,1.07,.19,1.07,.048);
    m.turn(marble,x,z,[
      [.47,.506,.51],[.57,.511,.87],[.68,.422,1.04],[.74,.373,1],[.79,.369,.84],[.83,.404,.97],
    ],low ? 8 : 14);
    m.turn(bronze,x,z,[[.815,.362,.67],[.875,.296,1.12],[1.08,.286,.81],[1.13,.31,.96]],12);
    if (!low) m.turn(gilt,x,z,[[1.047,.305,.94],[1.085,.305,1.11]],12);
    // Capital, transverse blocks and the bearing directly under the
    // continuous girder. The short returns keep the end grain visible.
    m.turn(bronze,x,z,[[4.03,.275,.82],[4.18,.283,.93],[4.24,.343,.78]],12);
    m.box(cinnabar,x,4.28,z,.747,.214,.68,.043);
    m.box(ebony,x,4.461,z,.82,.193,1.43,.041);
    m.box(cinnabar,x,4.655,z,1.67,.21,.54,.047);
    m.box(ebony,x,4.829,z,1.39,.156,.74,.033);
    for (const side of [-1,1]) {
      m.box(cinnabar,x+side*.53,4.527,z,.29,.293,.473,.052);
      m.box(bronze,x+side*.64,4.811,z,.303,.196,1.03,.026);
      m.box(cinnabar,x+side*.64,4.925,z,.379,.098,.816,.017);
      if (!low) m.box(gilt,x+side*.64,4.811,z+.518,.151,.098,.011);
    }
    yield;
  }
  // Mouldings on the gallery's rim. The rail bases sit on the top
  // stone edge, not on the walkway boards.
  m.box(ebony,-17.64,5.212,9.196,23.67,.57,.273,.047);
  m.box(cinnabar,-17.64,5.46,9.269,23.76,.111,.28,.025);
  m.box(granite,-17.64,5.726,9.188,23.68,.43,.232,.049);
  m.box(marble,-17.64,5.932,9.205,23.77,.153,.317,.026);
  for (const [left,right] of [[-29.36,-24.87],[-20.92,-5.89]]) {
    const n = Math.round((right-left)/2.06);
    const w = (right-left)/n;
    for (let i=0; i<n; ++i) {
      const x = left+(i+.5)*w;
      m.box(cedar,x,5.219,9.328,w-.086,.351,.061,.017,0,0,.71);
      m.box(ebony,x,5.221,9.359,w-.196,.24,.038,.014);
      m.box(granite,x,5.728,9.295,w-.012,.277,.064,.018);
      m.box(bronze,x+w*.5-.052,5.218,9.33,.078,.49,.091,.015);
      if (!low) {
        m.box(gilt,x,5.222,9.386,.169,.118,.028,.014);
        for (const side of [-1,1]) m.box(bronze,x+side*w*.235,5.219,9.38,w*.344,.041,.017);
      }
    }
    yield;
  }
  for (const x of [-29.39,-5.89]) {
    m.box(ebony,x,5.217,4.905,.18,.58,8.68,.034);
    m.box(cinnabar,x,5.46,4.905,.215,.138,8.68,.016);
    m.box(granite,x,5.75,4.905,.159,.417,8.68,.039);
    m.box(marble,x,5.944,4.905,.241,.132,8.68,.022);
  }
  const random = seededRandom(246);
  const count = 49, width = 23.31/count;
  for (let i=0; i<count; ++i) {
    const x = -29.29+(i+.5)*width;
    const joint = 3.21 + 3.52*random();
    for (const [a,b] of [[.68,joint],[joint,9.12]]) {
      m.box(cedar,x,5.982,(a+b)*.5,width-.0007,.081,b-a-.001,0,0,0,1.14);
    }
    if (i%8===0) yield;
  }
}
