import { Matrix4, Vector3 } from "three";
import { brass, bronze, gold, iron, type Knot, type Pigment, type Ring, tau } from "./footgate-shop";
import { blue, Clay, jade, moss, tutty } from "./ridge-clay";

const cast: Pigment = [68,41,16,1];
const weathered: Pigment = [33,36,23,1];
const gilt: Pigment = [134,69,13,1];

/** The outer corners of the three front pitches. Local +X follows the
 * ascending tile course on the diagonal. The hip itself stays intact. */
export function prowPlacements() {
  const placements: Matrix4[] = [];
  for (const side of [-1,1]) {
    for (const [x,d,y,size] of [
      [9.895,3.08,61.816,1],[13.691,2.44,57.11,.82],[17.34,2.36,54.47,.79],
    ]) {
      const m = new Matrix4().makeRotationY(Math.atan2(-1,side));
      placements.push(m.scale(new Vector3(size,size,size)).setPosition(x*side,y,12+d));
    }
  }
  return placements;
}

function wing(w: Clay) {
  const n = w.fine ? 12:8;
  // The broad lower cheek turns into the small return at the top of
  // the wing. A second curled crest rises out of the shorter feather.
  w.form(moss,n,[
    [-1.11,-.92,.149,.11,.62],[-.739,-.671,.251,.147,.81],[-.457,-.425,.272,.179,.91],
    [-.193,-.183,.246,.196,.98],[-.029,.034,.22,.169,.98],[.13,.238,.183,.158,.97],
    [.249,.436,.158,.135,.96],[.331,.629,.11,.095,.95],[.374,.821,.069,.053,.94],
    [.39,.981,.025,.033,.93],[.378,1.081,0,0,.94],
  ]);
  w.pair(jade,[
    [-.898,-.726,.046,.059],[-.739,-.566,.119,.083],[-.397,-.234,.142,.111],
    [-.334,-.062,.064,.094],[-.387,.112,.079,.075],[-.393,.269,.058,.047],
    [-.341,.446,.042,.008],
  ],w.fine ? 8:5);
  w.sweep([
    [-.336,-.296,0,.047],[-.205,-.161,0,.121],[-.171,.051,0,.102],
    [-.213,.19,0,.081],[-.229,.359,0,.06],[-.171,.546,0,.032],[-.101,.676,0,.004],
  ],w.fine ? 10:5,brass);
  w.pair(gilt,[
    [-1.225,-.875,.087,.004],[-.911,-.745,.155,.041],[-.597,-.553,.17,.071],
    [-.291,-.309,.206,.075],[-.061,-.083,.198,.067],[.132,.113,.174,.058],
    [.247,.338,.162,.05],[.347,.543,.123,.043],[.389,.813,.069,.027],[.396,.993,.017,.003],
  ],w.fine ? 8:5);
  if (!w.fine) return;
  w.pair(tutty,[
    [-.493,-.568,.096,.006],[-.233,-.381,.123,.045],[.027,-.168,.127,.065],
    [.247,.139,.094,.055],[.385,.411,.058,.041],[.432,.658,.037,.029],[.406,.896,.014,.006],
  ],7);
  w.pair(jade,[
    [-.371,-.195,.204,.003],[-.181,.026,.159,.055],[-.049,.209,.116,.073],
    [.039,.387,.08,.062],[.052,.557,.036,.037],[.016,.699,.019,.006],
  ],8);
  const curl: Knot[] = [];
  for (let i=0; i<=17; i++) {
    const t=i/17, a=1.88-7.43*t, r=.262-.204*t;
    curl.push([-.372+r*Math.cos(a),-.366+r*Math.sin(a),.203-.018*t,.056-.041*t]);
  }
  w.pair(blue,curl);
  for (const s of [-1,1]) w.bump(gold,-.37,-.365,s*.193,.047,.046,.053,.95,7);
}

function shackle(w: Clay, x: number, y: number, width: number, height: number, r: number, side: boolean) {
  const m = w.fine ? 16:8;
  const loop: Knot[] = [];
  for (let k=-1; k<=m+1; k++) {
    const a=k*tau/m;
    loop.push([x+(side ? 0:width*Math.cos(a)),y+height*Math.sin(a),side ? width*Math.cos(a):0,r]);
  }
  // Overlapping one segment would shimmer in motion. Use the two
  // end tangents explicitly for this closed elliptical link.
  const n = w.fine ? 6:4;
  let first = 0;
  for (let k=0; k<m; k++) {
    const [px,py,pz] = loop[k+1];
    const u = loop[k+2][1]-loop[k][1], v = loop[k][side ? 2:0]-loop[k+2][side ? 2:0];
    const scale = 1/Math.sqrt(u*u+v*v);
    for (let i=0; i<n; i++) {
      const c = Math.cos(i*tau/n)*scale, s = Math.sin(i*tau/n);
      const dx = side ? s:u*c, dy = v*c, dz = side ? u*c:-s;
      const b = w.point(px+dx*r,py+dy*r,pz+dz*r,dx,dy,dz,cast,.79);
      if (!i && !k) first = b;
    }
  }
  for (let k=0; k<m; k++) for (let i=0; i<n; i++) {
    const a=first+k*n, b=first+(k+1)%m*n, j=(i+1)%n;
    w.quad(a+i,a+j,b+j,b+i);
  }
}

