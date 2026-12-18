/**
 * The inner face of the central paifang. A landscape in stone, shell
 * and wire is let into black lacquer behind the original inscription.
 * Work in centimetres from the lower left of a 1152 x 210 cm picture.
 */
import { Matrix4 } from "three";
import { innerApron } from "./gate-bay-geometry";
import { rollAprons } from "./gate-finishing";
import { Carver, type Paint } from "./gate-screen-geometry";

const ink: Paint = [4,5,9,0,89], sky: Paint = [9,22,35,0,88];
const gilt: Paint = [209,113,32,1,86], straw: Paint = [239,177,65,1,89];
const aged: Paint = [116,53,9,1,137], red: Paint = [96,9,3,0,93];
const cinnabar: Paint = [172,30,10,0,110], prussian: Paint = [4,21,32,0,116];
const shell: Paint = [183,204,170,0,62,1], pearl: Paint = [104,165,163,0,76,1];
const jade: Paint = [10,69,57,0,99], malachite: Paint = [13,99,77,0,92];
const mist: Paint = [61,99,122,0,103], blue: Paint = [16,55,76,0,99];
const tau = Math.PI*2;
type Pair = [number,number];

export function gateLandscapeStation() {
  return new Matrix4().makeRotationY(Math.PI).setPosition(0,57.52,11.832);
}

class Inlay extends Carver {
  chip(col: Paint, x: number, y: number, z: number, u = 0, v = 0, w = 1, ao = 1) {
    return this.point((x-576)*.01,(y-105)*.01,z*.01,u,v,w,col,ao);
  }

  // An inlaid wire with two rolled edges. Leave the inside buried.
  stroke(col: Paint, z: number, half: number, path: Pair[], tip = false) {
    const n = path.length;
    const width = this.low ? 2 : 3;
    for (let i=0;i<n;i++) {
      const [x,y] = path[i];
      const [a,b] = path[Math.max(0,i-1)], [c,d] = path[Math.min(n-1,i+1)];
      const inv = 1 / Math.hypot(c-a,d-b);
      const u = (b-d)*inv, v = (c-a)*inv;
      const r = tip && i===n-1 ? half*.14 : half;
      const rise = Math.min(.55,r*.44);
      const root = z < 9 ? 2.94 : z < 11.6 ? 7.3 : z < 13 ? 8.62 : 10.08;
      const wall = !this.low && half >= 1.18;
      const first = this.v, stride = width+(wall?2:0);
      for (let j=0;j<width;j++) {
        const t = 2*j/(width-1)-1;
        const crest = this.low ? .64 : 1-t*t;
        this.chip(col,x+r*u*t,y+r*v*t,z+rise*crest,.66*t*u,.66*t*v,1,.79+.21*crest);
        if (i && j) {
          const k = first+j;
          this.quad(k-stride-1,k-1,k,k-stride);
        }
      }
      if (wall) {
        const a = this.chip(ink,x-r*u,y-r*v,root,-u,-v,.01,.46);
        const b = this.chip(ink,x+r*u,y+r*v,root,u,v,.01,.46);
        if(i) {
          this.quad(a-stride,a,first,first-stride);
          this.quad(first+2-stride,first+2,b,b-stride);
        }
      }
    }
  }

  // Raised line of gilt on a polished cabochon.
  disc(col: Paint,x: number,y: number,z: number,r: number,lift: number) {
    const n = r>10 ? (this.low?24:48) : (this.low?6:10);
    const centre = this.chip(col,x,y,z+lift);
    const base = this.v;
    for (let i=0;i<n;i++) {
      const a = i*tau/n, c = Math.cos(a), s = Math.sin(a);
      this.chip(col,x+r*.89*c,y+r*.89*s,z+lift*.7,.23*c,.23*s);
      this.chip(col,x+r*c,y+r*s,z,.82*c,.82*s,.5,.87);
    }
    for (let i=0;i<n;i++) {
      const a=base+2*i,b=base+2*((i+1)%n);
      this.tri(centre,a,b);
      this.quad(a,a+1,b+1,b);
    }
  }

