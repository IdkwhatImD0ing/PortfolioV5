/**
 * The ground floor of the records office at Mission Hall. In the
 * coordinates of areas/mission.py, z up, entry from the south.
 * The outer windows retain their original pierced diamond lattice.
 */
import { Shop, frame } from "./architectural-timber.mjs";
import { jambs, mounting } from "./mission-mount.mjs";

export const finishes=[
  "cypress","lacquer","sill","brass","enamel","paper","scroll","binding","plaster","ink","wash",
  "silk","wick","brocade","cord","stone","floor","seal","clay","vellum","clerestory","iron",
];
export const sources=[[-6.5,18.696,10.136],[6.5,18.696,10.136]];
const front=22.5, red="lacquer", oak="cypress", trim="brass";
const sill="sill";
const pi=Math.PI;
let state=726;
function rand() {
  state=(Math.imul(1664525,state)+1013904223)>>>0;
  return state/4294967296;
}

function lantern(g,x,y,z,r,drop) {
  sources.push([x,y,z]);
  const t=z+.85*r,b=z-.85*r;
  g.vessel("silk",x,y,[[.71*r,b],[r,z-.51*r],[r,z+.51*r],[.71*r,t]],8);
  g.vessel(trim,x,y,[[.52*r,t],[.85*r,t],[.85*r,t+.092],[.29*r,t+.159]],8);
  g.vessel("enamel",x,y,[[.38*r,b-.116],[.86*r,b-.076],[.84*r,b]],8);
  g.bar("cord",[x,y,t+.1],[x,y,drop],.021,5);
  g.bar("cord",[x,y,b-.089],[x,y,b-.25],.041,6,.68);
  g.bar("brocade",[x,y,b-.25],[x,y,b-.59],.046,8,1.5);
  for(let i=0;i<8;i++) {
    const a=i*pi/4,s=Math.sin(a),c=Math.cos(a);
    g.bar(sill,[x+c*r,y+s*r,b+.066],[x+c*r,y+s*r,t-.066],.019,5);
  }
}

function leaf(g,x,y,z,w,h) {
  const pane=h-1.31;
  const mid=z+h-.5*pane;
  frame(g,x,y,mid,w,pane,.105,.157,red);
  frame(g,x,y-.052,mid,w-.179,pane-.179,.029,.084,sill);
  g.panel("vellum",x,y+.039,mid,w-.14,pane-.13);
  for(let j=-2;j<=2;j++) g.box(sill,x,y-.021,mid+j*.446,w-.21,.052,.043);
  g.box(sill,x,y-.041,mid,.051,.063,pane-.191);
  g.box(sill,x,y,z+.646,w,.159,1.321,.031);
  frame(g,x,y-.068,z+.659,w-.024,1.276,.121,.105,red);
  frame(g,x,y-.106,z+.659,w-.335,.931,.036,.032,trim);
  for(const dir of [-1,1]){
    const u=x+dir*(w*.5-.171);
    g.bar(trim,[u,y-.137,z+1.47],[u,y-.032,z+1.47],.071,10);
  }
  g.bar("enamel",[x,y-.103,z+.651],[x,y-.063,z+.651],.271,8);
  g.bar(trim,[x,y-.129,z+.651],[x,y-.093,z+.651],.153,8);
}

// Two folded pairs, the inner leaves a little farther open on the east.
// Their thickness makes a second silhouette across the door while passing.
function foldingDoors(g) {
  for(const d of [-1,1]) {
    let x=d*2.763, y=front;
    const w=1.364;
    for(const angle of [1.27,.961]) {
      const a=d*(angle+.09*d);
      g.axes(x,y,a);
      leaf(g,-d*w*.49,0,5.035,w,4.176);
      x-=d*Math.cos(a)*w;
      y-=d*Math.sin(a)*w;
      g.bar(trim,[0,-.09,5.14],[0,-.09,9.09],.041);
    }
    for(const k of [-1,1]) {
      g.axes(d*5.639+k*1.147,front,k*(d>0?1.23:.842));
      leaf(g,-k*.569,0,5.034,1.121,4.161);
    }
  }
  g.axes(0,0,0);
}

