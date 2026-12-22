/**
 * Pierced cloud screens between the original wing beams. Work in metres
 * about the centre of an inner opening. The narrower outer screens have
 * the same tenon heights. The depth and the backs are visible on return.
 */
import { BufferAttribute, BufferGeometry, Matrix4 } from "three";

export function fretStations() {
  const inner = 14.898 * .45, edge = 14.898;
  const mid = inner + (edge-inner)/1.82;
  const marks: Matrix4[] = [];
  for (const sign of [-1,1]) {
    const outer = (edge-mid-1.17)/(mid-inner-1.17);
    marks.push(
      new Matrix4().setPosition(sign*.5*(mid+inner),53.2,12),
      new Matrix4().makeScale(outer,1,1).setPosition(sign*.5*(edge+mid),50.56,12),
    );
  }
  return marks;
}

// Linear reflectance, leaf, roughness. The very dark ground behind a
// highlight is a different pigment from the leaf laid over it.
export type Paint = readonly [number,number,number,number,number,number?];
const red: Paint = [84,9,4,0,104];
const heart: Paint = [31,5,2,0,152];
const indigo: Paint = [5,18,34,0,113];
const blue: Paint = [10,51,61,0,106];
const mist: Paint = [51,104,99,0,103];
const jade: Paint = [9,100,86,0,67];
const alloy: Paint = [98,43,8,1,118];
const gold: Paint = [201,107,26,1,91];
const leaf: Paint = [239,166,49,1,77];
const shell: Paint = [103,167,145,0,82,1];

type Knot = [number,number,number]; // x, y, half-width
const tau = Math.PI*2;

export class Carver {
  readonly positions: Float32Array;
  readonly normals: Int16Array;
  readonly pigments: Uint8Array;
  readonly finish: Uint8Array;
  readonly index: Uint16Array;
  v = 0;
  e = 0;
  sign = 1;
  side = 1;
  low: boolean;
  constructor(low: boolean, n = low ? 2700 : 6520) {
    this.low = low;
    this.positions = new Float32Array(n*3);
    this.normals = new Int16Array(n*3);
    this.pigments = new Uint8Array(n*3);
    this.finish = new Uint8Array(n*4);
    this.index = new Uint16Array(n*6);
  }

  point(x: number, y: number, z: number, a: number, b: number, c: number, col: Paint, ao: number) {
    const i = this.v++, p = i*3, q = i*4;
    const k = 32767/Math.sqrt(a*a+b*b+c*c);
    this.positions[p] = this.sign*x;
    this.positions[p+1] = y;
    this.positions[p+2] = this.side*z;
    this.normals[p] = Math.round(a*k)*this.sign;
    this.normals[p+1] = Math.round(b*k);
    this.normals[p+2] = Math.round(c*k)*this.side;
    this.pigments[p] = col[0];
    this.pigments[p+1] = col[1];
    this.pigments[p+2] = col[2];
    this.finish[q] = col[4];
    this.finish[q+1] = Math.round(255*ao);
    this.finish[q+2] = col[3];
    this.finish[q+3] = col[5] ?? 0;
    return i;
  }

  tri(a: number, b: number, c: number) {
    const flip = this.sign !== this.side;
    this.index[this.e++] = a;
    this.index[this.e++] = flip ? c : b;
    this.index[this.e++] = flip ? b : c;
  }

  quad(a: number,b: number,c: number,d: number) {
    this.tri(a,b,c);
    this.tri(c,d,a);
  }

