import { type Mesh, Vector3 } from "three";
import {
  brass, bronze, gold, green, indigo, type P, type Pigment, rosso, wood, Workshop,
} from "./footgate-shop";
import { rafterRuns } from "./ridge-sites";
import { ridgeReturns } from "./ridge-returns";

// Reuse the paint, the gate's measured indirect light field and the
// attendant shader. All the UVs below address the original mineral
// paint study in scripts/paint-gate.mjs, including its metal coverage.
const panel: Pigment = [9,42,39,4];
const jade: Pigment = [8,54,44,0];
const azurite: Pigment = [8,29,49,0];
const key: Pigment = [7,42,37,5];
// Same timber in the diffuse solve. Tag the exposed face for the painted border.
const underside: Pigment = [wood[0],wood[1],wood[2],6];

function floret(w: Workshop, x: number, y: number, z: number, rx: number, ry: number,
                light: number, cool: boolean) {
  const u = cool ? 1418:470;
  const a = w.point(x-rx,y-ry,z,0,0,1,panel,light,(u-76)/1536,172/768);
  w.point(x+rx,y-ry,z,0,0,1,panel,light,(u+76)/1536,172/768);
  w.point(x+rx,y+ry,z,0,0,1,panel,light,(u+76)/1536,20/768);
  w.point(x-rx,y+ry,z,0,0,1,panel,light,(u-76)/1536,20/768);
  w.quad(a,a+1,a+2,a+3);
}

/** Each knot is a station, lower edge and upper edge, in metres.
 * The rising arm sits in the notch between two small bearing blocks.
 * The lower chamfer of the inner arm is left in red ochre. */
const armShape = [
  [0,-.090,.170],[.229,-.09,.17],[.282,-.09,.175],[.312,-.086,.198],
  [.376,-.067,.261],[.441,-.039,.327],[.478,-.016,.34],[.516,.012,.34],
  [.558,.077,.34],[.602,.125,.34],[.677,.165,.34],[.741,.205,.34],[.76,.216,.34],
];

function arm(w: Workshop, d: number, raised: boolean) {
  const offset = raised ? .18:0, scale = raised ? 1:.88;
  const front = d+.145, back = d-.145;
  const half = w.low ? armShape.filter((_,i)=>[0,2,5,7,9,12].includes(i)) : armShape;
  const rows = [...half.slice(1).reverse().map(([x,lo,hi])=>[-x,lo,hi]),...half];
  const c = raised ? jade:rosso, a = raised ? 1.29:.99;
  let prev = 0;
  for (let j=0; j<rows.length; j++) {
    const [u,low,high] = rows[j];
    const x = scale*u, lo = offset+low, hi = offset+high;
    const p = rows[j-1] ?? rows[j], q = rows[j+1] ?? rows[j];
    const dx = scale*(q[0]-p[0]);
    const rise = (q[2]-p[2])/dx, fall = (q[1]-p[1])/dx;
    // The gold of the bevel follows the silhouette. The centre strip
    // carries a run of three linked flowers and continuous painted edges.
    const s = (596+u*544)/1536;
    const face = raised ? panel:c;
    const f = w.point(x,lo+.024,front,0,0,1,face,a,s,.991);
    w.point(x,hi-.019,front,0,0,1,face,.87*a,s,.756);
    w.point(x,hi-.019,front,-rise,1,1,brass,.92*a);
    w.point(x,hi,front-.019,-rise,1,1,brass,.72*a);
    w.point(x,hi,front-.019,-rise,1,0,c,.62*a);
    w.point(x,hi,back,-rise,1,0,c,.43*a);
    w.point(x,hi,back,0,0,-1,c,.38*a);
    w.point(x,lo,back,0,0,-1,c,.54*a);
    const base = raised ? key:underside;
    w.point(x,lo,back,fall,-1,0,base,.63*a,1.98*u,0);
    w.point(x,lo,front-.024,fall,-1,0,base,.92*a,1.98*u,1);
    w.point(x,lo,front-.024,fall,-1,1,raised ? brass:bronze,.97*a);
    w.point(x,lo+.024,front,fall,-1,1,raised ? brass:bronze,a);
    if (j) for (let i=0; i<12; i+=2) w.quad(prev+i,f+i,f+i+1,prev+i+1);
    if (!j || j===rows.length-1) {
      const nx = j ? 1:-1;
      const z = w.point(x,lo,back,nx,0,0,c,.73*a);
      w.point(x,hi,back,nx,0,0,c,.66*a);
      w.point(x,hi,front-.019,nx,0,0,c,.84*a);
      w.point(x,hi-.019,front,nx,0,0,c,a);
      w.point(x,lo+.024,front,nx,0,0,c,a);
      w.point(x,lo,front-.024,nx,0,0,c,.89*a);
      for (let k=1; k<5; k++) {
        if (j) w.tri(z,z+k,z+k+1);
        else w.tri(z,z+k+1,z+k);
      }
    }
    prev = f;
  }
  if (!w.low) {
    // Raised gilt string under the painted panel, in the same plane as
    // the older beam. Bury both ends so the cut of the wire is hidden.
    w.sweep(rows.map(([u,h])=>[
      scale*u*.982,offset+h+.034,front+(Math.abs(u)>.75 ? -.006:.002),.012,
    ]),5,brass,.9*a);
  }
}