function clerestory(g) {
  for(const x of [-10.813,-5.639,0,5.639,10.813]){
    const span=x?3.57:4.32;
    g.panel("clerestory",x,22.566,16.802,span,.776);
    g.box("enamel",x,22.348,16.339,span+.31,.274,.119,.018);
    g.box("brass",x,22.213,16.354,span+.38,.037,.026);
    for(const k of [-1,0,1])
      g.box(sill,x+span*k*.264,22.388,16.801,.062,.156,.761);
    g.panel("paper",x,22.593,9.751,x?4.51:5.44,.989);
    if(Math.abs(x)>10) g.panel("paper",x,22.593,7.543,4.513,3.332);
    if(Math.abs(x)>5&&Math.abs(x)<6) for(const k of [-1,1])
      g.panel("paper",x+1.71*k,22.592,7.636,1.125,2.466);
    // Projected drip mould, raised meniscus and rounded sill. Carry the
    // painted band onto short posts at the ends of the door and transoms.
    const w=x?4.605:5.56;
    g.box(red,x,22.371,9.213,w,.246,.14,.021);
    g.box("enamel",x,22.285,9.256,w,.142,.061);
    g.box(trim,x,22.225,9.291,w,.061,.023);
    g.box(sill,x,22.359,10.326,w,.42,.193,.042);
    g.box("enamel",x,22.216,10.353,w,.164,.077);
    frame(g,x,22.176,10.353,w*.62,.116,.022,.088,trim);
    for(const k of [-1,1]){
      const u=x+k*w*.46;
      g.box("enamel",u,22.203,10.26,.236,.387,.346,.04);
      g.box(sill,u,22.06,10.401,.47,.327,.16,.032);
      g.box(trim,u,22.034,10.355,.19,.203,.054);
      g.bar(sill,[u,22.36,9.87],[u,21.929,10.363],.094,6,.93);
    }
  }
  foldingDoors(g);
}

function folio(g,x,y,z,scale=1) {
  const w=(.342+.084*rand())*scale;
  const num=1+Math.floor(rand()*4);
  for(let k=0;k<num;k++) {
    const a=x+.05*rand(),b=y+.06*rand();
    g.box(k%3?"binding":"scroll",a,b,z+.063*k*scale,w,.324*scale,.058*scale);
    if(k===num-1)g.panel("scroll",a+.06,b-.166*scale,z+.063*k*scale,w*.58,.031);
  }
}
function shelf(g,x,y,w,h) {
  g.box(oak,x,y+.237,5+h*.5,w,.124,h);
  for(const k of [-1,0,1])g.box(sill,x+k*(w*.5-.051),y,5+h*.5,.117,.597,h);
  const count=Math.ceil(h/.596);
  for(let i=0;i<count;i++) {
    const z=5.13+i*(h-.16)/count;
    g.box(red,x,y-.035,z,w,.628,.073);
    g.box(oak,x,y-.33,z,w+.017,.086,.058);
    for(const side of [-1,1]) {
      const a=x+side*w*.25;
      if(rand()<.66) {
        folio(g,a-.186,y-.157,z+.075,1);
        folio(g,a+.249,y-.17,z+.071,.86);
      } else {
        const n=Math.floor(4+rand()*4);
        for(let t=0;t<n;t++){
          const h=.21+rand()*.157;
          g.box([oak,"scroll","seal","binding"][t%4],a-.366+t*.119,y-.086,z+.04+h*.5,.112,.364,h);
        }
      }
    }
  }
  g.box(sill,x,y-.073,5+h,w+.27,.749,.153,.029);
}

function desk(g,x,y,w) {
  g.box(sill,x,y,5.89,w,.879,.124,.023);
  g.box(red,x,y,5.754,w-.218,.686,.143);
  g.box(trim,x,y-.355,5.779,w-.223,.046,.029);
  for(const k of [-1,1]) {
    for(const j of [-1,1])g.box(sill,x+k*(w*.5-.244),y+j*.29,5.369,.137,.115,.729);
    g.box(oak,x+k*(w*.5-.246),y,5.191,.097,.659,.084);
  }
  folio(g,x-.28*w,y-.082,5.982,1.1);
  g.box("scroll",x+.066,y-.015,5.959,.82,.676,.012);
  g.box("seal",x+.233,y+.104,6.005,.104,.103,.112,.011);
  g.vessel("wash",x+.29*w,y+.197,[[.141,5.95],[.194,6.011],[.196,6.18],[.126,6.23],[.125,6.29]],10);
  for(let j=0;j<4;j++) {
    const a=x+.29*w;
    g.bar("brass",[a,y+.19,6.171],[a+rand()*.35-.187,y+.146+.14*rand(),6.51+rand()*.214],.017,4);
  }
}