  // Sweep an elliptical cutter along a fair curve. Adjacent segments
  // share their normals. Flatten the back of the inlaid motifs in z.
  reed(col: Paint, z: number, depth: number, knots: Knot[], fine = false) {
    const n = this.low ? 4 : fine ? 5 : 7;
    const slices = knots.length===2 ? 1 : this.low ? 1 : fine ? 2 : 3;
    const steps = (knots.length-1)*slices;
    let previous = this.v;
    for (let i=0;i<=steps;i++) {
      const j = Math.min(Math.floor(i/slices),knots.length-2);
      const t = i/slices-j;
      const a=knots[Math.max(0,j-1)],b=knots[j],c=knots[j+1],d=knots[Math.min(j+2,knots.length-1)];
      const x0=.5*(c[0]-a[0]),x1=.5*(d[0]-b[0]),dx=c[0]-b[0];
      const y0=.5*(c[1]-a[1]),y1=.5*(d[1]-b[1]),dy=c[1]-b[1];
      const ux=x0+x1-2*dx,vx=dx-x0-ux;
      const uy=y0+y1-2*dy,vy=dy-y0-uy;
      const x=b[0]+t*(x0+t*(vx+t*ux)),y=b[1]+t*(y0+t*(vy+t*uy));
      const tx=x0+t*(2*vx+3*t*ux),ty=y0+t*(2*vy+3*t*uy);
      const r=b[2]+t*(c[2]-b[2]);
      const inv=1/Math.sqrt(tx*tx+ty*ty);
      const u=-ty*inv,w=tx*inv;
      const start=this.v;
      for (let j=0;j<n;j++) {
        const phi=tau*(j+.25)/n, ca=Math.cos(phi), sa=Math.sin(phi);
        const across=r*ca;
        this.point(x+u*across,y+w*across,z+depth*r*sa,u*ca,w*ca,sa/depth,col,.66+.34*Math.abs(sa));
      }
      if (i) for (let j=0;j<n;j++) {
        const k=(j+1)%n;
        this.quad(previous+j,previous+k,start+k,start+j);
      }
      previous = start;
      if (i===0 || i===steps) {
        const tip=this.point(x,y,z,i?w:-w,i?-u:u,0,col,.72);
        for(let j=0;j<n;j++) {
          const k=(j+1)%n;
          if (i) this.tri(tip,start+j,start+k);
          else this.tri(tip,start+k,start+j);
        }
      }
    }
  }

  bead(col: Paint, x: number, y: number, z: number, rx: number, ry: number, rz: number, small=false) {
    const n = this.low || small ? 7 : 12;
    const w = this.low || small ? 3 : 5;
    const base=this.point(x,y,z-rz,0,0,-1,col,.96);
    for (let i=1;i<w;i++) {
      const sin=Math.sin(i*Math.PI/w),v=-Math.cos(i*Math.PI/w);
      const start=this.v;
      for (let j=0;j<n;j++) {
        const a=tau*j/n,u=sin*Math.cos(a),t=sin*Math.sin(a);
        this.point(x+u*rx,y+t*ry,z+v*rz,u/rx,t/ry,v/rz,col,.65+.35*Math.abs(v));
      }
      for (let j=0;j<n;j++) {
        const k=(j+1)%n;
        if(i===1) this.tri(base,start+k,start+j);
        else this.quad(start+j-n,start+k-n,start+k,start+j);
      }
    }
    const tip=this.point(x,y,z+rz,0,0,1,col,1);
    for(let j=0;j<n;j++)this.tri(tip,tip-n+j,tip-n+(j+1)%n);
  }

  // A mortised red frame seen from both directions. Carry the rebate
  // through the full opening, including the slots up under the beams.
  frame() {
    type Step = [number,number,Paint,number];
    const lip: Step[] = [
      [0,.082,heart,.46],[.014,.102,alloy,.78],[.038,.104,red,.83],
      [.043,.13,heart,.67],[.054,.142,red,.91],[.102,.142,red,1],
      [.109,.135,heart,.56],[.126,.149,red,.98],[.19,.149,red,.78],
    ];
    const sections: Step[] = [
      ...lip.map(([w,z,c,a]):Step=>[w,-z,c,a]).reverse(), ...lip,
    ];
    const at = (w:number,z:number) => {
      const x=1.49+w,y=.66+w,q=.078-.36*w;
      return [[x-q,-y,z],[x,-y+q,z],[x,y-q,z],[x-q,y,z],
              [-x+q,y,z],[-x,y-q,z],[-x,-y+q,z],[-x+q,-y,z]];
    };
    for(let i=0;i<sections.length;i++) {
      const [w,z,wood,g] = sections[i], [r,h,c,ao] = sections[(i+1)%sections.length];
      const a=at(w,z), b=at(r,h);
      const mat=z<0 ? c : wood;
      for(let j=0;j<8;j++) {
        const k=(j+1)%8;
        const ux=b[j][0]-a[j][0],uy=b[j][1]-a[j][1],uz=h-z;
        const vx=a[k][0]-a[j][0],vy=a[k][1]-a[j][1];
        const add=(p:number[],s:number)=>this.point(p[0],p[1],p[2],-uz*vy,uz*vx,ux*vy-uy*vx,mat,s);
        this.quad(add(a[j],g),add(b[j],ao),add(b[k],ao),add(a[k],g));
      }
    }
  }

