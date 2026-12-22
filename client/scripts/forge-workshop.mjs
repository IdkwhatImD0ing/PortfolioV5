/**
 * Forge side halls and smiths' bays, in the coordinate frame of areas/forge.py.
 * Lighting and serialization live in forge-kilns.mjs. Dimensions in metres.
 * Keep the tables identical to the column lines of arch.hall and the corners
 * placed by smith_place. No runtime builder or additional texture request.
 */

import { Shop, frame } from "./architectural-timber.mjs";

export const finishes = [
  "plaster", "cypress", "rose", "vermilion", "binding", "teal", "gilding", "bronzePatina", "darkIron",
  "metalEdge", "paper", "vellum", "hearth", "silk", "clay", "water", "tong", "tile", "slate", "sandstone",
  "bamboo", "coalPile", "cinder", "felt", "lattice", "fineLattice",
];

const turn=Math.atan2(13.24,46.31);
const cc=Math.cos(turn), ss=Math.sin(turn);
const vatX=13.6+1.6*cc+2.1*ss, vatY=2.6+1.6*ss-2.1*cc;
const half=13.8/3.18*.59;
const jambs=[-6.9,-half,half,6.9];

export function replaceWorkshopPart(p) {
  const x=Math.abs(p.x), u=Math.abs(p.y-4);
  if (x>28.704 && x<29.016 && p.z>.891 && p.z<5.049 && u<6.671 && Math.abs(u-half)>.226) return true;
  if (p.z<-.015 || p.z>.936) return false;
  const dx=x-vatX, dy=p.y-vatY;
  return Math.abs(cc*dx+ss*dy)<2.113 && Math.abs(cc*dy-ss*dx)<.763;
}

function shutter(g,x,y,bottom,w,h,door) {
  const a=door ? .95:.0;
  const z=bottom+h/2+a/2;
  const top=h-a;
  frame(g,x,y,z,w,top,.088,.149,"vermilion");
  frame(g,x,y-.052,z,w-.156,top-.156,.026,.06,"binding");
  g.panel("lattice",x,y+.036,z,w-.13,top-.13);
  for(const k of [-1,0,1]) {
    g.box("rose",x,y-.021,z+k*.49,w-.15,.055,.037);
  }
  g.box("vermilion",x,y-.028,z,.047,.081,top-.14);
  if(door) {
    g.box("rose",x,y,bottom+.476,w,.137,.96,.024);
    frame(g,x,y-.064,bottom+.468,w-.035,.908,.103,.084,"vermilion");
    frame(g,x,y-.086,bottom+.472,w-.246,.683,.021,.042,"gilding");
    for(const k of [-1,1]) {
      const u=x+k*.249*w;
      g.bar("bronzePatina",[u,y-.159,bottom+.746],[u,y-.035,bottom+.746],.051);
    }
  }
}

function lantern(g,x,y,z,r,hang) {
  g.bar("binding",[x,y,z+r*1.4],[x,y,z+hang],.024,5);
  g.vessel("silk",x,y,[[.44,-1.19],[.81,-.94],[1.,-.49],[1.,.58],[.79,.96],[.46,1.17]].map(([a,h])=>[a*r,z+h*r]),14);
  for(const k of [-1,1]) {
    g.vessel("gilding",x,y,[[.61*r,z+k*1.168*r-.045],[.61*r,z+k*1.168*r+.055]]);
    g.vessel("binding",x,y,[[.48*r,z+k*1.348*r-.048],[.48*r,z+k*1.348*r+.048]]);
  }
  g.bar("vermilion",[x,y,z-1.42*r],[x+.052,y,z-2.94*r],.039,6,2.);
}

function basket(g,x,y,z,r) {
  g.vessel("bamboo",x,y,[[.8*r,z],[r,z+1.44*r],[.91*r,z+1.49*r],[.85*r,z+.9*r]]);
  for(const h of [.36,1.13]) {
    const w=(.828+h*.133)*r;
    g.vessel("binding",x,y,[[w,z+h*r],[w+.005,z+h*r+.047],[w-.024,z+h*r+.046],[w-.026,z+h*r]]);
  }
}