  mount() {
    // A shallow rectangular cove lined with red bole, a bead and a
    // narrow glint of gold between two sloping mitres.
    const sections: [number,number,Paint,number][] = [
      [-.6,2.9,ink,.41],[0,12.7,aged,.82],[2.3,14.8,gilt,.95],[4.5,14.8,aged,.95],
      [5.6,12.9,ink,.52],[7.1,12.4,prussian,.76],[9,14.6,blue,.93],[13.1,14.6,aged,.97],
      [14.6,13.8,ink,.65],[16,14.6,gilt,.87],[17.3,16.8,red,.94],[20.3,17.5,red,1],
      [23.1,16.9,red,.87],[25.4,13.3,ink,.68],[26.4,.2,ink,.46],
    ];
    const ring = (a: number) => [[-a,-a],[1152+a,-a],[1152+a,210+a],[-a,210+a]];
    for(let i=1;i<sections.length;i++) {
      const [a,z,col,k] = sections[i-1], [b,w,,q] = sections[i];
      const from=ring(a), to=ring(b);
      for(let j=0;j<4;j++) {
        const next=(j+1)%4, dx=from[next][0]-from[j][0], dy=from[next][1]-from[j][1];
        const side=(point: number[],h: number,l: number)=>this.chip(col,point[0],point[1],h,
          -(w-z)*dy,(w-z)*dx,(b-a)*(Math.abs(dx)+Math.abs(dy)),l);
        this.quad(side(from[j],z,k),side(to[j],w,q),side(to[next],w,q),side(from[next],z,k));
      }
    }
    this.quad(this.chip(sky,-1,-1,3),this.chip(sky,1153,-1,3),
              this.chip(ink,1153,211,3),this.chip(ink,-1,211,3));
    for (const x of [-10.6,1162.6]) for(let j=0;j<5;j++) {
      this.disc(gilt,x,6+j*49.5,14.4,3.47,2.85);
    }
  }

  // Each contour is a separate sheet. The folded top returns into the
  // one behind, with a honed lip and the subtle facets of cut stone.
  ridge(col: Paint, lip: Paint, depth: number, line: Pair[]) {
    for (let j=0;j<line.length;j++) {
      const [x,y]=line[j],p=line[Math.max(0,j-1)],q=line[Math.min(j+1,line.length-1)];
      const phase = Math.sin(.135*x+.079*y);
      const z=depth+phase*.156;
      const slope=.08*Math.tanh((p[1]-q[1])/(q[0]-p[0]));
      const i=this.chip(ink,x,-.44,depth-.48,.12*phase,.05,1,.76);
      this.chip(col,x,y*.55,z,.164*phase,.07,1,.81+.085*phase);
      this.chip(col,x,y-1.45,z,.124*phase,.14);
      this.chip(lip,x,y,z-.65,slope,.81,.72);
      this.chip(lip,x,y-.54,2.94,0,.9,-.11,.73);
      if (j) for(let k=i;k<i+4;k++) this.quad(k-5,k,k+1,k-4);
    }
  }

  // The centre braces in the source GLB are shorter than their
  // carved aprons. Return both coves across the underside instead of
  // leaving a sliver of sky between the ornament and the timber.
  returns() {
    const w=innerApron(this.low);
    if(!this.low) rollAprons(w);
    if(w.count*3>w.pos.length || w.end>w.ix.length) throw Error("Check inner apron stock");
    for (const side of [1,-1]) {
      this.sign=side;
      const base=this.v;
      for(let i=0;i<w.count;i++) {
        const j=i*3, k=i*4;
        const metal=w.bay[k+2]===1;
        const colour: Paint=[w.colour[j],w.colour[j+1],w.colour[j+2],metal?1:0,metal?97:128];
        this.point(w.pos[j],w.pos[j+1]-57.52,w.pos[j+2]-12.168,
          w.nrm[j],w.nrm[j+1],w.nrm[j+2],colour,w.bay[k+3]);
      }
      for(let i=0;i<w.end;i+=3) this.tri(base+w.ix[i],base+w.ix[i+1],base+w.ix[i+2]);

      // Close the exposed end under the lintel. Follow its actual steps
      // and chamfers right around the nose from one face to the other.
      const count=this.low?3:6;
      const x=w.pos[0], top=w.pos[(4*count-3)*3+1]-57.52;
      const start=this.point(x,top,-.168,-1,0,0,ink,.65);
      for(let j=-count;j<=count;j++) {
        if(!j) continue;
        const i=(Math.abs(j)*4-3)*3;
        const z=Math.sign(j)*(w.pos[i+2]-12)-.168;
        const id=this.point(x,w.pos[i+1]-57.52,z,-1,0,0,ink,.69);
        if (j!==-count) this.tri(start,id-1,id);
      }
    }
    this.sign=1;
  }