  // Openwork ruyi clouds. The flat bottom of each rail ties the broader
  // coils to the frame, with three pairs of carved tendrils passing behind
  // the gilded dragon on the way back into the next rail.
  clouds() {
    for (const direction of [-1,1]) {
      this.sign=direction;
      const branch=(tone: Paint,z: number,knots:Knot[])=>this.reed(tone,z,1.52,knots,true);
      branch(indigo,0,[[0,-.012,.033],[.41,-.012,.033],[.62,.09,.03],[.82,.094,.029],[1.01,.0,.035],[1.54,.0,.035]]);
      branch(blue,0,[[.88,.09,.03],[1.03,.24,.038],[1.18,.28,.035],[1.26,.36,.031],[1.40,.36,.028],[1.52,.365,.032]]);
      branch(indigo,0,[[.11,.0,.029],[.29,.17,.03],[.57,.238,.029],[.694,.34,.033],[.96,.355,.039],[1.075,.522,.032],[1.51,.565,.032]]);
      branch(blue,0,[[.12,.69,.034],[.207,.533,.037],[.396,.504,.037],[.54,.408,.038],[.68,.422,.026],[.742,.354,.028]]);
      branch(indigo,0,[[.47,.51,.027],[.583,.58,.025],[.751,.58,.032],[.86,.682,.039]]);
      branch(blue,0,[[.015,.32,.032],[.19,.328,.032],[.31,.466,.033],[.41,.413,.028],[.368,.328,.013]]);
      branch(indigo,0,[[.0,-.357,.03],[.315,-.321,.034],[.477,-.255,.034],[.592,-.309,.035],[.771,-.297,.034],[.902,-.177,.028],[1.289,-.166,.031],[1.505,-.256,.044]]);
      branch(blue,0,[[.24,-.323,.032],[.249,-.452,.028],[.338,-.513,.035],[.55,-.512,.035],[.648,-.588,.032],[.875,-.606,.028],[.972,-.703,.031]]);
      branch(blue,0,[[.67,-.297,.038],[.782,-.4,.039],[1.03,-.395,.028],[1.09,-.49,.024],[1.248,-.51,.044],[1.52,-.45,.037]]);
      branch(indigo,0,[[.966,-.415,.028],[1.02,-.304,.034],[1.214,-.257,.032],[1.352,-.324,.025],[1.367,-.399,.014]]);
      branch(blue,0,[[.019,-.363,.031],[.09,-.456,.037],[.02,-.557,.035],[.087,-.687,.037]]);
      if(this.low) continue;
      branch(mist,.023,[[1.04,.25,.021],[1.155,.164,.027],[1.281,.206,.024],[1.343,.15,.022],[1.507,.124,.022]]);
      branch(blue,.008,[[1.117,.538,.019],[1.222,.428,.025],[1.32,.515,.014]]);
      branch(blue,.015,[[.18,.327,.024],[.09,.21,.027],[.005,.184,.024]]);
      branch(mist,.013,[[.657,-.298,.019],[.561,-.417,.026],[.435,-.352,.016]]);
      branch(indigo,.0,[[1.31,.688,.022],[1.35,.563,.022]]);
      branch(alloy,.017,[[.684,-.614,.018],[.751,-.427,.021],[.883,-.393,.017]]);
    }
    this.sign=1;
    this.reed(blue,0,1.5,[[0,.697,.035],[0,-.687,.032]],true);
  }