function sail(w: Clay) {
  // Thin leaf with an open, pierced centre. The pendant swings from the
  // clapper shaft rather than being attached to the stationary bell.
  const n = w.fine ? 8:4;
  w.place(-.74953,0,0,.24);
  w.turn(0,0,0,[
    [.018,-2.284,.61],[.018,-2.113,.86],[.043,-2.078,.98],
    [.069,-2.029,.76],[.061,-1.961,.57],[.021,-1.915,.45],[.018,-1.428,.31],
  ],n,bronze);
  w.form(jade,n,[
    [0,-2.774,0,0,.89],[0,-2.692,.01,.013,.92],[0,-2.558,.044,.015,.96],
    [0,-2.482,.081,.015,.97],[0,-2.422,.045,.016,.93],[0,-2.356,0,0,.87],
  ]);
  for (const s of [-1,1]) {
    w.sweep([
      [0,-2.704,0,.01],[s*.038,-2.606,0,.024],[s*.124,-2.507,0,.039],
      [s*.132,-2.434,0,.032],[s*.084,-2.362,0,.024],[s*.04,-2.299,0,.023],[0,-2.242,0,.023],
    ],n,weathered);
    if (w.fine) w.sweep([
      [0,-2.679,s*.012,.005],[0,-2.516,s*.016,.016],[0,-2.447,s*.016,.013],[0,-2.367,s*.008,.003],
    ],5,brass);
  }
  w.bump(gilt,0,-2.266,0,.039,.052,.039,.97);
  w.place();
}

function bell(w: Clay) {
  const n = w.fine ? 24:10;
  const x = -.74953;
  w.turn(x,0,0,[
    [.029,-1.179,.6],[.041,-1.148,.8],[.021,-1.103,.81],
    [.021,-.945,.64],[.062,-.896,.56],[.049,-.64,.4],
  ],w.fine ? 10:6,iron);
  shackle(w,x,-1.235,.067,.093,.018,false);
  shackle(w,x,-1.379,.068,.097,.017,true);
  // The first four rings form the shadowed inside of the bell. Turn the
  // profile back on itself at the lip to give the rim a true wall.
  const profile: Ring[] = [
    [0,-1.541,.39],[.116,-1.567,.45],[.146,-1.728,.48],
    [.183,-1.872,.54],[.238,-1.966,.64],[.242,-1.994,.82],
    [.267,-2.002,.97],[.284,-1.991,.99],[.291,-1.969,.96],
    [.283,-1.946,.96],[.239,-1.913,.89],[.212,-1.873,.88],
    [.192,-1.801,.96],[.178,-1.666,.96],[.169,-1.584,.96],
    [.147,-1.523,.91],[.115,-1.488,.88],[.061,-1.457,.81],[.041,-1.417,.79],[0,-1.411,.75],
  ];
  w.turn(x,0,0,w.fine ? profile : profile.filter((_,i)=>[0,2,5,7,10,12,15,17,19].includes(i)),n,cast);
  w.turn(x,0,0,[
    [.254,-1.978,.73],[.288,-1.989,.91],[.298,-1.957,.99],[.28,-1.936,.91],[.224,-1.919,.78],
  ],n,gilt);
  if (w.fine) {
    for (const [y,r] of [[-1.902,.231],[-1.804,.193],[-1.778,.189],[-1.567,.169],[-1.529,.154]]) {
      w.turn(x,y,0,[
        [r-.011,-.014,.62],[r+.007,-.01,.86],[r+.009,.005,.96],[r-.009,.013,.81],
      ],n,gilt);
    }
    for (let k=0; k<12; k++) {
      const a=k*tau/12;
      w.place(x,0,0,a);
      w.bump(gilt,0,-1.636,.172,.023,.022,.022,.94,6);
      w.sweep([
        [-.047,-1.762,.183,.005],[-.023,-1.722,.183,.012],[0,-1.704,.182,.013],
        [.023,-1.722,.183,.012],[.047,-1.762,.183,.005],
      ],5,weathered);
    }
  }
  sail(w);
}

export function ridgeProw(low: boolean) {
  const w = new Clay(!low,low);
  wing(w);
  bell(w);
  return w.cast();
}