function station(g,side) {
  // Shelves, a live brazier with a low hood, stacked metal blanks, molds,
  // the tong irons, the trough and sample wheels are all kept in scale.
  g.box("slate",0,3.78,.906,10.9,7.46,.079);
  g.box("cypress",0,4.195,2.97,11,.149,4.122);
  g.box("cypress",0,2.019,4.977,13,4.15,.198);
  for(const k of [-1,1]) {
    const x=k*2.402;
    g.box("rose",x,1.72,2.846,.27,4.94,3.81);
    for(let level=0;level<4;level++) {
      const z=1.438+.64*level;
      g.box("cypress",k*1.928,2.086,z,.71,3.58,.09);
      for(let i=0;i<5;i++) {
        const y=.726+.628*i;
        if((i+level)%3===0) {
          g.vessel("clay",k*1.92,y,[[.11,z+.044],[.21,z+.216],[.211,z+.337],[.114,z+.458],[.119,z+.491]]);
        } else g.box((i+level)%2?"felt":"darkIron",k*1.87,y,z+.206,.528,.52,.316,.038);
      }
    }
    for(const y of [.368,2.21,3.766]) g.box("cypress",k*1.602,y,2.924,.1,.1,4.009);
    g.box("slate",k*.926,2.69,2.,.366,1.371,2.12);
    g.box("tile",k*.926,2.562,3.136,.436,1.923,.182,.032);
  }
  g.box("slate",0,2.546,1.31,1.83,1.39,.686);
  g.box("tile",0,2.93,2.49,1.759,.21,1.629);
  g.box("darkIron",0,2.441,1.643,1.68,1.114,.143,.035);
  g.box("hearth",0,2.465,1.754,1.572,.933,.09);
  for(let k=0;k<19;k++) {
    const x=Math.sin(k*67.1)*.681, y=2.44+Math.cos(k*19.37)*.371;
    g.vessel(k%3?"cinder":"coalPile",x,y,[[.091,1.756],[.137,1.861],[.074,1.92+.063*Math.sin(15*k)]],6);
  }
  g.box("darkIron",0,2.511,3.165,2.16,1.753,.282,.055);
  g.box("bronzePatina",0,2.45,3.101,2.201,1.833,.073);
  g.box("tile",0,2.926,4.17,1.559,1.411,1.894);
  for(const k of [-1,1]) {
    const x=k*.676;
    g.bar("binding",[x,1.525,2.639],[x,1.577,3.225],.031);
    g.bar("binding",[x-.103,1.506,2.49],[x,1.525,2.659],.035);
    g.bar("binding",[x+.108,1.547,2.49],[x,1.525,2.659],.031);
  }
  g.box("rose",side*.821,.763,1.789,1.576,.793,.132,.023);
  for(const k of [-1,1]) for(const j of [-1,1]) {
    g.box("rose",side*.821+k*.635,.763+j*.31,1.362,.132,.128,.86);
  }
  g.vessel("darkIron",side*.986,.826,[[.212,1.855],[.112,2.136],[.248,2.247],[.288,2.271]]);
  g.box("metalEdge",side*.97,.826,2.294,.64,.303,.064);
  g.bar("cypress",[side*.316,.524,1.886],[side*.599,.993,1.886],.052);
  g.box("tong",side*.528,1.002,1.954,.396,.162,.212,.032);
  basket(g,-side*1.075,.66,.927,.362);
  lantern(g,-side*.679,.633,3.43,.226,1.47);
}