function bearing(w: Workshop, x: number, z: number, y: number, r: number) {
  const a = r*.649, b = y+.235*r, t = y+.676*r, back = z-.83*r, front = z+.83*r;
  const l = x-r, h = x+r;
  w.face([x-a,y,front],[x+a,y,front],[h,b,front],[l,b,front],wood,.64,.85);
  w.face([l,b,front],[h,b,front],[h,t,front],[l,t,front],rosso,.92,.74);
  w.face([h,b,back],[l,b,back],[l,t,back],[h,t,back],wood,.54);
  w.face([x+a,y,back],[x-a,y,back],[l,b,back],[h,b,back],wood,.49);
  w.face([l,b,back],[l,b,front],[l,t,front],[l,t,back],rosso,.75);
  w.face([h,b,front],[h,b,back],[h,t,back],[h,t,front],rosso,.75);
  w.face([x-a,y,back],[x-a,y,front],[l,b,front],[l,b,back],rosso,.74);
  w.face([x+a,y,front],[x+a,y,back],[h,b,back],[h,b,front],rosso,.74);
  w.face([x-a,y,back],[x+a,y,back],[x+a,y,front],[x-a,y,front],wood,.66);
  w.face([l,t,front],[h,t,front],[h,t,back],[l,t,back],wood,.67);
  w.block(x,y+.545*r,z,2.046*r,.073*r,1.705*r,brass,.79);
}

function beamEnd(w: Workshop, reach: number) {
  const front = reach+.136;
  const h = .38;
  w.block(0,h,reach-.61,.31,.218,1.43,rosso,.74);
  w.block(0,h,front-.029,.342,.253,.077,bronze,1.08,.014);
  w.block(0,h,front+.012,.334,.242,.02,brass,1.28);
  w.block(0,h,front+.03,.289,.206,.027,indigo,.95);
  floret(w,0,h,front+.047,.115,.101,1.28,true);
  if (!w.low) {
    for (const side of [-1,1]) {
      w.block(side*.128,h,front+.044,.012,.208,.009,brass,.84);
      w.block(0,h+side*.113,front+.023,.306,.008,.007,gold,.87);
      w.block(side*.159,h-.023,reach-.306,.014,.145,.623,azurite,.77);
      w.block(side*.166,h-.066,reach-.307,.008,.017,.633,brass,.71);
    }
  }
  w.turn(0,h,front,[
    [.058,.041,.58],[.051,.055,.97],[.044,.058,1.18],[.033,.065,1.15],[.022,.08,1.12],[0,.086,.96],
  ],w.low ? 6:14,gold,true);
  if (!w.low) w.turn(0,h,front,[
    [.024,.071,.89],[.027,.08],[.021,.093],[0,.1],
  ],12,gold,true);
}