  // A thicker return at the stile receives the openwork. Cast brass
  // shoes wrap the shoulders of the three longest rails on each side.
  seats() {
    for (const dir of [-1,1]) {
      this.sign=dir;
      this.reed(heart,0,1.7,[[1.464,-.7,.052],[1.464,.69,.052]]);
      for (const y of [-.45,0,.36]) {
        this.reed(alloy,0,1.3,[[1.395,y,.056],[1.48,y,.072],[1.555,y,.065]],true);
        if (!this.low) this.bead(gold,1.472,y,.081,.024,.024,.022,true);
      }
    }
    this.sign=1;
  }

  // The small bays carry an eight-petal lotus. Correct for the tighter
  // tenons of the outer frame so a round boss remains round in space.
  flower(stretch: number) {
    this.reed(blue,0,1.5,[[0,-.69,.034],[0,.69,.034]],true);
    for(const dir of [-1,1]) {
      this.sign=dir;
      const b=(col: Paint,path: Knot[])=>this.reed(col,0,1.65,path,true);
      b(indigo,[[.04,.013,.036],[.51,-.02,.038],[.75,.01,.041],[.97,.173,.035],
        [1.068,.282,.029],[1.234,.284,.028],[1.302,.165,.026],[1.219,.091,.013]]);
      b(blue,[[.665,.01,.034],[.82,-.129,.037],[1.07,-.17,.033],[1.28,-.061,.032],[1.415,.01,.034]]);
      b(blue,[[.96,-.168,.029],[1.015,-.326,.025],[1.185,-.44,.03],[1.428,-.45,.036]]);
      b(blue,[[.826,.072,.03],[.73,.278,.025],[.807,.422,.029],[1.12,.417,.032],
        [1.21,.339,.034],[1.483,.36,.034]]);
      b(indigo,[[0,.45,.036],[.217,.487,.032],[.451,.374,.026],[.595,.433,.034],[.687,.676,.037]]);
      b(indigo,[[0,-.45,.034],[.312,-.451,.03],[.581,-.313,.028],[.77,-.355,.031],[.906,-.668,.033]]);
      b(blue,[[.33,-.439,.033],[.422,-.555,.026],[.339,-.693,.031]]);
      if (!this.low) {
        b(blue,[[.433,.376,.023],[.357,.544,.029],[.236,.558,.016]]);
        b(blue,[[1.175,-.443,.027],[1.22,-.59,.021],[1.377,-.688,.022]]);
        b(mist,[[.841,-.118,.021],[.768,-.251,.022],[.626,-.174,.013]]);
        b(blue,[[.897,.411,.025],[.879,.538,.022],[.962,.6,.013]]);
      }
    }
    this.sign=1;
    const offset = this.v;
    for(let i=0;i<8;i++) {
      const a=tau*i/8,dx=Math.cos(a),dy=Math.sin(a);
      const p=(r:number,w:number,t=0):Knot=>[r*dx-t*dy,r*dy+t*dx,w];
      this.reed(i%2?gold:leaf,0,.85,[p(.119,.049),p(.239,.081),p(.367,.052),p(.47,.012)],true);
      if(!this.low) {
        this.reed(i%2?jade:blue,.061,.72,[p(.116,.028),p(.266,.041),p(.39,.005)],true);
        this.reed(alloy,0,.93,[p(.31,.022,.043),p(.362,.024,.148),p(.294,.018,.233)],true);
      }
    }
    this.medallion();
    this.scaleMotif(offset,stretch,1);
  }

  scaleMotif(start:number,x:number,y:number) {
    for(let i=start*3;i<this.v*3;i+=3) {
      this.positions[i]*=x;
      this.positions[i+1]*=y;
      const a=this.normals[i]/x,b=this.normals[i+1]/y,c=this.normals[i+2];
      const k=32767/Math.hypot(a,b,c);
      this.normals[i]=Math.round(a*k);
      this.normals[i+1]=Math.round(b*k);
      this.normals[i+2]=Math.round(c*k);
    }
  }