function front(g,side) {
  g.axes(side*28.86,4,-side*Math.PI/2);
  station(g,side);
  for(let j=0;j<3;j++) {
    const x=(jambs[j]+jambs[j+1])/2, w=jambs[j+1]-jambs[j]-.444;
    g.box("rose",x,0,4.996,w,.36,.138,.022);
    for(let k=0;k<3;k++) {
      const u=x+(k-1)*w/3;
      frame(g,u,0,4.582,w/3,.755,.069,.155,"vermilion");
      g.panel("fineLattice",u,.019,4.582,w/3-.107,.639);
    }
    g.box("teal",x,-.046,4.174,w,.265,.139,.023);
    g.box("gilding",x,-.177,4.194,w-.016,.016,.026);
    if (j!==1) {
      for(let k=0;k<4;k++) shutter(g,x+(k-1.5)*w/4,0,1.805,w/4,2.319,false);
      g.box("slate",x,-.008,1.371,w,.416,.901);
      g.box("sandstone",x,-.07,1.822,w,.53,.129,.026);
    } else {
      g.box("slate",x,0,.959,w,.632,.137,.021);
      for(const a of [-1,1]) {
        const start=g.at(a*(w/2-.061),0), yaw=-side*Math.PI/2;
        const tilt=side<0 ? 1.323+a*.095 : .949+a*.191;
        const span=w*.25-.047;
        // Linked screen doors open toward the court. Each second leaf
        // folds back at the hinge to leave the working aisle open.
        g.axes(...start,yaw+a*tilt);
        shutter(g,-a*span/2,0,1.023,span,3.114,true);
        const mid=g.at(-a*span,0);
        g.axes(...mid,yaw-a*(tilt-.23));
        shutter(g,-a*span/2,0,1.023,span,3.114,true);
        g.axes(side*28.86,4,yaw);
      }
    }
  }
  for(const t of [-1,1]) {
    const x=t*half;
    g.box("cypress",x,-.389,4.947,.27,.746,.224,.021);
    g.box("teal",x,-.672,4.887,.332,.288,.121);
    lantern(g,x,-.68,4.004,.287,.916);
  }
}

// Gable-wall repair. Dado, projecting stone pockets, relief battens and
// paired louvres stand proud of lime plaster. Rain stains begin at a real
// sill, tie beam or bracket. Keep the existing carved barge boards above.
function gable(g,side,end) {
  g.axes(side*33,4+end*6.9,end<0 ? 0:Math.PI);
  for(const k of [-1,1]) {
    const x=k*2.07;
    g.box("slate",x,-.193,1.406,4.101,.188,1.005);
    g.box("plaster",x,-.197,3.456,4.117,.125,3.132);
    g.box("sandstone",x,-.221,1.922,4.113,.254,.175,.032);
    g.box("cypress",x,-.296,4.921,4.17,.185,.214,.029);
    g.box("teal",x,-.396,5.292,4.17,.119,.349,.046);
    for(const s of [-1,1]) g.box("gilding",x,-.462,5.292+s*.134,4.17,.021,.029);
    const h=end===-1?3.492:3.45;
    g.box("binding",x,-.317,h,2.628,.164,1.569,.073);
    frame(g,x,-.417,h,2.811,1.796,.148,.271,"rose");
    frame(g,x,-.553,h,2.795,1.771,.036,.027,"gilding");
    for(const d of [-1,1]) {
      g.box("cypress",x,-.39,h+d*.882,2.986,.48,.143,.022);
      for(let j=0;j<7;j++) {
        const a=x+.622*d;
        g.box("vermilion",a,-.431,h+(j-3)*.186,1.142,.188,.069);
        g.box("rose",a,-.464,h+(j-3)*.186+.046,1.142,.135,.034);
      }
      g.box("teal",x+d*.844,-.35,h-1.027,.168,.316,.199,.023);
    }
    g.box("rose",x,-.438,h,.146,.242,1.586);
    for(const d of [-1,1]) {
      for(const a of [-1,1]) {
        g.box("gilding",x+.231*a,-.55,h+.41*d,.071,.042,.072);
      }
    }
    // Project the soffit cap over the ventilator, with diagonal braces.
    for(const d of [-1,1]) {
      g.bar("teal",[x+d*1.77,-.328,4.388],[x+d*1.217,-.684,4.838],.082,5);
      g.box("rose",x+d*1.554,-.467,4.794,.217,.751,.115);
    }
    g.box("tile",x,-.514,4.918,3.741,.772,.152,.031);
    g.box("bronzePatina",x,-.902,4.922,3.848,.109,.138);
  }
  for(const k of [-1,0,1]) {
    const x=4.128*k;
    g.box("rose",x,-.328,3.493,.196,.184,4.57,.02);
    g.box("slate",x,-.28,1.258,.416,.391,.716,.046);
    g.box("gilding",x,-.298,1.662,.338,.302,.13,.018);
    g.box("teal",x,-.329,4.693,.361,.338,.238);
    g.box("rose",x,-.439,5.01,.294,.728,.344,.024);
    g.box("gilding",x,-.809,5.044,.219,.04,.232);
  }
  g.box("cypress",0,-.316,5.693,8.61,.299,.167,.03);
  g.box("binding",0,-.338,5.864,8.59,.341,.185);
}