  firmament() {
    // Early light on the left, the pearl moon above the upper hall.
    this.disc(aged,273,122,3.09,33.6,.46);
    this.disc(gilt,273,122,3.68,31.8,.88);
    this.disc(cinnabar,273,122,4.39,28.8,1.66);
    this.disc(aged,870,139,3.08,42.5,.71);
    this.disc(shell,870,139,3.89,40.7,1.31);
    // Parallel hairlines cut into the sky like fine gold wire.
    for(const [cx,y,s] of [[170,179,.67],[351,142,-1.18],[583,161,.53],[816,133,1.16],[997,172,-.72]]) {
      const scroll = (path: Pair[],w: number,h: number) =>
        this.stroke(gilt,6.5+h,w,path.map(([u,v])=>[cx+s*u,y+Math.abs(s)*v]),true);
      scroll([[-103,-1],[-57,0],[-44,2],[-36,6],[-29,6],[-26,10],[-22,13],[-15,14],[-8,11],
              [-5,6],[0,5],[6,4],[8,0],[6,-3],[-2,-4],[-6,-2],[-4,.4]],1.05,0);
      scroll([[-72,-5],[-47,-4],[-32,-3],[-24,-4],[-23,-7],[-17,-9],[0,-9],[77,-11]],.88,.04);
      scroll([[15,-4],[32,-3],[46,0],[55,1],[67,-1],[96,-1]],.81,.08);
      if (!this.low) {
        scroll([[-26,0],[-25,4],[-22,8],[-15,9],[-12,6],[-13,3],[-18,2],[-20,4]],.79,.13);
        scroll([[12,5],[29,6],[37,10],[39,14],[47,16],[54,14],[56,9],[61,8],[67,3],[72,3],[89,3]],.62,.1);
      }
    }
  }

  hills() {
    const far: Pair[] = [
      [-1,58],[39,96],[52,98],[96,76],[147,97],[200,80],[217,87],[236,113],[249,116],[265,102],
      [278,96],[293,100],[326,121],[350,102],[378,77],[408,95],[420,102],[440,99],[461,115],
      [470,119],[489,133],[502,119],[517,112],[528,99],[552,93],[565,83],[589,86],[611,107],
      [634,89],[670,102],[688,135],[708,123],[738,112],[772,102],[802,92],[835,108],[851,98],
      [868,102],[888,95],[925,84],[957,115],[984,103],[1011,120],[1038,111],[1080,118],[1153,119],
    ];
    const near: Pair[] = [
      [-1,99],[62,84],[83,113],[101,119],[124,106],[140,77],[168,61],[200,57],[225,75],[248,85],
      [260,76],[283,78],[306,95],[328,92],[355,54],[389,61],[401,72],[418,76],[441,71],[471,99],
      [502,94],[520,69],[551,60],[570,61],[621,79],[637,83],[656,75],[700,83],[789,74],[821,58],
      [842,61],[867,78],[890,80],[926,52],[944,67],[954,93],[972,107],[990,86],[1021,84],[1153,83],
    ];
    const edge = (profile:Pair[],roughness:number) => {
      const out: Pair[] = [];
      for(let i=1;i<profile.length;i++) {
        const [x,y] = profile[i-1],[r,h]=profile[i];
        const n = Math.ceil(Math.hypot(r-x,h-y) / (this.low?12:5.6));
        for(let k=0;k<n;k++) {
          const v=k/n;
          out.push([x+v*(r-x),y+v*(h-y)+roughness*Math.sin(69.8*x+21*k)*Math.sin(Math.PI*v)]);
        }
      }
      out.push(profile[profile.length-1]);
      return out;
    };
    this.ridge(mist,pearl,7.62,edge(far,2.6));
    this.ridge(blue,pearl,8.79,edge(near,2.17));
    for(let i=0;i<(this.low?16:39);i++) {
      const x=39+(i*173)%1040,y=47+21*Math.sin(8*i);
      this.stroke(i%3?pearl:shell,9.14,1.3-.31*(i%3),[[x-30,y],[x-8,y+1],[x+57,y+.4]],true);
    }
    this.ridge(jade,straw,10.39,edge([
      [-1,162],[26,153],[57,117],[75,116],[94,103],[113,73],[145,60],[180,46],
      [211,52],[244,45],[313,29],[338,28],[355,58],[370,62],[378,74],[401,77],
      [413,72],[424,47],[457,23],[499,15],[553,16],[569,44],[581,48],[590,84],
      [607,91],[616,94],[630,88],[659,88],[673,99],[694,98],[717,90],[758,92],
      [777,83],[790,55],[809,49],[836,27],[888,25],[916,35],[942,33],[968,48],
      [979,88],[1004,104],[1022,123],[1036,125],[1047,118],[1053,91],[1088,101],[1118,133],[1153,142],
    ],3.35));
    if (!this.low) {
      for (const [x,y,span] of [[23,144,29],[73,101,21],[361,48,18],[391,69,23],[603,80,20],
                               [626,80,23],[724,81,33],[766,78,19],[991,79,18],[1029,103,21],[1129,106,24]]) {
        for (let j=0;j<7;j++) {
          const tx=x+span*(j/7-.5),ty=y*(.88+.108*Math.sin(9*tx)),d=Math.sin(5*x)*11;
          this.stroke(j===1?gilt:j%2?blue:malachite,10.62+.1*j,1.36,
            [[tx,ty],[tx+.62*d,ty*.81],[tx+.82*d,ty*.43],[tx+1.2*d,ty*.32]],true);
        }
      }
    }
  }