  dragon() {
    const line=(tone:Paint,z:number,k:Knot[])=>this.reed(tone,z,.83,k,true);
    // The body leaves the lower rail behind the hind claw and winds
    // around the pearl in the centre of the screen.
    this.reed(gold,.047,1.13,[
      [.427,.199,.067],[.623,.117,.094],[.716,-.107,.088],[.833,-.173,.081],
      [1.032,-.121,.076],[1.142,.026,.069],[1.09,.202,.063],[.947,.266,.054],
      [.889,.399,.048],[.968,.502,.041],[1.105,.462,.029],[1.108,.372,.014],
    ]);
    line(alloy,.057,[[.632,.17,.063],[.751,.02,.039],[.829,-.003,.026],[.905,.097,.009]]);
    line(gold,.057,[[.925,.427,.04],[.829,.486,.023],[.789,.606,.008]]);
    line(gold,.047,[[1.108,.441,.028],[1.194,.399,.024],[1.285,.445,.008]]);
    this.bead(gold,.414,.195,.047,.167,.115,.102);
    line(leaf,.055,[[.366,.164,.055],[.291,.124,.046],[.217,.123,.048]]);
    // Split lower jaw, curling whisker and swept-back antler.
    line(gold,.057,[[.45,.14,.052],[.362,.064,.031],[.269,.045,.021]]);
    line(alloy,.035,[[.444,.277,.042],[.494,.388,.033],[.676,.517,.008]]);
    line(gold,.054,[[.48,.358,.028],[.63,.349,.023],[.699,.435,.009]]);
    line(leaf,.06,[[.459,.253,.043],[.692,.279,.027],[.797,.234,.008]]);
    // One foreleg on the central cloud curl, the far claw gripping a
    // lower rail. Each annulet is a real thickening of the relief.
    line(alloy,.056,[[.633,.012,.054],[.531,-.168,.041],[.358,-.134,.033],[.269,-.199,.021]]);
    line(gold,.059,[[.931,-.134,.056],[1.057,-.32,.041],[1.266,-.283,.031],[1.356,-.38,.016]]);
    for(const d of [1,-1]) {
      line(gold,.055,[[.379,-.135,.031],[.343+d*.046,-.2,.021],[.267+d*.077,-.272,.009]]);
      line(gold,.062,[[1.243,-.287,.027],[1.293+d*.036,-.365,.023],[1.29+d*.088,-.404,.009]]);
    }
    if (!this.low) {
      // Flame-shaped tail, swept antler and a ridge of bright scales.
      // Cut the scallops into the shoulder and round the bend of the spine.
      line(leaf,.057,[[.952,.493,.038],[1.10,.518,.021],[1.17,.554,.004]]);
      line(gold,.033,[[1.064,.468,.032],[1.19,.47,.028],[1.276,.525,.006]]);
      line(leaf,.06,[[.81,-.15,.022],[.914,-.253,.026],[1.018,-.235,.008]]);
      line(gold,.067,[[1.083,-.062,.033],[1.217,-.076,.024],[1.285,-.009,.006]]);
      line(leaf,.052,[[.464,.295,.018],[.566,.457,.028],[.542,.537,.005]]);
      line(leaf,.063,[[.399,.25,.024],[.454,.44,.012],[.421,.505,.004]]);
      line(leaf,.051,[[.512,.172,.018],[.624,.215,.027],[.754,.164,.011]]);
      line(shell,.091,[[.288,.131,.014],[.237,.101,.017],[.249,.065,.005]]);
      const scales: [number,number,number,number][] = [
        [.61,.124,.72,.136],[.677,.036,1.12,.132],[.708,-.06,1.16,.132],
        [.775,-.14,.61,.124],[.865,-.171,.07,.123],[.969,-.149,-.27,.117],
        [1.064,-.096,-.78,.11],[1.132,-.002,-1.35,.106],
      ];
      for(const [x,y,a,h] of scales) {
        const u=Math.sin(a),v=Math.cos(a);
        line(leaf,h,[[x-.031*u,y-.031*v,.011],[x+.024*v,y-.024*u,.014],[x+.038*u,y+.038*v,.007]]);
      }
    }
    for(const side of [1,-1]) {
      // Reflection of the carving on the rear has to anchor to the same
      // spine. Its lower profile sits at the back of the blue openwork.
      this.side=side;
      const z=side===1 ? .14 : .048;
      this.bead(indigo,.375,.221,z,.061,.041,.031,true);
      this.bead(jade,.361,.22,z+.022,.029,.029,.023,true);
      if(this.low) continue;
      this.bead(heart,.243,.158,z-.032,.018,.017,.021,true);
      line(leaf,z-.015,[[.294,.251,.015],[.411,.276,.028],[.573,.234,.01]]);
      line(leaf,z-.048,[[.282,.112,.015],[.183,.195,.012],[.224,.266,.01],[.314,.287,.005]]);
      line(leaf,z-.008,[[.46,.19,.014],[.572,.146,.026],[.69,.0,.016]]);
      line(alloy,z-.008,[[.493,.17,.014],[.545,.071,.022],[.519,-.002,.008]]);
      line(leaf,z-.035,[[.428,.138,.032],[.462,.051,.029],[.414,-.056,.007]]);
      line(gold,z-.043,[[.652,-.031,.022],[.694,-.166,.021],[.774,-.195,.011]]);
      line(leaf,z-.015,[[.724,-.081,.018],[.826,-.127,.027],[.978,-.102,.009]]);
      line(leaf,z-.032,[[1.05,-.034,.012],[1.091,.078,.021],[1.058,.193,.009]]);
    }
    this.side=1;
  }