function furnishings(g) {
  g.panel("plaster",0,28.769,8.13,19.2,6.39);
  g.box("floor",0,24.874,4.987,17.32,7.85,.063);
  g.box(sill,0,22.53,5.095,5.412,.208,.183,.036);
  g.box(trim,0,22.403,5.132,5.396,.047,.043);
  g.box("brocade",0,24.95,5.035,2.92,5.08,.021);
  g.box("brocade",0,21.028,5.032,2.91,2.77,.017);
  for(const side of [-1,1]) {
    for(const x of [2.98,8.321]) {
      g.box(red,x*side,25.998,7.84,.54,.487,5.721,.06);
      g.box("iron",x*side,25.998,5.326,.601,.536,.602);
      g.box(trim,x*side,25.998,5.627,.636,.586,.058);
      g.box("enamel",x*side,25.998,9.401,.637,.586,.374);
      g.box(oak,x*side,25.998,9.673,1.117,.681,.176);
    }
    shelf(g,side*5.84,28.34,3.379,3.675);
    shelf(g,side*1.927,28.32,2.214,3.531);
    desk(g,side*5.41,24.45,2.41);
    lantern(g,side*5.434,24.897,7.972,.322,9.791);
    lantern(g,side*1.596,23.91,8.247,.364,9.83);
    lantern(g,side*2.276,27.137,6.989,.226,9.81);
  }
  g.box(red,0,25.998,9.944,17.426,.632,.442,.05);
  g.box(trim,0,25.655,9.96,17.448,.095,.062);
  g.panel("brocade",0,28.424,7.213,1.571,4.17);
  g.panel("scroll",0,28.384,7.52,1.113,2.917);
  g.bar(trim,[0,28.32,7.478],[0,28.275,7.478],.451,16);
  g.bar("seal",[0,28.273,7.478],[0,28.197,7.478],.321,24);
  desk(g,0,26.09,2.973);
  for(const k of [-1,1]) {
    g.vessel("brass",k*1.118,26.083,[[.092,5.943],[.114,6.011],[.034,6.053],[.036,6.201],[.152,6.26],[.152,6.29]],10);
    g.vessel("brocade",k*1.118,26.083,[[.061,6.25],[.059,6.583]],7);
    g.vessel("wick",k*1.118,26.083,[[.03,6.583],[.058,6.611],[.016,6.761]],7);
    sources.push([k*1.118,26.083,6.666]);
  }
}

// Secondary cypress boards are fixed behind the originals. The new
// seats overlap the stone without changing the seven pick surfaces.
function wall(g) {
  const y=-29.88;
  for(let i=-19;i<=19;i++) {
    const x=i*.612;
    g.box(rand()<.58?"cypress":"sill",x,y,4.26,.606,.098,5.916,.018);
  }
  for(const h of [1.36,4.4,7.19]){
    g.box(red,0,-30.071,h,24.141,.31,.181,.021);
    g.box(sill,0,-30.237,h-.062,24.281,.072,.108);
    g.box(trim,0,-30.272,h-.033,24.157,.037,.025);
  }
  for (const side of [-1,1]) {
    for (const x of [2.881,8.749,11.371]) {
      g.box("enamel",x*side,-30.265,4.397,.24,.301,.334,.029);
      g.bar(trim,[side*x,-30.43,4.405],[side*x,-30.371,4.405],.074,8);
    }
    for(const h of [1.42,3.89,6.79,7.207]) {
      g.vessel(h<1.45?"iron":trim,side*12.5,-30,[[.507,h-.074],[.548,h-.046],[.547,h+.012],[.499,h+.038]],20);
    }
  }
  mounting(g);
  jambs(g);
}

export function registry() {
  const a=new Shop("registry"), b=new Shop("archive"), c=new Shop("accounts");
  clerestory(a);
  furnishings(b);
  wall(c);
  return [a,b,c];
}