  bridge() {
    const course = (x:number) => 42+31*(1-(x-493)**2/(102*102));
    for(const h of [0,9.5,13.7]) {
      const r: Pair[] = [];
      for(let k=0;k<=24;k++) {
        const x=403+180*k/24;
        r.push([x,course(x)+h]);
        if(h===0 && k%2===0) {
          this.stroke(gilt,11.43,1.52,[[x,course(x)],[x,course(x)+15.5]]);
          if(!this.low)this.disc(straw,x,course(x)+15.5,11.86,1.87,1.23);
        }
      }
      this.stroke(h===0?cinnabar:straw,11.28,h===0?3.2:1.11,r);
      if(h===0) {
        this.stroke(straw,11.82,1.16,r.map(([x,y])=>[x,y-4.1]));
        this.stroke(straw,11.9,1.12,r.map(([x,y])=>[x,y+3.35]));
      }
    }
    for(const cx of [435,551]) {
      const y=course(cx),k=cx<493?1:-1;
      this.stroke(cinnabar,11.02,4,[[cx,19],[cx,y-2]]);
      this.stroke(gilt,11.12,1.41,[[cx,40],[cx+k*18,y+2]]);
      this.stroke(gilt,11.11,1.7,[[cx-7,25],[cx+7,25]]);
    }
    for(const [x,k] of [[393,1],[590,-1]]) {
      this.stroke(prussian,12.16,7.7,[[x,54],[x+6*k,42],[x+16*k,22]]);
      this.stroke(straw,12.45,1.5,[[x+6*k,57],[x+15*k,41],[x+23*k,25]]);
      this.stroke(gilt,12.44,1.2,[[x-7*k,52],[x+13*k,52]]);
    }
    this.ridge(prussian,gilt,12.64,[
      [-1,78],[31,66],[57,54],[90,42],[116,41],[141,45],[188,14],[218,13],[253,17],[316,11],
      [352,24],[389,34],[419,22],[472,19],[541,17],[568,28],[609,25],[645,46],[668,52],
      [714,40],[743,27],[786,19],[852,13],[891,20],[915,20],[955,24],[989,46],[1017,36],
      [1054,72],[1094,70],[1121,82],[1153,81],
    ]);
  }

