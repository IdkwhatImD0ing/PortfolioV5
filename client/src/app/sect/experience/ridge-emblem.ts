import { Vector3 } from "three";
import { Clay } from "./ridge-clay";
import { brass, bronze, gold, type Pigment, tau } from "./footgate-shop";

// Preserve props.SM_MOON, SM_SUN and the twelve points on the flags.
// The large emblem has two viewing faces. The small ones are applied
// over the existing timber roundels on either side of the inscription.
const silver: Pigment = [179,189,207,12];
const fillet: Pigment = [194,149,83,15];
const ebony: Pigment = [2,4,9,13];
const sealGold: Pigment = [215,126,33,1];
const crescentTip = (.34*.34+.86*.86-.74*.74)/(.68);
const a = Math.acos(-crescentTip/.86);
const b = Math.acos((.34-crescentTip)/.74);

function moon(w: Clay, size: number, rotate: boolean) {
  const z = rotate ? .032 : 0;
  const h = rotate ? .034 : .08*size;
  const n = w.fine ? 54:32;
  const profile = w.fine ?
    [[0,.59],[.025,.91],[.064,1.02],[.29,1.12],[.72,1.12],[.939,1.01],[.979,.89],[1,.58],
      [1,-.58],[.979,-.89],[.939,-1.01],[.72,-1.12],[.29,-1.12],[.064,-1.02],[.025,-.91],[0,-.59]] :
    [[0,.65],[.075,1],[.925,1],[1,.65],[1,-.65],[.925,-1],[.075,-1],[0,-.65]];
  const seg = profile.length;
  const point = (u: number, f: number, depth: number) => {
    const x = .86*Math.sin(a*u)*(1-f)+.74*Math.sin(b*u)*f;
    const y = (-.1-.86*Math.cos(a*u))*(1-f)+(.24-.74*Math.cos(b*u))*f;
    const thick = h*Math.min(1,(1-Math.abs(u))*6);
    return rotate ? new Vector3(-size*(y+.3),size*x,z+depth*thick) : new Vector3(x*size,y*size,z+depth*thick);
  };
  const curve = Array.from({length:n+1},(_,i)=>profile.map(([f,d])=>point(2*i/n-1,f,d)));
  const normal = new Vector3(), tangent = new Vector3(), section = new Vector3();
  let last = 0;
  for (let i=0; i<=n; i++) {
    let first = 0;
    for (let j=0; j<(i===0 || i===n ? 1:seg); j++) {
      const p = curve[i][j];
      if (i===0 || i===n) {
        normal.subVectors(p,curve[i ? n-1:1][j]);
      } else {
        tangent.subVectors(curve[i+1][j],curve[i-1][j]);
        section.subVectors(curve[i][(j+1)%seg],curve[i][(j+seg-1)%seg]);
        normal.crossVectors(tangent,section);
      }
      const v = w.point(p.x,p.y,p.z,normal.x,normal.y,normal.z,silver,
        .78+.22*Math.abs(profile[j][1]));
      if (!j) first = v;
    }
    if (i) for (let j=0; j<seg; j++) {
      const next = (j+1)%seg;
      if (i===1) w.tri(last,first+j,first+next);
      else if (i===n) w.tri(last+j,first,last+next);
      else w.quad(last+j,first+j,first+next,last+next);
    }
    last = first;
  }
  if (w.fine) for (const f of [.115,.865]) {
    // Two fine gilded fillets chase the silver. Stop before each tip.
    const wire = [];
    for (let i=2; i<n-1; i++) {
      const p = point(2*i/n-1,f,1.02);
      wire.push([p.x,p.y,p.z,.0087*size] as [number,number,number,number]);
    }
    w.sweep(wire,4,fillet,.88);
  }
}