// Hand set, banded granite immersion trough in front of the actual rack.
// Leave its left lip and spilling stain clear. A long pair of tongs rests
// across the opposite corner, without touching either moving wheel.
function quench(g,side) {
  g.axes(vatX*side,vatY,side*turn);
  g.box("slate",0,0,.174,4.23,1.498,.381,.051);
  g.box("sandstone",0,0,.112,4.31,1.533,.188,.036);
  for(const a of [-1,1]) {
    g.box("slate",0,a*.673,.588,4.192,.176,.663,.023);
    g.box("slate",a*1.999,0,.612,.207,1.243,.614,.017);
    g.box("sandstone",0,a*.682,.892,4.28,.21,.173,.032);
    g.box("sandstone",a*2.018,0,.892,.243,1.156,.174,.029);
    for(const z of [.263,.76]) {
      g.box("darkIron",0,a*.77,z,4.241,.054,.112);
      g.box("darkIron",a*2.12,0,z,.057,1.54,.112);
    }
    for(const x of [-1.85,-.912,.912,1.85]) {
      g.box("bronzePatina",x,a*.788,.532,.091,.057,.601);
      for(const z of [.26,.763]) {
        g.bar("gilding",[x,a*.794,z],[x,a*.847,z],.041,6,.76);
      }
    }
  }
  g.patch("water",[[-1.94,-.607,.791],[1.94,-.607,.791],[1.94,.607,.791],[-1.94,.607,.791]]);
  // Copper spout and a split-bamboo water line clipped above the rear.
  const j=side;
  g.vessel("bronzePatina",-1.604*j,.691,[[.146,.944],[.151,1.012],[.107,1.056],[.108,1.332],[.117,1.372],[.096,1.431]]);
  g.bar("bamboo",[-1.603*j,.646,1.342],[-1.603*j,.106,1.229],.092,10);
  for(const y of [.145,.439]) g.bar("binding",[-1.603*j,y,1.204+.2*y],[-1.603*j,y+.053,1.214+.2*y],.105,10);
  g.bar("water",[-1.603*j,.104,1.193],[-1.603*j,.068,.776],.014,5,1.35);
  for(const a of [-1,1]) g.bar("tong",[(1.25+.103*a)*j,-.959,1.017],[(1.648-.093*a)*j,.842,1.015],.026,6);
  g.vessel("bronzePatina",1.475*j,.043,[[.077,.986],[.049,1.092]],8);
  const x=1.723*j,y=-1.218;
  g.vessel("cypress",x,y,[[.249,.009],[.309,.466],[.276,.491],[.232,.112]]);
  for(const z of [.087,.384]) {
    const r=.267+z*.144;
    g.vessel("darkIron",x,y,[[r,z],[r+.007,z+.057],[r-.033,z+.057],[r-.046,z]],12);
  }
  g.bar("binding",[x-.267,y,.317],[x-.123,y,.713],.021,6);
  g.bar("binding",[x+.267,y,.317],[x+.123,y,.713],.021,6);
  g.bar("cypress",[x-.149,y,.717],[x+.148,y,.717],.044,6);
}

export function workshopParts() {
  return [-1,1].map(side=>{
    const g=new Shop("shop"+(side<0?"West":"East"));
    front(g,side);
    for(const end of [-1,1]) gable(g,side,end);
    quench(g,side);
    return g;
  });
}