  temple(x:number,y:number,s:number,stories:number) {
    const bar=(col:Paint,z:number,r:number,points:Pair[])=>{
      this.stroke(col,z,r*s,points.map(([a,b])=>[x+s*a,y+s*b]));
    };
    bar(gilt,11.31,1.9,[[-58,0],[57,0]]);
    bar(shell,11.31,1.74,[[-48,4],[47,4]]);
    for(let t=0;t<stories;t++) {
      const a=1-.17*t, h=t*35;
      bar(ink,10.99,11.13,[[-33*a,h+17],[33*a,h+17]]);
      for (let i=-2;i<=2;i++) {
        const d=i*a*16;
        bar(i%2?gilt:cinnabar,11.44,1.47,[[d,4+h],[d,28+h]]);
        if(!this.low)bar(shell,11.84,.69,[[d-1.5,5+h],[d-1.5,25+h]]);
      }
      bar(gilt,11.82,1.34,[[-36*a,h+24],[36*a,h+24]]);
      bar(cinnabar,11.98,1.48,[[-38*a,h+27],[38*a,h+27]]);
      if (!this.low) for(let i=-4;i<=4;i++) {
        const dx=a*8*i;
        bar(aged,11.9,1.13,[[dx,h+22],[dx-1.43,h+18],[dx,h+16],[dx+1.43,h+18],[dx+.34,h+22]]);
      }
      bar(prussian,11.45,4.6,[[-44*a,h+34],[-21*a,h+35],[0,h+40],[21*a,h+35],[44*a,h+34]]);
      if (!this.low) for (let i=-5;i<=5;i++) {
        const dx=a*i*8.4,offset=8*(1-Math.abs(i)/5);
        bar(pearl,12.15,.73,[[dx,h+33],[.58*dx,h+37+offset]]);
      }
      bar(straw,12.37,1.23,[[-58*a,h+39],[-49*a,h+33],[-36*a,h+30],[-19*a,h+29],[19*a,h+29],
                        [36*a,h+30],[49*a,h+33],[58*a,h+39]]);
      bar(gilt,12.22,.99,[[-50*a,h+35],[-27*a,h+38],[-14*a,h+45],[0,h+49],
                         [14*a,h+45],[27*a,h+38],[50*a,h+35]]);
      if (t===stories-1) {
        bar(gilt,12.46,1.32,[[0,h+46],[0,h+59]]);
        this.disc(straw,x,y+s*(h+59),12.54,s*2.49,1.37);
      }
    }
  }

  pine(x:number,y:number,s:number,d:number) {
    const branch=(c:Paint,w:number,line:Pair[],z=13.51) =>
      this.stroke(c,z,w*s,line.map(([a,b])=>[x+d*s*a,y+s*b]),true);
    branch(aged,3.37,[[0,0],[6,21],[14,31],[11,50],[27,72],[31,94],[44,116]]);
    branch(straw,.81,[[-2,0],[3,21],[11,31],[9,50],[25,72],[29,94],[42,116]],14.05);
    let k=0;
    for(const [u,v,a,b] of [[11,41,52,55],[21,65,-13,78],[29,84,71,92],[38,106,30,111],[43,111,60,116]]) {
      branch(gilt,1.13,[[u,v],[(u+a)*.5,b-9],[a,b-6],[a+2,b+6]]);
      for (let i=-1;i<=1;i++) {
        const cx=x+d*s*(a+i*10),cy=y+s*(b+Math.sin(7*k)*4);
        const w=s*(13+3*Math.sin(4*k)),h=s*(4.3+1.6*Math.cos(6*k));
        const leaves: Pair[]=[];
        for(let j=0;j<=8;j++) {
          const angle=tau*(.5-.5*j/8);
          const py=cy+h*Math.sin(angle)*(1+.35*Math.sin(19*k+4*j));
          const px=cx+w*Math.cos(angle);
          leaves.push([px,py]);
        }
        const z=13.79+.12*k;
        const p=this.chip(i?jade:malachite,cx,cy-3*s,z,.07,-.25);
        leaves.forEach(([px,py],j)=>{
          const t=this.chip(i?jade:malachite,px,py,z+.44,(px-cx)/w,.65);
          if (j) this.tri(p,t,t-1);
        });
        if(!this.low)this.stroke(i===-1?shell:gilt,z+.48,.78*s,leaves,true);
        k++;
      }
    }
  }
}

export function gateLandscapeGeometry(low:boolean) {
  const art=new Inlay(low,low?5950:17800);
  art.mount();
  art.firmament();
  art.hills();
  art.temple(683,94,.97,2);
  art.temple(394,75,.59,1);
  art.bridge();
  // Spidery ripples of gilt continue the illuminated bridge.
  for(let k=0;k<(low?21:47);k++) {
    const x=80+(129*k)%1012;
    const y=5+(133*k)%14;
    const w=10+12*(1+Math.cos(7.3*k));
    art.stroke(k%3?blue:gilt,12.95+.033*k,1.05,[[x-w,y],[x,y+.65],[x+w,y]],true);
  }
  art.pine(66,45,1.16,1);
  art.pine(1113,69,1.05,-1);
  art.pine(323,15,.47,-1);
  art.pine(990,41,.81,1);
  art.pine(650,48,.38,-1);
  const panelVertices=art.v;
  art.returns();
  const g=art.finishWork();
  g.userData.panelVertices=panelVertices;
  return g;
}