function sun(w: Clay, size: number, plaque: boolean) {
  const z = plaque ? .032:0, depth = plaque ? .031:.06*size;
  const rows = [[.30,.048,.91],[.354,.041,1.02],[.542,.007,.74],[.56,.002,.49]];
  // In section a ray has two pitched shoulders and a central arris.
  const bevel = [[-1,.63],[-.88,1],[0,1.32],[.88,1],[1,.63],[1,-.63],[.88,-1],[0,-1.32],[-.88,-1],[-1,-.63]];
  const edge = w.fine ? bevel : [bevel[0],bevel[2],bevel[4],bevel[5],bevel[7],bevel[9]];
  for (let i=0; i<12; i++) {
    const theta = tau*i/12, c = Math.cos(theta), s = Math.sin(theta);
    let last = 0;
    for (let j=0; j<rows.length; j++) {
      const [r,width,t] = rows[j];
      let first = 0;
      for (let k=0; k<edge.length; k++) {
        const [x,d] = edge[k], prev = edge[(k+edge.length-1)%edge.length], next = edge[(k+1)%edge.length];
        const nx = (prev[1]-next[1])*depth*t, nz = (next[0]-prev[0])*width*size;
        const nr = Math.abs(nx)*.2+Math.abs(nz)*.062;
        const v = w.point((r*c-x*width*s)*size,(r*s+x*width*c)*size,z+d*t*depth,
          c*nr-s*nx,s*nr+c*nx,nz,sealGold,j===0 ? .65:1);
        if (!k) first = v;
      }
      if (j) for (let k=0; k<edge.length; k++) {
        const next = (k+1)%edge.length;
        w.quad(last+k,first+k,first+next,last+next);
      }
      last = first;
    }
    const tip = w.point(size*.56*c,size*.56*s,z,c,s,0,sealGold);
    for (let j=0; j<edge.length; j++) w.tri(tip,last+(j+1)%edge.length,last+j);
  }
  const n = w.fine ? 52:32;
  w.turn(0,0,z,[
    [0,-1.48*depth,.75],[.177*size,-1.48*depth],[.24*size,-1.11*depth],
    [.318*size,-1.1*depth],[.344*size,-.9*depth],[.344*size,.93*depth],
    [.32*size,1.19*depth],[.248*size,1.13*depth],[.181*size,1.45*depth],[0,1.45*depth],
  ],n,sealGold,true);
  for (const side of plaque ? [1] : [-1,1]) {
    const boss = plaque ? .155:.22;
    const lift = plaque ? .069:.091;
    w.turn(0,0,z+side*depth,[
      [0,-lift],[boss*.48,-lift*.88],[boss*.77,-lift*.67],[boss*.946,-lift*.33],
      [boss,0],[boss*.946,lift*.33],[boss*.77,lift*.67],[boss*.48,lift*.88],[0,lift],
    ],w.fine ? 28:16,gold,true);
    if (w.fine) {
      const h = z+1.26*depth*side;
      w.turn(0,0,h,[
        [.253*size,-.013,.7],[.268*size,-.017,.78],[.278*size,-.008],[.278*size,.008],
        [.268*size,.017,.91],[.253*size,.013,.72],[.253*size,-.013,.7],
      ],n,brass,true);
      for (let i=0; i<12; i++) {
        const a = (i+.5)*tau/12, r = .221*size;
        w.bump(gold,r*Math.cos(a),r*Math.sin(a),h,.014,.014,.018,1,6);
      }
    }
  }
}

function roundel(w: Clay, lunar: boolean) {
  w.place(lunar ? 4.662:-4.662,57.52,12.29);
  const n = w.fine ? 64:40;
  w.turn(0,0,0,[
    [.966,-.044,.61],[.953,.012,.77],[.805,.014,.69],[.724,.005,.76],[.21,.005,.78],[0,.008,.74],
  ],n,ebony,true);
  // Roll the metal lip around the board. The dark channel behind the
  // secondary string marks where the ring is fitted to the lacquer.
  w.turn(0,0,0,[
    [1.005,-.034,.53],[.999,-.014,.79],[.978,.006,.96],[.965,.031],[.931,.048],
    [.906,.048],[.889,.042,.91],[.876,.027,.77],[.873,.009,.57],
  ],n,sealGold,true);
  if (w.fine) {
    w.turn(0,0,0,[[.877,.008,.45],[.863,.027,.66],[.833,.027,.83],[.829,.01,.64]],n,bronze,true);
    w.turn(0,0,0,[[.831,.011,.58],[.823,.027],[.811,.024],[.806,.013,.67]],n,gold,true);
    for (let i=0; i<16; i++) {
      const t = tau*(i+.5)/16;
      w.bump(i%2===0 ? gold:brass,.926*Math.cos(t),.926*Math.sin(t),.047,.025,.025,.016,.91,6);
    }
  }
  if (lunar) moon(w,.76*1.003/1.06,true);
  else sun(w,.74*1.003/.56,true);
}

export function ridgeEmblem(low: boolean) {
  const w = new Clay(!low,false,true);
  // Tenon and lotus supporting the full-size emblem in the round.
  w.place(0,63.052,12);
  w.turn(0,0,0,[
    [.09,-.39,.51],[.09,-.018,.64],[.34,-.001,.63],[.363,.034,.88],
    [.32,.069],[.224,.128,.83],[.187,.157,.7],[.214,.208,.85],
    [.321,.267,.96],[.41,.314],[.419,.347],[.399,.368,.96],[0,.346,.7],
  ],w.fine ? 44:24,brass);
  w.turn(0,0,0,[[.058,.322,.52],[.072,.363,.6],[.06,1.59,.76]],12,bronze);
  if (w.fine) for (let i=0; i<12; i++) {
    const t = i*tau/12;
    w.place(0,63.052,12,t);
    w.form(gold,8,[
      [.185,.18,0,0,.51],[.214,.211,.033,.042,.61],[.311,.257,.046,.064,.91],
      [.384,.306,.05,.068,.97],[.427,.352,.031,.036],[.436,.395,0,0],
    ]);
  }
  w.place(0,64.56,12);
  moon(w,1.3,false);
  w.place(0,64.742,12);
  sun(w,1.3,false);
  for (const lunar of [false,true]) roundel(w,lunar);
  return w.cast();
}