  medallion() {
    this.bead(alloy,0,0,.004,.17,.17,.111);
    for(const side of [-1,1]) {
      this.side=side;
      this.bead(gold,0,0,.081,.143,.143,.068);
      this.bead(jade,0,0,.107,.104,.104,.086);
      for(let i=0;i<6;i++) {
        const theta=tau*i/6,dx=Math.cos(theta),dy=Math.sin(theta);
        const r=.124;
        this.bead(leaf,r*dx,r*dy,.113,.024,.024,.038,true);
      }
    }
    this.side=1;
  }

  finishWork() {
    if (this.e>this.index.length || this.v>this.finish.length/4) throw Error("Gate screen exceeds stock");
    const g=new BufferGeometry();
    g.setAttribute("position",new BufferAttribute(this.positions.subarray(0,3*this.v),3));
    g.setAttribute("normal",new BufferAttribute(this.normals.subarray(0,3*this.v),3,true));
    g.setAttribute("color",new BufferAttribute(this.pigments.subarray(0,3*this.v),3,true));
    g.setAttribute("bay",new BufferAttribute(this.finish.subarray(0,4*this.v),4));
    g.setIndex(new BufferAttribute(this.index.subarray(0,this.e),1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

export function gateScreenGeometry(low: boolean, small = false) {
  const cut = new Carver(low);
  cut.frame();
  cut.seats();
  if (small) {
    cut.flower(1/fretStations()[1].elements[0]);
    return cut.finishWork();
  }
  cut.clouds();
  const start = cut.v;
  for (const sign of [-1,1]) {
    cut.sign = sign;
    cut.dragon();
  }
  cut.scaleMotif(start,.876,.92);
  cut.sign=1;
  cut.medallion();
  return cut.finishWork();
}

/** The order of these four placements is also the Cycles probe order. */
export function gateScreenPairs(low: boolean) {
  const [left, west, right, east] = fretStations();
  return [
    { g: gateScreenGeometry(low), matrices: [left, right], role: "screen", name: "gate.twin.dragons" },
    { g: gateScreenGeometry(low,true), matrices: [west, east], role: "lotus", name: "gate.lotus" },
  ];
}