function bracket(w: Workshop, x: number, y: number, reach: number) {
  w.place(x,y,12);
  bearing(w,0,.7,-.22,.34);
  const front = reach-.283;
  w.block(0,.015,.724,.286,.273,.665,green,.57);
  w.block(0,.253,(.392+front)/2,.286,.236,front-.392,green,.78);
  w.face([-.143,-.116,1.051],[.143,-.116,1.051],[.143,.135,front],[-.143,.135,front],wood,.61);
  for (const side of [-1,1]) {
    const x = side*.143;
    const a = w.point(x,-.116,1.051,side,0,0,green,.7);
    w.point(x,.135,1.051,side,0,0,green,.65);
    w.point(x,.135,front,side,0,0,green,.79);
    if (side>0) w.tri(a,a+1,a+2);
    else w.tri(a,a+2,a+1);
    bearing(w,side*.58,reach-.38,.51,.141);
    w.block(side*.55,.655,reach-.35,.19,.126,.48,azurite,.64);
    if (!w.low) {
      floret(w,side*.55,.651,reach-.107,.079,.06,.91,false);
      w.block(side*.55,.609,reach-.349,.198,.011,.489,brass,.74);
    }
  }
  arm(w,1.05,false);
  arm(w,reach-.39,true);
  beamEnd(w,reach);
}

/** Pick up the real rafter-end transforms directly from the squared
 * stock. Width and pitch change slightly at the sides of the gate. */
function rafterEnds(w: Workshop, mesh: Mesh) {
  const g = mesh.geometry, index = g.index!.array, position = g.attributes.position;
  const p = new Vector3(), q = new Vector3(), lo = new Vector3(), hi = new Vector3();
  for (const [first,last] of rafterRuns) for (let i=first; i<last; i+=36) {
    p.fromBufferAttribute(position,index[i]).applyMatrix4(mesh.matrixWorld);
    lo.copy(p); hi.copy(p);
    let dx = 0, dz = 0;
    for (let j=i+1; j<i+36; j++) {
      q.fromBufferAttribute(position,index[j]).applyMatrix4(mesh.matrixWorld);
      lo.min(q); hi.max(q);
      const l = p.distanceToSquared(q);
      if (l>.0008 && l<.001) { dx = p.x-q.x; dz = p.z-q.z; }
    }
    if (!dx && !dz) continue;
    const x = .5*(lo.x+hi.x), y = .5*(lo.y+hi.y), z = .5*(lo.z+hi.z);
    const cx = y>58 ? 0:Math.sign(x)*(y>55 ? 9.866:13.939);
    const dir = (x-cx)*dx+(z-12)*dz<0 ? -1:1;
    w.place(x,y,z,Math.atan2(dir*dx,dir*dz));
    floret(w,0,0,.019,y>58 ? .05:.048,.041,1.18,i%72<36);
  }
}

export function gateBracketGeometry(low: boolean, plates?: Mesh) {
  const w = new Workshop(low,low ? 18_000:48_000,low ? 13_500:54_000);
  const central: P[] = [], sides: P[] = [];
  for (let i=-4; i<=4; i++) central.push([i*1.66,59.645,12]);
  for (const sign of [-1,1]) for (const dx of [-1.56,0,1.56]) {
    sides.push([sign*(9.85+dx),55.18,12],[sign*(14.04+dx),52.55,12]);
  }
  w.repeat(central,(x,y)=>bracket(w,x,y,2.03));
  w.repeat(sides,(x,y)=>bracket(w,x,y,1.6));
  if (plates) rafterEnds(w,plates);
  ridgeReturns(w);
  const g = w.finish();
  g.setAttribute("bay",g.attributes.inlay);
  g.deleteAttribute("inlay");
  return g;
}
