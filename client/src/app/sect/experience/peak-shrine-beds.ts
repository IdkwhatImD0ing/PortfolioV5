import { type Pigment, type P, Workshop } from "./footgate-shop";
import type { Peak } from "./peak-shrine-sites";

export const course: Pigment = [73,66,53,0];
export const ash: Pigment = [113,104,83,0];
export const joint: Pigment = [32,28,22,0];
export const lintel: Pigment = [61,18,6,1];
export const lacquer: Pigment = [122,22,9,1];
export const oak: Pigment = [43,12,6,1];
export const brass: Pigment = [164,75,14,2];
export const bronze: Pigment = [82,38,12,2];
export const slate: Pigment = [14,21,23,3];
export const teal: Pigment = [9,44,39,3];
export const sleeve: Pigment = [66,25,6,4];
export const lantern: Pigment = [250,132,38,5];

/** One face of a polygonal stone step or architrave. Width tapers to
 * the centre to keep the silhouette exact and the joints closed. */
export function band(w: Workshop, n: number, ap: number, y: number, h: number,
                     c: Pigment, light: number, depth: number, cap = false) {
  const x = Math.tan(Math.PI/n)*ap;
  const r = Math.max(ap-depth,.015), e = r*x/ap;
  const l: P = [-x,y,ap], b: P = [x,y,ap], a: P = [-x,y+h,ap], d: P = [x,y+h,ap];
  w.face(l,b,d,a,c,.71*light,light);
  w.face(a,d,[e,y+h,r],[-e,y+h,r],c,light,light*.79);
  if (cap) w.face([-e,y,r],[e,y,r],b,l,c,.59*light,.69*light);
}

function wall(w: Workshop, length: number, z: number, rail: boolean) {
  const width = rail ? .21:.242;
  w.block(0,.11,z,length,.22,width,course,.81);
  w.block(0,.783,z,length,.121,width,ash,.96);
  const bays = w.low ? 4:6;
  const gap = length/bays;
  for (let j=0; j<bays; j++) {
    const x = gap*j-length*.5;
    w.block(x,.483,z,.255,.956,.255,ash,.9);
    if (w.low) continue;
    w.block(x,.969,z,.311,.156,.311,course,.99,.05);
    w.block(x+.5*gap,.414,z,gap-.197,.448,.091,course,.83);
  }
}

/** The Forge terrace is on an abrupt fall. The bottom edge of its front
 * parapet is more than eleven metres over the rock at the left corner.
 * Carry it on stepped, deep masonry piers embedded in the measured slope. */
function retainingWall(w: Workshop, hx: number, front: number, back: number) {
  const step = hx*.4;
  const lips = [12.23,9.41,5.81,5.67,8.98];
  const thick = [6.59,4.46,2.74,2.83,4.52];
  for (let j=0; j<5; j++) {
    const x = j*step-hx+.5*step;
    const h = lips[j], d = thick[j];
    w.block(x,-.51*h-.285,front-1.28,step-.024,h-.48,2.15,course,.57);
    w.block(x,-.51*d-.26,.5*(front-back)-1.18,step-.024,d-.34,front+back-2.54,joint,.59);
    w.block(x,-.99,front-.234,step-.051,.411,.329,course,.8);
    if (w.low) continue;
    w.block(x,-.53*h-.285,front-.115,.322,h-.38,.324,course,.74);
    for (let m=2; m<h-.5; m++) {
      w.block(x,-m,front-.217,step-.032,.052,.075,joint,.52);
    }
  }
}

export function terrace(w: Workshop, peak: Peak) {
  const { sides:n, tall, depth, tiers } = peak;
  const hx = tall ? 4.4:5.5, front = tall ? 5.8:7, back = tall ? 4.4:4.8;
  const length = front+back, centre = (front-back)*.5;
  const tower = tiers>=3;
  w.place();
  if (tall) retainingWall(w,hx,front,back);
  else w.block(0,-depth*.5-.11,centre,2*hx-.31,depth-.16,length-.31,course,.73);
  w.block(0,-.472,centre,2*hx-.073,.384,length-.073,joint,.78);
  w.block(0,-.151,centre,2*hx+.054,.302,length+.054,ash,.91,w.low ? 0:.059);
  for (let j=0; j<4; j++) {
    w.place(0,0,centre,j*Math.PI*.5);
    wall(w,(j%2 ? length:2*hx)-.26,(j%2 ? hx:length*.5)-.13,!tower);
  }
  const h = tower ? .9:.7;
  const ap = (tower ? 4.1:3.8)*Math.cos(Math.PI/n);
  for (let i=0; i<n; i++) {
    w.place(0,0,0,2*Math.PI*i/n);
    band(w,n,ap-.087,0,h-.174,course,.74,.178);
    band(w,n,ap,h-.174,.174,ash,.93,ap);
    // The small open centre is completely inside the tower or the pier.
    if (!w.low) band(w,n,ap+.018,.038,.113,joint,.79,.117);
  }
  w.place();
  const count = tower ? 5:4;
  for (let j=0; j<count; j++) {
    const u = h*(j+1)/count;
    w.block(0,u*.5,ap+.346*(count-j-.5),tower ? 2.1:2.24,u,.356,ash,j%2 ? .86:.95);
  }
}
